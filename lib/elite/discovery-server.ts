// FIND ANYONE, THE PUBLIC BOARD, AND THE SWITCH (lib/elite/discovery.ts has
// the rules and the words; this file reads and writes with the service
// client). Every read here is for the signed-in viewer, whose id comes from
// the session, never from the phone.
//
// Until migration 101 is applied nobody reads as findable (discovery-read.ts):
// search finds friends only, the public board is empty and not offered, and
// the switch is not shown.
import { createServiceClient } from "./supabase/server";
import { everyRow } from "./supabase/every-row";
import { usernamesOf } from "./account-profile-server";
import type { Viewer } from "./session";
import { FRIEND_REQUESTS_FULL_MESSAGE, weekOf, initialsOf, shortName, profileView, type Block, requestSentLine } from "./tracker";
import {
  avatarsOf,
  boardMinutesOf,
  clubmatesOf,
  friendIdsOf,
  fullNamesOf,
  requestFriend,
  starredAmong,
  FRIEND_REQUESTS_PENDING_MAX,
} from "./tracker-server";
import { TYPED } from "./training-clock";
import { discoverableAmong, readDiscoverable, readFeature, readPrivate, writeDiscoverable, writeFeature, writePrivate } from "./discovery-read";
import {
  PUBLIC_BOARD_CACHE_MS,
  hiddenFromBoard,
  publicBoard,
  relationOf,
  searchPattern,
  searchPick,
  type PublicEntry,
  type Relation,
  type SearchCandidate,
} from "./discovery";
import type { AppDiscovery, AppFriendRequestAnswer, AppPublicBoard, AppSearch } from "./app-contract";

type Admin = NonNullable<ReturnType<typeof createServiceClient>>;

// How many name matches the database is asked for before the rules decide.
const SEARCH_FETCH = 200;

const isUuid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

// Every block the viewer is one side of.
export async function blocksOf(admin: Admin, profileId: string): Promise<Block[]> {
  const [one, two] = await Promise.all([
    admin.from("elite_tracker_blocks").select("blocker, blocked").eq("blocker", profileId),
    admin.from("elite_tracker_blocks").select("blocker, blocked").eq("blocked", profileId),
  ]);
  return [...((one.data as Block[] | null) ?? []), ...((two.data as Block[] | null) ?? [])];
}

// The friend requests the viewer sent that are still waiting (200 waiting
// at most a player).
export async function requestedIdsOf(admin: Admin, profileId: string): Promise<Set<string>> {
  const { data } = await admin
    .from("elite_tracker_friend_requests")
    .select("recipient")
    .eq("requester", profileId)
    .limit(FRIEND_REQUESTS_PENDING_MAX);
  return new Set(((data as { recipient: string }[] | null) ?? []).map((r) => r.recipient));
}

// Which of these accounts have the free app (an elite_trackers row).
async function inFreeApp(admin: Admin, ids: readonly string[]): Promise<Set<string>> {
  const out = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await admin.from("elite_trackers").select("profile_id").in("profile_id", ids.slice(i, i + 200));
    for (const r of (data as { profile_id: string }[] | null) ?? []) out.add(r.profile_id);
  }
  return out;
}

async function rolesOf(admin: Admin, ids: readonly string[]): Promise<Map<string, { fullName: string; role: string }>> {
  const out = new Map<string, { fullName: string; role: string }>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await admin.from("elite_profiles").select("id, full_name, role").in("id", ids.slice(i, i + 200));
    for (const r of (data as { id: string; full_name: string | null; role: string }[] | null) ?? []) {
      out.set(r.id, { fullName: r.full_name ?? "", role: r.role });
    }
  }
  return out;
}

// ---- Search -------------------------------------------------------------

