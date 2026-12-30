// The Clubs tab and a club's page in the iPhone app, brought up to the
// walkthrough film (Nov 29 2026, marketing/app-redesign/film: film.html
// #clubs and #club, film.src.js clubs()). What holds here is what a reader
// of the screens cannot check by looking once: every motion has a Reduce
// Motion version, every number on the page is the club's own (none of the
// film's example numbers), the film's pieces are where the film put them,
// and the feed's lock still decides which training photos are drawn.
// The pure rules are tested in mobile/tests/club-view.test.ts.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const read = (f: string) => readFileSync(path.join(root, f), "utf8");
// a source with its line comments taken out
const code = (f: string) =>
  read(f)
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join("\n");

// THE CREW HOME (121, Dec 28 2026): the tab opens into your crew; what
// the tab draws is clubs.tsx and the crew home it holds
const tab = code("mobile/app/(free)/clubs.tsx") + "\n" + code("mobile/src/CrewHome.tsx") + "\n" + code("mobile/src/CrewChat.tsx");
const page = code("mobile/app/club/[id]/index.tsx");
const motion = code("mobile/src/ClubMotion.tsx");
const parts = code("mobile/src/ClubParts.tsx");
const view = code("mobile/src/club-view.ts");
const crest = code("mobile/src/Crest.tsx");
const matchup = code("mobile/src/MatchupCard.tsx");
const screens = [tab, page, motion, parts, view, crest, matchup];

