import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  PASS_DAYS,
  PASS_MAX,
  SQUAD_BODY,
  SQUAD_READY_BODY,
  SQUAD_READY_TITLE,
  SQUAD_TITLE,
  TEAMMATES_PER_PASS,
  buildSquad,
  countdownLine,
  daysLeftOf,
  SQUAD_HOURS,
  SQUAD_LEVELS,
  currentLevel,
  squadTitle,
  monthsEarned,
  passEndsAt,
  runningLine,
  squadClockLine,
  squadReminderStage,
  squadMissedBody,
  squadOpenBody,
  squadRounds,
  squadSlots,
  squadStanding,
  waitingLine,
} from "@/lib/elite/squad-pass";
import { PRO_PRODUCT_NAME } from "@/lib/elite/pro";
import { proMonthEndNotice, squadPassNotice } from "@/lib/elite/notices";
import { KEEP_PRO_BUTTON, KEEP_PRO_NOT_NOW, KEEP_PRO_TITLE, keepProBody } from "@/lib/elite/one-app";
import { referralOpen, REFERRAL_WINDOW_DAYS, CODE_ROW } from "@/lib/elite/free-door";

// BRING YOUR SQUAD (Nov 24 2026, Coach Yinka: "take deep thought on the
// best referral loops we can implement and do exactly that"). Since Dec 5
// 2026: friends who join with a player's link and add a profile photo, in
// 24-hour levels of 5, 10 and 20, earn 1, 2 and 3 months of Strive Elite.
const root = path.resolve(__dirname, "..");
const read = (f: string) => readFileSync(path.join(root, f), "utf8");
const at = (i: number, t: number) => ({ person: { id: `p${i}`, name: `Player ${i}` }, at: new Date(t).toISOString() });
// n friends counting one after another, minutes apart
const counts = (n: number, t0: number, minutesApart: number) => Array.from({ length: n }, (_, i) => at(i, t0 + i * minutesApart * 60_000));
const people = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ id: `p${from + i}`, name: `Player ${from + i}` }));

