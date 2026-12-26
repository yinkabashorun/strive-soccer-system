// FIND ANYONE, AND THE PUBLIC BOARD (Coach Yinka, Dec 7 2026: "players
// should be able to look up friends names and add by search, ... you can see
// anybody on the app and see how much they train and be able to add them off
// of their profile. and add a public leaderboard too").
//
// This reverses three earlier rules: new people came only by link or QR code
// (Nov 30), a profile opened only for friends, clubmates and coaches, and no
// player was ranked on an app-wide board of names (Nov 19). What stays:
//   - posts keep their audience: friends and clubmates only (mayViewPhoto)
//   - a block either way hides each from the other everywhere
//   - a friend is still made only when the other player accepts (072)
//   - a player can switch all of this off for themselves (101 discoverable)
//
// Pure, and shared with the phone ("@shared/discovery"). Every number below is
// one constant the owner can change.

import { blockedEitherWay, friendsBoard, type Block, type BoardEntry, type BoardRow } from "./tracker";
import { personMatches, searchQuery } from "./people-search";

// ---- The numbers (defaults, Coach Yinka's to change) -------------------

// A search is asked of the server from this many characters typed.
export const SEARCH_MIN_CHARS = 2;
// At most this many players come back for one search.
export const SEARCH_RESULTS_MAX = 20;
// The public board lists this many, plus the player's own place below (top 5,
// his Dec 26 2026 word, the same as the friends board).
export const PUBLIC_BOARD_CAP = 5;
// Every account starts findable (101: discoverable default true).
export const DISCOVERY_DEFAULT = true;
// The public board is worked out at most this often, then kept (ms).
export const PUBLIC_BOARD_CACHE_MS = 60_000;

// ---- The words ----------------------------------------------------------

export const DISCOVERY_ROW = "Show me in search and on the leaderboard";
export const DISCOVERY_DETAIL = "Any player can find you by name or @username, see your training time, and see your posts.";
// PRIVATE ACCOUNT (104, Dec 10 2026): off by default. On, the posts you
// share with Everyone go to your friends and clubs only.
export const PRIVATE_ROW = "Private account";
export const PRIVATE_DETAIL = "Only your friends and clubs see your posts.";
// "Feature me on Strive's Instagram" (106, Dec 14 2026): the weekly top-5
// post (lib/elite/leaderboard-post.ts). Off until the player turns it on.
export const FEATURE_ROW = "Feature me on Strive's Instagram";
export const FEATURE_DETAIL = "If you make the weekly top 5, Strive can post your profile photo, name, @username and training time on Instagram. Turn it off anytime. Under 18? Talk to a parent about it.";
export const DISCOVERY_SAVE_ERROR = "That could not be saved. Try again in a minute.";

export const BOARD_TABS = [
  { id: "friends", label: "Friends" },
  { id: "everyone", label: "Everyone" },
] as const;
export type BoardTab = (typeof BOARD_TABS)[number]["id"];
export function cleanBoardTab(raw: unknown): BoardTab {
  return raw === "everyone" ? "everyone" : "friends";
}

export const PUBLIC_BOARD_TITLE = "Top players this week";
export const PUBLIC_BOARD_EMPTY = "Nobody has timed any training this week yet. Start the clock and take the top spot.";
export const PUBLIC_BOARD_HIDDEN = "You're not on this board. Turn on Show me in search and on the leaderboard in Settings.";
export const PUBLIC_BOARD_NOTE = "Timed training only. It starts over every Monday.";

// The button beside a player, in search and on a profile.
export type Relation = "you" | "friends" | "requested" | "add" | "none";
export const ADD_LABEL = "Add";
export const ADD_FRIEND_LABEL = "Add friend";
export const REQUESTED_LABEL = "Requested";
export const FRIENDS_LABEL = "Friends";

export function relationLabel(r: Relation, long = false): string | null {
  if (r === "add") return long ? ADD_FRIEND_LABEL : ADD_LABEL;
  if (r === "requested") return REQUESTED_LABEL;
  if (r === "friends") return FRIENDS_LABEL;
  return null;
}

// The line under a profile a player sees without being friends: what adding
// them opens, said with their name.
export function publicProfileLine(first: string): string {
  return `Add ${first} as a friend to see ${first}'s training photos.`;
}
export const PROFILE_PRIVATE_TITLE = "Not here";
export const PROFILE_PRIVATE_LINE = "Only friends see this profile.";

// ---- Who a search may return --------------------------------------------

