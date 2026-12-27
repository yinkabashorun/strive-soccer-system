"use server";

import { kidModeReady } from "./kid-server";
import { noticeProps } from "./free-notices-server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { createServiceClient } from "./supabase/server";
import { getViewer } from "./session";
import { nyToday } from "./time";
import { APP_URL } from "./app-url";
import { textCoaches } from "./coach-alerts";
import { SETUP_REFUSED, profileSetupDue } from "./account-profile";
import {
  clubById,
  crewCountOf,
  getTracker,
  insertLog,
  joinClub,
  requestClubByCode,
  answerClubRequest as answerClubRequestFor,
  answerFriendRequest as answerFriendRequestFor,
  requestFriend,
  membersOf,
  newClub,
  postForViewer,
  commentTargetFor,
  POST_COLUMNS,
  clearAvatar,
  profileFor,
  trackerFor,
} from "./tracker-server";
import { DEMO_ASK, DEMO_CLUB_ASK, demoClubs, readDemoState, writeDemoState } from "./tracker-demo";
import { TYPED } from "./training-clock";
import { endClubPhoto } from "./club-photo-server";
import { cleanAppLink, cleanBuild } from "./app-version";
import {
  BIRTH_REQUIRED_MESSAGE,
  BLOCKED_LINK_MESSAGE,
  CLUB_CAP_MESSAGE,
  CLUB_NAME_MESSAGE,
  CLUB_REFUSED,
  PLAYING_FOR_MESSAGE,
  FREE_HOME,
  FREE_WEEK,
  GYM_REFUSED_MESSAGE,
  JOIN_AGE_COOKIE,
  POST_BUCKET,
  cleanBirth,
  cleanClubCode,
  cleanClubName,
  cleanPlayingFor,
  clubReportText,
  isCaptain,
  mayRemoveMember,
  mayStartClub,
  nextCaptain,
  cleanKind,
  cleanPlanDays,
  cleanReason,
  cleanReferralCode,
  cleanTarget,
  friendPair,
  mayGiveProps,
  type PostRow,
  mayLog,
  oldEnough,
  ownsPostPath,
  ownsStartPath,
  reportText,
  shortName,
  validateMinutes,
  validateQuiz,
  type Kind,
  type Season,
  DAY_CAP_MESSAGE,
  newReferralCode,
  FRIEND_REQUESTS_FULL_MESSAGE,
  CLUB_REQUESTS_FULL_MESSAGE,
  CAPTAIN_ONLY_MEMBER,
  CAPTAIN_SAME,
  mayBeCaptain,
} from "./tracker";

// The free app: writing it (migration 069). Every write goes through
// here or through the post route: the signed-in viewer is resolved first,
// the row touched is always their own (the profile id comes from the
// session, never from the browser), and only then is the service client
// used. The example account (no database) answers ok and keeps what it
// did in a cookie only.
//
// Nothing here sends anything to a player: no texts, no pushes, no notes.
// The texts in this file go to the coaches, once, when a post, a club
// name or a profile's line is first reported.

type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });
const OFFLINE = "We could not reach the server. Try again in a minute.";
const PICK_A_DAY = "Pick at least one day.";
const NOT_THERE = "That post is not there any more.";

type Admin = NonNullable<ReturnType<typeof createServiceClient>>;

function touch() {
  revalidatePath(FREE_HOME);
  revalidatePath(FREE_WEEK);
}

// The signed-in free account, or why not.
type Owner =
  | { kind: "no"; error: string }
  | { kind: "demo"; grade: string | null }
  | { kind: "ok"; admin: Admin; profileId: string; grade: string | null; target: number | null };

async function owner(): Promise<Owner> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "player") return { kind: "no", error: "Sign in first." };
  // The example account: nothing is saved, but the same rules apply.
  if (viewer.demo) return { kind: "demo", grade: (await trackerFor(viewer))?.grade ?? null };
  const admin = createServiceClient();
  if (!admin) return { kind: "demo", grade: null };
  const tracker = await getTracker(viewer.profile.id);
  if (!tracker) return { kind: "no", error: "Sign in first." };
  return { kind: "ok", admin, profileId: viewer.profile.id, grade: tracker.grade, target: tracker.target_minutes };
}

// ---- Joining ----------------------------------------------------------

// The first thing the join form asks: the month and year the player was
// born. Under 13, the answer is no, and a flag is left in this browser
// for the rest of the visit so the form cannot simply be filled in again
// with another date (the join route refuses while the flag is there).
// The date itself is not kept anywhere.
export async function checkJoinAge(
  month: number,
  year: number
): Promise<{ ok: true; allowed: boolean; kid?: boolean } | Fail> {
  const today = nyToday();
  // kid: KID MODE (116, lib/elite/kid-mode.ts) is on, so a player under 13
  // is handed to a parent to finish instead of being turned away. The flag
  // is left all the same: it keeps an answer under 13 from becoming 13 or
  // older on a second try.
  if (cookies().get(JOIN_AGE_COOKIE)) return { ok: true, allowed: false, kid: await kidModeReady() };
  const birth = cleanBirth({ month, year }, today);
  if (!birth) return fail(BIRTH_REQUIRED_MESSAGE);
  if (oldEnough(birth, today)) return { ok: true, allowed: true };
  cookies().set(JOIN_AGE_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    // no maxAge: it lasts as long as this visit does
  });
  return { ok: true, allowed: false, kid: await kidModeReady() };
}

// ---- The set-up -------------------------------------------------------

