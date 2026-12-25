// SUGGESTED FOR YOU (Coach Yinka, Dec 24 2026: friend suggestions like
// Instagram's, "it should show any contacts that alr have the app", "forget
// about the 2 years of age who cares they dont have to accept", and a zip
// code asked once).
//
// Who is suggested, in order:
//   1. contacts who already have the app (matched by scrambled numbers and
//      emails: nothing about a contact is kept)
//   2. friends of friends ("Friends with Diego and 2 more")
//   3. clubmates (the club's name)
//   4. near you, by zip code (within NEAR_MILES; never the zip, town or
//      distance)
//   5. top players this week
// Never: yourself, a friend, anyone with a friend request waiting either
// way, anyone across a block, anyone who switched off "Show me in search"
// (101), anyone you hid with the x, staff. No age rule (his word).
//
// Pure, no imports from the server, shared with the phone
// ("@shared/suggestions"). Every number is one constant the owner can change.

// ---- The numbers ----------------------------------------------------------

// The row on Friends shows this many at most.
export const SUGGESTION_ROW_MAX = 15;
// "See all" loads this many a page.
export const SUGGESTIONS_PAGE = 20;
// The server ranks at most this many in all for one viewer.
export const SUGGESTIONS_MAX = 200;
// "Near you": the two zip codes' centres within this many miles.
export const NEAR_MILES = 25;
// Fewer friends than this: the row always sits under Start training.
export const FEW_FRIENDS = 5;
// With more friends, the row sits after this many feed posts, and only when
// it has someone the phone has not shown before.
export const FEED_SLOT_AFTER = 3;
// The phone reads the list again when it is older than this on reopening.
export const SUGGESTIONS_STALE_MS = 3 * 60 * 60 * 1000;
// "Remind me tomorrow": asked again after this long.
export const ZIP_SNOOZE_MS = 24 * 60 * 60 * 1000;
// Contacts: at most this many scrambled entries in one request.
export const CONTACT_HASHES_MAX = 4000;

// ---- The words ------------------------------------------------------------

export const SUGGESTED_TITLE = "Suggested for you";
export const SEE_ALL = "See all";
export const FROM_CONTACTS = "From your contacts";
export const MAY_KNOW = "People you may know";
export const FIND_CONTACTS = "Find friends from my contacts";
export const FIND_CONTACTS_LINE = "See which of your contacts already train on Strive Soccer.";
export const NO_CONTACT_MATCHES = "None of your contacts are on Strive Soccer yet. Invite your friends from your contacts.";
export const SUGGESTIONS_EMPTY = "No suggestions right now. Check back after your friends add more friends.";
export const HIDE_SUGGESTION = "Hide";
export const REASON_CONTACT = "In your contacts";
export const REASON_NEAR = "Near you";
export const REASON_TOP = "Top player this week";

// The reason under a friend of friends, named by a mutual friend.
export function mutualReason(first: string, more: number): string {
  if (more <= 0) return `Friends with ${first}`;
  return `Friends with ${first} and ${more} more`;
}

// ZIP CODE: asked once (sign-up, the pop-up, Settings).
export const ZIP_TITLE = "What's your zip code?";
export const ZIP_LINE = "We use it to find players near you. Nobody sees it.";
export const ZIP_ROW = "Zip code";
export const ZIP_NOT_SET = "Not set";
export const ZIP_SAVE = "Save";
export const ZIP_LATER = "Remind me tomorrow";
export const ZIP_NEVER = "Never";
export const ZIP_SKIP = "Skip";
export const ZIP_REMOVE = "Remove my zip code";
export const ZIP_BAD = "Type the 5 digits of your zip code.";
// a 5-digit number that is not a real US zip (zip-place.ts)
export const ZIP_UNKNOWN = "We couldn't find that zip code. Check the 5 digits and try again.";
// while the town is being looked up
export const ZIP_CHECKING = "Checking your zip code...";
export const ZIP_SAVE_ERROR = "That didn't save. Try again in a minute.";

// A zip code as typed: 5 digits (a ZIP+4 keeps its first five), or null.
export function cleanZip(raw: unknown): string | null {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const s = String(raw).trim();
  const m = /^(\d{5})(?:-?\d{4})?$/.exec(s);
  return m ? m[1] : null;
}

