// SUGGESTED FOR YOU (lib/elite/suggestions.ts has the rules and the words;
// this file reads and writes with the service client). Every read is for the
// signed-in viewer, whose id comes from the session, never from the phone.
//
// FAIL SOFT. Until 111 is applied: no zip is asked, the x is not stored (the
// phone keeps its own), and there is no "Near you". Until 101 is applied
// nobody is findable, so nothing is suggested (available: false).
//
// CONTACTS: the phone sends SHA-256 of each contact's number and email
// ("phone:5715550142", "email:x@y.z"). This server scrambles its own players'
// numbers (elite_trackers.phone, optional) and sign-in emails
// (elite_profiles.email) the same way, in memory, and answers with the
// players that match. Nothing the phone sent is written anywhere, logged, or
// kept after the request.
import { createServiceClient } from "./supabase/server";
import { everyRow } from "./supabase/every-row";
import { placeName, zipPlace } from "./zip-place";
import { usernamesOf } from "./account-profile-server";
import type { Viewer } from "./session";
import { initialsOf, shortName } from "./tracker";
import { avatarsOf, clubmatesOf, friendIdsOf, fullNamesOf } from "./tracker-server";
import { discoverableAmong } from "./discovery-read";
import { blocksOf, publicBoardFor, requestedIdsOf, weekMinutesOf } from "./discovery-server";
import {
  SUGGESTIONS_MAX,
  SUGGESTIONS_PAGE,
  cleanHashes,
  cleanZip,
  contactKey,
  dailyOrder,
  isNewAccount,
  isNear,
  rankSuggestions,
  sha256Hex,
  snoozeUntil,
  zipPromptDue,
  type LatLng,
  type SuggestionCandidate,
  type SuggestionFacts,
} from "./suggestions";
import type { AppSuggestion, AppSuggestionContacts, AppSuggestions, AppZip, AppZipAnswer, AppZipLookup } from "./app-contract";

type Admin = NonNullable<ReturnType<typeof createServiceClient>>;

const isUuid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

// Postgres "column/relation does not exist" and PostgREST's misses: 111 is
// not applied yet.
export function missing111(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return ["42703", "42P01", "PGRST204", "PGRST205"].includes(error.code ?? "") || /does not exist|Could not find/i.test(error.message ?? "");
}

// ---- The zip code -------------------------------------------------------

type ZipRow = { zip: string | null; zip_prompt_after: string | null; zip_prompt_never: boolean | null };

async function readZipRow(admin: Admin, id: string): Promise<{ available: boolean; row: ZipRow | null }> {
  const { data, error } = await admin.from("elite_profiles").select("zip, zip_prompt_after, zip_prompt_never").eq("id", id).maybeSingle();
  if (error || !data) return { available: false, row: null };
  return { available: true, row: data as ZipRow };
}

function zipState(available: boolean, row: ZipRow | null, nowMs: number): AppZip {
  if (!available || !row) return { available: false, zip: null, due: false };
  const zip = row.zip ?? null;
  const at = zipPlace(zip);
  return {
    available: true,
    zip,
    place: at ? placeName(at) : null,
    due: zipPromptDue({ available: true, zip, after: row.zip_prompt_after, never: row.zip_prompt_never === true }, nowMs),
  };
}

// Is it a real zip, and where: "Gainesville, VA", or null.
export function lookupZip(raw: unknown): AppZipLookup | null {
  const zip = cleanZip(raw);
  if (!zip) return null;
  const at = zipPlace(zip);
  return { zip, place: at ? placeName(at) : null };
}

export async function zipFor(viewer: Viewer, nowMs: number = Date.now()): Promise<AppZip> {
  const admin = createServiceClient();
  if (!admin || viewer.profile.role !== "player") return { available: false, zip: null, due: false };
  const { available, row } = await readZipRow(admin, viewer.profile.id);
  return zipState(available, row, nowMs);
}

// Can the zip be stored at all? (sign-up asks it only then)
export async function zipColumnsReady(): Promise<boolean> {
  const admin = createServiceClient();
  if (!admin) return false;
  const { error } = await admin.from("elite_profiles").select("zip").limit(1);
  return !error;
}

export type ZipChange = { zip?: unknown; later?: boolean; never?: boolean; clear?: boolean };

