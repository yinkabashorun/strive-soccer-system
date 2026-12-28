import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  LEAGUE_MAX,
  LEAGUE_MIN,
  RACE_SIZE,
  clubAura,
  clubAuraLevel,
  clubPoint,
  clubState,
  decideRace,
  drawCost,
  drawRaces,
  entryRows,
  leaguePools,
  matchupFromRace,
  moveOf,
  placesOf,
  raceChampsOf,
  raceSizes,
  raceView,
  standingOf,
  topClubs,
  type DrawClub,
  type RaceEntry,
} from "@/lib/elite/club-race";
import { RACE_HOW_LINES, everyRaceSentence, leagueName, raceDownLine, raceUpLine } from "@/lib/elite/club-race-words";
import type { MatchupLog } from "@/lib/elite/club-matchups";

// THE WEEKLY CLUB RACE (Dec 25 2026, migration 114): 5 clubs a race, leagues
// clubs climb or drop through, drawn by league, club aura and distance; the
// Top 10 clubs. Held here: the draw is the same every time, its cost reads
// aura and miles, teams race only their own club's teams, places and moves,
// a decided race is never worked out again, the views, the words, and that
// nothing changes before 114 is applied.

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const MON = "2026-11-23";
const GAINESVILLE = { lat: 38.79, lng: -77.61 };
const ASHBURN = { lat: 39.04, lng: -77.49 };
const BALTIMORE = { lat: 39.29, lng: -76.61 };
const DALLAS = { lat: 32.78, lng: -96.8 };

const club = (id: string, over: Partial<DrawClub> = {}): DrawClub => ({ id, league: 1, aura: 3, at: GAINESVILLE, group: null, ...over });

