import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  DISCOVERY_DETAIL,
  DISCOVERY_ROW,
  PUBLIC_BOARD_CAP,
  PUBLIC_BOARD_EMPTY,
  PUBLIC_BOARD_HIDDEN,
  PUBLIC_BOARD_NOTE,
  PUBLIC_BOARD_TITLE,
  SEARCH_MIN_CHARS,
  SEARCH_RESULTS_MAX,
  cleanBoardTab,
  hiddenFromBoard,
  publicBoard,
  publicProfileLine,
  relationLabel,
  relationOf,
  searchKeeps,
  searchMatches,
  searchPattern,
  searchPick,
  type PublicEntry,
  type SearchCandidate,
  type SearchFacts,
} from "@/lib/elite/discovery";
import { mayViewAvatar, mayViewProfile, profileView } from "@/lib/elite/tracker";
import { discoverableAmong, missingDiscoveryColumn, readDiscoverable } from "@/lib/elite/discovery-read";
import { SEARCH_EMPTY, SEARCH_NONE, SEARCH_PLACEHOLDER } from "@/lib/elite/people-search";

// FIND ANYONE, THE PUBLIC BOARD AND THE SWITCH (Coach Yinka, Dec 7 2026:
// "players should be able to look up friends names and add by search, ...
// you can see anybody on the app and see how much they train and be able to
// add them off of their profile. and add a public leaderboard too").

const root = path.resolve(__dirname, "..");
const code = (p: string) => readFileSync(path.join(root, p), "utf8");

const ME = "me";
const facts = (over: Partial<SearchFacts> = {}): SearchFacts => ({
  viewerId: ME,
  friendIds: new Set(),
  requestedIds: new Set(),
  blocks: [],
  ...over,
});
const person = (id: string, fullName: string, over: Partial<SearchCandidate> = {}) => ({
  id,
  fullName,
  username: null as string | null,
  role: "player",
  discoverable: true,
  freeApp: true,
  shortName: fullName.split(" ")[0] + (fullName.includes(" ") ? ` ${fullName.split(" ").pop()![0]}.` : ""),
  ...over,
});