// One change: save a zip, "Remind me tomorrow", "Never", or take it off.
export async function setZipFor(viewer: Viewer, change: ZipChange, nowMs: number = Date.now()): Promise<AppZipAnswer> {
  const admin = createServiceClient();
  const off: AppZipAnswer = { ok: false, available: false, zip: null, due: false };
  if (!admin || viewer.profile.role !== "player") return off;
  const id = viewer.profile.id;
  let patch: Record<string, unknown>;
  if (change.zip !== undefined) {
    const zip = cleanZip(change.zip);
    if (!zip || !zipPlace(zip)) {
      const now = await zipFor(viewer, nowMs);
      return { ...now, ok: false, error: zip ? "unknown_zip" : "bad_zip" };
    }
    patch = { zip };
  } else if (change.clear) patch = { zip: null, zip_prompt_never: true };
  else if (change.never) patch = { zip_prompt_never: true };
  else if (change.later) patch = { zip_prompt_after: snoozeUntil(nowMs) };
  else return { ...(await zipFor(viewer, nowMs)), ok: false };
  const { error } = await admin.from("elite_profiles").update(patch).eq("id", id);
  if (error) return { ...off, available: !missing111(error) };
  if (change.zip !== undefined) clearNearCache();
  return { ...(await zipFor(viewer, nowMs)), ok: true };
}

// A new free account (the sign-up route): the zip it typed, or, skipped,
// asked again in 24 hours ("treated as remind me tomorrow"). Best effort:
// before 111 nothing is written and nothing fails.
export async function startZipForNewAccount(profileId: string, raw: unknown, nowMs: number = Date.now()): Promise<void> {
  const admin = createServiceClient();
  if (!admin) return;
  // a zip that is not a real one is not kept: the pop-up asks again tomorrow
  const typed = cleanZip(raw);
  const zip = typed && zipPlace(typed) ? typed : null;
  await admin
    .from("elite_profiles")
    .update(zip ? { zip } : { zip_prompt_after: snoozeUntil(nowMs) })
    .eq("id", profileId)
    .then(
      () => undefined,
      () => undefined
    );
  if (zip) clearNearCache();
}

// ---- Who lives near whom (cached a few minutes) --------------------------

type NearCache = { at: number; zips: Map<string, string>; centers: Map<string, LatLng> };
let nearCache: NearCache | null = null;
const NEAR_CACHE_MS = 5 * 60_000;
function clearNearCache() {
  nearCache = null;
}

async function nearIndex(admin: Admin): Promise<NearCache | null> {
  if (nearCache && Date.now() - nearCache.at < NEAR_CACHE_MS) return nearCache;
  const rows = await everyRow<{ id: string; zip: string }>((from, to) =>
    admin.from("elite_profiles").select("id, zip").eq("role", "player").not("zip", "is", null).order("id").range(from, to)
  );
  const zips = new Map(rows.filter((r) => cleanZip(r.zip)).map((r) => [r.id, r.zip] as const));
  // every zip's centre comes from the table of real zips (zip-place.ts)
  const centers = new Map<string, LatLng>();
  for (const zip of new Set(zips.values())) {
    const at = zipPlace(zip);
    if (at) centers.set(zip, { lat: at.lat, lng: at.lng });
  }
  nearCache = { at: Date.now(), zips, centers };
  return nearCache;
}

// The players near the viewer (their zip's centre within NEAR_MILES).
async function nearIds(admin: Admin, me: string, myZip: string | null): Promise<Set<string>> {
  if (!myZip) return new Set();
  const idx = await nearIndex(admin);
  if (!idx) return new Set();
  const mine = idx.centers.get(myZip);
  if (!mine) return new Set();
  const out = new Set<string>();
  for (const [id, zip] of idx.zips) if (id !== me && isNear(mine, idx.centers.get(zip))) out.add(id);
  return out;
}

// ---- Friends of friends -----------------------------------------------------