// One player as the server read them, before the rules below decide.
export type SearchCandidate = {
  id: string;
  fullName: string; // matched on, never sent: the phone gets the short name
  username: string | null;
  role: string; // "player", or staff
  discoverable: boolean; // 101; false when it cannot be read
  freeApp: boolean; // has the free app (a free-app account)
};

export type SearchFacts = {
  viewerId: string;
  friendIds: ReadonlySet<string>;
  requestedIds: ReadonlySet<string>; // requests the viewer sent, still waiting
  blocks: Block[];
};

// What a search keeps: never the viewer, never staff, never a player without
// the free app, never across a block, and never a player who switched
// discovery off, unless that player is already the viewer's friend (friends
// were always found by the search for friends; switching off hides a player
// from strangers only). Then it must match what was typed: the start of the
// first name, the last name, the whole name, or the @username. Friends come
// first, then by name; SEARCH_RESULTS_MAX at most.
export function searchKeeps(c: SearchCandidate, f: SearchFacts): boolean {
  if (c.id === f.viewerId) return false;
  if (c.role !== "player" || !c.freeApp) return false;
  if (blockedEitherWay(f.blocks, f.viewerId, c.id)) return false;
  return c.discoverable || f.friendIds.has(c.id);
}

export function searchMatches(c: Pick<SearchCandidate, "fullName" | "username">, raw: string): boolean {
  const q = searchQuery(raw);
  if (q.length < SEARCH_MIN_CHARS) return false;
  return personMatches({ name: c.fullName, username: c.username }, q);
}

export function relationOf(id: string, f: SearchFacts): Relation {
  if (id === f.viewerId) return "you";
  if (f.friendIds.has(id)) return "friends";
  if (f.requestedIds.has(id)) return "requested";
  return "add";
}

export function searchPick<T extends SearchCandidate & { shortName: string }>(
  candidates: readonly T[],
  raw: string,
  f: SearchFacts,
  max: number = SEARCH_RESULTS_MAX
): (T & { relation: Relation })[] {
  const seen = new Set<string>();
  return candidates
    .filter((c) => {
      if (seen.has(c.id)) return false;
      seen.add(c.id);
      return searchKeeps(c, f) && searchMatches(c, raw);
    })
    .map((c) => ({ ...c, relation: relationOf(c.id, f) }))
    .sort(
      (a, b) =>
        Number(b.relation === "friends") - Number(a.relation === "friends") ||
        a.shortName.localeCompare(b.shortName) ||
        a.id.localeCompare(b.id)
    )
    .slice(0, max);
}

// The search typed, made safe for a database pattern: only letters, digits,
// spaces, dots and underscores ever reach it (searchQuery has already folded
// it), and the characters PostgREST reads in a filter list are gone.
export function searchPattern(raw: string): string | null {
  const q = searchQuery(raw).replace(/[^a-z0-9 ._]/g, "").replace(/\s+/g, " ").trim();
  return q.length >= SEARCH_MIN_CHARS ? q : null;
}

// ---- The public board ---------------------------------------------------

// One player who trained this week, as the server read them.
export type PublicEntry = BoardEntry & { discoverable: boolean; role: string; freeApp: boolean };

// Every findable player with timed training this week (gym and typed time
// were left out when the minutes were added up: onBoards in tracker.ts),
// ranked like the friends board (most first, a tie by name, one place each),
// top PUBLIC_BOARD_CAP, and the viewer's own row under it when they are on
// the board lower down. Nobody with 0 minutes, nobody across a block, no
// staff, nobody who switched discovery off. The viewer is on it only when
// they are findable themselves: a hidden player's place would be one that
// nobody else sees.
export function publicBoard(entries: readonly PublicEntry[], viewerId: string, blocks: Block[], cap: number = PUBLIC_BOARD_CAP): BoardRow[] {
  const kept = entries.filter(
    (e) => e.minutes > 0 && e.discoverable && e.role === "player" && e.freeApp && (e.id === viewerId || !blockedEitherWay(blocks, viewerId, e.id))
  );
  // blocked players are taken out before the places are counted, so the
  // board the viewer sees has no gaps in it
  return friendsBoard(
    kept.map(({ id, name, minutes, starred, photo }) => ({ id, name, minutes, starred, photo })),
    viewerId,
    cap
  );
}

// Is the viewer missing from the board only because they are hidden?
export function hiddenFromBoard(viewerDiscoverable: boolean, viewerMinutes: number): boolean {
  return !viewerDiscoverable && viewerMinutes > 0;
}