export async function searchPlayersFor(viewer: Viewer, raw: unknown, today: string): Promise<AppSearch> {
  const q = typeof raw === "string" ? raw : "";
  const pat = searchPattern(q);
  const admin = createServiceClient();
  if (!pat || !admin) return { results: [], everyone: false };
  const me = viewer.profile.id;
  // the start of the first name, of any later name, or of the @username;
  // quoted, so a dot or a space in what was typed stays part of the value
  const or = [`full_name.ilike."${pat}*"`, `full_name.ilike."* ${pat}*"`, `username.ilike."${pat}*"`].join(",");
  const [friendIds, requested, blocks, hits] = await Promise.all([
    friendIdsOf(admin, me),
    requestedIdsOf(admin, me),
    blocksOf(admin, me),
    admin.from("elite_profiles").select("id").eq("role", "player").or(or).limit(SEARCH_FETCH),
  ]);
  const ids = [...new Set([...((hits.data as { id: string }[] | null) ?? []).map((r) => r.id), ...friendIds])];
  if (ids.length === 0) return { results: [], everyone: true };
  const [people, usernames, free, disc] = await Promise.all([
    rolesOf(admin, ids),
    usernamesOf(admin, ids),
    inFreeApp(admin, ids),
    discoverableAmong(admin, ids),
  ]);
  const candidates: (SearchCandidate & { shortName: string })[] = ids.flatMap((id) => {
    const p = people.get(id);
    if (!p) return [];
    return [{ id, fullName: p.fullName, username: usernames.get(id) ?? null, role: p.role, discoverable: disc.ids.has(id), freeApp: free.has(id), shortName: shortName(p.fullName) }];
  });
  const picked = searchPick(candidates, q, { viewerId: me, friendIds: new Set(friendIds), requestedIds: requested, blocks });
  // every one picked is a friend or findable: their photo is theirs to show
  // (mayViewAvatar), and their week is the board's own sum
  const pickedIds = picked.map((p) => p.id);
  const [photos, minutes] = await Promise.all([avatarsOf(admin, pickedIds), boardMinutesOf(admin, pickedIds, today)]);
  return {
    everyone: disc.available,
    results: picked.map((p) => ({
      id: p.id,
      name: p.shortName,
      initials: initialsOf(p.shortName),
      username: p.username,
      photo: photos.get(p.id) ?? null,
      weekMinutes: minutes.get(p.id) ?? 0,
      relation: p.relation,
    })),
  };
}

// ---- The public board ---------------------------------------------------

// Every account's timed training this week, with who may be on the board,
// worked out at most once a minute on this server (PUBLIC_BOARD_CACHE_MS).
// The rows that depend on the viewer (blocks, their own row, photos) are
// made per request from it.
type BoardCache = { week: string; at: number; available: boolean; entries: PublicEntry[] };
let cache: BoardCache | null = null;

export function clearPublicBoardCache(): void {
  cache = null;
}

async function boardEntries(admin: Admin, today: string): Promise<BoardCache> {
  const { monday, sunday } = weekOf(today);
  const now = Date.now();
  if (cache && cache.week === monday && now - cache.at < PUBLIC_BOARD_CACHE_MS) return cache;
  // every timed training entry this week, across every player: a read that
  // passes 1,000 rows, so a page at a time in an order that never ties
  const rows = await everyRow<{ profile_id: string; minutes: number }>((from, to) =>
    admin
      .from("elite_training_logs")
      .select("id, profile_id, minutes")
      .eq("kind", "training")
      .neq("proof", TYPED)
      .gte("trained_on", monday)
      .lte("trained_on", sunday)
      .order("id")
      .range(from, to)
  );
  const totals = new Map<string, number>();
  for (const r of rows) totals.set(r.profile_id, (totals.get(r.profile_id) ?? 0) + r.minutes);
  const ids = [...totals.keys()].filter((id) => (totals.get(id) ?? 0) > 0);
  const [people, free, disc, starred] = await Promise.all([rolesOf(admin, ids), inFreeApp(admin, ids), discoverableAmong(admin, ids), starredAmong(admin, ids)]);
  const entries: PublicEntry[] = ids.map((id) => ({
    id,
    name: shortName(people.get(id)?.fullName ?? ""),
    minutes: totals.get(id) ?? 0,
    starred: starred.has(id),
    role: people.get(id)?.role ?? "",
    freeApp: free.has(id),
    discoverable: disc.ids.has(id),
  }));
  cache = { week: monday, at: now, available: disc.available, entries };
  return cache;
}

export async function publicBoardFor(viewer: Viewer, today: string): Promise<AppPublicBoard> {
  const admin = createServiceClient();
  if (!admin) return { available: false, board: [], hidden: false };
  const me = viewer.profile.id;
  const [all, blocks, mine] = await Promise.all([boardEntries(admin, today), blocksOf(admin, me), readDiscoverable(admin, me)]);
  if (!all.available) return { available: false, board: [], hidden: false };
  const board = publicBoard(all.entries, me, blocks);
  const photos = await avatarsOf(
    admin,
    board.map((r) => r.id)
  );
  const myMinutes = all.entries.find((e) => e.id === me)?.minutes ?? 0;
  return {
    available: true,
    board: board.map((r) => ({ ...r, photo: photos.get(r.id) ?? null })),
    hidden: hiddenFromBoard(mine.on, myMinutes),
  };
}

// Every player's timed training this week, in minutes (the board's own read,
// cached): who is "Training this week" on a suggestion (the hours are never shown).
export async function weekMinutesOf(today: string): Promise<Map<string, number>> {
  const admin = createServiceClient();
  if (!admin) return new Map();
  const all = await boardEntries(admin, today);
  return new Map(all.entries.map((e) => [e.id, e.minutes] as const));
}