// Save the set-up: the four quiz answers, the weekly target the player
// chose, and the days they will train.
export async function saveQuiz(input: {
  grade: string;
  level: string;
  season: string;
  goal: string;
  target: number;
  days: number[];
}): Promise<{ ok: true } | Fail> {
  const answers = validateQuiz(input);
  const target = cleanTarget(input.target);
  if (!answers || target === null) return fail("Answer all four questions, then pick a target.");
  const days = cleanPlanDays(input.days);
  if (!days) return fail(PICK_A_DAY);
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  // The free app's set-up is not finished without the profile photo and
  // the @username (081, both required). The layout asks for them first;
  // this holds it on the server too.
  if (o.kind === "ok") {
    const viewer = await getViewer();
    if (viewer && profileSetupDue(viewer.setup)) return fail(SETUP_REFUSED);
  }
  if (o.kind === "demo") {
    writeDemoState({ quiz: { ...answers, target }, days });
    return { ok: true };
  }
  const { error } = await o.admin
    .from("elite_trackers")
    .update({
      grade: answers.grade,
      level: answers.level,
      season: answers.season,
      goal: answers.goal,
      target_minutes: target,
      plan_days: days,
      quiz: answers,
      quiz_done_at: new Date().toISOString(),
    })
    .eq("profile_id", o.profileId);
  if (error) return fail(OFFLINE);
  touch();
  return { ok: true };
}

// Change the days of the week the player plans to train.
export async function setPlanDays(input: number[]): Promise<{ ok: true } | Fail> {
  const days = cleanPlanDays(input);
  if (!days) return fail(PICK_A_DAY);
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (o.kind === "demo") {
    writeDemoState({ days });
    return { ok: true };
  }
  const { error } = await o.admin
    .from("elite_trackers")
    .update({ plan_days: days })
    .eq("profile_id", o.profileId);
  if (error) return fail(OFFLINE);
  touch();
  return { ok: true };
}

// ---- Logging ----------------------------------------------------------

// "Log it without a photo": minutes for today (New York date), as
// training or as gym work, kept to the player's own week. A post with a
// photo goes through the post route instead. Gym is for a player in high
// school or older only (mayLog, read from the grade on their own saved
// row); anyone else asking to log gym is refused before anything is
// written.
export async function logTraining(
  minutesInput: number,
  kindInput: string = "training"
): Promise<{ ok: true; id: string; trained_on: string; minutes: number; kind: Kind } | Fail> {
  const minutes = validateMinutes(minutesInput);
  const kind = cleanKind(kindInput);
  if (minutes === null || kind === null) return fail("That is not something we can log.");
  const trained_on = nyToday();
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (!mayLog(kind, o.grade)) return fail(GYM_REFUSED_MESSAGE);
  if (o.kind === "demo") {
    const id = `demo-today-${Date.now()}`;
    const kept = (readDemoState().today ?? []).filter((e) => e.day === trained_on).slice(-5);
    writeDemoState({
      today: [...kept, { id, day: trained_on, minutes, kind, caption: null, photo: false, at: new Date().toISOString() }],
    });
    return { ok: true, id, trained_on, minutes, kind };
  }
  const saved = await insertLog(o.admin, { profileId: o.profileId, day: trained_on, minutes, kind, weekTarget: o.target });
  if (!saved.ok) return fail(saved.dayCap ? DAY_CAP_MESSAGE : OFFLINE);
  touch();
  return { ok: true, id: saved.id, trained_on, minutes, kind };
}

// The delete on an entry or on your own post: only ever the player's own
// row. A post's photo is deleted with it.
export async function deleteLog(id: string): Promise<{ ok: true } | Fail> {
  if (typeof id !== "string" || !id) return fail("Nothing to delete.");
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (o.kind === "demo") {
    writeDemoState({ today: (readDemoState().today ?? []).filter((e) => e.id !== id) });
    return { ok: true };
  }
  const { data: row } = await o.admin
    .from("elite_training_logs")
    .select("photo_path, start_photo_path")
    .eq("id", id)
    .eq("profile_id", o.profileId)
    .maybeSingle();
  const { error } = await o.admin
    .from("elite_training_logs")
    .delete()
    .eq("id", id)
    .eq("profile_id", o.profileId);
  if (error) return fail(OFFLINE);
  // a timed session has two photos: the finish (the post's own) and the start
  const files = entryFiles(row as EntryFiles | null, o.profileId);
  if (files.length) await o.admin.storage.from(POST_BUCKET).remove(files).catch(() => undefined);
  touch();
  return { ok: true };
}

type EntryFiles = { photo_path: string | null; start_photo_path: string | null };

// The stored photos of one entry that really are that account's own.
function entryFiles(row: EntryFiles | null, profileId: string): string[] {
  const out: string[] = [];
  if (row?.photo_path && ownsPostPath(row.photo_path, profileId)) out.push(row.photo_path);
  if (row?.start_photo_path && ownsStartPath(row.start_photo_path, profileId)) out.push(row.start_photo_path);
  return out;
}

// ---- Friends ----------------------------------------------------------

// "Send request" on the sheet a signed-in player sees after opening a
// teammate's link. The teammate is found from the link's code; the one
// asking is always the signed-in player. Nobody is a friend until the
// link's owner accepts (072).
export async function confirmFriend(codeInput: string): Promise<{ ok: true; result: "sent" | "friends" } | Fail> {
  const code = cleanReferralCode(codeInput);
  if (!code) return fail("That link is not one of ours.");
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (o.kind === "demo") {
    if (code === DEMO_ASK.code) writeDemoState({ added: true });
    return { ok: true, result: "friends" };
  }
  const { data: other } = await o.admin
    .from("elite_trackers")
    .select("profile_id")
    .eq("referral_code", code)
    .maybeSingle();
  const otherId = other?.profile_id as string | undefined;
  if (!otherId || otherId === o.profileId) return fail("That link is not one of ours.");
  const res = await requestFriend(o.profileId, otherId);
  if (res === "blocked") return fail(BLOCKED_LINK_MESSAGE);
  if (res === "too_many") return fail(FRIEND_REQUESTS_FULL_MESSAGE);
  if (res === "error") return fail(OFFLINE);
  touch();
  return { ok: true, result: res === "friends" || res === "already" ? "friends" : "sent" };
}

