// The free app's notifications, sent (078). The rules are pure in
// free-notices.ts; this file reads what they need, claims, then sends.
// Every send is claimed first in elite_free_notices: only the caller whose
// insert succeeds sends, so a retry or a second request never sends twice.
// Best effort everywhere: a notice that cannot go never fails a post or
// props.
import { createServiceClient } from "./supabase/server";
import { notifyProfile } from "./notify";
import { isPushConfigured } from "./push";
import { isNativePushConfigured } from "./apns";
import { clubChampsNotice, clubPlanNotice, commentNotice, friendPassedNotice, friendPostNotice, mentionNotice, propsNotice, taggedNotice, trainingNowNotice } from "./notices";
import { everyRow } from "./supabase/every-row";
import { champsDue, champsOf, lastMonday, matchupMonday, type MatchupRow } from "./club-matchups";
import { raceChampsForWeek } from "./club-race-server";
import { claimOutcome, maySend } from "./announce";
import { COMMENT_POST_COLUMNS, blocksWith, commentTargetFor, friendIdsOf, kidIdsAmong, namesOf, type Admin } from "./tracker-server";
import { mentionLinksFor } from "./social-batch-server";
import type { PostRow } from "./tracker";
import { DEFAULT_AUDIENCE, reachesFriends, weekOf, type Audience } from "./tracker";
import { TYPED } from "./training-clock";
import { passedBy } from "./standing";
import { planById, teamRowsOf } from "./club-teams-server";
import { planDayAt, planWhat } from "./club-teams";
import { planInApp } from "./club-games";
import {
  clubPlanReceivers,
  friendPassedReceivers,
  friendPostReceivers,
  isQuietTime,
  noticeKey,
  noticeName,
  nyClock,
  passedKey,
  propsWithinDay,
  type NoticeKind,
} from "./free-notices";

async function claim(
  admin: Admin,
  profileId: string,
  kind: NoticeKind,
  key: { ny_date: string; ref: string },
  today: string
) {
  try {
    const { error } = await admin
      .from("elite_free_notices")
      .insert({ profile_id: profileId, kind, ny_date: key.ny_date, ref: key.ref, sent_on: today });
    return claimOutcome(error);
  } catch {
    return "failed" as const;
  }
}

function ready(): Admin | null {
  if (!isPushConfigured() && !isNativePushConfigured()) return null;
  if (isQuietTime(nyClock(new Date()))) return null; // 9:30 PM to 7 AM: dropped
  return createServiceClient();
}

async function withDevices(admin: Admin, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const [{ data: web }, { data: phones }] = await Promise.all([
    admin.from("elite_push_subscriptions").select("profile_id").in("profile_id", ids),
    admin.from("elite_native_push_tokens").select("profile_id").in("profile_id", ids),
  ]);
  return new Set(
    [...(web ?? []), ...(phones ?? [])].map((r) => r.profile_id as string | null).filter((x): x is string => Boolean(x))
  );
}

// What a post is, for the words of the notice (notices.ts friendPostLines):
// training or gym, its own minutes, and whether its time counts on the
// friends board (a timed clock or a finished session; training-clock.ts
// countsOnBoards).
// `entryId`: the entry, when its minutes are not at hand (a finished
// session's photo), read from the row.
// `audience`: who the post is for (096). A post for clubs only is not for
// friends, so no friend hears about it (they could not open it).
export type PostFacts = { kind: "training" | "gym"; minutes: number; timed: boolean; entryId?: string; audience?: Audience };

// The friends board's own count for TODAY: timed training (never gym, never
// a typed length), the same rows the board adds up. Empty when it cannot be
// read, so no "outworking you" line is said on a guess.
async function boardToday(admin: Admin, ids: string[], today: string): Promise<Map<string, number> | null> {
  try {
    const out = new Map<string, number>();
    for (let i = 0; i < ids.length; i += 200) {
      const some = ids.slice(i, i + 200);
      for (let from = 0; ; from += 1000) {
        const { data, error } = await admin
          .from("elite_training_logs")
          .select("profile_id, minutes")
          .in("profile_id", some)
          .eq("kind", "training")
          .neq("proof", TYPED)
          .eq("trained_on", today)
          .order("id")
          .range(from, from + 999);
        if (error) return null;
        const rows = (data as { profile_id: string; minutes: number }[] | null) ?? [];
        for (const r of rows) out.set(r.profile_id, (out.get(r.profile_id) ?? 0) + r.minutes);
        if (rows.length < 1000) break;
      }
    }
    return out;
  } catch {
    return null;
  }
}