describe("race sizes", () => {
  it("full races of 5, leftovers evened to 3 or 4, one club alone", () => {
    expect(raceSizes(1)).toEqual([]);
    expect(raceSizes(2)).toEqual([2]);
    expect(raceSizes(5)).toEqual([5]);
    expect(raceSizes(6)).toEqual([3, 3]);
    expect(raceSizes(7)).toEqual([4, 3]);
    expect(raceSizes(11)).toEqual([4, 4, 3]);
    expect(raceSizes(15)).toEqual([5, 5, 5]);
    for (let n = 3; n < 80; n++) {
      const s = raceSizes(n);
      expect(s.reduce((a, b) => a + b, 0)).toBe(n);
      expect(Math.max(...s)).toBeLessThanOrEqual(RACE_SIZE);
      expect(Math.min(...s)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("the draw", () => {
  it("is the same every time, whatever order the clubs come in", () => {
    const clubs = ["a", "b", "c", "d", "e", "f", "g", "h"].map((id, i) => club(id, { aura: i % 4 + 1 }));
    const one = drawRaces({ clubs, monday: MON });
    const two = drawRaces({ clubs: [...clubs].reverse(), monday: MON });
    expect(two).toEqual(one);
    expect(one.races.map((r) => r.clubs.length).sort()).toEqual([4, 4]);
    expect(new Set(one.races.flatMap((r) => r.clubs)).size).toBe(8);
    for (const r of one.races) expect(r.id.startsWith(`${MON}:crews:`)).toBe(true);
  });

  it("costs aura and miles: close and alike race together", () => {
    expect(drawCost(club("a", { aura: 3 }), club("b", { aura: 5 }))).toBeCloseTo(2, 5);
    expect(drawCost(club("a", { at: GAINESVILLE }), club("b", { at: DALLAS }))).toBeGreaterThan(20);
    expect(drawCost(club("a", { at: null }), club("b"))).toBe(10); // 500 miles / 50
    const clubs = [
      club("va1", { aura: 4, at: GAINESVILLE }),
      club("va2", { aura: 4, at: ASHBURN }),
      club("va3", { aura: 4, at: GAINESVILLE }),
      club("md1", { aura: 4, at: BALTIMORE }),
      club("tx1", { aura: 4, at: DALLAS }),
      club("tx2", { aura: 4, at: DALLAS }),
      club("tx3", { aura: 4, at: DALLAS }),
      club("va4", { aura: 4, at: ASHBURN }),
    ];
    const { races } = drawRaces({ clubs, monday: MON });
    const of = (id: string) => races.find((r) => r.clubs.includes(id))!.id;
    expect(of("tx1")).toBe(of("tx2"));
    expect(of("tx1")).toBe(of("tx3"));
    expect(of("va1")).toBe(of("va2"));
    expect(of("va1")).not.toBe(of("tx1"));
  });

  it("puts clubs of a like aura together", () => {
    const clubs = [1, 1, 1, 9, 9, 9].map((aura, i) => club(`c${i}`, { aura, at: null }));
    const { races } = drawRaces({ clubs, monday: MON });
    expect(races.map((r) => r.clubs).sort()).toEqual([["c0", "c1", "c2"], ["c3", "c4", "c5"]]);
  });

  it("draws within a league; a small league joins the one below", () => {
    const pools = leaguePools([club("g1", { league: 3 }), club("g2", { league: 3 }), club("s1", { league: 2 }), club("s2", { league: 2 }), club("s3", { league: 2 }), ...["b1", "b2", "b3"].map((id) => club(id))]);
    expect(pools.map((p) => p.map((c) => c.id).sort())).toEqual([["g1", "g2", "s1", "s2", "s3"], ["b1", "b2", "b3"]]);
    // a short bottom pool joins the pool above it
    const up = leaguePools([...["s1", "s2", "s3"].map((id) => club(id, { league: 2 })), club("b1")]);
    expect(up.map((p) => p.length)).toEqual([4]);
  });

  it("teams race only teams of their own club; crews race crews", () => {
    const clubs = [
      club("t1", { group: "org:A" }),
      club("t2", { group: "org:A" }),
      club("t3", { group: "org:A" }),
      club("u1", { group: "org:B" }),
      club("c1"),
      club("c2"),
      club("c3"),
    ];
    const { races, alone } = drawRaces({ clubs, monday: MON });
    expect(races.map((r) => r.clubs).sort()).toEqual([["c1", "c2", "c3"], ["t1", "t2", "t3"]]);
    expect(alone).toEqual(["u1"]);
  });

  it("stores each club's league, aura and players when drawn", () => {
    const clubs = [club("a", { league: 2, aura: 3.4 }), club("b", { league: 2 })];
    const draw = drawRaces({ clubs, monday: MON });
    const rows = entryRows({ draw, monday: MON, clubs, rosterOf: (id) => [`${id}2`, `${id}1`, `${id}1`] });
    expect(rows.find((r) => r.club_id === "a")).toMatchObject({ league: 2, aura: 3.4, roster: ["a1", "a2"], decided_at: null, place: null });
  });
});

const entry = (club_id: string, over: Partial<RaceEntry> = {}): RaceEntry => ({
  week_monday: MON,
  club_id,
  race_id: "r1",
  league: 3,
  roster: [`${club_id}1`, `${club_id}2`],
  aura: 3,
  minutes: null,
  players: null,
  place: null,
  move: null,
  decided_at: null,
  ...over,
});
const log = (profile_id: string, minutes: number, trained_on = MON, kind = "training"): MatchupLog => ({ profile_id, trained_on, minutes, kind });

describe("places and moves", () => {
  it("ties share a place", () => {
    const p = placesOf([{ id: "a", per: 30 }, { id: "b", per: 60 }, { id: "c", per: 30 }, { id: "d", per: 10 }]);
    expect([p.get("b"), p.get("a"), p.get("c"), p.get("d")]).toEqual([1, 2, 2, 4]);
  });

  it("a race of 5: top 2 up, last down; a smaller race: 1st up, last down", () => {
    const m = (place: number, size: number, per = 10, league = 3) => moveOf({ place, lastPlace: size, size, per, league });
    expect([1, 2, 3, 4, 5].map((p) => m(p, 5))).toEqual([1, 1, 0, 0, -1]);
    expect([1, 2, 3].map((p) => m(p, 3))).toEqual([1, 0, -1]);
    expect([1, 2].map((p) => m(p, 2))).toEqual([1, -1]);
  });

  it("never above Champion, never below Bronze, never up with no training", () => {
    expect(moveOf({ place: 1, lastPlace: 5, size: 5, per: 10, league: LEAGUE_MAX })).toBe(0);
    expect(moveOf({ place: 5, lastPlace: 5, size: 5, per: 10, league: LEAGUE_MIN })).toBe(0);
    expect(moveOf({ place: 1, lastPlace: 3, size: 3, per: 0, league: 2 })).toBe(0);
    // all tied: nobody drops
    expect(moveOf({ place: 1, lastPlace: 1, size: 5, per: 0, league: 3 })).toBe(0);
  });

  it("a race is decided from the logs, a decided entry is never touched", () => {
    const entries = [entry("a"), entry("b"), entry("c", { minutes: 0, players: 2, place: 3, move: -1, decided_at: "x" })];
    const logs = [log("a1", 120), log("b1", 60), log("b2", 60), log("a1", 999, "2026-11-30"), log("a2", 50, MON, "gym")];
    const out = decideRace(entries, logs);
    expect(out.map((d) => d.club_id).sort()).toEqual(["a", "b"]);
    expect(out.find((d) => d.club_id === "a")).toMatchObject({ minutes: 120, players: 2, per: 60, place: 1, move: 1, league_after: 4 });
    expect(out.find((d) => d.club_id === "b")).toMatchObject({ place: 1 });
  });

  it("the stored roster counts, not who joined later", () => {
    const s = standingOf([entry("a", { roster: ["a1"] }), entry("b")], [log("late", 500), log("a1", 30)]);
    expect(s.find((x) => x.club_id === "a")!.minutes).toBe(30);
  });
});

describe("the winners", () => {
  it("1st alone with training wins; a tie for first, or nobody training, has no winner", () => {
    const d = (club_id: string, minutes: number, place: number) => entry(club_id, { minutes, players: 2, place, move: 0, decided_at: "x" });
    expect(raceChampsOf([d("a", 120, 1), d("b", 60, 2), d("c", 0, 3)])).toEqual([{ clubId: "a", otherId: "b", roster: ["a1", "a2"], gap: 30 }]);
    expect(raceChampsOf([d("a", 60, 1), d("b", 60, 1)])).toEqual([]);
    expect(raceChampsOf([d("a", 0, 1), d("b", 0, 1)])).toEqual([]);
    expect(raceChampsOf([d("a", 120, 1), entry("b")])).toEqual([]); // not decided yet
  });
});

describe("what a club page shows", () => {
  const names: Record<string, string> = { a: "Renegados FC", b: "Haymarket 08s", c: "Bristow Boys" };
  const view = (over: Partial<Parameters<typeof raceView>[0]> = {}) =>
    raceView({
      club: { id: "a", name: "Renegados FC", members: 4, league: 3 },
      today: "2026-11-25",
      monday: MON,
      mine: [entry("a")],
      races: [entry("a"), entry("b"), entry("c")],
      nameOf: (id) => names[id],
      logs: [log("a1", 60), log("b1", 100), log("c1", 10)],
      ...over,
    });

  it("this week's race, with the zones and the gap to the club in front", () => {
    const v = view();
    expect(v.state).toBe("on");
    expect(v.rows.map((r) => [r.name, r.place, r.zone])).toEqual([
      ["Haymarket 08s", 1, "up"],
      ["Renegados FC", 2, null],
      ["Bristow Boys", 3, "down"],
    ]);
    expect(v.rows[1].you).toBe(true);
    expect(v.upLine).toBe("First place moves up to Diamond.");
    expect(v.downLine).toBe("Last place drops to Silver.");
    expect(v.line).toMatch(/Haymarket 08s/);
    expect(v.line).toMatch(/20 minutes/);
    expect(v.leagueName).toBe("Gold");
  });

  it("before anybody trains: no board, no places, no arrows, just who the crew races", () => {
    const v = view({ logs: [] });
    expect(v.state).toBe("on");
    expect(v.rows).toEqual([]);
    expect(v.upLine).toBeNull();
    expect(v.downLine).toBeNull();
    expect(v.you).toBeNull();
    expect(v.line).toBe("This week Renegados FC races Haymarket 08s and Bristow Boys. Nobody has trained yet. The first session puts your crew in front.");
    const m = matchupFromRace(v, "x");
    expect(m.mine).toBeNull();
    expect(m.line).toBe(v.line);
  });

  it("last week's race on Monday before the draw, and the champs mark", () => {
    const LAST = "2026-11-16";
    const d = (club_id: string, minutes: number, place: number, move: -1 | 0 | 1) =>
      entry(club_id, { week_monday: LAST, race_id: "r0", minutes, players: 2, place, move, decided_at: "x" });
    const v = view({ today: MON, mine: [d("a", 200, 1, 1)], races: [d("a", 200, 1, 1), d("b", 100, 2, 0), d("c", 0, 3, -1)], logs: [] });
    expect(v.state).toBe("over");
    expect(v.champs).toBe(true);
    expect(v.line).toBe("Your crew won the race and moved up to Diamond.");
    expect(v.recordLine).toBe("Races won: 1.");
  });

  it("no race: still small, or starting Monday", () => {
    expect(view({ mine: [], races: [], club: { id: "a", name: "R", members: 2, league: 1 } }).line).toBe("Races start when your crew has 3 players.");
    expect(view({ mine: [], races: [] }).line).toBe("Your crew's first race starts Monday.");
  });

  it("is shown as a matchup to the builds that only know the matchup card", () => {
    const m = matchupFromRace(view(), "Weeks won: 3. Weeks lost: 1. Draws: 0.");
    expect(m.state).toBe("on");
    expect(m.mine?.name).toBe("Renegados FC");
    expect(m.theirs?.name).toBe("Haymarket 08s");
    expect(m.recordLine).toBe("Weeks won: 3. Weeks lost: 1. Draws: 0.");
  });
});

describe("club aura, place and the Top 10", () => {
  it("club aura is the average of its players' levels", () => {
    expect(clubAura([2, 3, 5])).toBe(3.3);
    expect(clubAura([])).toBeNull();
    expect(clubAuraLevel(3.3)).toBe(3);
    expect(clubAuraLevel(null)).toBe(1);
  });

  it("a club's point and state come from its players' zips", () => {
    expect(clubPoint([GAINESVILLE, null, ASHBURN])).toEqual({ lat: (38.79 + 39.04) / 2, lng: (-77.61 + -77.49) / 2 });
    expect(clubPoint([null])).toBeNull();
    expect(clubState(["VA", "MD", "VA", null])).toBe("VA");
    expect(clubState(["VA", "MD"])).toBe("MD"); // a tie goes first by name
  });

  it("ranks by league, then time per player; a state board, the viewer's own clubs marked", () => {
    const c = (id: string, league: number, minutes: number, state: string | null, players = 4) => ({ id, name: id, league, aura: 3, players, minutes, state });
    const clubs = [c("a", 1, 900, "VA"), c("b", 3, 40, "VA"), c("c", 3, 400, "MD"), c("d", 5, 0, "TX"), c("e", 5, 999, "VA", 2)];
    const world = topClubs({ clubs, state: null, mine: new Set(["b"]) });
    expect(world.map((r) => r.id)).toEqual(["d", "c", "b", "a"]); // e has 2 players
    expect(world.find((r) => r.id === "b")!.you).toBe(true);
    expect(world[0]).toMatchObject({ place: 1, leagueName: "Champion", aura: 3 });
    expect(topClubs({ clubs, state: "VA", mine: new Set() }).map((r) => r.id)).toEqual(["b", "a"]);
    expect(topClubs({ clubs: Array.from({ length: 30 }, (_, i) => c(`x${i}`, 1, i, null)), state: null, mine: new Set() }).length).toBe(10);
  });
});

describe("the words", () => {
  const all = everyRaceSentence();
  const sentences = all.flatMap((line) => line.split(/(?<=[.?!])\s+/)).filter(Boolean);

  it("every sentence is 16 words or fewer", () => {
    expect(sentences.length).toBeGreaterThan(30);
    for (const s of sentences) expect(s.split(/\s+/).length, s).toBeLessThanOrEqual(16);
  });

  it("keeps the house rules", () => {
    for (const s of sentences) {
      expect(s, s).not.toMatch(/[—–]/);
      expect(s, s).not.toMatch(/\b(AI|automated|algorithm)\b/i);
      expect(s, s).not.toMatch(/streak|missed|behind|did not train|has not trained|lazy|slacking|per capita|aggregate|roster|metric/i);
      expect(s, s).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(s, s).not.toMatch(/!/);
    }
  });

  it("names the leagues and the zones plainly", () => {
    expect([1, 2, 3, 4, 5].map(leagueName)).toEqual(["Bronze", "Silver", "Gold", "Diamond", "Champion"]);
    expect(raceUpLine({ league: 1, places: 2 })).toBe("Top 2 move up to Silver.");
    expect(raceDownLine(1)).toBeNull();
    expect(RACE_HOW_LINES).toContain("The top 2 crews move up a league. Last place drops a league.");
  });
});

describe("nothing changes before 114", () => {
  it("the hourly run keeps the matchup until the race tables are there", () => {
    const run = read("lib/elite/club-race-server.ts");
    expect(run).toMatch(/if \(!\(await raceTablesReady\(admin\)\)\) \{\s*const matchups = await runClubMatchups\(opts\);/);
    expect(read("app/api/elite/cron/weekly-plans/route.ts")).toContain("runClubRaces({ authed })");
  });

  it("a club's card and page keep the matchup when there is no race", () => {
    const server = read("lib/elite/club-race-server.ts");
    expect(server).toMatch(/if \(!race\) return \{ race: null, matchup: old, league: null \};/);
    const app = read("lib/elite/club-app-server.ts");
    expect(app).toContain("...(race ? { clubRace: race, league: race.league, aura: clubAuraLevel(aura) } : {})");
  });

  it("a race result is written once and a league moves only with it", () => {
    const server = read("lib/elite/club-race-server.ts");
    expect(server).toMatch(/\.is\("decided_at", null\)\s*\.select\("club_id"\);\s*if \(\(done as unknown\[\] \| null\)\?\.length && d\.move !== 0\)/);
  });

  it("the migration is additive", () => {
    const sql = read("supabase/migrations/114_club_race.sql")
      .split("\n")
      .filter((l) => !l.trim().startsWith("--"))
      .join("\n");
    expect(sql).not.toMatch(/\bdrop\b/i);
    expect(sql).toMatch(/league smallint not null default 1/);
    expect(sql).toMatch(/enable row level security/);
    expect(sql).toMatch(/elite_club_race_entries_coach_read/);
  });
});
