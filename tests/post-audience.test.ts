import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  AUDIENCES,
  DEFAULT_AUDIENCE,
  FEED_TABS,
  audienceOf,
  buildFeed,
  cleanAudience,
  clubTimeLine,
  inFeed,
  mayGiveProps,
  mayViewPhoto,
  mayViewProfile,
  onBoards,
  type PhotoViewer,
  type PostRow,
} from "@/lib/elite/tracker";
import { SEARCH_PLACEHOLDER, matchPeople, personMatches, searchQuery } from "@/lib/elite/people-search";
import { POST_INSTAGRAM_BUTTON, shareButtons } from "@/lib/elite/session-card";

// THE TWO FEEDS, WHO SEES A POST, CLUBMATES, AND SEARCH (Coach Yinka, Nov 30
// 2026):
//   - a toggle at the top of Friends, "Friends · Clubs" (TikTok's Following
//     and For You): Friends is your friends' posts and your own, Clubs is
//     your clubmates' posts, each saying its club, and your own
//   - joining a club makes no friends (tests/tracker-clubs.test.ts holds the
//     write side); clubmates see each other's posts that are for clubs
//   - "Who sees it" on a post: Friends and clubs (default), Friends only,
//     Clubs only; the time counts on every board as before
//   - search finds your ACCEPTED FRIENDS only; new people come in by link
//   - "Share to feed and Instagram" held off on a new post

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const code = (p: string) =>
  read(p)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1");
const fn = (src: string, from: string, to: string) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from) + 1));

const today = "2026-11-25"; // a Wednesday
const ME = "me";
const FRIEND = "friend";
const MATE = "mate"; // a clubmate, not a friend
const BOTH = "both"; // a friend who is also a clubmate
const STRANGER = "stranger";

function post(owner: string, audience: PostRow["audience"], over: Partial<PostRow> = {}): PostRow {
  return {
    id: `${owner}-${audience ?? "none"}`,
    profile_id: owner,
    trained_on: today,
    minutes: 45,
    kind: "training",
    created_at: `${today}T15:00:00.000Z`,
    photo_path: `${owner}/x.jpg`,
    caption: null,
    removed_at: null,
    proof: "clock",
    audience,
    ...over,
  };
}
const viewer = (over: Partial<PhotoViewer> = {}): PhotoViewer => ({
  id: ME,
  staff: false,
  friendIds: new Set([FRIEND, BOTH]),
  clubmateIds: new Set([MATE, BOTH]),
  unlocked: false,
  reported: new Set(),
  ...over,
});