// Accept or Decline on a request waiting on the signed-in player. Only a
// request addressed to them can be answered.
export async function answerFriendRequest(requesterId: string, accept: boolean): Promise<{ ok: true } | Fail> {
  if (typeof requesterId !== "string" || !requesterId) return fail("That request is gone.");
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (o.kind === "demo") return { ok: true };
  const res = await answerFriendRequestFor(o.profileId, requesterId, accept === true);
  if (res === "none") return fail("That request is gone.");
  if (res === "blocked") return fail(BLOCKED_LINK_MESSAGE);
  if (res === "error") return fail(OFFLINE);
  touch();
  return { ok: true };
}

// Take a friend off: the pair is removed, for both of them. Only a pair
// the signed-in player is one side of can be named.
export async function removeFriend(friendId: string): Promise<{ ok: true } | Fail> {
  if (typeof friendId !== "string" || !friendId) return fail("Nothing to remove.");
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (o.kind === "demo") {
    if (friendId === DEMO_ASK.id) {
      writeDemoState({ added: false });
    } else {
      writeDemoState({ removed: [...new Set([...(readDemoState().removed ?? []), friendId])] });
    }
    return { ok: true };
  }
  const pair = friendPair(o.profileId, friendId);
  if (!pair) return fail("Nothing to remove.");
  const { error } = await o.admin
    .from("elite_tracker_friends")
    .delete()
    .eq("a", pair.a)
    .eq("b", pair.b);
  if (error) return fail(OFFLINE);
  // their old copy of your link will not add them back (071)
  await o.admin
    .from("elite_tracker_unfriends")
    .upsert({ remover: o.profileId, removed: friendId }, { onConflict: "remover,removed", ignoreDuplicates: true });
  touch();
  return { ok: true };
}

// Block a player: a friendship ends for both, each stops seeing anything of
// the other, and no link or request joins them while the block stands. Any
// player can be blocked. They are not told.
export async function blockPlayer(friendId: string): Promise<{ ok: true } | Fail> {
  if (typeof friendId !== "string" || !friendId) return fail("Nobody to block.");
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (o.kind === "demo") {
    writeDemoState({ blocked: [...new Set([...(readDemoState().blocked ?? []), friendId])] });
    return { ok: true };
  }
  const pair = friendPair(o.profileId, friendId);
  if (!pair) return fail("Nobody to block.");
  // Any player can be blocked: since Dec 7 a stranger reaches you through
  // search, public profiles, comments and suggestions, so the block cannot
  // wait for a friendship or a shared club. Only a real account, never you.
  const { data: there } = await o.admin.from("elite_trackers").select("profile_id").eq("profile_id", friendId).maybeSingle();
  if (!there) return fail("Nobody to block.");
  const { error } = await o.admin
    .from("elite_tracker_blocks")
    .upsert({ blocker: o.profileId, blocked: friendId }, { onConflict: "blocker,blocked", ignoreDuplicates: true });
  if (error) return fail(OFFLINE);
  await o.admin.from("elite_tracker_friends").delete().eq("a", pair.a).eq("b", pair.b);
  // a request waiting either way goes too
  await o.admin.from("elite_tracker_friend_requests").delete().eq("requester", o.profileId).eq("recipient", friendId);
  await o.admin.from("elite_tracker_friend_requests").delete().eq("requester", friendId).eq("recipient", o.profileId);
  touch();
  return { ok: true };
}

// Take a block back, from Account. It does not bring the friendship
// back: that takes the link again.
export async function unblockPlayer(blockedId: string): Promise<{ ok: true } | Fail> {
  if (typeof blockedId !== "string" || !blockedId) return fail("Nobody to unblock.");
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (o.kind === "demo") {
    writeDemoState({ blocked: (readDemoState().blocked ?? []).filter((id) => id !== blockedId) });
    return { ok: true };
  }
  const { error } = await o.admin
    .from("elite_tracker_blocks")
    .delete()
    .eq("blocker", o.profileId)
    .eq("blocked", blockedId);
  if (error) return fail(OFFLINE);
  revalidatePath("/account");
  return { ok: true };
}

// ---- A friend's post --------------------------------------------------

// Props: one tap gives them, another takes them back. Only on a friend's
// post this player can see right now (mayGiveProps): never their own,
// never a locked one.
// `want` (the iPhone app, Nov 29 2026): the state the player's last tap
// asked for. With it the call is a SET, not a flip, so two quick taps, a
// retry or two requests crossing in the air always end on what the player
// saw last. Without it (the website), one tap gives and another takes back.
export async function toggleProps(logId: string, want?: boolean): Promise<{ ok: true; propped: boolean } | Fail> {
  if (typeof logId !== "string" || !logId) return fail(NOT_THERE);
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (o.kind === "demo") {
    const given = new Set(readDemoState().props ?? []);
    const propped = typeof want === "boolean" ? want : !given.has(logId);
    if (propped) given.add(logId);
    else given.delete(logId);
    writeDemoState({ props: [...given] });
    return { ok: true, propped };
  }
  const today = nyToday();
  const found = await postForViewer(o.admin, o.profileId, logId, today);
  if (!found || !mayGiveProps(found.post, found.viewer, today)) return fail(NOT_THERE);
  const { data: had } = await o.admin
    .from("elite_log_props")
    .select("log_id")
    .eq("log_id", logId)
    .eq("profile_id", o.profileId)
    .maybeSingle();
  const give = typeof want === "boolean" ? want : !had;
  // already as asked: nothing to write, and nobody hears about it twice
  if (give === Boolean(had)) return { ok: true, propped: give };
  // a give that crosses another for the same post is one give, never an error
  const { error } = give
    ? await o.admin.from("elite_log_props").upsert({ log_id: logId, profile_id: o.profileId }, { onConflict: "log_id,profile_id", ignoreDuplicates: true })
    : await o.admin.from("elite_log_props").delete().eq("log_id", logId).eq("profile_id", o.profileId);
  if (error) return fail(OFFLINE);
  // The post's owner hears about new props (078): once per post, three a
  // day at most, never at night. Best effort.
  if (give) {
    await noticeProps({
      giverId: o.profileId,
      ownerId: found.post.profile_id,
      postId: logId,
      postDay: found.post.trained_on,
      today,
    }).catch(() => false);
  }
  return { ok: true, propped: give };
}