describe("friends who join earn months, in 24-hour levels (Coach Yinka Dec 5 2026)", () => {
  it("level 1 is 5 friends for a month, level 2 is 10 for 2, level 3 is 20 for 3: six months in all", () => {
    expect([TEAMMATES_PER_PASS, SQUAD_HOURS, PASS_DAYS, PASS_MAX]).toEqual([5, 24, 30, 6]);
    expect(SQUAD_LEVELS).toEqual([{ need: 5, months: 1 }, { need: 10, months: 2 }, { need: 20, months: 3 }]);
    expect(SQUAD_LEVELS.reduce((n, l) => n + l.months, 0)).toBe(PASS_MAX);
    expect(monthsEarned(squadRounds(counts(5, 0, 12)))).toBe(1);
    // the next 5 open level 2, which needs 10: not enough
    expect(monthsEarned(squadRounds(counts(10, 0, 12)))).toBe(1);
    expect(monthsEarned(squadRounds(counts(15, 0, 12)))).toBe(3);
    expect(monthsEarned(squadRounds(counts(35, 0, 1)))).toBe(6);
    expect(monthsEarned(squadRounds(counts(60, 0, 1)))).toBe(6);
    expect(monthsEarned(squadRounds([]))).toBe(0);
    expect(currentLevel(squadRounds(counts(5, 0, 1)))).toEqual({ level: 2, need: 10, months: 2 });
    expect(currentLevel(squadRounds(counts(35, 0, 1)))).toBeNull();
  });

  it("A FIRM DEADLINE: the 24 hours start at the first friend and end to the minute; a missed level is played again", () => {
    const t0 = Date.parse("2026-12-05T17:00:00Z");
    const inTime = [0, 10, 30, 60, 24 * 60 - 1].map((m, i) => at(i, t0 + m * 60_000));
    expect(monthsEarned(squadRounds(inTime))).toBe(1);
    const late = [0, 10, 30, 60, 24 * 60].map((m, i) => at(i, t0 + m * 60_000));
    const rounds = squadRounds(late);
    expect(monthsEarned(rounds)).toBe(0);
    expect(rounds.map((r) => [r.people.length, r.level])).toEqual([[4, 1], [1, 1]]);
    // the next round needs five of its own: the first four are used
    const after = [...late, ...[1, 2, 3, 4].map((h, i) => at(10 + i, t0 + 24 * 3_600_000 + h * 3_600_000))];
    expect(monthsEarned(squadRounds(after))).toBe(1);
    // a round that reaches its number closes there: the sixth opens level 2
    const six = squadRounds(counts(6, t0, 1));
    expect(six.map((r) => [r.people.length, r.earned, r.level, r.need])).toEqual([[5, true, 1, 5], [1, false, 2, 10]]);
  });

  it("where the player stands: a round running, a round that ran out, or nothing running", () => {
    const t0 = Date.parse("2026-12-05T17:00:00Z");
    const two = squadRounds(counts(2, t0, 1));
    expect(squadStanding([], t0)).toEqual({ kind: "idle" });
    expect(squadStanding(two, t0 + 3_600_000)).toEqual({ kind: "open", people: two[0].people, endsAt: "2026-12-06T17:00:00.000Z", need: 5 });
    expect(squadStanding(two, Date.parse("2026-12-06T17:00:00Z"))).toEqual({ kind: "missed", got: 2, need: 5 });
    expect(squadStanding(squadRounds(counts(5, t0, 1)), t0 + 99 * 3_600_000)).toEqual({ kind: "idle" });
  });

  it("the live countdown: days and hours, then hours, then minutes, then nothing", () => {
    const now = Date.parse("2026-12-01T12:00:00Z");
    expect(squadClockLine("2026-12-06T12:00:00Z", now)).toBe("5 days left");
    expect(squadClockLine("2026-12-03T16:00:00Z", now)).toBe("2 days 4 hours left");
    expect(squadClockLine("2026-12-02T13:00:00Z", now)).toBe("1 day 1 hour left");
    expect(squadClockLine("2026-12-01T17:30:00Z", now)).toBe("5 hours left");
    expect(squadClockLine("2026-12-01T12:12:00Z", now)).toBe("12 minutes left");
    expect(squadClockLine("2026-12-01T12:00:30Z", now)).toBe("1 minute left");
    expect(squadClockLine("2026-12-01T12:00:00Z", now)).toBeNull();
    expect(squadClockLine(null, now)).toBeNull();
  });

  it("the reminder: one, once 3 hours or less are left, none before or after", () => {
    const end = "2026-12-06T17:00:00.000Z";
    const t = (h: number) => Date.parse(end) - h * 3_600_000;
    expect(squadReminderStage(end, t(23))).toBeNull();
    expect(squadReminderStage(end, t(4))).toBeNull();
    expect(squadReminderStage(end, t(3))).toBe("last");
    expect(squadReminderStage(end, t(0.1))).toBe("last");
    expect(squadReminderStage(end, t(0))).toBeNull();
  });

  it("each reminder is claimed before it is sent, never at night, and only to a player still short", () => {
    const server = read("lib/elite/squad-pass-server.ts");
    const fn = server.slice(server.indexOf("export async function remindSquadRounds"));
    expect(fn).toContain("if (isQuietTime(nyClock(at))) return { sent: 0 };");
    expect(fn).toContain('if (standing.kind !== "open") continue;');
    expect(fn).toContain('if (prize === "none") continue;');
    expect(fn.indexOf('.from("elite_squad_reminders").insert')).toBeLessThan(fn.indexOf("squadClockNotice("));
    expect(fn).toContain("if (claim.error) continue;");
    expect(read("app/api/elite/cron/weekly-plans/route.ts")).toContain("await remindSquadRounds()");
    const sql = read("supabase/migrations/097_squad_reminders.sql");
    expect(sql).toContain("primary key (profile_id, round_start, stage)");
    expect(sql).toContain("check (stage in ('day', 'last'))");
    expect(sql).toContain("enable row level security");
    expect(sql).not.toMatch(/for (insert|update|delete|all)|drop /i);
  });

  it("the places show who counted in this round, then who joined, then what is open, never more than five", () => {
    expect(squadSlots([], [], 10)).toHaveLength(5);
    expect(squadSlots(people(7), [], 10).every((x) => x.state === "trained")).toBe(true);
    expect(squadSlots([], []).map((s) => s.state)).toEqual(["open", "open", "open", "open", "open"]);
    expect(squadSlots(people(1), people(1, 5))).toEqual([
      { state: "trained", name: "Player 0" },
      { state: "joined", name: "Player 5" },
      { state: "open", name: null },
      { state: "open", name: null },
      { state: "open", name: null },
    ]);
    expect(squadSlots(people(2), people(9, 5))).toHaveLength(5);
  });

  it("the card says the deadline in words a build without the live clock still shows", () => {
    const open = buildSquad({ trained: people(2), joined: [], passes: [], runningUntil: null, endsAt: "2026-12-06T17:00:00.000Z", endsWords: "Sunday, Dec 6 at 12:00 PM ET" });
    expect(open.body).toBe("2 of 5 so far. Your 24 hours end Sunday, Dec 6 at 12:00 PM ET.");
    expect(open).toMatchObject({ endsAt: "2026-12-06T17:00:00.000Z", level: 1, need: 5, got: 2 });
    expect(open.slots.filter((x) => x.state === "trained")).toHaveLength(2);
    const missed = buildSquad({ trained: [], joined: [], passes: [], runningUntil: null, missed: 3 });
    expect(missed.body).toBe("Time ran out at 3 of 5. Your next 24 hours start when your next friend joins.");
    expect(missed.slots.every((x) => x.state === "open")).toBe(true);
    expect(squadOpenBody(4, "x", 10)).toContain("4 of 10");
    expect(squadMissedBody(1, 20)).toContain("1 of 20");
    // a month earned: no clock on the card
    expect(buildSquad({ trained: [], joined: [], passes: [{ started: false, running: false }], runningUntil: null, endsAt: "2026-12-06T12:00:00.000Z" }).endsAt).toBeNull();
    // every level done: nothing more to play
    const done = buildSquad({ trained: [], joined: [], passes: [], runningUntil: null, level: null, earnedMonths: 6 });
    expect(done).toMatchObject({ canEarnMore: false, title: "Every level done.", need: null });
  });

  it("a month started while one is running carries on from its end", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    expect(passEndsAt(now, null).toISOString()).toBe("2026-12-31T12:00:00.000Z");
    expect(passEndsAt(now, new Date("2026-12-10T12:00:00Z")).toISOString()).toBe("2027-01-09T12:00:00.000Z");
    // one that is already over does not count
    expect(passEndsAt(now, new Date("2026-11-20T12:00:00Z")).toISOString()).toBe("2026-12-31T12:00:00.000Z");
  });

  it("the card says where things stand, with the countdown on a running month", () => {
    const start = buildSquad({ trained: [], joined: [], passes: [], runningUntil: null });
    expect(start).toMatchObject({ ready: 0, title: SQUAD_TITLE, body: SQUAD_BODY, waiting: null, canEarnMore: true, daysLeft: null });
    const earned = buildSquad({ trained: people(5), joined: [], passes: [{ started: false, running: false }], runningUntil: null });
    expect(earned).toMatchObject({ ready: 1, title: SQUAD_READY_TITLE, body: SQUAD_READY_BODY });
    const running = buildSquad({ trained: people(5), joined: people(1, 9), passes: [{ started: true, running: true }], runningUntil: "Thu, Dec 24", daysLeft: 12 });
    expect(running).toMatchObject({ ready: 0, runningUntil: "Thu, Dec 24", daysLeft: 12, title: SQUAD_TITLE });
    expect(buildSquad({ trained: [], joined: [], passes: [], runningUntil: null, earnedMonths: 6 }).canEarnMore).toBe(false);
  });

  it("the countdown: whole days left, rounded up, and nothing once the month is over", () => {
    const now = new Date("2026-12-01T12:00:00Z").getTime();
    expect(daysLeftOf("2026-12-31T12:00:00Z", now)).toBe(30);
    expect(daysLeftOf("2026-12-13T09:00:00Z", now)).toBe(12);
    expect(daysLeftOf("2026-12-01T13:00:00Z", now)).toBe(1);
    expect(daysLeftOf("2026-12-01T11:00:00Z", now)).toBeNull();
    expect(daysLeftOf(null, now)).toBeNull();
    expect(countdownLine(12)).toBe("Free month of Strive Elite · 12 days left");
    expect(countdownLine(1)).toBe("Free month of Strive Elite · 1 day left");
  });

  it("says it in plain words, with the membership's own name and no price", () => {
    expect(SQUAD_TITLE).toBe("Get 5 friends to join in 24 hours. Get a month of Strive Elite free.");
    expect(squadTitle({ level: 2, need: 10, months: 2, paying: false })).toBe("Level 2: get 10 friends to join in 24 hours. Get 2 months of Strive Elite free.");
    expect(squadTitle({ level: 3, need: 20, months: 3, paying: true })).toBe("Level 3: get 20 friends to join in 24 hours. Your next 3 months are free.");
    expect(SQUAD_BODY).toBe("A friend counts after joining with your link and adding a profile photo. Your 24 hours start when your first friend joins.");
    expect(waitingLine([])).toBeNull();
    expect(waitingLine(people(1))).toBe("Player 0 joined. Player 0 counts after adding a profile photo.");
    expect(waitingLine(people(3))).toBe("Player 0 and 2 more joined. Each friend counts after adding a profile photo.");
    expect(runningLine("Thu, Dec 24")).toBe("Your earned month of Strive Elite runs until Thu, Dec 24.");
    const push = squadPassNotice({ number: 1, months: 1, need: 5 });
    expect(push.body).toBe("5 friends joined in 24 hours. Start it when you're ready.");
    for (const line of [SQUAD_TITLE, SQUAD_BODY, SQUAD_READY_TITLE, SQUAD_READY_BODY, push.title, push.body]) {
      expect(line).not.toMatch(/—|\$|free trial|referral|unlock|AI\b|automated|teammate/i);
    }
    // the name is the one the paid membership is sold under
    expect(SQUAD_TITLE).toContain(PRO_PRODUCT_NAME);
  });
});