describe("who sees a post", () => {
  it("four choices, Everyone first on the post screen; no audience is still Friends and clubs; anything else is refused", () => {
    expect(AUDIENCES.map((a) => [a.id, a.label])).toEqual([
      ["everyone", "Everyone"],
      ["all", "Friends and clubs"],
      ["friends", "Friends only"],
      ["clubs", "Clubs only"],
    ]);
    expect(DEFAULT_AUDIENCE).toBe("all");
    expect(cleanAudience(undefined)).toBe("all");
    expect(cleanAudience(null)).toBe("all");
    expect(cleanAudience("")).toBe("all");
    for (const a of ["everyone", "all", "friends", "clubs"]) expect(cleanAudience(a)).toBe(a);
    expect(audienceOf({ audience: "everyone" })).toBe("everyone");
    for (const bad of ["public", "ALL", 1, {}]) expect(cleanAudience(bad), String(bad)).toBeNull();
    // a post from before 096 reads as what it was: for friends and clubs
    expect(audienceOf({})).toBe("all");
    expect(audienceOf({ audience: null })).toBe("all");
    expect(audienceOf({ audience: "nonsense" })).toBe("all");
  });

  it("the matrix: a friend sees what is for friends, a clubmate what is for clubs", () => {
    const v = viewer();
    const sees = (owner: string, a: PostRow["audience"]) => mayViewPhoto(post(owner, a), v, today);
    // a friend
    expect([sees(FRIEND, "all"), sees(FRIEND, "friends"), sees(FRIEND, "clubs")]).toEqual([true, true, false]);
    // a clubmate who is not a friend
    expect([sees(MATE, "all"), sees(MATE, "friends"), sees(MATE, "clubs")]).toEqual([true, false, true]);
    // a friend who is also a clubmate: every one of the three
    expect([sees(BOTH, "all"), sees(BOTH, "friends"), sees(BOTH, "clubs")]).toEqual([true, true, true]);
    // nobody else, ever
    expect([sees(STRANGER, "all"), sees(STRANGER, "friends"), sees(STRANGER, "clubs")]).toEqual([false, false, false]);
    // the owner and the coaches always
    expect(mayViewPhoto(post(ME, "clubs"), v, today)).toBe(true);
    expect(mayViewPhoto(post(STRANGER, "friends"), viewer({ staff: true, friendIds: new Set(), clubmateIds: new Set() }), today)).toBe(true);
    // a viewer with no clubmates given reads as none
    expect(mayViewPhoto(post(MATE, "all"), viewer({ clubmateIds: undefined }), today)).toBe(false);
  });

  it("the old rules hold for both: removed, reported and older than the feed are gone; no lock", () => {
    const v = viewer({ reported: new Set(["mate-all"]) });
    expect(mayViewPhoto(post(MATE, "all"), v, today)).toBe(false);
    expect(mayViewPhoto(post(MATE, "clubs", { removed_at: "x" }), viewer(), today)).toBe(false);
    expect(mayViewPhoto(post(MATE, "clubs", { trained_on: "2026-11-18" }), viewer(), today)).toBe(false);
    expect(mayViewPhoto(post(MATE, "clubs", { trained_on: "2026-11-19" }), viewer(), today)).toBe(true);
    // open whether or not the viewer posted today (the lock came off Nov 30 2026)
    expect(mayViewPhoto(post(MATE, "clubs"), viewer({ unlocked: false }), today)).toBe(true);
  });

  it("props follow the same rule, and never on your own post", () => {
    const v = viewer();
    expect(mayGiveProps(post(MATE, "clubs"), v, today)).toBe(true);
    expect(mayGiveProps(post(MATE, "friends"), v, today)).toBe(false);
    expect(mayGiveProps(post(FRIEND, "clubs"), v, today)).toBe(false);
    expect(mayGiveProps(post(ME, "all"), v, today)).toBe(false);
  });

  it("only the photo's reach changes: the time counts on every board whoever it is for", () => {
    for (const a of ["all", "friends", "clubs"] as const) expect(onBoards(post(FRIEND, a)), a).toBe(true);
    // the board, a club's week and the matchup never read the audience
    for (const f of ["lib/elite/club-matchups-server.ts", "lib/elite/club-app.ts", "lib/elite/tracker-ranking.ts"]) {
      expect(code(f), f).not.toMatch(/audience/);
    }
    const srv = code("lib/elite/tracker-server.ts");
    expect(fn(srv, "export async function friendsWeekFor(", "\n}\n")).not.toMatch(/audience/);
    expect(fn(srv, "export async function myClubsFor(", "\n}\n")).not.toMatch(/audience/);
  });
});