// Report a friend's post. It leaves the reporter's feed at once and waits
// for a coach at /coach/free. The coaches get one text for a post, the
// first time it is reported; the player who posted it is not told.
export async function reportPost(logId: string, reasonInput: string): Promise<{ ok: true } | Fail> {
  const reason = cleanReason(reasonInput);
  if (typeof logId !== "string" || !logId || !reason) return fail("Pick what is wrong with it.");
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (o.kind === "demo") {
    writeDemoState({ reported: [...new Set([...(readDemoState().reported ?? []), logId])] });
    return { ok: true };
  }
  const today = nyToday();
  // Any post this player may see can be reported: a friend's or clubmate's
  // on the feed, and since Dec 10 a stranger's on an open profile (the same
  // rule comments use, commentTargetFor: never across a block).
  const { data: row } = await o.admin.from("elite_training_logs").select(POST_COLUMNS).eq("id", logId).maybeSingle();
  const found = await commentTargetFor(o.admin, o.profileId, (row as PostRow | null) ?? null, today);
  if (!found || found.post.profile_id === o.profileId) return fail(NOT_THERE);
  const { count } = await o.admin
    .from("elite_post_reports")
    .select("id", { count: "exact", head: true })
    .eq("log_id", logId);
  const { error } = await o.admin
    .from("elite_post_reports")
    .upsert({ log_id: logId, reporter_id: o.profileId, reason }, { onConflict: "log_id,reporter_id", ignoreDuplicates: true });
  if (error) return fail(OFFLINE);
  if (!count) {
    const { data: poster } = await o.admin
      .from("elite_profiles")
      .select("full_name")
      .eq("id", found.post.profile_id)
      .maybeSingle();
    const name = shortName((poster?.full_name as string) ?? "");
    await textCoaches(reportText(name, `${APP_URL}/coach/free`)).catch(() => 0);
  }
  touch();
  return { ok: true };
}

// ---- Clubs -------------------------------------------------------------

// id: the new club, so a caller can go on to set its county.
type ClubOk = { ok: true; code: string; id: string };
const NOT_A_CLUB = "That crew is not there any more.";

// "Ask to join" on "Ask to join <club>?", from a club's link opened while
// signed in: a request the captain (or the coaches) answers (073).
export async function confirmClub(codeInput: string): Promise<{ ok: true } | Fail> {
  const code = cleanClubCode(codeInput);
  if (!code) return fail("That link is not one of ours.");
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (o.kind === "demo") {
    const mine = demoClubs();
    if (code === DEMO_CLUB_ASK.code && !mine.some((c) => c.id === DEMO_CLUB_ASK.id)) {
      if (!mayStartClub(mine.length)) return fail(CLUB_CAP_MESSAGE);
      writeDemoState({ clubs: [...mine, DEMO_CLUB_ASK] });
    }
    return { ok: true };
  }
  const res = await requestClubByCode(o.profileId, code);
  if (res === "none") return fail("That link is not one of ours.");
  if (res === "error") return fail(OFFLINE);
  if (res === "requests_full") return fail(CLUB_REQUESTS_FULL_MESSAGE);
  if (res !== "requested" && res !== "already" && res !== "ok") return fail(CLUB_REFUSED[res]);
  touch();
  return { ok: true };
}

// A captain lets a player into their club, or not (073). Only the club's
// captain can answer here; the coaches answer at /coach/free.
export async function answerClubRequest(clubId: string, requesterId: string, accept: boolean): Promise<{ ok: true } | Fail> {
  if (typeof clubId !== "string" || !clubId || typeof requesterId !== "string" || !requesterId) {
    return fail("That request is gone.");
  }
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (o.kind === "demo") return { ok: true };
  const res = await answerClubRequestFor({
    approverId: o.profileId,
    approverIsCoach: false,
    clubId,
    requesterId,
    accept: accept === true,
  });
  if (res === "not_yours") return fail("Only the crew's captain can do that.");
  if (res === "none") return fail("That request is gone.");
  if (res === "error") return fail(OFFLINE);
  if (res !== "ok" && res !== "already") return fail(CLUB_REFUSED[res]);
  touch();
  return { ok: true };
}

// "Start a club": any free player, up to their cap. They are its captain
// and its first member, and get its link to send.
export async function startClub(nameInput: string): Promise<ClubOk | Fail> {
  const name = cleanClubName(nameInput);
  if (!name) return fail(CLUB_NAME_MESSAGE);
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (o.kind === "demo") {
    const mine = demoClubs();
    if (!mayStartClub(mine.length)) return fail(CLUB_CAP_MESSAGE);
    const code = "NEWCLUBX";
    const id = `demo-club-new-${Date.now()}`;
    writeDemoState({ clubs: [...mine, { id, name, code, captain: true, kind: "player" }] });
    return { ok: true, code, id };
  }
  if (!mayStartClub(await crewCountOf(o.admin, o.profileId))) return fail(CLUB_CAP_MESSAGE);
  const club = await newClub({ name, kind: "player", captainId: o.profileId, createdBy: o.profileId });
  if (!club) return fail(OFFLINE);
  const joined = await joinClub(o.profileId, club);
  if (joined !== "ok") {
    await o.admin.from("elite_tracker_clubs").delete().eq("id", club.id);
    return fail(joined === "too_many" ? CLUB_CAP_MESSAGE : OFFLINE);
  }
  touch();
  return { ok: true, code: club.join_code, id: club.id };
}