describe("the motion", () => {
  it("has a Reduce Motion version for every piece: a fade, no travel and no scale", () => {
    for (const fn of ["PopIn", "Rise", "SplitBar"]) {
      const body = motion.slice(motion.indexOf(`export function ${fn}(`), motion.indexOf("\n}\n", motion.indexOf(`export function ${fn}(`)));
      expect(body, fn).toContain("useReducedMotion()");
    }
    expect(motion).toMatch(/reduce \? \{ opacity: p\.value \} : \{ opacity: Math\.min\(1, p\.value \* 2\), transform: \[\{ scale:/);
    expect(motion).toMatch(/reduce \? \{ opacity: p\.value \} : \{ opacity: p\.value, transform: \[\{ translateY:/);
    // a number is simply its number
    expect(motion).toContain("const [shown, setShown] = useState(still ? value : 0);");
    for (const src of [parts, matchup]) expect(src).toMatch(/still: reduce/);
    // the picture neither settles nor follows the page
    expect(page).toContain("if (!heroPhoto || reduce) return;");
    expect(page).toContain("if (reduce) return {};");
  });

  it("pops the cards in from 0.82 with the film's overshoot, one after another, quickly", () => {
    expect(motion).toContain("Easing.out(Easing.back(1.4))");
    expect(tab).toMatch(/<PopIn key=\{club\.id\} delay=\{staggerMs\(i, CLUB_MOTION\.cardStaggerMs\)\}>/);
  });

  it("settles the club's picture from 1.12 over 2.6 s, and counts the numbers up", () => {
    expect(page).toContain("useSharedValue(reduce ? 1 : CLUB_MOTION.heroZoomFrom)");
    expect(page).toContain("withTiming(1, { duration: CLUB_MOTION.heroZoomMs");
    expect(parts).toContain("useCountIn(stats.players");
    expect(parts).toContain("useCountIn(stats.weekMinutes");
    expect(parts).toContain("useCountIn(stats.perPlayer");
  });

  it("fills the matchup's bar and counts its times once the card is in view", () => {
    expect(page).toContain('<MatchupCard matchup={c.matchup} seen={sections.seen("matchup")} delay={sections.lead("matchup", ');
    expect(matchup).toContain("<SplitBar share={matchupSplit(matchup.mine.minutes, matchup.theirs.minutes)} go={seen}");
    expect(matchup).toContain("useCountIn(side.minutes, { go: seen, still: reduce, delay })");
  });
});

describe("the numbers", () => {
  it("are the club's own, never the film's examples", () => {
    for (const src of screens) {
      expect(src).not.toMatch(/\b214\b|2h 52m|\+205|Coach Yinka|Started by/);
    }
    expect(page).toContain("const stats = c ? clubStats(c) : null;");
    // per player is the matchup's own number while one is on
    expect(view).toContain('p.matchup.state === "on" && p.matchup.mine ? p.matchup.mine.minutes : null');
  });

  it("say the real number to a screen reader while they count", () => {
    expect(parts).toContain("says={`${stats.players} ");
    expect(parts).toContain("says={`${fmtDuration(stats.weekMinutes)} trained this week`}");
    expect(matchup).toContain("accessibilityLabel={`${side.name}: ${side.time} ${MATCHUP_PER_PLAYER}`}");
    // the crew goal says its line, the crew's week, as it is drawn
    expect(tab).toContain("accessibilityLabel={h.goal.line}");
  });

  it("the server sends the club's week minutes, and a coach's club is marked", () => {
    const server = code("lib/elite/club-app-server.ts");
    expect(server).toContain("weekMinutes: weekMinutesOf(c),");
    expect(server).toContain('...(c.kind === "coach" ? { byCoach: true } : {}),');
  });

  it("the gold is only for what was earned: a record week, and the player's own time", () => {
    expect(parts).toContain("gold={stats.record}");
    expect(page).toContain("style={m.you ? { color: color.gold } : null}");
  });
});

describe("the film's pieces, where the film put them", () => {
  it("the tab: the big title and the line under it", () => {
    // Crews for everyone, Team or Organization inside one (orgTabLabel)
    expect(tab).toContain("orgPageTitle(role,");
    expect(tab).toContain("Your crews, in one place.");
  });

  it("a crest wears the gold ring only for a club a coach made", () => {
    expect(tab).toContain("ring={crestRing(club.byCoach)}");
    expect(page).toContain("ring={crestRing(c.byCoach)}");
    expect(view).toContain('return byCoach ? "gold" : "plain";');
    expect(crest).toContain('ring === "gold" ? color.gold : RING_PLAIN');
  });

  it("the page: the full-width picture, then the numbers, the faces and Invite, then the matchup", () => {
    const at = (s: string) => {
      const i = page.indexOf(s);
      expect(i, s).toBeGreaterThan(-1);
      return i;
    };
    const order = [
      "<View style={[styles.hero, { height: heroH }]}>",
      "<StatsStrip stats={stats}",
      "<FacesRow members={c.members}",
      "Invite to the crew\"",
      "<MatchupCard matchup={c.matchup}",
      "Training this week",
    ].map(at);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // the logo leads, big and centred over the backdrop (Dec 5 2026)
    expect(page).toContain("const LOGO = 116;");
    expect(page).toContain("heroIn: { alignItems: \"center\", paddingHorizontal: 20, marginTop: -LOGO / 2, paddingBottom: 6 },");
    expect(page).not.toMatch(/hero: \{[^}]*marginHorizontal/);
    // faces 40 points, 10 into the one before
    expect(parts).toContain("size={40}");
    expect(parts).toContain("marginRight: -10");
    // the strip of training photos, 150 points tall
    expect(page).toContain("size={{ width: tileW, height: 150 }}");
  });

  it("Invite sends the club's code in the server's words (a team), or opens the crew's invite screen (120)", () => {
    expect(page).toContain("onPress={() => (c.team ? void Share.share({ message: c.share!.text }).catch(() => undefined) : router.push(`/club/${c.id}/invite` as Href))}");
    expect(page).toContain("{c.share ? (");
  });

  it("the training photos keep the feed's lock: a locked tile is never given the post's photo", () => {
    const tile = page.slice(page.indexOf("function Tile("), page.indexOf("const styles"));
    const locked = tile.slice(tile.indexOf('tile.state === "locked"'), tile.indexOf("return (", tile.indexOf("</Press>")));
    expect(locked).not.toMatch(/photoUrl|<Image\b/);
    // the picture at the top is only ever the backdrop the captain set
    expect(page).toContain("const heroPhoto = clubBackdrop(c?.clubBackdrop);");
  });
});

describe("the house rules", () => {
  it("nothing says who has not trained, and nothing sells", () => {
    for (const src of screens) {
      expect(src).not.toMatch(/streak|missed|behind|has not trained|hasn't trained|did not train/i);
      expect(src).not.toMatch(/upgrade|Strive Elite|\/offer|membership|unlock/i);
      expect(src).not.toContain("—");
    }
  });

  it("type is 11 or larger, and Oswald keeps its line height", () => {
    for (const src of screens) {
      for (const m of src.matchAll(/size=\{(\d+(?:\.\d+)?)\}/g)) expect(Number(m[1])).toBeGreaterThanOrEqual(11);
      for (const m of src.matchAll(/fontSize: (\d+(?:\.\d+)?)/g)) expect(Number(m[1])).toBeGreaterThanOrEqual(11);
    }
    // the numbers are drawn with Head, which carries HEAD_LINE
    expect(parts).not.toContain("font.head");
  });

  it("Back and More stay 44 points on the picture", () => {
    expect(page).toContain("barButton: { width: 44, height: 44");
  });
});

// Dec 9 2026, Coach Yinka: "everybodys profile should have a clear obvious
// button to send friend request. especially in your club".
describe("Add friend, in a club and on a profile", () => {
  const club = code("mobile/app/club/[id]/index.tsx");
  const pill = code("mobile/src/AddFriendPill.tsx");
  const profile = code("mobile/app/player/[id].tsx");
  const server = code("lib/elite/club-app-server.ts");

  it("every clubmate's row carries the Add button, never your own", () => {
    expect(club).toContain("{m.you ? null : <AddFriendPill id={m.id}");
    expect(club).toContain("relation={m.relation}");
  });

  it("the button sends the same friend request as search and the profile, and is a real tap target", () => {
    expect(pill).toContain("requestFriendById(id)");
    expect(pill).toContain("minHeight: 44");
  });

  it("the server sends each clubmate's relation in two reads, and none to a coach", () => {
    expect(server).toContain("relationsFor(admin, viewer.profile.id");
    expect(server).toContain('if (viewer.role !== "player" || viewer.demo) return rows;');
  });

  it("the profile's Add friend sits in the top card with its icon", () => {
    const card = profile.indexOf("<Card style={styles.card}>");
    const add = profile.indexOf("styles.addBtn");
    const level = profile.indexOf("<LevelBar aura={p.aura} />");
    expect(card).toBeGreaterThan(-1);
    expect(add).toBeGreaterThan(card);
    expect(add).toBeLessThan(level);
    expect(profile).toContain('<Icon name="addFriend"');
  });
});