describe("on the server", () => {
  const server = read("lib/elite/squad-pass-server.ts");
  const sql = read("supabase/migrations/086_squad_pass.sql");

  it("a friend counts once they joined with the link AND have a profile photo, once, for whoever brought them", () => {
    // counted when the photo is saved, when the code is typed in the first
    // days, and on a training post (an account from before the photo rule)
    expect(read("app/api/elite/profile/photo/route.ts")).toContain("await countTeammate(viewer.profile.id)");
    expect(read("lib/elite/free-door-server.ts")).toContain("await countTeammate(me)");
    expect(read("app/api/elite/tracker/post/route.ts")).toContain("await countTeammate(viewer.profile.id)");
    expect(read("lib/elite/tracker-actions.ts")).not.toContain("countTeammate");
    expect(sql).toMatch(/teammate\s+uuid primary key/);
    expect(server).toContain("if (!(await hasPhoto(admin, friendId))) return;");
    expect(server).toContain('.insert({ teammate: friendId, profile_id: broughtBy })');
    expect(server).toContain("if (error) return; // already counted");
  });

  it("a month is earned once (the database's key), and its owner is told once", () => {
    expect(sql).toContain("unique (profile_id, number)");
    expect(server).toContain("if (fresh > 0 && won) await notifyProfile(profileId, squadPassNotice({ number: earned, months: won.months, need: won.need }))");
  });

  it("only the server writes a count or a month", () => {
    expect((sql.match(/enable row level security/g) ?? []).length).toBe(2);
    expect(sql).not.toMatch(/for (insert|update|delete|all)/i);
    expect(server).not.toMatch(/createClient\(\)/);
  });

  it("starting takes no card, starts one month for two taps, and never switches a paying member's membership", () => {
    // no checkout is ever opened from here; a paying member's month is a
    // credit, made in pro-server.ts (tests/next-month-free.test.ts)
    expect(server).not.toMatch(/checkout/i);
    expect(server).toContain('.is("started_at", null)');
    expect(server).toContain('if (row && isPro(row.tier) && row.subscription_status === "active") return creditPass(admin, profileId, next);');
    expect(server).toContain('.update({ subscription_status: "trialing" }).eq("id", row.id).neq("subscription_status", "active")');
  });

  it("when the month is up the account is a free account again, unless they pay or another month runs", () => {
    expect(read("app/api/elite/cron/weekly-plans/route.ts")).toContain("await endDuePasses()");
    expect(server).toContain('.update({ subscription_status: "none" }).eq("id", player.id).eq("subscription_status", "trialing")');
    expect(server).toContain('.in("status", ["active", "trialing", "past_due"])');
    // a Strive Elite row that is not on, on an account with a free log, is a free account
    expect(read("lib/elite/member-gate.ts")).toContain("if (gate?.startPro) return i.isFree ? free");
  });

  it("the run that switches the account back to free asks once if they want to keep it (Dec 1 2026)", () => {
    // only when the membership really went off, never for a payer or a second run
    expect(server).toContain('.eq("subscription_status", "trialing").select("id");');
    expect(server).toContain("switchedOff = (off.data?.length ?? 0) > 0;");
    expect(server).toContain("if (switchedOff) await notifyProfile(p.profile_id, proMonthEndNotice({ number: p.number }))");
    const n = proMonthEndNotice({ number: 2 });
    expect(n).toMatchObject({
      kind: "pro_month_end",
      title: "Your free month of Strive Elite ended",
      body: "Your friends and crews are all still here. Want to keep your weeks built around you?",
      path: "/log/week",
      key: "pro_month_end:2",
      push: true,
      bell: false,
    });
  });

  it("Week asks the same once, with a way to start paying and a way to say not now", () => {
    expect(KEEP_PRO_TITLE).toBe("Your free month of Strive Elite ended");
    expect(keepProBody("$29 a month")).toBe("Your friends, your clubs and your posts are all still here. Keep your weeks built around you for $29 a month?");
    expect([KEEP_PRO_BUTTON, KEEP_PRO_NOT_NOW]).toEqual(["Keep Strive Elite", "Not now"]);
    const week = read("mobile/app/(free)/my-week.tsx");
    expect(week).toContain("{ended && keep ? (");
    expect(week).toContain("onPress={() => void startPro.start()}");
    expect(week).toContain('setPref("proEndedSeen", true)');
    // only an earned month is asked about; a cancelled card keeps the calm line
    const data = read("lib/elite/app-data.ts");
    expect(data).toContain('if (ended !== "earned") return { proEnded: true };');
    // the price the checkout charges: with an affiliate's code, the code's price
    expect(data).toContain("keepPro: { price: aff?.affiliate ? aff.affiliate.month : PRO_PRICE_LINE }");
    // nobody is asked the quiz before paying (Dec 1 2026, Join on the Train tab)
    expect(read("lib/elite/free-upgrade-server.ts")).toContain("if (!tracker) return { ok: false, error: UPGRADE_NEEDS_QUIZ, status: 409 };");
  });

  it("a running earned month counts down on Train", () => {
    expect(server).toContain("export async function earnedDaysLeft(profileId: string)");
    expect(read("lib/elite/app-data.ts")).toContain("days ? { countdown: countdownLine(days) } : {}");
    expect(read("mobile/src/HomeScreen.tsx")).toContain("{me.data.free.countdown}");
  });

  it("a friend who installed the app from the link still counts: the code names who sent them, in the first week", () => {
    expect(REFERRAL_WINDOW_DAYS).toBe(7);
    const now = new Date("2026-12-08T12:00:00Z").getTime();
    expect(referralOpen("2026-12-02T12:00:00Z", now)).toBe(true);
    expect(referralOpen("2026-12-01T11:00:00Z", now)).toBe(false);
    expect(referralOpen(null, now)).toBe(false);
    expect(CODE_ROW).toBe("Got a code from a friend?");
    expect(read("lib/elite/free-door-server.ts")).toContain("referralOpen(input.tracker.created_at, Date.now())");
    // set once: never over who already brought them in
    expect(read("lib/elite/free-door-server.ts")).toContain('.is("referred_by", null)');
    expect(read("lib/elite/free-app-server.ts")).toContain("askCode: !tracker.referred_by && referralOpen(tracker.created_at, Date.now())");
    const friends = read("mobile/app/(free)/friends.tsx");
    expect(friends.match(/label=\{CODE_ROW\}|\{CODE_ROW\}/g)?.length).toBeGreaterThanOrEqual(2);
    expect(friends).toContain('router.push("/friend/enter-code")');
    expect(read("mobile/app/friend/enter-code.tsx")).toContain("<CodeDoor onNoCode={back} noCodeLabel={CODE_ROW_NOT_NOW} />");
  });

  it("the card is the only place it is asked, on both Friends screens", () => {
    expect(read("components/elite/FriendsFeed.tsx").match(/<SquadCard\b/g)?.length).toBe(1);
    expect(read("mobile/app/(free)/friends.tsx").match(/<SquadCard\b/g)?.length).toBe(1);
  });
});