// Leave a club. Friendships made through it stay as they are: a block is
// the way to cut one. A captain who leaves hands the club to the member
// who has been on it longest; with nobody left, the club ends.
export async function leaveClub(clubId: string): Promise<{ ok: true } | Fail> {
  if (typeof clubId !== "string" || !clubId) return fail(NOT_A_CLUB);
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (o.kind === "demo") {
    writeDemoState({ clubs: demoClubs().filter((c) => c.id !== clubId) });
    return { ok: true };
  }
  const club = await clubById(o.admin, clubId);
  if (!club) return fail(NOT_A_CLUB);
  const members = await membersOf(o.admin, clubId);
  if (!members.some((m) => m.profile_id === o.profileId)) return fail(NOT_A_CLUB);
  const { error } = await o.admin
    .from("elite_tracker_club_members")
    .delete()
    .eq("club_id", clubId)
    .eq("profile_id", o.profileId);
  if (error) return fail(OFFLINE);
  if (club.captain_id === o.profileId) {
    const next = nextCaptain(members, o.profileId);
    await o.admin
      .from("elite_tracker_clubs")
      .update(next ? { captain_id: next } : { captain_id: null, archived_at: new Date().toISOString() })
      .eq("id", clubId);
    // nobody left: the club has ended, and its photo goes with it (094)
    if (!next) await endClubPhoto(o.admin, clubId);
  }
  touch();
  return { ok: true };
}

// The captain's three: rename, take a member off, end the club.
async function captainOf(clubId: string): Promise<{ o: Extract<Owner, { kind: "ok" }>; club: NonNullable<Awaited<ReturnType<typeof clubById>>> } | Fail | "demo"> {
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (o.kind === "demo") return "demo";
  const club = typeof clubId === "string" && clubId ? await clubById(o.admin, clubId) : null;
  if (!club) return fail(NOT_A_CLUB);
  if (!isCaptain(club, o.profileId)) return fail("Only the crew's captain can do that.");
  return { o, club };
}

export async function renameMyClub(clubId: string, nameInput: string): Promise<{ ok: true } | Fail> {
  const name = cleanClubName(nameInput);
  if (!name) return fail(CLUB_NAME_MESSAGE);
  const c = await captainOf(clubId);
  if (c === "demo") {
    writeDemoState({ clubs: demoClubs().map((x) => (x.id === clubId && x.captain ? { ...x, name } : x)) });
    return { ok: true };
  }
  if ("ok" in c) return c;
  const { error } = await c.o.admin.from("elite_tracker_clubs").update({ name }).eq("id", clubId);
  if (error) return fail(OFFLINE);
  touch();
  return { ok: true };
}

// Take a member off the club. Their friendships stay, as when they leave.
export async function removeClubMember(clubId: string, memberId: string): Promise<{ ok: true } | Fail> {
  const c = await captainOf(clubId);
  if (c === "demo") return { ok: true };
  if ("ok" in c) return c;
  if (typeof memberId !== "string" || !mayRemoveMember(c.club, c.o.profileId, memberId)) {
    return fail("Only the crew's captain can do that.");
  }
  const { error } = await c.o.admin
    .from("elite_tracker_club_members")
    .delete()
    .eq("club_id", clubId)
    .eq("profile_id", memberId);
  if (error) return fail(OFFLINE);
  // the club's link will not let them back in (071)
  await c.o.admin
    .from("elite_tracker_club_bans")
    .upsert({ club_id: clubId, profile_id: memberId }, { onConflict: "club_id,profile_id", ignoreDuplicates: true });
  touch();
  return { ok: true };
}

// The captain makes another member the captain. They stay in the club as
// a player. Only a member can be given it, and only by the captain: the
// write itself is held to "still captained by me", so two taps or a
// hand-over that raced a leave change nothing twice.
export async function makeCaptain(clubId: string, memberId: string): Promise<{ ok: true } | Fail> {
  const c = await captainOf(clubId);
  if (c === "demo") return { ok: true };
  if ("ok" in c) return c;
  if (memberId === c.o.profileId) return fail(CAPTAIN_SAME);
  const members = (await membersOf(c.o.admin, clubId)).map((m) => m.profile_id);
  if (!mayBeCaptain(c.club, members, memberId)) return fail(CAPTAIN_ONLY_MEMBER);
  const { error } = await c.o.admin
    .from("elite_tracker_clubs")
    .update({ captain_id: memberId })
    .eq("id", clubId)
    .eq("captain_id", c.o.profileId);
  if (error) return fail(OFFLINE);
  touch();
  return { ok: true };
}

// A new link for the club: the old one stops working for everyone who has
// it (a link that got passed around). Members stay on.
export async function newClubLink(clubId: string): Promise<{ ok: true; code: string } | Fail> {
  const c = await captainOf(clubId);
  if (c === "demo") return { ok: true, code: newReferralCode() };
  if ("ok" in c) return c;
  for (let i = 0; i < 3; i++) {
    const code = newReferralCode();
    const { error } = await c.o.admin.from("elite_tracker_clubs").update({ join_code: code }).eq("id", clubId);
    if (!error) {
      touch();
      return { ok: true, code };
    }
  }
  return fail(OFFLINE);
}

// End the club: no new joins; the roster stays.
export async function endMyClub(clubId: string): Promise<{ ok: true } | Fail> {
  const c = await captainOf(clubId);
  if (c === "demo") {
    writeDemoState({ clubs: demoClubs().filter((x) => !(x.id === clubId && x.captain)) });
    return { ok: true };
  }
  if ("ok" in c) return c;
  const { error } = await c.o.admin
    .from("elite_tracker_clubs")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", clubId);
  if (error) return fail(OFFLINE);
  // an ended club keeps its roster and loses its photo (094)
  await endClubPhoto(c.o.admin, clubId);
  touch();
  return { ok: true };
}