// A free player posted a photo: their accepted friends who have not
// posted today hear about it, once a day at most. `skip`: friends this
// same training just told "passed you" (noticeFriendPassed), who are not
// told twice about one thing. `post`: what was posted, for the number in
// the words (the receivers and the cap are not touched by it).
export async function noticeFriendPost(
  posterId: string,
  today: string,
  skip: readonly string[] = [],
  post: PostFacts = { kind: "training", minutes: 0, timed: false }
): Promise<number> {
  if (!reachesFriends(post.audience ?? DEFAULT_AUDIENCE)) return 0;
  const admin = ready();
  if (!admin) return 0;
  const friends = await friendIdsOf(admin, posterId);
  if (friends.length === 0) return 0;
  const [blocks, devices, { data: posted }] = await Promise.all([
    blocksWith(admin, posterId, friends),
    withDevices(admin, friends),
    admin
      .from("elite_training_logs")
      .select("profile_id")
      .in("profile_id", friends)
      .eq("trained_on", today)
      .not("photo_path", "is", null)
      .is("removed_at", null),
  ]);
  const receivers = friendPostReceivers({
    posterId,
    friends,
    blocks,
    withDevice: devices,
    postedToday: new Set(((posted as { profile_id: string }[] | null) ?? []).map((r) => r.profile_id)),
    skip,
  });
  if (receivers.length === 0) return 0;
  const first = noticeName((await namesOf(admin, [posterId])).get(posterId) ?? "");
  // the number: for timed training the poster's board-counted training
  // today, and each receiver's own, so the jab is only said when it is true
  let own = post.minutes;
  if (!(own > 0) && post.entryId) {
    const { data } = await admin.from("elite_training_logs").select("minutes").eq("id", post.entryId).eq("profile_id", posterId).maybeSingle();
    own = Number((data as { minutes: number } | null)?.minutes ?? 0) || 0;
  }
  const board = post.kind === "training" && post.timed ? await boardToday(admin, [posterId, ...receivers], today) : null;
  const minutes = board ? Math.max(board.get(posterId) ?? 0, own) : own;
  let sent = 0;
  for (const id of receivers) {
    if (!maySend(await claim(admin, id, "friend_post", noticeKey("friend_post", { today }), today))) continue;
    const res = await notifyProfile(id, friendPostNotice({ first, nyDate: today, kind: post.kind, minutes, mine: board ? board.get(id) ?? 0 : null, to: id }));
    if (res.pushed > 0) sent++;
  }
  return sent;
}

// The friends board's own count this week for some accounts, entry by
// entry: training (never gym) whose length was not typed, Monday to Sunday
// (the same rows tracker-server.ts friendsWeekFor adds up).
async function boardEntries(admin: Admin, ids: string[], today: string): Promise<{ id: string; profile_id: string; minutes: number }[]> {
  const { monday, sunday } = weekOf(today);
  const out: { id: string; profile_id: string; minutes: number }[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const some = ids.slice(i, i + 200);
    for (let from = 0; ; from += 1000) {
      const { data, error } = await admin
        .from("elite_training_logs")
        .select("id, profile_id, minutes")
        .in("profile_id", some)
        .eq("kind", "training")
        .neq("proof", TYPED)
        .gte("trained_on", monday)
        .lte("trained_on", sunday)
        .order("id")
        .range(from, from + 999);
      if (error) throw new Error(error.message);
      const rows = (data as { id: string; profile_id: string; minutes: number }[] | null) ?? [];
      out.push(...rows);
      if (rows.length < 1000) break;
    }
  }
  return out;
}