describe("the two feeds", () => {
  const rows = [
    post(ME, "all"),
    post(ME, "clubs", { id: "me-clubs" }),
    post(ME, "friends", { id: "me-friends" }),
    post(FRIEND, "all"),
    post(FRIEND, "clubs"),
    post(MATE, "all"),
    post(MATE, "friends"),
    post(MATE, "clubs"),
    post(BOTH, "friends"),
    post(BOTH, "clubs"),
    post(STRANGER, "all"),
  ];
  const names = new Map([
    [ME, "Marcus B."],
    [FRIEND, "Diego R."],
    [MATE, "Kai M."],
    [BOTH, "Nico A."],
  ]);
  const clubOf = new Map([
    [MATE, "Renegados FC"],
    [BOTH, "Sunday Pickup"],
    [ME, "Renegados FC"],
  ]);

  it("two tabs, Friends first", () => {
    expect(FEED_TABS.map((t) => t.label)).toEqual(["Friends", "Clubs"]);
  });

  it("Friends: friends' posts for friends, and your own for friends", () => {
    const ids = buildFeed({ rows, viewer: viewer(), names, today }).map((c) => c.id).sort();
    expect(ids).toEqual(["both-friends", "friend-all", "me-all", "me-friends"].sort());
  });

  it("Clubs: clubmates' posts for clubs, each naming the club, and your own for clubs", () => {
    const cards = buildFeed({ rows, viewer: viewer(), names, today, feed: "clubs", clubOf });
    expect(cards.map((c) => c.id).sort()).toEqual(["both-clubs", "mate-all", "mate-clubs", "me-all", "me-clubs"].sort());
    for (const c of cards) {
      expect(c.state).toBe("open");
      if (c.state === "open") expect(c.club, c.id).toBe(clubOf.get(c.ownerId));
    }
    // the Friends feed names no club
    for (const c of buildFeed({ rows, viewer: viewer(), names, today })) if (c.state === "open") expect(c.club).toBeUndefined();
    // your own post carries who it is for; nobody else's does
    for (const c of cards) if (c.state === "open") expect(c.audience !== undefined, c.id).toBe(c.mine);
  });

  it("inFeed is the one selection, both feeds", () => {
    const v = viewer();
    expect(inFeed(post(BOTH, "friends"), v, "friends")).toBe(true);
    expect(inFeed(post(BOTH, "friends"), v, "clubs")).toBe(false);
    expect(inFeed(post(MATE, "all"), v, "friends")).toBe(false);
    expect(inFeed(post(FRIEND, "all"), v, "clubs")).toBe(false);
    expect(inFeed(post(STRANGER, "all"), v, "clubs")).toBe(false);
  });

  it("the server builds both from one read, and signs each photo once", () => {
    const srv = code("lib/elite/tracker-server.ts");
    const feed = fn(srv, "export async function feedFor(", "async function togetherOf(");
    expect(feed).toContain("const cards = buildFeed({ rows, viewer: photoViewer, names, today });");
    expect(feed).toContain('const clubCards = buildFeed({ rows, viewer: photoViewer, names, today, feed: "clubs", clubOf });');
    expect(feed).toContain("const photoViewer: PhotoViewer = { id: me.id, staff: false, friendIds, clubmateIds: mates.ids, unlocked, reported };");
    expect(feed).toContain("clubCards: clubCards.flatMap(view),");
    // the app's feed carries both
    const app = code("lib/elite/free-app-server.ts");
    expect(app).toContain("clubCards: feed.clubCards,");
    expect(app).toContain("clubCount: feed.clubCount,");
  });

  it("clubmates: current members of the viewer's own clubs, an ended club counts for nobody, never across a block", () => {
    const srv = code("lib/elite/tracker-server.ts");
    const mates = fn(srv, "export async function clubmatesOf(", "\n}\n");
    expect(mates).toContain('.eq("profile_id", profileId)');
    expect(mates).toContain(".filter((c) => !c.archived_at)");
    expect(mates).toContain("const blocks = await blocksWith(admin, profileId, [...byPerson.keys()]);");
    expect(mates).toContain("if (blockedEitherWay(blocks, profileId, id)) continue;");
    // the first club in the viewer's own order names the post
    expect(mates).toMatch(/\.order\("joined_at"\)/);
    // props, a profile, a club's photos all see clubmates the same way
    expect(fn(srv, "export async function postForViewer(", "\n}\n")).toContain("clubmateIds: mates.ids,");
    expect(fn(srv, "export async function profileFor(", "\n}\n")).toContain("clubmateIds,");
  });
});

describe("a clubmate's profile", () => {
  it("opens for a clubmate as for a friend, and never across a block", () => {
    const base = { viewerId: ME, staff: false, targetId: MATE, friendIds: new Set<string>(), clubmateIds: new Set([MATE]), blocks: [] };
    expect(mayViewProfile(base)).toBe(true);
    expect(mayViewProfile({ ...base, clubmateIds: new Set() })).toBe(false);
    expect(mayViewProfile({ ...base, clubmateIds: undefined })).toBe(false);
    expect(mayViewProfile({ ...base, blocks: [{ blocker: MATE, blocked: ME }] })).toBe(false);
  });
});