// Report a club's name, from its roster, by a member who is not its
// captain. It waits in the coach queue; the coaches get one text a club.
export async function reportClub(clubId: string): Promise<{ ok: true } | Fail> {
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (o.kind === "demo") return { ok: true };
  const club = typeof clubId === "string" && clubId ? await clubById(o.admin, clubId) : null;
  if (!club) return fail(NOT_A_CLUB);
  const members = await membersOf(o.admin, clubId);
  if (!members.some((m) => m.profile_id === o.profileId) || club.captain_id === o.profileId) return fail(NOT_A_CLUB);
  const { count } = await o.admin
    .from("elite_club_reports")
    .select("id", { count: "exact", head: true })
    .eq("club_id", clubId);
  const { error } = await o.admin
    .from("elite_club_reports")
    .upsert({ club_id: clubId, reporter_id: o.profileId }, { onConflict: "club_id,reporter_id", ignoreDuplicates: true });
  if (error) return fail(OFFLINE);
  if (!count) await textCoaches(clubReportText(club.name, `${APP_URL}/coach/free`)).catch(() => 0);
  return { ok: true };
}

// ---- The line on your profile -----------------------------------------

// "Playing for": one plain line on your profile, or nothing.
export async function setPlayingFor(lineInput: string): Promise<{ ok: true } | Fail> {
  const blank = typeof lineInput === "string" && lineInput.trim() === "";
  const line = blank ? null : cleanPlayingFor(lineInput);
  if (!blank && !line) return fail(PLAYING_FOR_MESSAGE);
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (o.kind === "demo") return { ok: true };
  const { error } = await o.admin.from("elite_trackers").update({ playing_for: line }).eq("profile_id", o.profileId);
  if (error) return fail(OFFLINE);
  revalidatePath("/account");
  return { ok: true };
}

// Report a friend's line from their profile. It waits in the coach queue;
// the coaches get one text for a line, the first time.
// The same for a friend's profile photo (what = "photo").
export async function reportLine(targetId: string, whatInput: "line" | "photo" = "line"): Promise<{ ok: true } | Fail> {
  if (typeof targetId !== "string" || !targetId) return fail("That profile is not there any more.");
  const what = whatInput === "photo" ? "photo" : "line";
  const o = await owner();
  if (o.kind === "no") return fail(o.error);
  if (o.kind === "demo") return { ok: true };
  const viewer = await getViewer();
  const profile = viewer ? await profileFor(viewer, targetId, nyToday()) : null;
  if (!profile || profile.you) return fail("That profile is not there any more.");
  if (what === "line" ? !profile.playingFor : !profile.photo) return fail("That profile is not there any more.");
  const { count } = await o.admin
    .from("elite_line_reports")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", targetId)
    .eq("what", what);
  const { error } = await o.admin
    .from("elite_line_reports")
    .upsert(
      { profile_id: targetId, reporter_id: o.profileId, what },
      { onConflict: "profile_id,reporter_id,what", ignoreDuplicates: true }
    );
  if (error) return fail(OFFLINE);
  if (!count) {
    await textCoaches(
      what === "line"
        ? `A profile line in the free app was reported: "${profile.playingFor}". Look at it here: ${APP_URL}/coach/free`
        : `A profile photo in the free app was reported (${profile.name}). Look at it here: ${APP_URL}/coach/free`
    ).catch(() => 0);
  }
  return { ok: true };
}

// There is no "take my photo off" (Nov 23 2026): the profile photo is
// required (081), so a player changes it (ProfilePhotoPicker) and never
// leaves the profile without one. A coach can still take a reported photo
// off (removeProfilePhoto below), which asks the player for a new one.

// ---- Coach side (/coach/free) -----------------------------------------

type Coach =
  | { kind: "no" }
  | { kind: "demo" }
  | { kind: "ok"; admin: Admin; profileId: string };

async function coach(): Promise<Coach> {
  const viewer = await getViewer();
  if (!viewer || viewer.role === "player") return { kind: "no" };
  if (viewer.demo) return { kind: "demo" };
  const admin = createServiceClient();
  if (!admin) return { kind: "demo" };
  return { kind: "ok", admin, profileId: viewer.profile.id };
}

// Open or close free sign-up for everyone.
export async function setFreeSignupOpen(open: boolean): Promise<{ ok: true } | Fail> {
  const c = await coach();
  if (c.kind === "no") return fail("Only a coach can change this.");
  if (c.kind === "demo") return { ok: true };
  const { error } = await c.admin
    .from("elite_settings")
    .upsert(
      { key: "free_signup_open", value: open === true, updated_at: new Date().toISOString() },
      { onConflict: "key" }
    );
  if (error) return fail(OFFLINE);
  revalidatePath("/coach/free");
  revalidatePath("/join");
  return { ok: true };
}

// The iPhone app's two settings (lib/elite/app-version.ts): the one link
// to the app, and the oldest build that still works. A link that is not
// Apple's own (TestFlight or the App Store) is refused, and so is a build
// number that is not a whole number; an empty link clears it.
export async function saveAppVersion(input: { link: string; minBuild: string | number }): Promise<{ ok: true } | Fail> {
  const c = await coach();
  if (c.kind === "no") return fail("Only a coach can change this.");
  const typed = typeof input.link === "string" ? input.link.trim() : "";
  const link = typed ? cleanAppLink(typed) : null;
  if (typed && !link) return fail("That is not a TestFlight or App Store link. Paste the link that starts with https://testflight.apple.com or https://apps.apple.com.");
  const minBuild = cleanBuild(input.minBuild === "" ? 0 : input.minBuild);
  if (minBuild === null) return fail("The build number is a whole number, like 10. Use 0 to let every build work.");
  if (c.kind === "demo") return { ok: true };
  const now = new Date().toISOString();
  const { error } = await c.admin.from("elite_settings").upsert(
    [
      // the value column is never null: an empty string is "no link"
      { key: "app_link", value: link ?? "", updated_at: now },
      { key: "app_min_build", value: minBuild, updated_at: now },
    ],
    { onConflict: "key" }
  );
  if (error) return fail(OFFLINE);
  revalidatePath("/coach/free");
  revalidatePath("/join");
  return { ok: true };
}

