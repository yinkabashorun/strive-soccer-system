// CREW INVITES, the reads and writes (120; the rules and words are
// crew-invite.ts). Runs inside an app request (lib/elite/app-api.ts), after
// its gate established that the caller is in the free app.
//
//   inviteListFor     the inviter's screen: their accepted friends, each
//                     "invite", "invited" or "in the crew"
//   sendCrewInvite    one friend invited: the row is written (the claim)
//                     and the friend gets ONE push, "<First> added you to
//                     <Crew>", at any hour (notices.ts NEVER_QUIET)
//   crewInviteFor     the invited friend's screen: the crew, its faces,
//                     its week, who invited them, and whether the one tap
//                     still stands
//   answerCrewInvite  Join (through joinClub: the caps, a removal and the
//                     kid guard hold) or Not now (the invite is taken back)
//   crewInvitesFor    the invites waiting for this player (the Clubs tab)
//
// FAILS CLOSED AND QUIETLY until 120 is applied: no list ("available:
// false"), no push, no instant join; a crew's link asks the captain as
// before.
import type { Viewer } from "./session";
import { createServiceClient } from "./supabase/server";
import { notifyProfile } from "./notify";
import { crewInviteNotice } from "./notices";
import { nyToday } from "./time";
import { initialsOf, blockedEitherWay, shortName } from "./tracker";
import {
  anyKid,
  avatarsOf,
  blocksWith,
  boardMinutesOf,
  clubById,
  friendIdsOf,
  joinClub,
  joinDecisionFor,
  kidIdsAmong,
  membersOf,
  namesOf,
  type Admin,
  type ClubRow,
} from "./tracker-server";
import { teamInfoOf } from "./official-teams-db";
import { clubInvitePhoto } from "./club-photo-server";
import {
  CREW_JOIN_WORDS,
  INVITE_FACES_MAX,
  crewStatLine,
  inviteJoinState,
  inviteRefusal,
  inviteRefusedLine,
  inviteRows,
  type InviteFriendRow,
  type InviteJoin,
} from "./crew-invite";

const TABLE = "elite_club_invites";

// Postgres "relation does not exist" (42P01) and PostgREST's table missing
// (PGRST205, PGRST200): 120 is not applied yet.
export function invitesMissing(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return ["42P01", "PGRST205", "PGRST200"].includes(error.code ?? "") || /elite_club_invites/i.test(error.message ?? "");
}

type InviteRow = { id: string; club_id: string; inviter: string; invitee: string; created_at: string; accepted_at: string | null };

// A crew, and only a crew: an official team (103) takes no invites.
async function crewOf(admin: Admin, clubId: string): Promise<ClubRow | null> {
  const club = await clubById(admin, clubId);
  if (!club) return null;
  const teams = await teamInfoOf(admin, [club.id]);
  return teams.byId.has(club.id) ? null : club;
}

async function banned(admin: Admin, clubId: string, profileId: string): Promise<boolean> {
  const { data } = await admin.from("elite_tracker_club_bans").select("club_id").eq("club_id", clubId).eq("profile_id", profileId).maybeSingle();
  return Boolean(data);
}

// ---- The inviter ------------------------------------------------------------

export type InviteList = { available: boolean; crew: { id: string; name: string } | null; friends: InviteFriendRow[] };

export async function inviteListFor(viewer: Viewer, clubId: string): Promise<InviteList | null> {
  const admin = createServiceClient();
  if (!admin || viewer.demo) return null;
  const crew = await crewOf(admin, clubId);
  if (!crew || crew.archived_at) return null;
  const members = await membersOf(admin, crew.id);
  const memberIds = new Set(members.map((m) => m.profile_id));
  if (!memberIds.has(viewer.profile.id)) return null;

  const { data, error } = await admin.from(TABLE).select("invitee").eq("club_id", crew.id);
  if (error) return invitesMissing(error) ? { available: false, crew: { id: crew.id, name: crew.name }, friends: [] } : null;
  const invited = new Set(((data as { invitee: string }[] | null) ?? []).map((r) => r.invitee));

  const friendIds = await friendIdsOf(admin, viewer.profile.id);
  const [kids, blocks, names, photos] = await Promise.all([
    kidIdsAmong(admin, friendIds),
    blocksWith(admin, viewer.profile.id, friendIds),
    namesOf(admin, friendIds),
    avatarsOf(admin, friendIds),
  ]);
  const shown = friendIds.filter((id) => !kids.has(id) && !blockedEitherWay(blocks, viewer.profile.id, id));
  const rows = shown.map((id) => {
    const name = names.get(id) ?? "A friend";
    return { id, name, initials: initialsOf(name), photo: photos.get(id) ?? null };
  });
  return { available: true, crew: { id: crew.id, name: crew.name }, friends: inviteRows(rows, memberIds, invited) };
}

export type SendResult = { ok: true; state: "invited" } | { ok: false; error: string };

