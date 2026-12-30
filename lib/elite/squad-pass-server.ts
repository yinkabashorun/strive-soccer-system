// Bring your squad, on the server (the rules are in squad-pass.ts; the
// tables in migration 086). Everything here goes through the service
// client: no player can write a count or a month for themselves.
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "./supabase/server";
import { notifyProfile } from "./notify";
import { proMonthEndNotice, squadClockNotice, squadPassNotice, squadStartNotice } from "./notices";
import { isQuietTime, nyClock } from "./free-notices";
import { recordConsent } from "./legal-server";
import { createProMember, creditNextMonth, hasRunningSubscription } from "./pro-server";
import { getTracker, type Tracker } from "./tracker-server";
import { ageOf } from "./free-upgrade-server";
import { fmtBreakDate } from "./breaks";
import { nyDateOf } from "./reminders";
import { nyToday } from "./time";
import { shortName } from "./tracker";
import { isPro } from "./tiers";
import {
  PASS_DAYS,
  SQUAD_ALREADY_MEMBER,
  SQUAD_FAILED,
  SQUAD_KEPT_UNTIL_END,
  SQUAD_NOT_READY,
  buildSquad,
  daysLeftOf,
  paidNote,
  squadPrize,
  type SquadPrize,
  SQUAD_HOURS,
  SQUAD_REWARD_ON,
  currentLevel,
  monthsEarned,
  passEndsAt,
  squadClockLine,
  squadReminderStage,
  squadRounds,
  squadStanding,
  type Squad,
  type SquadCount,
  type SquadPerson,
} from "./squad-pass";
import { fmtWhen } from "./film-room";
import type { Viewer } from "./session";

type Pass = {
  id: string;
  number: number;
  started_at: string | null;
  ends_at: string | null;
  ended_at: string | null;
  // when the month was used to make a paying member's next month free (091)
  credited_at?: string | null;
};
const PASS_COLUMNS = "id, number, started_at, ends_at, ended_at";

// Read with the 091 column when the database has it. Before 091 is applied
// that read is refused, and the months are read without it, so the card
// never loses an earned month over a column that is not there yet.
async function passesOf(admin: SupabaseClient, profileId: string): Promise<Pass[]> {
  const full = await admin.from("elite_pro_passes").select(`${PASS_COLUMNS}, credited_at`).eq("profile_id", profileId).order("number");
  if (!full.error) return (full.data as Pass[] | null) ?? [];
  const { data } = await admin.from("elite_pro_passes").select(PASS_COLUMNS).eq("profile_id", profileId).order("number");
  return (data as Pass[] | null) ?? [];
}

// What three teammates earn this account (lib/elite/squad-pass.ts
// squadPrize): read from its own member row and its card subscription.
async function prizeFor(admin: SupabaseClient, profileId: string): Promise<SquadPrize> {
  const { data } = await admin.from("elite_players").select("tier, subscription_status").eq("profile_id", profileId).maybeSingle();
  const row = data as { tier: string | null; subscription_status: string | null } | null;
  const memberOn = row?.subscription_status === "active" || row?.subscription_status === "trialing";
  const earnedMonthRunning = Boolean(row && isPro(row.tier) && row.subscription_status === "trialing");
  const paysByCard = Boolean(row && isPro(row.tier) && row.subscription_status === "active") && (await hasRunningSubscription(profileId));
  return squadPrize({ memberOn, earnedMonthRunning, paysByCard });
}

const isRunning = (p: Pass, now: number) => Boolean(p.started_at && p.ends_at && !p.ended_at && new Date(p.ends_at).getTime() > now);

// A FRIEND COUNTS once they joined with a player's link AND have a profile
// photo (Coach Yinka Dec 5 2026: "invite 5 friends to sign up"; the photo
// keeps a throwaway account from counting). Called when the photo is saved,
// when a friend's code is entered in the app's first days, and on every
// training post (an account from before the photo rule counts on its next
// post). Safe to call any number of times: the friend's id is the key of
// the count and the (player, number) pair the key of a month, so nothing is
// ever counted or earned twice.
export async function countTeammate(friendId: string): Promise<void> {
  if (!SQUAD_REWARD_ON) return;
  const admin = createServiceClient();
  if (!admin) return;
  const { data: me } = await admin.from("elite_trackers").select("referred_by").eq("profile_id", friendId).maybeSingle();
  const broughtBy = (me as { referred_by: string | null } | null)?.referred_by ?? null;
  if (!broughtBy || broughtBy === friendId) return;
  if (!(await hasPhoto(admin, friendId))) return;
  const { error } = await admin.from("elite_squad_counts").insert({ teammate: friendId, profile_id: broughtBy });
  if (error) return; // already counted (the key), or the table is not there yet
  await grantPasses(admin, broughtBy);
  await tellRoundStarted(admin, broughtBy, friendId).catch(() => undefined);
}