// Change the recommended weekly target for a season. `max` makes it a
// range ("6 to 12 hours"); null makes it a single number.
export async function saveTargetRow(input: {
  season: Season;
  minutes: number;
  max: number | null;
}): Promise<{ ok: true } | Fail> {
  if (input.season !== "in_season" && input.season !== "off_season") return fail("Pick a season.");
  const minutes = cleanTarget(input.minutes);
  const max = input.max === null ? null : cleanTarget(input.max);
  if (minutes === null) return fail("Enter the hours in half-hour steps, from 0.5 to 40.");
  if (input.max !== null && (max === null || max <= minutes)) {
    return fail("The top of the range has to be more than the bottom, in half-hour steps.");
  }
  const c = await coach();
  if (c.kind === "no") return fail("Only a coach can change this.");
  if (c.kind === "demo") return { ok: true };
  const { error } = await c.admin
    .from("elite_target_table")
    .upsert(
      { season: input.season, minutes, minutes_max: max, updated_at: new Date().toISOString() },
      { onConflict: "season" }
    );
  if (error) return fail(OFFLINE);
  revalidatePath("/coach/free");
  return { ok: true };
}

// Close every open report on a post with what was done about it.
async function closeReports(c: { admin: Admin; profileId: string }, logId: string, action: "removed" | "none") {
  return c.admin
    .from("elite_post_reports")
    .update({ resolved_at: new Date().toISOString(), resolved_by: c.profileId, action })
    .eq("log_id", logId)
    .is("resolved_at", null);
}

// "Remove the post": the post is marked taken down (when, and by which
// coach), its photos are deleted from storage, and its reports are closed.
// The minutes stay in the player's own week and stop counting anywhere
// else: a post a coach took down is no longer proof of anything, so its
// time comes off the boards (training-clock.ts). After this the post is
// shown to nobody.
export async function removePost(logId: string): Promise<{ ok: true } | Fail> {
  if (typeof logId !== "string" || !logId) return fail(NOT_THERE);
  const c = await coach();
  if (c.kind === "no") return fail("Only a coach can remove a post.");
  if (c.kind === "demo") return { ok: true };
  const { data: row } = await c.admin
    .from("elite_training_logs")
    .select("id, profile_id, photo_path, start_photo_path")
    .eq("id", logId)
    .maybeSingle();
  if (!row) return fail(NOT_THERE);
  const { error } = await c.admin
    .from("elite_training_logs")
    .update({ removed_at: new Date().toISOString(), removed_by: c.profileId, proof: TYPED })
    .eq("id", logId);
  if (error) return fail(OFFLINE);
  const files = entryFiles(row as unknown as EntryFiles, row.profile_id as string);
  if (files.length) await c.admin.storage.from(POST_BUCKET).remove(files).catch(() => undefined);
  await closeReports(c, logId, "removed");
  revalidatePath("/coach/free");
  touch();
  return { ok: true };
}

// "No action": the reports are closed and the post stays up. It stays
// hidden from the players who reported it.
export async function dismissReports(logId: string): Promise<{ ok: true } | Fail> {
  if (typeof logId !== "string" || !logId) return fail(NOT_THERE);
  const c = await coach();
  if (c.kind === "no") return fail("Only a coach can do this.");
  if (c.kind === "demo") return { ok: true };
  const { error } = await closeReports(c, logId, "none");
  if (error) return fail(OFFLINE);
  revalidatePath("/coach/free");
  return { ok: true };
}

// ---- Coach side: clubs --------------------------------------------------

// A coach-made club (the Dec 19 5v5 ones): no captain, the coaches look
// after it here.
export async function createClub(nameInput: string): Promise<ClubOk | Fail> {
  const name = cleanClubName(nameInput);
  if (!name) return fail(CLUB_NAME_MESSAGE);
  const c = await coach();
  if (c.kind === "no") return fail("Only a coach can do this.");
  if (c.kind === "demo") return { ok: true, code: "NEWCLUBX", id: "demo-club-new" };
  const club = await newClub({ name, kind: "coach", captainId: null, createdBy: c.profileId });
  if (!club) return fail(OFFLINE);
  revalidatePath("/coach/free");
  return { ok: true, code: club.join_code, id: club.id };
}

async function closeClubReports(c: { admin: Admin; profileId: string }, clubId: string, action: "renamed" | "archived" | "none") {
  return c.admin
    .from("elite_club_reports")
    .update({ resolved_at: new Date().toISOString(), resolved_by: c.profileId, action })
    .eq("club_id", clubId)
    .is("resolved_at", null);
}

// A coach renames any club (a reported name, or a 5v5 club).
export async function renameClub(clubId: string, nameInput: string): Promise<{ ok: true } | Fail> {
  const name = cleanClubName(nameInput);
  if (!name) return fail(CLUB_NAME_MESSAGE);
  const c = await coach();
  if (c.kind === "no") return fail("Only a coach can do this.");
  if (c.kind === "demo") return { ok: true };
  const { error } = await c.admin.from("elite_tracker_clubs").update({ name }).eq("id", clubId);
  if (error) return fail(OFFLINE);
  await closeClubReports(c, clubId, "renamed");
  revalidatePath("/coach/free");
  return { ok: true };
}