// ---- The switch ---------------------------------------------------------

export async function discoveryFor(viewer: Viewer): Promise<AppDiscovery> {
  const admin = createServiceClient();
  if (!admin) return { available: false, on: false };
  const [disc, priv, feature] = await Promise.all([
    readDiscoverable(admin, viewer.profile.id),
    readPrivate(admin, viewer.profile.id),
    readFeature(admin, viewer.profile.id),
  ]);
  return { ...disc, privateAvailable: priv.available, private: priv.on, featureAvailable: feature.available, feature: feature.on };
}

// Any switch: { on } for search and the board, { private } for a private
// account, { feature } for the weekly top-5 post on Strive's Instagram.
// Answers every switch as it stands after.
export async function setDiscoveryFor(viewer: Viewer, change: { on?: boolean; private?: boolean; feature?: boolean }): Promise<AppDiscovery | null> {
  const admin = createServiceClient();
  if (!admin) return null;
  const me = viewer.profile.id;
  if (typeof change.on === "boolean") {
    const before = await readDiscoverable(admin, me);
    if (!before.available) return null;
    if (!(await writeDiscoverable(admin, me, change.on))) return null;
    // the board stops (or starts) showing them on its next read
    clearPublicBoardCache();
  }
  if (typeof change.private === "boolean") {
    const before = await readPrivate(admin, me);
    if (!before.available) return null;
    if (!(await writePrivate(admin, me, change.private))) return null;
  }
  if (typeof change.feature === "boolean") {
    const before = await readFeature(admin, me);
    if (!before.available) return null;
    if (!(await writeFeature(admin, me, change.feature))) return null;
  }
  return discoveryFor(viewer);
}

// ---- A friend request from search or a profile ----------------------------

// What stands between the viewer and one player, for the button.
export async function relationFor(admin: Admin, viewerId: string, targetId: string): Promise<Relation> {
  if (viewerId === targetId) return "you";
  const [friendIds, requested] = await Promise.all([friendIdsOf(admin, viewerId), requestedIdsOf(admin, viewerId)]);
  return relationOf(targetId, { viewerId, friendIds: new Set(friendIds), requestedIds: requested, blocks: [] });
}

// The same, for many players at once (a club's members, Dec 9 2026): two
// reads, not two a player. A player with neither a friendship nor a waiting
// request reads "add".
export async function relationsFor(admin: Admin, viewerId: string, ids: readonly string[]): Promise<Map<string, Relation>> {
  const [friendIds, requested] = await Promise.all([friendIdsOf(admin, viewerId), requestedIdsOf(admin, viewerId)]);
  const facts = { viewerId, friendIds: new Set(friendIds), requestedIds: requested, blocks: [] };
  return new Map(ids.map((id) => [id, relationOf(id, facts)]));
}

const NOT_THERE = "That player is not there any more.";

// "Add" beside a player. Allowed only for a player whose profile the viewer
// may open (tracker.ts profileView: a friend or clubmate, or a findable
// player, never across a block). The request is the link's own
// (requestFriend: the other player still has to accept, 200 waiting at most,
// a take-off stands, a block refuses).
export async function requestFriendFromApp(viewer: Viewer, targetId: unknown): Promise<AppFriendRequestAnswer> {
  const admin = createServiceClient();
  if (!admin || !isUuid(targetId) || targetId === viewer.profile.id) return { ok: false, error: NOT_THERE };
  const me = viewer.profile.id;
  const [people, free, disc, friendIds, mates, blocks] = await Promise.all([
    rolesOf(admin, [targetId]),
    inFreeApp(admin, [targetId]),
    discoverableAmong(admin, [targetId]),
    friendIdsOf(admin, me),
    clubmatesOf(admin, me),
    blocksOf(admin, me),
  ]);
  const who = people.get(targetId);
  if (!who || who.role !== "player" || !free.has(targetId)) return { ok: false, error: NOT_THERE };
  const view = profileView({ viewerId: me, staff: false, targetId, friendIds: new Set(friendIds), clubmateIds: mates.ids, blocks, discoverable: disc.ids.has(targetId) });
  if (!view) return { ok: false, error: NOT_THERE };
  const name = shortName(who.fullName);
  const res = await requestFriend(me, targetId);
  if (res === "friends" || res === "already") return { ok: true, relation: "friends", line: `You and ${name} are friends.` };
  if (res === "sent") return { ok: true, relation: "requested", line: requestSentLine(name) };
  if (res === "too_many") return { ok: false, error: FRIEND_REQUESTS_FULL_MESSAGE };
  if (res === "blocked") return { ok: false, error: NOT_THERE };
  return { ok: false, error: "That didn't go through. Try again." };
}