// ---- Distance -------------------------------------------------------------

export type LatLng = { lat: number; lng: number };

// Miles between two points on the earth (the haversine formula).
export function milesBetween(a: LatLng, b: LatLng): number {
  const R = 3958.8;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function isNear(a: LatLng | null | undefined, b: LatLng | null | undefined, miles: number = NEAR_MILES): boolean {
  if (!a || !b) return false;
  return milesBetween(a, b) <= miles;
}

// ---- The zip pop-up ---------------------------------------------------------

export type ZipPromptFacts = {
  available: boolean; // 111 applied and the row read
  zip: string | null;
  after: string | null; // "Remind me tomorrow": not before this time
  never: boolean;
};

// Is the pop-up due now? Not before 111, never with a zip, never after
// "Never", and not until "Remind me tomorrow" runs out.
export function zipPromptDue(f: ZipPromptFacts, nowMs: number): boolean {
  if (!f.available || f.zip || f.never) return false;
  if (f.after) {
    const t = Date.parse(f.after);
    if (Number.isFinite(t) && t > nowMs) return false;
  }
  return true;
}

// The time "Remind me tomorrow" asks again.
export function snoozeUntil(nowMs: number): string {
  return new Date(nowMs + ZIP_SNOOZE_MS).toISOString();
}

// ---- Contacts: scrambled on the phone ------------------------------------

// A phone number as 10 US digits (a leading 1 dropped), or null.
export function contactPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let d = raw.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  return d.length === 10 ? d : null;
}