async function hasPhoto(admin: SupabaseClient, profileId: string): Promise<boolean> {
  const { data, error } = await admin.from("elite_profiles").select("avatar_path").eq("id", profileId).maybeSingle();
  if (!error) return Boolean((data as { avatar_path: string | null } | null)?.avatar_path);
  // before 081 the pointer lived on the free account's own row
  const old = await admin.from("elite_trackers").select("avatar_path").eq("profile_id", profileId).maybeSingle();
  return Boolean((old.data as { avatar_path: string | null } | null)?.avatar_path);
}

// This friend opened a new round: the player who brought them is told
// their 24 hours started, and when they end. Runs only for the write that
// counted the friend, which happens once, ever, so the push is sent once
// per round. Dropped at night like every free-app push.
async function tellRoundStarted(admin: SupabaseClient, profileId: string, friendId: string): Promise<void> {
  if (isQuietTime(nyClock(new Date()))) return;
  const counts = await countsOf(admin, profileId);
  const rounds = roundsOf(counts, (id) => ({ id, name: "" }));
  const last = rounds[rounds.length - 1];
  if (!last || last.earned || last.people.length !== 1 || last.people[0].id !== friendId) return;
  const prize = await prizeFor(admin, profileId).catch((): SquadPrize => "month");
  if (prize === "none") return;
  const { data } = await admin.from("elite_profiles").select("full_name").eq("id", friendId).maybeSingle();
  const first = ((data as { full_name: string | null } | null)?.full_name ?? "").trim().split(/\s+/)[0] || "A friend";
  const endsAt = new Date(last.end).toISOString();
  await notifyProfile(
    profileId,
    squadStartNotice({
      first,
      endsWords: fmtWhen(endsAt),
      paying: prize === "next_month_free",
      roundStart: new Date(last.start).toISOString(),
      need: last.need,
      months: last.months,
    })
  );
}

// Every friend this player brought who has counted, with when they counted
// (the 5-day rounds are worked out from these times, squad-pass.ts).
async function countsOf(admin: SupabaseClient, profileId: string): Promise<{ teammate: string; counted_at: string }[]> {
  const { data } = await admin.from("elite_squad_counts").select("teammate, counted_at").eq("profile_id", profileId).order("counted_at");
  return (data as { teammate: string; counted_at: string }[] | null) ?? [];
}

const roundsOf = (counts: { teammate: string; counted_at: string }[], person: (id: string) => SquadPerson) =>
  squadRounds(counts.map((c): SquadCount => ({ person: person(c.teammate), at: c.counted_at })));

async function grantPasses(admin: SupabaseClient, profileId: string): Promise<void> {
  // a level reached inside its 24 hours earns its months; a round that ran
  // out short earns nothing (a firm deadline)
  const rounds = roundsOf(await countsOf(admin, profileId), (id) => ({ id, name: "" }));
  const earned = monthsEarned(rounds);
  const held = new Set((await passesOf(admin, profileId)).map((p) => p.number));
  let fresh = 0;
  for (let n = 1; n <= earned; n++) {
    if (held.has(n)) continue;
    const { error } = await admin.from("elite_pro_passes").insert({ profile_id: profileId, number: n, days: PASS_DAYS });
    if (!error) fresh++;
  }
  // told once: only the insert that made the months sends
  const won = [...rounds].reverse().find((r) => r.earned);
  if (fresh > 0 && won) await notifyProfile(profileId, squadPassNotice({ number: earned, months: won.months, need: won.need }));
}