async function friendsOfFriends(admin: Admin, me: string, friendIds: readonly string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>(); // candidate -> the friends shared, by id
  const add = (who: string, via: string) => {
    if (who === me) return;
    const list = out.get(who) ?? [];
    if (!list.includes(via)) list.push(via);
    out.set(who, list);
  };
  for (let i = 0; i < friendIds.length; i += 100) {
    const some = friendIds.slice(i, i + 100);
    const [left, right] = await Promise.all([
      everyRow<{ a: string; b: string }>((from, to) => admin.from("elite_tracker_friends").select("a, b").in("a", some).order("a").order("b").range(from, to)),
      everyRow<{ a: string; b: string }>((from, to) => admin.from("elite_tracker_friends").select("a, b").in("b", some).order("a").order("b").range(from, to)),
    ]);
    for (const r of left) add(r.b, r.a);
    for (const r of right) add(r.a, r.b);
  }
  return out;
}

// ---- What stands between the viewer and everyone -------------------------

async function incomingRequestIds(admin: Admin, me: string): Promise<Set<string>> {
  const { data } = await admin.from("elite_tracker_friend_requests").select("requester").eq("recipient", me).limit(2000);
  return new Set(((data as { requester: string }[] | null) ?? []).map((r) => r.requester));
}

async function hiddenIdsOf(admin: Admin, me: string): Promise<Set<string>> {
  const { data, error } = await admin.from("elite_suggestion_dismissals").select("hidden_id").eq("viewer_id", me).limit(2000);
  if (error) return new Set();
  return new Set(((data as { hidden_id: string }[] | null) ?? []).map((r) => r.hidden_id));
}

// sentIds: players this viewer asked, still waiting. They stay in the ranking
// (shown as Requested) and the x'd players hold their place too, so a player
// who adds or hides on page 1 doesn't shift page 2 and skip anyone.
type Facts = SuggestionFacts & { friendIdList: string[]; sentIds: Set<string> };

// The facts the ranking is built from: only what can never be shown (friends,
// someone who asked the viewer, a block) is left out of it.
function rankingFacts(f: Facts): Facts {
  return { ...f, pendingIds: new Set([...f.pendingIds].filter((id) => !f.sentIds.has(id))), hiddenIds: new Set() };
}

async function factsFor(admin: Admin, me: string, extraHidden: readonly string[] = []): Promise<Facts> {
  const [friendIds, sent, incoming, blocks, hidden] = await Promise.all([
    friendIdsOf(admin, me),
    requestedIdsOf(admin, me),
    incomingRequestIds(admin, me),
    blocksOf(admin, me),
    hiddenIdsOf(admin, me),
  ]);
  const blockedIds = new Set<string>();
  for (const b of blocks) blockedIds.add(b.blocker === me ? b.blocked : b.blocker);
  for (const id of extraHidden) if (isUuid(id)) hidden.add(id);
  return {
    viewerId: me,
    friendIdList: friendIds,
    friendIds: new Set(friendIds),
    pendingIds: new Set([...sent, ...incoming]),
    sentIds: new Set([...sent].filter((id) => !incoming.has(id))),
    blockedIds,
    hiddenIds: hidden,
  };
}

// Role, free app and findable for these accounts.
async function whoAre(admin: Admin, ids: readonly string[]) {
  const people = new Map<string, { fullName: string; role: string }>();
  const free = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const some = ids.slice(i, i + 200);
    const [p, t] = await Promise.all([
      admin.from("elite_profiles").select("id, full_name, role").in("id", some),
      admin.from("elite_trackers").select("profile_id").in("profile_id", some),
    ]);
    for (const r of (p.data as { id: string; full_name: string | null; role: string }[] | null) ?? []) people.set(r.id, { fullName: r.full_name ?? "", role: r.role });
    for (const r of (t.data as { profile_id: string }[] | null) ?? []) free.add(r.profile_id);
  }
  const disc = await discoverableAmong(admin, ids);
  return { people, free, disc };
}

type Ingredients = {
  contacts?: ReadonlySet<string>;
  mutual?: Map<string, string[]>;
  club?: Map<string, string>;
  near?: ReadonlySet<string>;
  top?: Map<string, { place: number; minutes: number }>;
  // everyone else on the app (the list goes on past the people in common)
  everyone?: Map<string, string | null>; // id -> joined
  minutes?: Map<string, number>; // this week's timed training
  day?: string;
};