// An email in lower case with the spaces gone, or null.
export function contactEmail(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const e = raw.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

// What is scrambled: "phone:5715550142" or "email:diego@example.com", so a
// number and an email can never be mistaken for each other.
export function contactKey(kind: "phone" | "email", raw: string | null | undefined): string | null {
  const v = kind === "phone" ? contactPhone(raw) : contactEmail(raw);
  return v ? `${kind}:${v}` : null;
}

// SHA-256 of a string (UTF-8), as 64 hex characters. Written out here so the
// phone and the server scramble the same way with no library.
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function utf8(s: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const n = s.charCodeAt(i + 1);
      if (n >= 0xdc00 && n <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (n - 0xdc00);
        i++;
      }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

export function sha256Hex(s: string): string {
  const bytes = utf8(s);
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  bytes.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255, (lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const W = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < bytes.length; off += 64) {
    for (let t = 0; t < 16; t++) {
      const j = off + t * 4;
      W[t] = (bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3];
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(W[t - 15], 7) ^ rotr(W[t - 15], 18) ^ (W[t - 15] >>> 3);
      const s1 = rotr(W[t - 2], 17) ^ rotr(W[t - 2], 19) ^ (W[t - 2] >>> 10);
      W[t] = (W[t - 16] + s0 + W[t - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = [H[0], H[1], H[2], H[3], H[4], H[5], H[6], H[7]];
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[t] + W[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }
  return Array.from(H, (x) => x.toString(16).padStart(8, "0")).join("");
}

export type RawContactPoints = {
  phoneNumbers?: { number?: string | null }[] | null;
  emails?: { email?: string | null }[] | null;
};

// Every contact's numbers and emails, scrambled, each once. Only these
// leave the phone.
export function contactHashes(contacts: readonly RawContactPoints[], max: number = CONTACT_HASHES_MAX): string[] {
  const out = new Set<string>();
  for (const c of contacts) {
    for (const p of c.phoneNumbers ?? []) {
      const k = contactKey("phone", p.number);
      if (k) out.add(sha256Hex(k));
    }
    for (const e of c.emails ?? []) {
      const k = contactKey("email", e.email);
      if (k) out.add(sha256Hex(k));
    }
    if (out.size >= max) break;
  }
  return [...out].slice(0, max);
}

// What the server takes from the phone: 64 hex characters each, no more
// than CONTACT_HASHES_MAX.
export function cleanHashes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out = new Set<string>();
  for (const h of raw) {
    if (typeof h === "string" && /^[0-9a-f]{64}$/.test(h)) out.add(h);
    if (out.size >= CONTACT_HASHES_MAX) break;
  }
  return [...out];
}

// ---- Who is suggested, and in what order ---------------------------------

export type SuggestionReason = "contact" | "mutual" | "club" | "near" | "top";
const REASON_ORDER: SuggestionReason[] = ["contact", "mutual", "club", "near", "top"];

// One player the server read, before the rules decide.
export type SuggestionCandidate = {
  id: string;
  role: string; // "player", or staff
  freeApp: boolean;
  discoverable: boolean;
  contact: boolean;
  mutual: string[]; // the first names of the viewer's friends who are this player's friends, best known first
  club: string | null; // a club the two share, the viewer's first
  near: boolean;
  topRank: number | null; // place on this week's public board, 1 is top
  weekMinutes: number;
};

export type SuggestionFacts = {
  viewerId: string;
  friendIds: ReadonlySet<string>;
  pendingIds: ReadonlySet<string>; // a request waiting, either way
  blockedIds: ReadonlySet<string>; // a block, either way
  hiddenIds: ReadonlySet<string>; // the viewer's x
};

export function suggestionKeeps(c: SuggestionCandidate, f: SuggestionFacts): boolean {
  if (c.id === f.viewerId) return false;
  if (c.role !== "player" || !c.freeApp || !c.discoverable) return false;
  if (f.friendIds.has(c.id) || f.pendingIds.has(c.id) || f.blockedIds.has(c.id) || f.hiddenIds.has(c.id)) return false;
  return true;
}

export function bestReason(c: SuggestionCandidate): SuggestionReason | null {
  for (const r of REASON_ORDER) {
    if (r === "contact" && c.contact) return r;
    if (r === "mutual" && c.mutual.length > 0) return r;
    if (r === "club" && c.club) return r;
    if (r === "near" && c.near) return r;
    if (r === "top" && c.topRank !== null) return r;
  }
  return null;
}

export function reasonLine(c: SuggestionCandidate, r: SuggestionReason): string {
  if (r === "contact") return REASON_CONTACT;
  if (r === "mutual") return mutualReason(c.mutual[0], c.mutual.length - 1);
  if (r === "club") return c.club ?? REASON_TOP;
  if (r === "near") return REASON_NEAR;
  return REASON_TOP;
}

export type Ranked<T> = T & { reason: SuggestionReason; line: string };

// Everyone kept, best first: by reason (contacts, friends of friends,
// clubmates, near, top), then more friends in common, then the higher place
// on the board, then more training this week, then the id so the order never
// changes between two reads.
export function rankSuggestions<T extends SuggestionCandidate>(candidates: readonly T[], f: SuggestionFacts, max: number = SUGGESTIONS_MAX): Ranked<T>[] {
  const seen = new Set<string>();
  const kept: Ranked<T>[] = [];
  for (const c of candidates) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    if (!suggestionKeeps(c, f)) continue;
    const reason = bestReason(c);
    if (!reason) continue;
    kept.push({ ...c, reason, line: reasonLine(c, reason) });
  }
  return kept
    .sort(
      (a, b) =>
        REASON_ORDER.indexOf(a.reason) - REASON_ORDER.indexOf(b.reason) ||
        b.mutual.length - a.mutual.length ||
        (a.topRank ?? 1e9) - (b.topRank ?? 1e9) ||
        b.weekMinutes - a.weekMinutes ||
        a.id.localeCompare(b.id)
    )
    .slice(0, max);
}

// ---- Where the row sits on Friends ---------------------------------------

export type RowPlace = "top" | "feed" | "none";

// Fewer than FEW_FRIENDS friends: always under Start training. Otherwise
// between feed posts (after FEED_SLOT_AFTER), and only when the row has
// someone this phone has not shown before.
export function suggestionPlace(friendCount: number, shown: number, unseen: number): RowPlace {
  if (shown === 0) return "none";
  if (friendCount < FEW_FRIENDS) return "top";
  return unseen > 0 ? "feed" : "none";
}

// Is the list old enough to read again (the app coming back to the front)?
export function suggestionsStale(readAt: number, nowMs: number): boolean {
  return nowMs - readAt >= SUGGESTIONS_STALE_MS;
}