// What the invite card shows a free player.
export async function squadFor(profileId: string): Promise<Squad> {
  const empty = buildSquad({ trained: [], joined: [], passes: [], runningUntil: null });
  const admin = createServiceClient();
  if (!admin) return empty;
  const [{ data: brought }, counts, passes, prize] = await Promise.all([
    admin.from("elite_trackers").select("profile_id, created_at").eq("referred_by", profileId).order("created_at"),
    countsOf(admin, profileId),
    passesOf(admin, profileId).catch(() => [] as Pass[]),
    prizeFor(admin, profileId).catch((): SquadPrize => "month"),
  ]);
  const counted = counts.map((c) => c.teammate);
  const joinedIds = ((brought as { profile_id: string }[] | null) ?? []).map((b) => b.profile_id).filter((id) => !counted.includes(id));
  const ids = [...new Set([...counted, ...joinedIds])];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data } = await admin.from("elite_profiles").select("id, full_name").in("id", ids);
    for (const p of (data as { id: string; full_name: string }[] | null) ?? []) names.set(p.id, shortName(p.full_name));
  }
  // a teammate who has since deleted their account still counts, unnamed
  const person = (id: string): SquadPerson => ({ id, name: names.get(id) ?? "A teammate" });
  const now = Date.now();
  const running = passes.filter((p) => isRunning(p, now)).sort((a, b) => (a.ends_at as string).localeCompare(b.ends_at as string));
  const last = running[running.length - 1];
  const until = last ? nyDateOf(last.ends_at as string) : null;
  const rounds = roundsOf(counts, person);
  const standing = squadStanding(rounds, now);
  return buildSquad({
    trained: standing.kind === "open" ? standing.people : [],
    joined: joinedIds.map(person),
    level: currentLevel(rounds),
    endsAt: standing.kind === "open" ? standing.endsAt : null,
    endsWords: standing.kind === "open" ? fmtWhen(standing.endsAt) : null,
    missed: standing.kind === "missed" ? standing.got : null,
    earnedMonths: monthsEarned(rounds),
    passes: passes.map((p) => ({ started: Boolean(p.started_at), running: isRunning(p, now) })),
    runningUntil: until ? fmtBreakDate(until) : null,
    daysLeft: last ? daysLeftOf(last.ends_at, now) : null,
    prize,
    note: paidNote(
      passes.map((p) => p.credited_at),
      new Date(now)
    ),
  });
}

// The countdown: the whole days left of this account's running earned
// month, or null when none is running (squad-pass.ts daysLeftOf).
export async function earnedDaysLeft(profileId: string): Promise<number | null> {
  const admin = createServiceClient();
  if (!admin) return null;
  const now = Date.now();
  const running = (await passesOf(admin, profileId)).filter((p) => isRunning(p, now) && !p.credited_at);
  if (!running.length) return null;
  const last = running.map((p) => p.ends_at as string).sort().pop() as string;
  return daysLeftOf(last, now);
}

export type PassStart = { ok: true } | { ok: false; error: string; status: number };