// A player's timed training just went on the friends board (a finished
// clock, or a finished Strive Elite session): every accepted friend it put
// them in FRONT of hears "<First> just passed you", once a day at most per
// friend, with the training that did it.
//
// `entryId` is the entry just written. The player's time before it is
// their week without that entry, so an entry that is not on this week's
// board (gym, a typed length, a clock from an earlier week sent late)
// passes nobody. Returns the friends who were told, so the same training
// does not also tell them "just posted". Never throws.
export async function noticeFriendPassed(input: { posterId: string; entryId: string; today: string }): Promise<string[]> {
  try {
    const admin = ready();
    if (!admin) return [];
    const friends = await friendIdsOf(admin, input.posterId);
    if (friends.length === 0) return [];
    const rows = await boardEntries(admin, [input.posterId, ...friends], input.today);
    const entry = rows.find((r) => r.id === input.entryId && r.profile_id === input.posterId);
    if (!entry) return [];
    const minutes = new Map<string, number>();
    for (const r of rows) minutes.set(r.profile_id, (minutes.get(r.profile_id) ?? 0) + r.minutes);
    const after = minutes.get(input.posterId) ?? 0;
    const passed = passedBy({
      before: after - entry.minutes,
      after,
      friends: friends.map((id) => ({ id, minutes: minutes.get(id) ?? 0 })),
    }).map((f) => f.id);
    if (passed.length === 0) return [];
    const [blocks, devices] = await Promise.all([blocksWith(admin, input.posterId, passed), withDevices(admin, passed)]);
    const receivers = friendPassedReceivers({ posterId: input.posterId, passed, blocks, withDevice: devices });
    if (receivers.length === 0) return [];
    const first = noticeName((await namesOf(admin, [input.posterId])).get(input.posterId) ?? "");
    const key = passedKey(input.today);
    const told: string[] = [];
    for (const id of receivers) {
      // one a day per friend, whoever passes them: claimed before it is sent
      if (!maySend(await claim(admin, id, key.kind, key, input.today))) continue;
      // the fact, then the jab: the training that did the passing
      await notifyProfile(id, friendPassedNotice({ first, minutes: entry.minutes, nyDate: input.today, to: id }));
      told.push(id);
    }
    return told;
  } catch {
    return [];
  }
}

// A friend gave props on a post: its owner hears about it, once per post
// and three times a day at most.
export async function noticeProps(input: {
  giverId: string;
  ownerId: string;
  postId: string;
  postDay: string;
  today: string;
}): Promise<boolean> {
  if (input.giverId === input.ownerId) return false;
  const admin = ready();
  if (!admin) return false;
  if ((await withDevices(admin, [input.ownerId])).size === 0) return false;
  const key = noticeKey("props", { today: input.today, postId: input.postId, postDay: input.postDay });
  if (!maySend(await claim(admin, input.ownerId, "props", key, input.today))) return false;
  const { count } = await admin
    .from("elite_free_notices")
    .select("ref", { count: "exact", head: true })
    .eq("profile_id", input.ownerId)
    .eq("kind", "props")
    .eq("sent_on", input.today);
  if (!propsWithinDay(count ?? Number.POSITIVE_INFINITY)) return false;
  const first = noticeName((await namesOf(admin, [input.giverId])).get(input.giverId) ?? "");
  const res = await notifyProfile(input.ownerId, propsNotice({ first, postId: input.postId }));
  return res.pushed > 0;
}