async function rankedFor(admin: Admin, facts: Facts, ing: Ingredients) {
  const ids = [
    ...new Set([
      ...(ing.contacts ?? []),
      ...(ing.mutual?.keys() ?? []),
      ...(ing.club?.keys() ?? []),
      ...(ing.near ?? []),
      ...(ing.top?.keys() ?? []),
      ...(ing.everyone?.keys() ?? []),
    ]),
  ].filter((id) => id !== facts.viewerId && !facts.friendIds.has(id));
  if (ids.length === 0) return { available: true, ranked: [] as ReturnType<typeof rankSuggestions<SuggestionCandidate & { fullName: string }>> };
  const [{ people, free, disc }, friendNames] = await Promise.all([whoAre(admin, ids), fullNamesOf(admin, facts.friendIdList)]);
  const firstOf = (id: string) => shortName(friendNames.get(id) ?? "").split(" ")[0];
  const candidates: (SuggestionCandidate & { fullName: string })[] = ids.flatMap((id) => {
    const p = people.get(id);
    if (!p) return [];
    const top = ing.top?.get(id) ?? null;
    return [
      {
        id,
        fullName: p.fullName,
        role: p.role,
        freeApp: free.has(id),
        discoverable: disc.ids.has(id),
        contact: ing.contacts?.has(id) ?? false,
        mutual: (ing.mutual?.get(id) ?? []).map(firstOf).filter(Boolean),
        club: ing.club?.get(id) ?? null,
        near: ing.near?.has(id) ?? false,
        topRank: top ? top.place : null,
        weekMinutes: top ? top.minutes : ing.minutes?.get(id) ?? 0,
        fresh: isNewAccount(ing.everyone?.get(id), Date.now()),
        anyone: ing.everyone?.has(id) ?? false,
        order: ing.day ? dailyOrder(id, ing.day) : 0,
      },
    ];
  });
  return { available: disc.available, ranked: rankSuggestions(candidates, facts, SUGGESTIONS_MAX) };
}

async function cardsFor(admin: Admin, ranked: { id: string; fullName: string; line: string; reason: AppSuggestion["reason"] }[], sent: ReadonlySet<string> = new Set()): Promise<AppSuggestion[]> {
  const ids = ranked.map((r) => r.id);
  const [photos, usernames] = await Promise.all([avatarsOf(admin, ids), usernamesOf(admin, ids)]);
  return ranked.map((r) => {
    const name = shortName(r.fullName);
    return {
      id: r.id,
      name,
      first: name.split(" ")[0],
      initials: initialsOf(name),
      username: usernames.get(r.id) ?? null,
      photo: photos.get(r.id) ?? null,
      line: r.line,
      reason: r.reason,
      relation: sent.has(r.id) ? "requested" : "add",
    };
  });
}

// ---- Everyone on the app (cached a few minutes) ----------------------------

let everyoneCache: { at: number; joined: Map<string, string | null> } | null = null;
const EVERYONE_CACHE_MS = 5 * 60_000;

async function everyoneOnApp(admin: Admin): Promise<Map<string, string | null>> {
  if (everyoneCache && Date.now() - everyoneCache.at < EVERYONE_CACHE_MS) return everyoneCache.joined;
  const rows = await everyRow<{ profile_id: string; created_at: string | null }>((from, to) =>
    admin.from("elite_trackers").select("profile_id, created_at").order("profile_id").range(from, to)
  );
  const joined = new Map(rows.map((r) => [r.profile_id, r.created_at] as const));
  everyoneCache = { at: Date.now(), joined };
  return joined;
}

// ---- People you may know --------------------------------------------------

// day: the New York day the phone's first page was ranked on, sent back with
// every later page, so a scroll across midnight doesn't reshuffle the list
function dayOf(raw: unknown, today: string): string {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return today;
  const gap = Math.abs(Date.parse(`${raw}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`));
  return gap <= 86_400_000 ? raw : today;
}