describe("club time on your own post", () => {
  const mine = { mine: true, kind: "training" as const, timed: true, minutes: 45, day: today };
  it("timed training this week, named with the first club", () => {
    expect(clubTimeLine(mine, "Renegados FC", today)).toBe("+45m for Renegados FC this week");
    expect(clubTimeLine({ ...mine, minutes: 75 }, "Renegados FC", today)).toBe("+1h 15m for Renegados FC this week");
  });
  it("never on gym, a typed length, someone else's post, last week, or with no club", () => {
    expect(clubTimeLine({ ...mine, kind: "gym" }, "Renegados FC", today)).toBeNull();
    expect(clubTimeLine({ ...mine, timed: false }, "Renegados FC", today)).toBeNull();
    expect(clubTimeLine({ ...mine, mine: false }, "Renegados FC", today)).toBeNull();
    expect(clubTimeLine({ ...mine, day: "2026-11-22" }, "Renegados FC", today)).toBeNull(); // last Sunday
    expect(clubTimeLine({ ...mine, day: "2026-11-23" }, "Renegados FC", today)).not.toBeNull(); // this Monday
    expect(clubTimeLine(mine, null, today)).toBeNull();
  });
  it("is gold under the player's own post, earned", () => {
    const cards = code("mobile/src/FeedCards.tsx");
    expect(cards).toMatch(/\{card\.mine && card\.clubLine \? \(\s*<Label size=\{13\} style=\{\{ color: color\.gold \}\}>/);
  });
});

describe("the post is stored with who it is for", () => {
  it("096 is additive: one column, a default of all, a check, nothing dropped", () => {
    const sql = read("supabase/migrations/096_post_audience.sql").replace(/--.*$/gm, "");
    expect(sql).toContain("add column if not exists audience text not null default 'all'");
    expect(sql).toContain("check (audience in ('all', 'friends', 'clubs'))");
    expect(sql).not.toMatch(/\bdrop\b|\bupdate\b|\bdelete\b|policy/i);
  });

  it("every writer of a post names it, and every reader reads it", () => {
    const srv = code("lib/elite/tracker-server.ts");
    expect(srv).toMatch(/const POST_COLUMNS = "[^"]*, audience";/);
    expect(fn(srv, "export async function savePost(", "\n}\n")).toContain("audience: input.audience ?? DEFAULT_AUDIENCE,");
    expect(fn(srv, "export async function attachSessionPhoto(", "\n}\n")).toContain("audience: input.audience ?? DEFAULT_AUDIENCE");
    expect(code("lib/elite/training-clock-server.ts")).toContain("audience: input.audience ?? DEFAULT_AUDIENCE,");
    for (const f of ["app/api/elite/tracker/post/route.ts", "app/api/app/free/clock/finish/route.ts"]) {
      expect(code(f), f).toContain('const audience = cleanAudience(form.get("audience"));');
      expect(code(f), f).toContain("if (audience === null) return no(");
    }
  });

  it("a post for clubs only tells no friend (they could not open it)", () => {
    const n = code("lib/elite/free-notices-server.ts");
    const post = fn(n, "export async function noticeFriendPost(", "\n}\n");
    expect(post.indexOf("if (!reachesFriends(post.audience ?? DEFAULT_AUDIENCE)) return 0;")).toBeGreaterThan(-1);
    expect(post.indexOf("if (!reachesFriends(")).toBeLessThan(post.indexOf("friendIdsOf("));
  });

  it("the phone sends it, keeps it with a waiting post, and lands on the feed it is in", () => {
    const core = code("mobile/src/clock-core.ts");
    expect(core).toContain("audience: p.audience ?? DEFAULT_AUDIENCE,");
    const screen = code("mobile/app/post.tsx");
    expect(screen).toContain("await sendClock(kind, caption, less, audience)");
    expect(screen).toContain("await postTraining({ photo, session, caption, audience })");
    expect(screen.match(/setFeedTab\(landingTab\(audience\)\);/g)).toHaveLength(2);
    // one row, a tap opens the iPhone's own sheet; shown to every player,
    // the club choices only to a player in a club (Dec 10 2026)
    expect(screen.match(/<AudienceRow audience=\{audience\} onPick=\{setAudience\} inClub=\{inClub\} \/>/g)).toHaveLength(2);
    expect(screen.match(/useState<Audience>\([^)]*PICK_DEFAULT_AUDIENCE\)/g)).toHaveLength(2);
    expect(screen).toContain("const inClub = (feed?.clubCount ?? 0) > 0;");
    expect(screen).toContain("title: AUDIENCE_ROW,");
  });
});

// SEARCH: friends before two letters are typed, then every findable player
// (Coach Yinka, Dec 7 2026; the who is held in tests/discovery.test.ts)
describe("search: your friends first, then any findable player", () => {
  const people = [
    { id: "1", name: "Diego R.", username: "diego.r9" },
    { id: "2", name: "Nico A.", username: "nico_a" },
    { id: "3", name: "Jalen T.", username: null },
    { id: "4", name: "Ana Lucia M.", username: "analu" },
  ];
  it("the start of any word of the name, the whole name, or the @username", () => {
    expect(matchPeople(people, "ni").map((p) => p.id)).toEqual(["2"]);
    expect(matchPeople(people, "NICO a").map((p) => p.id)).toEqual(["2"]);
    expect(matchPeople(people, "lu").map((p) => p.id)).toEqual(["4"]);
    expect(matchPeople(people, "@diego.r").map((p) => p.id)).toEqual(["1"]);
    expect(matchPeople(people, "r").map((p) => p.id)).toEqual(["1"]); // "R." is a word of Diego's name
    expect(matchPeople(people, "nico_").map((p) => p.id)).toEqual(["2"]);
    expect(matchPeople(people, "iego")).toEqual([]); // never the middle of a word
    expect(matchPeople(people, "zz")).toEqual([]);
    // an empty search is everyone, by name
    expect(matchPeople(people, "  ").map((p) => p.name)).toEqual(["Ana Lucia M.", "Diego R.", "Jalen T.", "Nico A."]);
    expect(searchQuery("  @@Nico  ")).toBe("nico");
    expect(personMatches({ name: "Jalen T.", username: null }, "@")).toBe(true);
    expect(SEARCH_PLACEHOLDER).toBe("Search players");
  });

  it("the friends list is the caller's accepted friends and nobody else; anyone else comes from the search route", () => {
    const app = code("lib/elite/free-app-server.ts");
    const friends = fn(app, "export async function appFriendsFor(", "\n}\n");
    expect(friends).toContain("const ids = await friendIdsOf(admin, viewer.profile.id);");
    expect(friends).not.toMatch(/clubmates|club_members|ilike|\.like\(|elite_profiles/);
    const route = code("app/api/app/free/friends/route.ts");
    expect(route).toContain('appRoute({ name: "free-friends", access: "free_app" }, async ({ viewer }) => appFriendsFor(viewer))');
    // the screen: friends matched on the phone before two letters, the
    // server's search from two letters on, and a tap opens a profile
    const screen = code("mobile/app/search.tsx");
    expect(screen).toContain("const mine = matchPeople(all, query);");
    expect(screen).toContain("const found = useSearch(query);");
    expect(screen).toContain("const typed = searchQuery(query).length >= SEARCH_MIN_CHARS;");
    expect(screen).toContain("router.push(`/player/${id}` as Href)");
    expect(screen).toContain("await requestFriendById(id)");
    expect(screen).toMatch(/<FormScreen\b/);
    expect(existsSync(join(root, "mobile/app/friend/add.tsx"))).toBe(false);
  });
});

describe("the Friends tab", () => {
  const friends = code("mobile/app/(free)/friends.tsx");
  it("two feeds at the top, remembered on the phone, and the search under them on Friends", () => {
    expect(friends).toContain("{f.clubCards !== undefined ? <FeedTabs tab={tab} onPick={setTab} /> : null}");
    expect(friends).toContain('{!clubsFeed ? <SearchBar onPress={() => router.push("/search")} /> : null}');
    // search shows for a player with no friends yet: it finds any player
    expect(friends).not.toContain("f.friendCount > 0 ? <SearchBar");
    expect(friends).toContain("const shown = f ? (clubsFeed ? f.clubCards ?? [] : f.cards) : [];");
    const tab = code("mobile/src/feed-tab.ts");
    expect(tab).toContain('export const FEED_TAB_KEY = "strive.feed-tab";');
    expect(tab).toContain("cleanFeedTab(await AsyncStorage.getItem(FEED_TAB_KEY))");
    expect(tab).toContain("void AsyncStorage.setItem(FEED_TAB_KEY, next)");
  });

  it("the quieter invite: one row with one or two friends; one line under a first post, once ever; nothing pops up", () => {
    expect(friends).toContain("const squadLine = squadRow(f.squad, f.friendCount);");
    expect(friends).toContain("{c.state === \"open\" && c.mine && squadNudge ? (");
    expect(friends).toContain("void claimFirstPostInvite({ justPosted: true, ownPosts: own.size })");
    const claim = code("mobile/src/first-post-invite.ts");
    expect(claim).toContain('export const FIRST_POST_INVITE_KEY = "strive.first-post-invite";');
    expect(claim.indexOf("AsyncStorage.getItem(FIRST_POST_INVITE_KEY)")).toBeLessThan(claim.indexOf("AsyncStorage.setItem(FIRST_POST_INVITE_KEY"));
    expect(friends).not.toMatch(/Alert\.|<Modal\b/);
    // the squad card itself is still drawn in one place
    expect(friends.match(/<SquadCard\b/g)).toHaveLength(1);
  });
});

describe("Share to feed and Instagram, held off on a new post", () => {
  it("one switch, off; the post screen shows Share to feed alone", () => {
    expect(POST_INSTAGRAM_BUTTON).toBe(false);
    expect(shareButtons({ instagram: true })).toEqual(["feed"]);
  });
});

describe("the words", () => {
  it("no copy says joining a club makes friends any more", () => {
    const files = ["lib/elite/tracker.ts", "mobile/app/club/start.tsx", "components/elite/ClubsSection.tsx", "components/elite/ClubsAdmin.tsx", "components/elite/ClubScreen.tsx"];
    for (const f of files) expect(read(f), f).not.toMatch(/becomes? friends with every|friends with everyone (in|on) (the|it)|everyone in the club becomes friends/i);
    for (const f of readdirSync(join(root, "mobile/app/club"))) {
      if (f.endsWith(".tsx")) expect(read(`mobile/app/club/${f}`), f).not.toMatch(/become friends|becomes friends/);
    }
  });
});