describe("who a search returns", () => {
  const diego = person("d", "Diego Rivera", { username: "diego.r9" });
  it("needs two characters, and matches the start of the first name, the last name, the whole name or the @username", () => {
    expect(SEARCH_MIN_CHARS).toBe(2);
    expect(searchMatches(diego, "d")).toBe(false);
    expect(searchMatches(diego, "di")).toBe(true);
    expect(searchMatches(diego, "riv")).toBe(true);
    expect(searchMatches(diego, "diego riv")).toBe(true);
    expect(searchMatches(diego, "@diego.r")).toBe(true);
    expect(searchMatches(diego, "iego")).toBe(false); // never the middle of a word
    expect(searchMatches(diego, "  ")).toBe(false);
  });

  it("never the viewer, never staff, never an account without the free app", () => {
    expect(searchKeeps(person(ME, "Marcus B"), facts())).toBe(false);
    expect(searchKeeps(person("c", "Coach Gary", { role: "coach" }), facts())).toBe(false);
    expect(searchKeeps(person("a", "Admin Yinka", { role: "admin" }), facts())).toBe(false);
    expect(searchKeeps(person("m", "Member Only", { freeApp: false }), facts())).toBe(false);
    expect(searchKeeps(diego, facts())).toBe(true);
  });

  it("never across a block, in either direction, friends included", () => {
    expect(searchKeeps(diego, facts({ blocks: [{ blocker: ME, blocked: "d" }] }))).toBe(false);
    expect(searchKeeps(diego, facts({ blocks: [{ blocker: "d", blocked: ME }] }))).toBe(false);
    expect(searchKeeps(diego, facts({ friendIds: new Set(["d"]), blocks: [{ blocker: "d", blocked: ME }] }))).toBe(false);
  });

  it("a player who switched discovery off is found only by a friend", () => {
    const hidden = person("h", "Hidden Player", { discoverable: false });
    expect(searchKeeps(hidden, facts())).toBe(false);
    expect(searchKeeps(hidden, facts({ friendIds: new Set(["h"]) }))).toBe(true);
  });

  it("friends first, then by name, 20 at most, each with Add, Requested or Friends", () => {
    const many = Array.from({ length: 30 }, (_, i) => person(`p${String(i).padStart(2, "0")}`, `Dan Player${String(i).padStart(2, "0")}`));
    const friend = person("f", "Dante Zed");
    const picked = searchPick([...many, friend, friend], "dan", facts({ friendIds: new Set(["f"]), requestedIds: new Set(["p00"]) }));
    expect(SEARCH_RESULTS_MAX).toBe(20);
    expect(picked).toHaveLength(20);
    expect(picked[0].id).toBe("f");
    expect(picked[0].relation).toBe("friends");
    expect(picked[1].relation).toBe("requested");
    expect(picked[2].relation).toBe("add");
    expect(picked.filter((p) => p.id === "f")).toHaveLength(1); // one row each
    expect(relationOf(ME, facts())).toBe("you");
    expect([relationLabel("add"), relationLabel("add", true), relationLabel("requested"), relationLabel("friends"), relationLabel("you")]).toEqual([
      "Add",
      "Add friend",
      "Requested",
      "Friends",
      null,
    ]);
  });

  it("what reaches the database pattern is letters, digits, spaces, dots and underscores only", () => {
    expect(searchPattern("Di")).toBe("di");
    expect(searchPattern("@Diego.R")).toBe("diego.r");
    expect(searchPattern('di"),role.eq.admin')).toBe("di role.eq.admin".replace(/[^a-z0-9 ._]/g, ""));
    expect(searchPattern('di"),x')).not.toMatch(/[",()*%]/);
    expect(searchPattern("d")).toBeNull();
    expect(searchPattern("%%")).toBeNull();
  });
});

describe("who may open a profile, and how much of it", () => {
  const base = { viewerId: ME, staff: false, targetId: "t", friendIds: new Set<string>(), clubmateIds: new Set<string>(), blocks: [] };
  it("the whole profile: yourself, a friend, a clubmate, a coach", () => {
    expect(profileView({ ...base, targetId: ME })).toBe("full");
    expect(profileView({ ...base, friendIds: new Set(["t"]) })).toBe("full");
    expect(profileView({ ...base, clubmateIds: new Set(["t"]) })).toBe("full");
    expect(profileView({ ...base, staff: true })).toBe("full");
  });
  it("the public card: any other player, while the owner is findable", () => {
    expect(profileView({ ...base, discoverable: true })).toBe("public");
    expect(mayViewProfile({ ...base, discoverable: true })).toBe(true);
    // the profile photo is on the public card: one rule with the profile
    expect(mayViewAvatar({ ...base, discoverable: true })).toBe(true);
  });
  it("nothing: discovery off falls back to the rule before, and the switch unread is off (fail closed)", () => {
    expect(profileView({ ...base, discoverable: false })).toBeNull();
    expect(profileView({ ...base })).toBeNull();
    expect(profileView({ ...base, discoverable: false, friendIds: new Set(["t"]) })).toBe("full");
  });
  it("nothing across a block, whatever else is true", () => {
    expect(profileView({ ...base, discoverable: true, blocks: [{ blocker: "t", blocked: ME }] })).toBeNull();
    expect(profileView({ ...base, friendIds: new Set(["t"]), blocks: [{ blocker: ME, blocked: "t" }] })).toBeNull();
  });

  it("the server never reads a training photo or a post for the public card", () => {
    const server = code("lib/elite/tracker-server.ts");
    const prof = server.slice(server.indexOf("export async function profileFor("), server.indexOf("const GRID_FETCH"));
    expect(prof).toContain("await Promise.all([discoverableAmong(admin, [targetId]), openPostsAmong(admin, [targetId])])");
    expect(prof).toContain("const discoverable = Boolean(disc?.ids.has(targetId));");
    expect(prof).toContain('const card = view === "public";');
    expect(prof).toContain("week: card");
    expect(prof).toContain("propsPost: card ? null : propsPost,");
    // the phone hides the grid and offers Add friend on the public card
    const screen = code("mobile/app/player/[id].tsx");
    expect(screen).toContain('const publicCard = p?.view === "public";');
    expect(screen).toContain("{publicProfileLine(p.first)}");
    expect(screen).toContain("await requestFriendById(p.id)");
    expect(publicProfileLine("Luca")).toBe("Add Luca as a friend to see Luca's training photos.");
  });
});

describe("the public board", () => {
  const e = (id: string, minutes: number, over: Partial<PublicEntry> = {}): PublicEntry => ({
    id,
    name: `Player ${id}`,
    minutes,
    discoverable: true,
    role: "player",
    freeApp: true,
    ...over,
  });

  it("ranks findable players by this week's timed minutes, one place each, a tie by name", () => {
    const rows = publicBoard([e("b", 60, { name: "Bea" }), e("a", 60, { name: "Al" }), e("c", 120, { name: "Cy" })], ME, []);
    expect(rows.map((r) => [r.place, r.id])).toEqual([
      [1, "c"],
      [2, "a"],
      [3, "b"],
    ]);
  });

  it("leaves out 0 minutes, discovery off, staff, accounts without the free app, and anyone across a block", () => {
    const rows = publicBoard(
      [e("ok", 30), e("zero", 0), e("off", 90, { discoverable: false }), e("coach", 90, { role: "coach" }), e("member", 90, { freeApp: false }), e("blocked", 90), e("blocker", 90)],
      ME,
      [
        { blocker: ME, blocked: "blocked" },
        { blocker: "blocker", blocked: ME },
      ]
    );
    expect(rows.map((r) => r.id)).toEqual(["ok"]);
    expect(rows[0].place).toBe(1); // no gap left where a blocked player was
  });

  it("top 5, then the player right above the viewer and the viewer", () => {
    const entries = Array.from({ length: 70 }, (_, i) => e(`p${String(i).padStart(2, "0")}`, 1000 - i));
    entries.push(e(ME, 5, { name: "Marcus B." }));
    const rows = publicBoard(entries, ME, []);
    expect(PUBLIC_BOARD_CAP).toBe(5);
    expect(rows).toHaveLength(7);
    expect(rows[5]).toMatchObject({ id: "p69", place: 70 });
    expect(rows[6]).toMatchObject({ id: ME, me: true, place: 71 });
  });

  it("a viewer who switched discovery off is not on it, and is told why", () => {
    const rows = publicBoard([e("a", 60), e(ME, 90, { discoverable: false })], ME, []);
    expect(rows.map((r) => r.id)).toEqual(["a"]);
    expect(hiddenFromBoard(false, 90)).toBe(true);
    expect(hiddenFromBoard(false, 0)).toBe(false);
    expect(hiddenFromBoard(true, 90)).toBe(false);
  });

  it("is added up from timed training only, gym never, every row read a page at a time", () => {
    const server = code("lib/elite/discovery-server.ts");
    const read = server.slice(server.indexOf("async function boardEntries("), server.indexOf("export async function publicBoardFor("));
    expect(read).toContain("everyRow<");
    expect(read).toContain('.eq("kind", "training")');
    expect(read).toContain('.neq("proof", TYPED)');
    expect(read).toContain('.order("id")');
    expect(read).toContain(".range(from, to)");
    expect(read).toContain(".gte(\"trained_on\", monday)");
  });

  it("the Week tab offers Friends · Everyone only once the server can say who is findable, remembered on the phone", () => {
    const week = code("mobile/app/(free)/my-week.tsx");
    expect(week).toContain("const everyoneOffered = pub.data?.available === true;");
    expect(week).toContain('const everyone = everyoneOffered && boardTab === "everyone";');
    expect(code("mobile/src/board-tab.ts")).toContain('export const BOARD_TAB_KEY = "strive.board-tab";');
    expect(cleanBoardTab("everyone")).toBe("everyone");
    expect(cleanBoardTab("nonsense")).toBe("friends");
    expect(cleanBoardTab(null)).toBe("friends");
  });
});

// A fake service client: every query chain answers with `res`.
function fakeAdmin(res: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  for (const k of ["select", "in", "eq", "update"]) chain[k] = () => chain;
  chain.maybeSingle = async () => res;
  chain.then = (ok: (v: unknown) => unknown) => Promise.resolve(res).then(ok);
  return { from: () => chain } as never;
}

describe("before migration 101 is applied: nobody is findable (fail closed)", () => {
  const missing = { code: "42703", message: 'column elite_profiles.discoverable does not exist' };
  it("knows the missing column", () => {
    expect(missingDiscoveryColumn(missing)).toBe(true);
    expect(missingDiscoveryColumn({ code: "PGRST204", message: "Could not find the 'discoverable' column" })).toBe(true);
    expect(missingDiscoveryColumn(null)).toBe(false);
  });
  it("reads nobody as findable, and says the switch is not available", async () => {
    const none = await discoverableAmong(fakeAdmin({ data: null, error: missing }), ["a", "b"]);
    expect(none.available).toBe(false);
    expect(none.ids.size).toBe(0);
    expect(await readDiscoverable(fakeAdmin({ data: null, error: missing }), "a")).toEqual({ available: false, on: false });
  });
  it("any other failed read makes nobody findable either", async () => {
    const failed = await discoverableAmong(fakeAdmin({ data: null, error: { code: "57014", message: "timeout" } }), ["a"]);
    expect(failed.ids.size).toBe(0);
  });
  it("after it, findable players are read as findable", async () => {
    const some = await discoverableAmong(fakeAdmin({ data: [{ id: "a" }], error: null }), ["a", "b"]);
    expect(some).toEqual({ available: true, ids: new Set(["a"]) });
    expect(await readDiscoverable(fakeAdmin({ data: { discoverable: false }, error: null }), "a")).toEqual({ available: true, on: false });
  });
  it("the switch is drawn only when it can be stored, on the phone and the website", () => {
    expect(code("mobile/app/settings.tsx")).toContain("{discovery.data?.available ? (");
    expect(code("app/(free)/log/settings/page.tsx")).toContain("discovery={discovery.available ? { on: discovery.on } : null}");
    expect(code("lib/elite/discovery-server.ts")).toContain("if (!all.available) return { available: false, board: [], hidden: false };");
  });
  it("the migration is additive, on by default, and drops nothing", () => {
    const sql = code("supabase/migrations/101_public_discovery.sql");
    const live = sql.replace(/--.*$/gm, "");
    expect(live).toContain("add column if not exists discoverable boolean not null default true");
    expect(live).not.toMatch(/\bdrop\b|\bdelete\b|policy/i);
  });
});

describe("the words", () => {
  it("short, plain, no em dash, and say the whole thing", () => {
    const words = [DISCOVERY_ROW, DISCOVERY_DETAIL, PUBLIC_BOARD_TITLE, PUBLIC_BOARD_EMPTY, PUBLIC_BOARD_HIDDEN, PUBLIC_BOARD_NOTE, SEARCH_PLACEHOLDER, SEARCH_NONE, SEARCH_EMPTY];
    for (const w of words) expect(w, w).not.toMatch(/[—–]|\bthey\b|\bthem\b|\btheir\b|\bAI\b/);
    expect(DISCOVERY_ROW).toBe("Show me in search and on the leaderboard");
    expect(SEARCH_PLACEHOLDER).toBe("Search players");
  });
  it("the Privacy Policy says who can find you, what they see, and how to turn it off", () => {
    const privacy = code("app/privacy/page.tsx").replace(/\s+/g, " ");
    expect(privacy).toContain("Finding players:");
    expect(privacy).toContain("NOT LAWYER-READ");
    expect(privacy).toContain("{DISCOVERY_ROW}");
    expect(code("app/parents/page.tsx")).toContain("{DISCOVERY_ROW}");
  });
});