// A coach gives any club a captain: one of its own members. A club the
// coaches made (a 5v5 team) has none until this, and every request to
// join it waits on a coach; with a captain, the captain lets players in.
export async function setClubCaptain(clubId: string, memberId: string): Promise<{ ok: true } | Fail> {
  const c = await coach();
  if (c.kind === "no") return fail("Only a coach can do this.");
  if (c.kind === "demo") return { ok: true };
  const club = typeof clubId === "string" && clubId ? await clubById(c.admin, clubId) : null;
  if (!club) return fail(NOT_A_CLUB);
  if (club.captain_id === memberId) return fail(CAPTAIN_SAME);
  const members = (await membersOf(c.admin, clubId)).map((m) => m.profile_id);
  if (!mayBeCaptain(club, members, memberId)) return fail(CAPTAIN_ONLY_MEMBER);
  const { error } = await c.admin.from("elite_tracker_clubs").update({ captain_id: memberId }).eq("id", clubId);
  if (error) return fail(OFFLINE);
  revalidatePath("/coach/free");
  return { ok: true };
}

// A coach archives any club: no new joins, the roster stays.
export async function archiveClub(clubId: string): Promise<{ ok: true } | Fail> {
  const c = await coach();
  if (c.kind === "no") return fail("Only a coach can do this.");
  if (c.kind === "demo") return { ok: true };
  const { error } = await c.admin
    .from("elite_tracker_clubs")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", clubId);
  if (error) return fail(OFFLINE);
  // an ended club keeps its roster and loses its photo (094)
  await endClubPhoto(c.admin, clubId);
  await closeClubReports(c, clubId, "archived");
  revalidatePath("/coach/free");
  return { ok: true };
}

export async function dismissClubReports(clubId: string): Promise<{ ok: true } | Fail> {
  const c = await coach();
  if (c.kind === "no") return fail("Only a coach can do this.");
  if (c.kind === "demo") return { ok: true };
  const { error } = await closeClubReports(c, clubId, "none");
  if (error) return fail(OFFLINE);
  revalidatePath("/coach/free");
  return { ok: true };
}

// The coaches let players into a club (073): any club, and the only way
// into a club a coach made (it has no captain). Several at once with
// "Let everyone in".
export async function answerClubRequestsAsCoach(
  clubId: string,
  requesterIds: string[],
  accept: boolean
): Promise<{ ok: true; done: number } | Fail> {
  if (typeof clubId !== "string" || !clubId || !Array.isArray(requesterIds)) return fail("That request is gone.");
  const c = await coach();
  if (c.kind === "no") return fail("Only a coach can do this.");
  if (c.kind === "demo") return { ok: true, done: 0 };
  let done = 0;
  let refused: string | null = null;
  for (const id of requesterIds.filter((x): x is string => typeof x === "string" && x.length > 0).slice(0, 50)) {
    const res = await answerClubRequestFor({ approverId: c.profileId, approverIsCoach: true, clubId, requesterId: id, accept: accept === true });
    if (res === "ok" || res === "already") done++;
    else if (res !== "none" && res !== "not_yours" && res !== "error") refused = CLUB_REFUSED[res];
  }
  revalidatePath("/coach/free");
  if (done === 0 && refused) return fail(refused);
  return { ok: true, done };
}

// ---- Coach side: the star and the line ---------------------------------

// Give or take back the star, with the coaches' private note. A coach
// only; a player can never set it.
export async function setStar(profileId: string, on: boolean, noteInput: string): Promise<{ ok: true } | Fail> {
  if (typeof profileId !== "string" || !profileId) return fail("Pick a player.");
  const note = typeof noteInput === "string" ? noteInput.replace(/\s+/g, " ").trim().slice(0, 280) : "";
  const c = await coach();
  if (c.kind === "no") return fail("Only a coach can do this.");
  if (c.kind === "demo") return { ok: true };
  const { error } = await c.admin
    .from("elite_trackers")
    .update(on ? { starred_at: new Date().toISOString(), starred_by: c.profileId } : { starred_at: null, starred_by: null })
    .eq("profile_id", profileId);
  if (error) return fail(OFFLINE);
  await c.admin
    .from("elite_tracker_star_notes")
    .upsert({ profile_id: profileId, note: on ? note : "", updated_at: new Date().toISOString() }, { onConflict: "profile_id" });
  revalidatePath("/coach/free");
  touch();
  return { ok: true };
}

async function closeLineReports(
  c: { admin: Admin; profileId: string },
  profileId: string,
  action: "cleared" | "none",
  what: "line" | "photo" = "line"
) {
  return c.admin
    .from("elite_line_reports")
    .update({ resolved_at: new Date().toISOString(), resolved_by: c.profileId, action })
    .eq("profile_id", profileId)
    .eq("what", what)
    .is("resolved_at", null);
}

// Take a player's profile photo down (a reported one, or any).
export async function removeProfilePhoto(profileId: string): Promise<{ ok: true } | Fail> {
  const c = await coach();
  if (c.kind === "no") return fail("Only a coach can do this.");
  if (c.kind === "demo") return { ok: true };
  if (!(await clearAvatar(profileId))) return fail(OFFLINE);
  await closeLineReports(c, profileId, "cleared", "photo");
  revalidatePath("/coach/free");
  return { ok: true };
}

// Clear a player's line (a reported one, or any).
export async function clearPlayingFor(profileId: string): Promise<{ ok: true } | Fail> {
  const c = await coach();
  if (c.kind === "no") return fail("Only a coach can do this.");
  if (c.kind === "demo") return { ok: true };
  const { error } = await c.admin.from("elite_trackers").update({ playing_for: null }).eq("profile_id", profileId);
  if (error) return fail(OFFLINE);
  await closeLineReports(c, profileId, "cleared");
  revalidatePath("/coach/free");
  return { ok: true };
}

export async function dismissLineReports(profileId: string, whatInput: "line" | "photo" = "line"): Promise<{ ok: true } | Fail> {
  const c = await coach();
  if (c.kind === "no") return fail("Only a coach can do this.");
  if (c.kind === "demo") return { ok: true };
  const { error } = await closeLineReports(c, profileId, "none", whatInput === "photo" ? "photo" : "line");
  if (error) return fail(OFFLINE);
  revalidatePath("/coach/free");
  return { ok: true };
}