// Someone commented on a post: its owner hears about it, once per post per
// New York day (later comments that day wait for the post itself). Filed in
// the 078 ledger under "friend_post" with its own ref, like passedKey, since
// that table's kind check holds two values. Never to the one who commented,
// never at night (ready()), only with a device on file, and the Friends
// switch turns it off (notify.ts). The commenter may see the post, so the
// two are never across a block (commentTargetFor).
export const COMMENT_REF_PREFIX = "comment:";
export async function noticeComment(input: {
  commenterId: string;
  ownerId: string;
  postId: string;
  body: string;
  today: string;
}): Promise<boolean> {
  if (input.commenterId === input.ownerId) return false;
  try {
    const admin = ready();
    if (!admin) return false;
    if ((await withDevices(admin, [input.ownerId])).size === 0) return false;
    const key = { ny_date: input.today, ref: `${COMMENT_REF_PREFIX}${input.postId}` };
    if (!maySend(await claim(admin, input.ownerId, "friend_post", key, input.today))) return false;
    const first = noticeName((await namesOf(admin, [input.commenterId])).get(input.commenterId) ?? "");
    const res = await notifyProfile(input.ownerId, commentNotice({ first, postId: input.postId, body: input.body }));
    return res.pushed > 0;
  } catch {
    return false;
  }
}

// THE SOCIAL BATCH (122). Both are claimed first in the ledger (078) under
// kind friend_post, one row per player and ref, so a retry or a second
// request never sends twice; never at night, never to a kid, never across
// a block, and under the Friends switch (notify.ts reads the topic).
export const MENTION_REF_PREFIX = "mention:";
export const TAGGED_REF_PREFIX = "tagged:";
export const TRAINING_NOW_REF_PREFIX = "training:";
// A player hears "<First> is training now" at most this many times a day.
export const TRAINING_NOW_PER_DAY = 3;

// A friend started the training clock (Coach Yinka, Dec 28 2026): each
// accepted friend with notifications on hears once per starter per day, and
// 3 such pushes a day at most; never a kid, never across a block, never at
// night (ready()). Claimed in the free notices ledger (078) so a retry or a
// second clock that day sends nothing. Returns who was told.
export async function noticeTrainingNow(input: { starterId: string; today: string }): Promise<string[]> {
  try {
    const admin = ready();
    if (!admin) return [];
    const friends = (await friendIdsOf(admin, input.starterId)).filter((x) => x !== input.starterId);
    if (friends.length === 0) return [];
    const [devices, kids, blocks, starterKid] = await Promise.all([
      withDevices(admin, friends),
      kidIdsAmong(admin, friends),
      blocksWith(admin, input.starterId, friends),
      kidIdsAmong(admin, [input.starterId]),
    ]);
    if (starterKid.size > 0) return [];
    const blocked = new Set(blocks.flatMap((b) => [b.blocker, b.blocked]));
    const ids = friends.filter((id) => devices.has(id) && !kids.has(id) && !blocked.has(id));
    if (ids.length === 0) return [];
    const { data: sent } = await admin
      .from("elite_free_notices")
      .select("profile_id")
      .in("profile_id", ids)
      .eq("ny_date", input.today)
      .like("ref", `${TRAINING_NOW_REF_PREFIX}%`);
    const count = new Map<string, number>();
    for (const r of sent ?? []) count.set(r.profile_id as string, (count.get(r.profile_id as string) ?? 0) + 1);
    const first = noticeName((await namesOf(admin, [input.starterId])).get(input.starterId) ?? "");
    const told: string[] = [];
    for (const id of ids) {
      if ((count.get(id) ?? 0) >= TRAINING_NOW_PER_DAY) continue;
      const key = { ny_date: input.today, ref: `${TRAINING_NOW_REF_PREFIX}${input.starterId}` };
      if (!maySend(await claim(admin, id, "friend_post", key, input.today))) continue;
      const res = await notifyProfile(id, trainingNowNotice({ first, starterId: input.starterId, seed: `${id}:${input.today}` }));
      if (res.pushed > 0) told.push(id);
    }
    return told;
  } catch {
    return [];
  }
}