// Start an earned month. The account's own Strive Elite row is made (or
// reused) exactly as a paid start makes it, and switched on as "trialing"
// until the month's end; no card is asked for. The quiz, the first week
// and every week after follow as they do for any member.
export async function startPass(viewer: Viewer, userAgent: string | null): Promise<PassStart> {
  const admin = createServiceClient();
  if (!admin) return { ok: false, error: SQUAD_FAILED, status: 503 };
  const profileId = viewer.profile.id;
  const passes = await passesOf(admin, profileId);
  const next = passes.find((p) => !p.started_at);
  if (!next) return { ok: false, error: SQUAD_NOT_READY, status: 409 };

  const ownRow = async () => {
    const { data } = await admin.from("elite_players").select("id, tier, subscription_status").eq("profile_id", profileId).maybeSingle();
    return (data as { id: string; tier: string | null; subscription_status: string | null } | null) ?? null;
  };
  let row = await ownRow();
  // A PLAYER WHO PAYS BY CARD: their next month is free (the month's price
  // as a credit on their Stripe account). Anyone else who is already a
  // member (another membership, or switched on with no card) keeps the
  // month for later, as before.
  if (row && isPro(row.tier) && row.subscription_status === "active") return creditPass(admin, profileId, next);
  if (row && !isPro(row.tier)) return { ok: false, error: SQUAD_ALREADY_MEMBER, status: 409 };
  if (!row) {
    const tracker: Tracker | null = await getTracker(profileId);
    if (!tracker) return { ok: false, error: SQUAD_FAILED, status: 409 };
    const made = await createProMember(admin, {
      profileId,
      fullName: viewer.profile.full_name,
      age: ageOf(tracker, nyToday()) ?? 0,
      email: viewer.profile.email,
      phone: tracker.phone ?? "",
    });
    row = made ? await ownRow() : null;
    if (!row) return { ok: false, error: SQUAD_FAILED, status: 500 };
  }

  const now = new Date();
  const running = passes.filter((p) => isRunning(p, now.getTime())).map((p) => new Date(p.ends_at as string));
  const latest = running.length ? new Date(Math.max(...running.map((d) => d.getTime()))) : null;
  const ends = passEndsAt(now, latest);
  // only a month that has not been started is started: two taps start one
  const { data: started, error } = await admin
    .from("elite_pro_passes")
    .update({ started_at: now.toISOString(), ends_at: ends.toISOString() })
    .eq("id", next.id)
    .is("started_at", null)
    .select("id");
  if (error) return { ok: false, error: SQUAD_FAILED, status: 500 };
  if (!started?.length) return { ok: true }; // the other tap started it

  const on = await admin.from("elite_players").update({ subscription_status: "trialing" }).eq("id", row.id).neq("subscription_status", "active");
  if (on.error) {
    // the month is given back rather than left started with nothing on
    await admin.from("elite_pro_passes").update({ started_at: null, ends_at: null }).eq("id", next.id);
    return { ok: false, error: SQUAD_FAILED, status: 500 };
  }
  await recordConsent({ profileId, source: "in_app", userAgent }).catch(() => false);
  return { ok: true };
}

// A paying member's earned month, used as their next month free.
//
// The order is what makes it safe to tap twice, retry, or lose signal:
//   1. the month is CLAIMED first (only a month nobody has used can be
//      claimed, so two taps claim one), and closed in the same write: it is
//      used, not running, so the hourly job never touches it
//   2. then Stripe is asked for the credit, with the month's own id as the
//      idempotency key, so the same month can never be credited twice
//   3. if Stripe says no, the claim is taken back and the month is whole
// Before migration 091 the claim is refused by the database (the column is
// not there), nothing reaches Stripe, and the month is kept as it was.
async function creditPass(admin: SupabaseClient, profileId: string, pass: Pass): Promise<PassStart> {
  const now = new Date().toISOString();
  const { data: claimed, error } = await admin
    .from("elite_pro_passes")
    .update({ started_at: now, ends_at: now, ended_at: now, credited_at: now })
    .eq("id", pass.id)
    .is("started_at", null)
    .select("id");
  if (error) return { ok: false, error: SQUAD_ALREADY_MEMBER, status: 409 };
  if (!claimed?.length) return { ok: true }; // the other tap used it
  const giveBack = () =>
    admin.from("elite_pro_passes").update({ started_at: null, ends_at: null, ended_at: null, credited_at: null }).eq("id", pass.id);

  const credit = await creditNextMonth(profileId, pass.id);
  if (credit.result === "credited") {
    // Stripe's own record of it, kept beside the month (best effort: the
    // credit stands whether or not this line is written)
    await admin.from("elite_pro_passes").update({ stripe_credit_id: credit.id }).eq("id", pass.id);
    return { ok: true };
  }
  await giveBack();
  if (credit.result === "ending") return { ok: false, error: SQUAD_KEPT_UNTIL_END, status: 409 };
  if (credit.result === "none") return { ok: false, error: SQUAD_ALREADY_MEMBER, status: 409 };
  return { ok: false, error: SQUAD_FAILED, status: 502 };
}

// The hourly job: an earned month whose time is up is closed. The
// membership goes back to "none" (a free account again, its log, friends
// and clubs untouched) unless another earned month is still running or the
// family has started paying in the meantime.
// Has this account ever had an earned month that has since ended?
export async function hadEarnedMonth(profileId: string): Promise<boolean> {
  const admin = createServiceClient();
  if (!admin) return false;
  const { count, error } = await admin
    .from("elite_pro_passes")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", profileId)
    .not("ended_at", "is", null);
  return !error && (count ?? 0) > 0;
}

