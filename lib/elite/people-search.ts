// SEARCH YOUR FRIENDS (Coach Yinka, Nov 30 2026: "you can only find new
// people by link but once a friend is added there is a search bar to find
// those added friends").
//
// The list searched is the player's own ACCEPTED FRIENDS and nobody else:
// not clubmates, not anyone in the app. A new person is found only by
// their link (Send my link, the QR code, which carries the same link). The
// server hands the phone the friends list (lib/elite/free-app-server.ts
// appFriendsFor); this file decides, on the phone, who matches what was
// typed. Pure, and shared with the phone ("@shared/people-search").
//
// A match: what was typed (the @ is optional, capitals do not matter) is
// the start of any word of the friend's name ("Gary G.": "ga", "g"), of
// the whole name ("gary g"), or of their @username.
export type Person = {
  id: string;
  name: string; // "Gary G."
  initials: string;
  username: string | null;
  photo: string | null;
};

export const SEARCH_PLACEHOLDER = "Search your friends";
export const SEARCH_NONE = "No friend by that name.";
export const SEARCH_EMPTY = "Your friends show here once you add them. New friends come in through your link.";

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