// The @mentions in a comment: each player mentioned hears once for that
// comment, and only when they may see the post the comment is on. Never
// the one who wrote it; never the post's owner (they already hear "commented
// on your post"). Returns who was told.
export async function noticeMentions(input: {
  authorId: string;
  postId: string;
  commentId: string;
  body: string;
  today: string;
}): Promise<string[]> {
  try {
    const admin = ready();
    if (!admin) return [];
    const links = await mentionLinksFor(admin, input.authorId, [input.body]);
    const { data } = await admin.from("elite_training_logs").select(COMMENT_POST_COLUMNS).eq("id", input.postId).maybeSingle();
    const post = data as PostRow | null;
    if (!post) return [];
    const ids = [...new Set(Object.values(links))].filter((x) => x !== input.authorId && x !== post.profile_id);
    if (ids.length === 0) return [];
    const [devices, kids] = await Promise.all([withDevices(admin, ids), kidIdsAmong(admin, ids)]);
    const first = noticeName((await namesOf(admin, [input.authorId])).get(input.authorId) ?? "");
    const told: string[] = [];
    for (const id of ids) {
      if (!devices.has(id) || kids.has(id)) continue;
      if (!(await commentTargetFor(admin, id, post, input.today))) continue;
      const key = { ny_date: input.today, ref: `${MENTION_REF_PREFIX}${input.commentId}` };
      if (!maySend(await claim(admin, id, "friend_post", key, input.today))) continue;
      const res = await notifyProfile(id, mentionNotice({ first, postId: input.postId, commentId: input.commentId, body: input.body }));
      if (res.pushed > 0) told.push(id);
    }
    return told;
  } catch {
    return [];
  }
}

// The friends a poster tagged on a timed post: each hears once for that
// post ("Marcus trained with you"). Returns who was told.
export async function noticeTagged(input: { posterId: string; postId: string; minutes: number; tagged: string[]; today: string }): Promise<string[]> {
  try {
    if (input.tagged.length === 0) return [];
    const admin = ready();
    if (!admin) return [];
    const ids = [...new Set(input.tagged)].filter((x) => x !== input.posterId);
    const [devices, kids, blocks] = await Promise.all([withDevices(admin, ids), kidIdsAmong(admin, ids), blocksWith(admin, input.posterId, ids)]);
    const blocked = new Set(blocks.flatMap((b) => [b.blocker, b.blocked]));
    const first = noticeName((await namesOf(admin, [input.posterId])).get(input.posterId) ?? "");
    const told: string[] = [];
    for (const id of ids) {
      if (!devices.has(id) || kids.has(id) || blocked.has(id)) continue;
      const key = { ny_date: input.today, ref: `${TAGGED_REF_PREFIX}${input.postId}` };
      if (!maySend(await claim(admin, id, "friend_post", key, input.today))) continue;
      const res = await notifyProfile(id, taggedNotice({ first, postId: input.postId, minutes: input.minutes, seed: id }));
      if (res.pushed > 0) told.push(id);
    }
    return told;
  } catch {
    return [];
  }
}

// A club's training session was planned, or a game between two clubs is
// on (the other captain accepted): the members of the club(s) hear once.
// Each send is claimed first in elite_plan_notices (087), keyed (plan,
// player): a retry, or the same plan announced again, sends nothing, and
// so does a ledger that cannot be written (087 not applied). Never to the
// player who planned or accepted it, never at night, and only to a phone
// whose player left notifications on.
export async function noticeClubPlan(input: { planId: string; byId: string }): Promise<number> {
  const admin = ready();
  if (!admin) return 0;
  const plan = await planById(admin, input.planId);
  if (!plan || plan.status !== "on" || Date.parse(plan.starts_at) <= Date.now()) return 0;
  const clubIds = [plan.club_id, ...(plan.opponent_id ? [plan.opponent_id] : [])];
  const clubs = new Map((await teamRowsOf(admin, clubIds)).map((c) => [c.id, c.name]));
  const { data } = await admin.from("elite_tracker_club_members").select("club_id, profile_id").in("club_id", clubIds);
  const members = (data as { club_id: string; profile_id: string }[] | null) ?? [];
  const receivers = clubPlanReceivers({
    clubIds,
    members,
    byId: input.byId,
    withDevice: await withDevices(admin, [...new Set(members.map((m) => m.profile_id))]),
  });
  const when = planDayAt(plan.starts_at);
  let sent = 0;
  for (const r of receivers) {
    if (!maySend(await claimPlan(admin, plan.id, r.profileId))) continue;
    const other = clubIds.find((id) => id !== r.clubId) ?? null;
    const notice = clubPlanNotice({
      planId: plan.id,
      club: clubs.get(r.clubId) ?? "Your club",
      clubId: r.clubId,
      what: planWhat(plan, other ? clubs.get(other) ?? null : null),
      when,
    });
    // a game is not in the iPhone app while games are out of it
    // (club-games.ts): its notice goes to browsers only, so a tap never
    // opens a club page with no game on it
    const res = await notifyProfile(r.profileId, notice, { webOnly: !planInApp(plan.kind) });
    if (res.pushed > 0) sent++;
  }
  return sent;
}

