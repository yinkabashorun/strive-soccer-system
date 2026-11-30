// The club screens' small rules (src/club-view.ts): the numbers on a
// club's page, the row of faces, what has come into view, the crest's ring
// and the picture as the page scrolls. The screens themselves are read by
// the site's tests/club-screens.test.ts, which can read files.
import { describe, expect, it } from "vitest";
import {
  ARRIVAL_WINDOW_MS,
  CLUB_MOTION,
  HERO_FOLLOW,
  HERO_PULL_MAX,
  clubStats,
  countBetween,
  crestRing,
  facesStack,
  heroScroll,
  leadFor,
  newlySeen,
  staggerMs,
} from "@/club-view";
import type { AppClubPage } from "@shared/app-contract";

const week = (minutes: number, record = false): AppClubPage["week"] => ({ minutes, time: "", bestLine: null, record });
const side = (minutes: number) => ({ id: "x", name: "X", minutes, time: "" });

describe("the numbers on a club's page", () => {
  it("are the club's own: players, this week, and this week split by the players", () => {
    expect(clubStats({ membersCount: 4, week: week(250), matchup: null })).toEqual({ players: 4, weekMinutes: 250, perPlayer: 63, record: false });
    expect(clubStats({ membersCount: 0, week: week(0), matchup: null }).perPlayer).toBe(0);
  });

  it("use the matchup's own time per player while a matchup is on, so the page never shows two", () => {
    const on: AppClubPage["matchup"] = { state: "on", mine: side(71), theirs: side(99), line: "", last: null, cardLine: null, recordLine: "", champs: false };
    expect(clubStats({ membersCount: 4, week: week(250), matchup: on }).perPlayer).toBe(71);
    // a week that is over, or none: the page's own split
    expect(clubStats({ membersCount: 4, week: week(250), matchup: { ...on, state: "over" } }).perPlayer).toBe(63);
  });

  it("carry the record week, the one number that is earned", () => {
    expect(clubStats({ membersCount: 3, week: week(500, true), matchup: null }).record).toBe(true);
  });

  it("never go under nothing", () => {
    expect(clubStats({ membersCount: -1, week: week(-5), matchup: null })).toEqual({ players: 0, weekMinutes: 0, perPlayer: 0, record: false });
  });
});

describe("counting up", () => {
  it("starts where it was, lands exactly, and only moves one way", () => {
    expect(countBetween(0, 172, 0)).toBe(0);
    expect(countBetween(0, 172, 1)).toBe(172);
    expect(countBetween(10, 40, 2)).toBe(40);
    let last = -1;
    for (let k = 0; k <= 1; k += 0.05) {
      const n = countBetween(0, 172, k);
      expect(n).toBeGreaterThanOrEqual(last);
      last = n;
    }
    // fast at first: half way through is well past half the number
    expect(countBetween(0, 100, 0.5)).toBeGreaterThan(80);
  });
});

describe("the row of faces", () => {
  it("shows the first eight and counts everyone else on the club", () => {
    const ids = Array.from({ length: 12 }, (_, i) => i);
    expect(facesStack(ids, 12)).toEqual({ shown: [0, 1, 2, 3, 4, 5, 6, 7], more: 4 });
    expect(facesStack(ids.slice(0, 3), 3)).toEqual({ shown: [0, 1, 2], more: 0 });
  });
  it("counts only real members, never fewer than are listed", () => {
    expect(facesStack([1, 2, 3], 1).more).toBe(0);
    expect(facesStack([1, 2, 3, 4, 5, 6, 7, 8, 9], 3).more).toBe(1);
  });
});

describe("the beats", () => {
  it("are the film's, at a phone's pace", () => {
    expect(CLUB_MOTION.cardFrom).toBe(0.82);
    expect(CLUB_MOTION.heroZoomFrom).toBe(1.12);
    expect(CLUB_MOTION.heroZoomMs).toBe(2600);
    expect(CLUB_MOTION.countMs).toBe(1000);
    expect(CLUB_MOTION.faceStaggerMs).toBe(60);
    // the film waits 0.75 s between clubs; a phone does not
    expect(CLUB_MOTION.cardStaggerMs).toBeLessThanOrEqual(100);
  });
  it("never make the last of a long list wait long", () => {
    expect(staggerMs(0, 80)).toBe(0);
    expect(staggerMs(2, 80)).toBe(160);
    expect(staggerMs(40, 80)).toBe(640);
    expect(staggerMs(-3, 80)).toBe(0);
  });
});

describe("what has come into view", () => {
  const tops = new Map([
    ["stats", 320],
    ["matchup", 900],
    ["photos", 1600],
  ]);
  it("is each section whose top is on screen, once", () => {
    expect(newlySeen(tops, 852, new Set())).toEqual(["stats"]);
    expect(newlySeen(tops, 1000, new Set(["stats"]))).toEqual(["matchup"]);
    expect(newlySeen(tops, 2400, new Set(["stats", "matchup"]))).toEqual(["photos"]);
    expect(newlySeen(tops, 2400, new Set(["stats", "matchup", "photos"]))).toEqual([]);
  });
  it("waits until a section is a little way in, not a pixel", () => {
    expect(newlySeen(tops, 920, new Set(["stats"]))).toEqual([]);
    expect(newlySeen(tops, 960, new Set(["stats"]))).toEqual(["matchup"]);
  });
  it("keeps a section's place in the arrival only when it was there as the page drew", () => {
    expect(leadFor(1000, 1000, 800)).toBe(800);
    expect(leadFor(1000 + ARRIVAL_WINDOW_MS, 1000, 800)).toBe(800);
    expect(leadFor(1000 + ARRIVAL_WINDOW_MS + 1, 1000, 800)).toBe(0);
    expect(leadFor(undefined, undefined, 800)).toBe(800);
  });
});

describe("the crest's ring", () => {
  it("is gold only for a club a coach made", () => {
    expect(crestRing(true)).toBe("gold");
    expect(crestRing(false)).toBe("plain");
    expect(crestRing(undefined)).toBe("plain");
  });
});

describe("the club's picture as the page scrolls", () => {
  it("stands still at the top", () => {
    expect(heroScroll(0, 300)).toEqual({ translateY: 0, scale: 1 });
  });
  it("falls behind going up, and the gap it leaves is always scrolled away", () => {
    for (const y of [10, 100, 300, 900]) {
      const s = heroScroll(y, 300);
      expect(s.scale).toBe(1);
      expect(s.translateY).toBeLessThanOrEqual(Math.min(y, 300));
      expect(s.translateY).toBeCloseTo(Math.min(y, 300) * HERO_FOLLOW);
    }
  });
  it("leans in on a pull past the top, never more than the cap", () => {
    expect(heroScroll(-60, 300).scale).toBeCloseTo(1.2);
    expect(heroScroll(-600, 300).scale).toBeCloseTo(1 + HERO_PULL_MAX);
    expect(heroScroll(-60, 300).translateY).toBe(0);
  });
  it("does nothing before the picture has a height", () => {
    expect(heroScroll(100, 0)).toEqual({ translateY: 0, scale: 1 });
  });
});
