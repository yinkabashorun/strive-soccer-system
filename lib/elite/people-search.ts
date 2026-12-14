// SEARCH (Coach Yinka, Nov 30 2026, then Dec 7 2026: "players should be able
// to look up friends names and add by search").
//
// Before two letters are typed the search screen lists the player's own
// ACCEPTED FRIENDS, matched on the phone by this file (the server hands the
// phone the friends list: lib/elite/free-app-server.ts appFriendsFor). From
// two letters on it asks the server for every findable player
// (lib/elite/discovery.ts, app/api/app/free/search), which matches on the
// same rule. Pure, and shared with the phone ("@shared/people-search").
//
// A match: what was typed (the @ is optional, capitals do not matter) is
// the start of any word of the name ("Gary G.": "ga", "g"), of the whole
// name ("gary g"), or of the @username.
export type Person = {
  id: string;
  name: string; // "Gary G."
  initials: string;
  username: string | null;
  photo: string | null;
};

export const SEARCH_PLACEHOLDER = "Search players";
export const SEARCH_NONE = "No player by that name.";
export const SEARCH_EMPTY = "Type a name or @username to find any player.";
export const SEARCH_FRIENDS_TITLE = "Your friends";
export const SEARCH_ALL_TITLE = "Players";
// Before anything is typed (Dec 10 2026): the top of this week's public
// board, minus you and your friends.
export const SEARCH_SUGGESTED_TITLE = "Top players this week";
export const SUGGESTED_MAX = 10;

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9_.@ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function searchQuery(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return fold(raw).replace(/^@+/, "").replace(/\.+$/, "").trim();
}

export function personMatches(p: Pick<Person, "name" | "username">, query: string): boolean {
  const q = searchQuery(query);
  if (!q) return true;
  const name = fold(p.name).replace(/\./g, "");
  const words = name.split(" ").filter(Boolean);
  const user = p.username ? fold(p.username).replace(/^@+/, "") : "";
  return name.startsWith(q.replace(/\./g, "")) || words.some((w) => w.startsWith(q)) || (user !== "" && user.startsWith(q));
}

// Everyone who matches, by name (an empty search is the whole list).
export function matchPeople<T extends Pick<Person, "name" | "username">>(people: readonly T[], query: string): T[] {
  return people.filter((p) => personMatches(p, query)).sort((a, b) => a.name.localeCompare(b.name));
}