// CHAMPS OF THE WEEK (lib/elite/notices.ts clubChampsNotice): on Monday
// evening the players of every club that WON last week's matchup hear it,
// once. Who: the players counted in that matchup (the list stored with
// it) who are still in the club. Each send is claimed first in
// elite_champs_notices (090), keyed (week, club, player): a second run
// that hour, a retry or a later hour sends nothing, and so does a ledger
// that cannot be written (090 not applied). A draw and a loss send
// nothing to anyone. Never throws.
export async function noticeClubChamps(opts: { today: string; hour: number }): Promise<{ sent: number }> {
  try {
    if (!champsDue(opts)) return { sent: 0 };
    const admin = ready();
    if (!admin) return { sent: 0 };
    const week = lastMonday(matchupMonday(opts.today));
    type Raw = Omit<MatchupRow, "roster"> & { roster: string[] | null };
    const rows = (
      await everyRow<Raw>((from, to) =>
        admin
          .from("elite_club_matchups")
          .select("week_monday, club_id, opponent_id, roster, minutes, players, result, decided_at")
          .eq("week_monday", week)
          .order("club_id")
          .range(from, to)
      )
    ).map((r) => ({ ...r, roster: r.roster ?? [] }));
    // the one-on-one matchup's winners (083), and 1st place of each race
    // (114): one club a week is told once (claimChamps), whichever it was
    const byClub = new Map(champsOf(rows).map((w) => [w.clubId, w]));
    for (const w of await raceChampsForWeek(admin, week).catch(() => [])) if (!byClub.has(w.clubId)) byClub.set(w.clubId, w);
    const winners = [...byClub.values()];
    if (winners.length === 0) return { sent: 0 };
    const clubIds = [...new Set(winners.flatMap((w) => [w.clubId, w.otherId]))];
    const names = new Map((await teamRowsOf(admin, clubIds)).map((c) => [c.id, c]));
    let sent = 0;
    for (const w of winners) {
      const club = names.get(w.clubId);
      const other = names.get(w.otherId);
      // a club that ended since, or whose opponent is gone, is told nothing
      if (!club || club.archived_at || !other) continue;
      const { data } = await admin.from("elite_tracker_club_members").select("profile_id").eq("club_id", w.clubId);
      const still = new Set(((data as { profile_id: string }[] | null) ?? []).map((m) => m.profile_id));
      const counted = w.roster.filter((id) => still.has(id));
      const devices = await withDevices(admin, counted);
      for (const id of counted) {
        if (!devices.has(id)) continue;
        if (!maySend(await claimChamps(admin, week, w.clubId, id))) continue;
        const res = await notifyProfile(id, clubChampsNotice({ club: club.name, clubId: w.clubId, other: other.name, gap: w.gap, weekMonday: week }));
        if (res.pushed > 0) sent++;
      }
    }
    return { sent };
  } catch {
    return { sent: 0 };
  }
}

async function claimChamps(admin: Admin, weekMonday: string, clubId: string, profileId: string) {
  try {
    const { error } = await admin.from("elite_champs_notices").insert({ week_monday: weekMonday, club_id: clubId, profile_id: profileId });
    return claimOutcome(error);
  } catch {
    return "failed" as const;
  }
}

async function claimPlan(admin: Admin, planId: string, profileId: string) {
  try {
    const { error } = await admin.from("elite_plan_notices").insert({ plan_id: planId, profile_id: profileId });
    return claimOutcome(error);
  } catch {
    return "failed" as const;
  }
}