export async function sendCrewInvite(viewer: Viewer, clubId: string, inviteeId: string): Promise<SendResult> {
  const admin = createServiceClient();
  if (!admin || viewer.demo) return { ok: false, error: "That didn't go through. Try again." };
  const me = viewer.profile.id;
  const names = await namesOf(admin, [inviteeId, me]);
  const first = (names.get(inviteeId) ?? "Your friend").split(" ")[0];
  const club = await clubById(admin, clubId);
  const crew = club ? await crewOf(admin, clubId) : null;
  const members = club ? await membersOf(admin, club.id) : [];
  const memberIds = new Set(members.map((m) => m.profile_id));
  const [friends, blocks, kid, join, isBanned] = await Promise.all([
    friendIdsOf(admin, me),
    blocksWith(admin, me, [inviteeId]),
    anyKid(admin, me, inviteeId),
    club ? joinDecisionFor(admin, inviteeId, club, members.length) : Promise.resolve("archived" as const),
    club ? banned(admin, club.id, inviteeId) : Promise.resolve(false),
  ]);
  const refusal = inviteRefusal({
    crew: Boolean(crew),
    ended: Boolean(club?.archived_at),
    inviterMember: memberIds.has(me),
    friends: friends.includes(inviteeId),
    blocked: blockedEitherWay(blocks, me, inviteeId),
    kid,
    inviteeMember: memberIds.has(inviteeId),
    join: isBanned ? "removed" : join,
  });
  if (refusal) return { ok: false, error: inviteRefusedLine(refusal, first) };

  // THE CLAIM: one row per crew and player. A repeat writes nothing and
  // sends nothing (the friend was invited already).
  const { data, error } = await admin.from(TABLE).insert({ club_id: crew!.id, inviter: me, invitee: inviteeId }).select("id").maybeSingle();
  if (error) {
    if (error.code === "23505") return { ok: true, state: "invited" };
    if (invitesMissing(error)) return { ok: false, error: "Crew invites aren't switched on yet. Send the crew's link instead." };
    return { ok: false, error: "That didn't go through. Try again." };
  }
  const inviteId = (data as { id: string } | null)?.id;
  if (inviteId) {
    const from = (names.get(me) ?? "A friend").split(" ")[0];
    // best effort: a push that cannot go never undoes the invite
    await notifyProfile(inviteeId, crewInviteNotice({ first: from, crew: crew!.name, clubId: crew!.id, inviteId })).catch(() => undefined);
  }
  return { ok: true, state: "invited" };
}

// ---- The invited friend -------------------------------------------------------

export type CrewInviteView = {
  available: boolean;
  crew: { id: string; name: string; photo: string | null; players: number; stat: string; faces: { id: string; initials: string; photo: string | null }[] };
  // who invited this player, when an invite stands for them
  from: { first: string; initials: string; photo: string | null } | null;
  state: InviteJoin;
  line: string;
};

async function crewPreview(admin: Admin, viewerId: string, crew: ClubRow): Promise<CrewInviteView["crew"]> {
  const members = await membersOf(admin, crew.id);
  const ids = members.map((m) => m.profile_id);
  const [minutes, blocks, photo] = await Promise.all([boardMinutesOf(admin, ids, nyToday()), blocksWith(admin, viewerId, ids), clubInvitePhoto(admin, crew.id)]);
  const faceIds = ids.filter((id) => !blockedEitherWay(blocks, viewerId, id)).slice(0, INVITE_FACES_MAX);
  const [names, avatars] = await Promise.all([namesOf(admin, faceIds), avatarsOf(admin, faceIds)]);
  const week = [...minutes.values()].reduce((a, b) => a + b, 0);
  return {
    id: crew.id,
    name: crew.name,
    photo,
    players: ids.length,
    stat: crewStatLine(ids.length, week),
    faces: faceIds.map((id) => ({ id, initials: initialsOf(names.get(id) ?? ""), photo: avatars.get(id) ?? null })),
  };
}

async function inviteFor(admin: Admin, clubId: string, invitee: string): Promise<{ row: InviteRow | null; available: boolean }> {
  const { data, error } = await admin.from(TABLE).select("id, club_id, inviter, invitee, created_at, accepted_at").eq("club_id", clubId).eq("invitee", invitee).maybeSingle();
  if (error) return { row: null, available: !invitesMissing(error) };
  return { row: (data as InviteRow | null) ?? null, available: true };
}