export async function endDuePasses(): Promise<{ ended: number }> {
  const admin = createServiceClient();
  if (!admin) return { ended: 0 };
  const nowIso = new Date().toISOString();
  const { data } = await admin
    .from("elite_pro_passes")
    .select(`${PASS_COLUMNS}, profile_id`)
    .not("started_at", "is", null)
    .is("ended_at", null)
    .lte("ends_at", nowIso);
  const due = (data as (Pass & { profile_id: string })[] | null) ?? [];
  let ended = 0;
  for (const p of due) {
    // the run that switches the membership off is the one that asks
    let switchedOff = false;
    const others = (await passesOf(admin, p.profile_id)).filter((o) => o.id !== p.id && isRunning(o, Date.now()));
    if (others.length === 0) {
      const { data: row } = await admin.from("elite_players").select("id, tier, subscription_status").eq("profile_id", p.profile_id).maybeSingle();
      const player = row as { id: string; tier: string | null; subscription_status: string | null } | null;
      if (player && isPro(player.tier) && player.subscription_status === "trialing") {
        // a card subscription that is running keeps the membership on
        const { data: paid } = await admin
          .from("elite_subscriptions")
          .select("id")
          .eq("profile_id", p.profile_id)
          .in("status", ["active", "trialing", "past_due"])
          .limit(1);
        if (!paid?.length) {
          const off = await admin.from("elite_players").update({ subscription_status: "none" }).eq("id", player.id).eq("subscription_status", "trialing").select("id");
          if (off.error) continue; // tried again next hour
          switchedOff = (off.data?.length ?? 0) > 0;
        }
      }
    }
    const closed = await admin.from("elite_pro_passes").update({ ended_at: nowIso }).eq("id", p.id).is("ended_at", null);
    if (!closed.error) {
      ended++;
      // Back on free: ask once if they want to keep it (Coach Yinka Dec 1
      // 2026). The notice's key is the month, so a second run sends nothing.
      if (switchedOff) await notifyProfile(p.profile_id, proMonthEndNotice({ number: p.number })).catch(() => undefined);
    }
  }
  return { ended };
}

// THE ONE REMINDER, from the hourly job (Dec 5 2026, 24-hour rounds). A
// player whose 24 hours are running and who is still short hears one push
// once 3 hours or less are left (squadReminderStage). With the push when the
// clock starts that is two a round at most, never more. It is CLAIMED first
// in elite_squad_reminders (097), one row per player, round and stage, so a
// second run, a retry or two instances send nothing. Nothing between 9:30
// PM and 7:00 AM New York: a reminder due then is not sent at all. A player
// with nothing to win (lifetime access) hears nothing.
export async function remindSquadRounds(at: Date = new Date()): Promise<{ sent: number }> {
  if (!SQUAD_REWARD_ON) return { sent: 0 };
  const admin = createServiceClient();
  if (!admin) return { sent: 0 };
  if (isQuietTime(nyClock(at))) return { sent: 0 };
  const now = at.getTime();
  const since = new Date(now - SQUAD_HOURS * 60 * 60 * 1000).toISOString();
  const { data } = await admin.from("elite_squad_counts").select("profile_id").gte("counted_at", since);
  const ids = [...new Set(((data as { profile_id: string }[] | null) ?? []).map((r) => r.profile_id))];
  let sent = 0;
  for (const profileId of ids) {
    const rounds = roundsOf(await countsOf(admin, profileId), (id) => ({ id, name: "" }));
    const standing = squadStanding(rounds, now);
    if (standing.kind !== "open") continue;
    const stage = squadReminderStage(standing.endsAt, now);
    const clock = squadClockLine(standing.endsAt, now);
    if (!stage || !clock) continue;
    const prize = await prizeFor(admin, profileId).catch((): SquadPrize => "month");
    if (prize === "none") continue;
    const round = rounds[rounds.length - 1];
    const roundStart = new Date(round.start).toISOString();
    const claim = await admin.from("elite_squad_reminders").insert({ profile_id: profileId, round_start: roundStart, stage });
    if (claim.error) continue; // already sent, or 097 is not applied yet
    const got = standing.people.length;
    const result = await notifyProfile(
      profileId,
      squadClockNotice({ clock, got, need: round.need, months: round.months, paying: prize === "next_month_free", roundStart, stage })
    ).catch(() => null);
    if (result && result.pushed > 0) sent++;
  }
  return { sent };
}