export async function suggestionsFor(viewer: Viewer, today: string, rawOffset: unknown, hiddenOnPhone: readonly string[] = [], rawDay: unknown = null): Promise<AppSuggestions> {
  const admin = createServiceClient();
  if (!admin || viewer.profile.role !== "player") return { available: false, items: [], next: null };
  const me = viewer.profile.id;
  const offset = Math.max(0, Math.min(SUGGESTIONS_MAX, Number.parseInt(String(rawOffset ?? "0"), 10) || 0));
  const facts = await factsFor(admin, me, hiddenOnPhone);
  const [mutual, mates, zip, board, everyone, minutes] = await Promise.all([
    friendsOfFriends(admin, me, facts.friendIdList),
    clubmatesOf(admin, me),
    readZipRow(admin, me),
    publicBoardFor(viewer, today),
    everyoneOnApp(admin).catch(() => new Map<string, string | null>()),
    weekMinutesOf(today).catch(() => new Map<string, number>()),
  ]);
  const near = await nearIds(admin, me, zip.row?.zip ?? null);
  const top = new Map(board.board.filter((r) => r.id !== me).map((r) => [r.id, { place: r.place, minutes: r.minutes }] as const));
  const { available, ranked } = await rankedFor(admin, rankingFacts(facts), { mutual, club: mates.clubOf, near, top, everyone, minutes, day: dayOf(rawDay, today) });
  if (!available) return { available: false, items: [], next: null };
  // the page by position in the steady ranking; the x'd players are then left out
  const page = ranked.slice(offset, offset + SUGGESTIONS_PAGE).filter((r) => !facts.hiddenIds.has(r.id));
  const next = offset + SUGGESTIONS_PAGE < ranked.length ? offset + SUGGESTIONS_PAGE : null;
  return { available: true, items: await cardsFor(admin, page, facts.sentIds), next, day: dayOf(rawDay, today) };
}

// ---- Contacts already on the app --------------------------------------------

type HashIndex = { at: number; byHash: Map<string, string> };
let hashIndex: HashIndex | null = null;
const HASH_CACHE_MS = 10 * 60_000;

// Our own players' numbers and emails, scrambled the way the phone does.
async function accountHashes(admin: Admin): Promise<Map<string, string>> {
  if (hashIndex && Date.now() - hashIndex.at < HASH_CACHE_MS) return hashIndex.byHash;
  const [emails, phones] = await Promise.all([
    everyRow<{ id: string; email: string | null }>((from, to) => admin.from("elite_profiles").select("id, email").eq("role", "player").order("id").range(from, to)),
    everyRow<{ profile_id: string; phone: string | null }>((from, to) =>
      admin.from("elite_trackers").select("profile_id, phone").not("phone", "is", null).order("profile_id").range(from, to)
    ),
  ]);
  const byHash = new Map<string, string>();
  for (const r of emails) {
    const k = contactKey("email", r.email);
    if (k) byHash.set(sha256Hex(k), r.id);
  }
  for (const r of phones) {
    const k = contactKey("phone", r.phone);
    if (k) byHash.set(sha256Hex(k), r.profile_id);
  }
  hashIndex = { at: Date.now(), byHash };
  return byHash;
}

export async function contactSuggestionsFor(viewer: Viewer, rawHashes: unknown): Promise<AppSuggestionContacts> {
  const admin = createServiceClient();
  if (!admin || viewer.profile.role !== "player") return { items: [] };
  const hashes = cleanHashes(rawHashes);
  if (hashes.length === 0) return { items: [] };
  const me = viewer.profile.id;
  const index = await accountHashes(admin);
  const matched = new Set<string>();
  for (const h of hashes) {
    const id = index.get(h);
    if (id && id !== me) matched.add(id);
  }
  if (matched.size === 0) return { items: [] };
  const facts = await factsFor(admin, me);
  const { available, ranked } = await rankedFor(admin, rankingFacts(facts), { contacts: matched });
  if (!available) return { items: [] };
  return { items: await cardsFor(admin, ranked.filter((r) => !facts.hiddenIds.has(r.id)), facts.sentIds) };
}

// ---- The x ------------------------------------------------------------------

export async function hideSuggestionFor(viewer: Viewer, hiddenId: unknown): Promise<{ ok: boolean; stored: boolean }> {
  const admin = createServiceClient();
  if (!admin || !isUuid(hiddenId) || hiddenId === viewer.profile.id) return { ok: false, stored: false };
  const { error } = await admin
    .from("elite_suggestion_dismissals")
    .upsert({ viewer_id: viewer.profile.id, hidden_id: hiddenId }, { onConflict: "viewer_id,hidden_id", ignoreDuplicates: true });
  // before 111 the phone keeps its own x: the answer still says ok
  if (error) return { ok: missing111(error), stored: false };
  return { ok: true, stored: true };
}