export async function crewInviteFor(viewer: Viewer, clubId: string): Promise<CrewInviteView | null> {
  const admin = createServiceClient();
  if (!admin || viewer.demo) return null;
  const crew = await crewOf(admin, clubId);
  if (!crew) return null;
  const me = viewer.profile.id;
  const [{ row, available }, members] = await Promise.all([inviteFor(admin, crew.id, me), membersOf(admin, crew.id)]);
  const memberIds = new Set(members.map((m) => m.profile_id));
  const blocks = row ? await blocksWith(admin, me, [row.inviter]) : [];
  const state = memberIds.has(me)
    ? "joined"
    : inviteJoinState({
        exists: Boolean(row),
        accepted: Boolean(row?.accepted_at),
        ended: Boolean(crew.archived_at),
        inviterStillIn: Boolean(row && memberIds.has(row.inviter)),
        blocked: Boolean(row && blockedEitherWay(blocks, me, row.inviter)),
      });
  let from: CrewInviteView["from"] = null;
  if (row && state !== "gone") {
    const [names, photos] = await Promise.all([namesOf(admin, [row.inviter]), avatarsOf(admin, [row.inviter])]);
    const name = names.get(row.inviter) ?? "A friend";
    from = { first: name.split(" ")[0], initials: initialsOf(name), photo: photos.get(row.inviter) ?? null };
  }
  const line = state === "gone" ? CREW_JOIN_WORDS.gone : state === "joined" ? CREW_JOIN_WORDS.joined(crew.name) : CREW_JOIN_WORDS.invitedBy(from?.first ?? "A friend");
  return { available, crew: await crewPreview(admin, me, crew), from, state, line };
}

export type AnswerResult = { ok: true; joined: boolean; line: string } | { ok: false; error: string };

export async function answerCrewInvite(viewer: Viewer, clubId: string, join: boolean): Promise<AnswerResult> {
  const admin = createServiceClient();
  if (!admin || viewer.demo) return { ok: false, error: "That didn't go through. Try again." };
  const crew = await crewOf(admin, clubId);
  if (!crew) return { ok: false, error: CREW_JOIN_WORDS.gone };
  const me = viewer.profile.id;
  const { row } = await inviteFor(admin, crew.id, me);
  if (!join) {
    if (row && !row.accepted_at) await admin.from(TABLE).delete().eq("id", row.id);
    return { ok: true, joined: false, line: "" };
  }
  const members = await membersOf(admin, crew.id);
  const memberIds = new Set(members.map((m) => m.profile_id));
  if (memberIds.has(me)) return { ok: true, joined: true, line: CREW_JOIN_WORDS.joined(crew.name) };
  const blocks = row ? await blocksWith(admin, me, [row.inviter]) : [];
  const state = inviteJoinState({
    exists: Boolean(row),
    accepted: Boolean(row?.accepted_at),
    ended: Boolean(crew.archived_at),
    inviterStillIn: Boolean(row && memberIds.has(row.inviter)),
    blocked: Boolean(row && blockedEitherWay(blocks, me, row.inviter)),
  });
  if (state !== "join") return { ok: false, error: CREW_JOIN_WORDS.gone };
  if (await banned(admin, crew.id, me)) return { ok: false, error: "The captain took you off this crew." };
  // THE ONE TAP: an ordinary join, every cap and guard on it
  const joined = await joinClub(me, crew);
  if (joined !== "ok" && joined !== "already") {
    if (joined === "error") return { ok: false, error: "That didn't go through. Try again." };
    const lines: Record<string, string> = {
      too_many: "You're in 3 crews. Leave one to join another.",
      full: "That crew is full. A crew holds 30 players.",
      archived: "That crew has ended.",
      removed: "The captain took you off this crew.",
      on_a_team: "You're on a team already. Leave it to join a crew.",
    };
    return { ok: false, error: lines[joined] ?? "That didn't go through. Try again." };
  }
  await admin.from(TABLE).update({ accepted_at: new Date().toISOString() }).eq("id", row!.id);
  // a request this player sent the captain is answered by the join
  await admin.from("elite_tracker_club_requests").delete().eq("club_id", crew.id).eq("profile_id", me);
  return { ok: true, joined: true, line: CREW_JOIN_WORDS.joined(crew.name) };
}

// ---- The invites waiting ----------------------------------------------------

export type WaitingInvite = { clubId: string; crew: string; from: string; photo: string | null; initials: string };

export async function crewInvitesFor(viewer: Viewer): Promise<WaitingInvite[]> {
  const admin = createServiceClient();
  if (!admin || viewer.demo) return [];
  const { data, error } = await admin.from(TABLE).select("club_id, inviter").eq("invitee", viewer.profile.id).is("accepted_at", null).order("created_at", { ascending: false }).limit(10);
  if (error) return [];
  const rows = (data as { club_id: string; inviter: string }[] | null) ?? [];
  if (rows.length === 0) return [];
  const out: WaitingInvite[] = [];
  const inviters = rows.map((r) => r.inviter);
  const [names, photos, blocks] = await Promise.all([namesOf(admin, inviters), avatarsOf(admin, inviters), blocksWith(admin, viewer.profile.id, inviters)]);
  for (const r of rows) {
    const club = await crewOf(admin, r.club_id);
    if (!club || club.archived_at || blockedEitherWay(blocks, viewer.profile.id, r.inviter)) continue;
    const members = new Set((await membersOf(admin, club.id)).map((m) => m.profile_id));
    if (members.has(viewer.profile.id) || !members.has(r.inviter)) continue;
    const name = names.get(r.inviter) ?? "A friend";
    out.push({ clubId: club.id, crew: club.name, from: shortName(name).split(" ")[0], photo: photos.get(r.inviter) ?? null, initials: initialsOf(name) });
  }
  return out;
}
