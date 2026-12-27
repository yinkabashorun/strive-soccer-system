import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  BANK_AREAS,
  BANK_WHY,
  bankFits,
  bankTags,
  bankWhy,
  drillBankGroups,
  drillBankPayload,
  isStrengthArea,
  WARM_UPS,
} from "@/lib/elite/drill-bank";
import {
  ALL_AREAS,
  areaChips,
  countLine,
  emptyLine,
  filterBank,
  findDrill,
  levelWord,
  matchesSearch,
  rowLine,
  rowTags,
  STRENGTH_AREA,
} from "@/lib/elite/drill-bank-view";
import { isPickable, PICK_GROUPS } from "@/lib/elite/extra-pick";
import { APP_API } from "@/lib/elite/app-contract";
import type { PlayerEnv } from "@/lib/elite/bank-conform";
import type { Drill } from "@/lib/elite/types";

// The drill bank for paying members (Coach Yinka, Nov 30 2026: "it adds a
// lot of value for the players who are paying ... nice and organized in
// the most helpful practical way"). These hold what a member sees and that
// "Train this drill" offers exactly what the server will build.
function drill(partial: Partial<Drill> & { title: string; pillar: string }): Drill {
  const slug = partial.title.toLowerCase().replace(/\W+/g, "-");
  return {
    id: slug,
    how: `How to do ${partial.title}`,
    reps: "3 x 1 min, rest 30 sec",
    minutes: 5,
    cues: "Stay low",
    needs_wall: false,
    active: true,
    video_url: `https://thestriveapp.com/drills/${slug}.mp4`,
    sort: 0,
    ...partial,
  } as Drill;
}

const figure8 = drill({ title: "Figure-8 dribble", pillar: "Ball Mastery", small_space: true, level: 1, sort: 50 });
const pushPull = drill({ title: "Push pull, fake roll, roll across", pillar: "Ball Mastery", small_space: true, level: 3, sort: 10 });
const twoTouch = drill({ title: "2 touch ball mastery variation 2", pillar: "Ball Mastery", small_space: true, level: 2, sort: 240 });
const coneWeave = drill({ title: "Inside-outside cone weave", pillar: "Ball Mastery", level: 1, sort: 10 });
const juggle = drill({ title: "Juggling: one touch, catch", pillar: "Ball Mastery", small_space: true, opt_in: true, level: 1, sort: 300 });
const wallPass = drill({ title: "Two touch passing", pillar: "Passing", needs_wall: true, level: 1 });
const shot = drill({ title: "Shooting: corner finish", pillar: "Shooting", needs_goal: true, level: 2 });
const sprint = drill({ title: "Speed: Kneel and drive", pillar: "Speed", opt_in: true, level: 1 });
const plank = drill({ title: "Strength: Front plank", pillar: "Strengthening", small_space: true, sort: 490 });
const pogo = drill({ title: "Plyo warm-up: Pogo jumps", pillar: "Plyo", small_space: true, sort: 20 });
const unfilmed = drill({ title: "Elastico", pillar: "Confidence", video_url: "" });
const paused = drill({ title: "Ronaldinho drill", pillar: "Ball Mastery", active: false });
const bank = [pogo, plank, sprint, shot, wallPass, juggle, coneWeave, twoTouch, pushPull, figure8, unfilmed, paused];

const open: PlayerEnv = { has_wall: true, has_goal: false, space: "open" };
const tight: PlayerEnv = { has_wall: false, has_goal: false, space: "tight" };

describe("the drill bank's areas", () => {
  it("are the Extra Work areas in the players' own words, with the warm-ups last", () => {
    expect(BANK_AREAS.slice(0, -1)).toEqual(PICK_GROUPS);
    expect(BANK_AREAS[BANK_AREAS.length - 1]).toEqual(WARM_UPS);
    const groups = drillBankGroups(bank, open);
    expect(groups.map((g) => g.label)).toEqual(["Ball mastery", "Passing", "Shooting", "Speed", "Strength", "Warm-ups"]);
    expect(groups[groups.length - 1].key).toBe("warm_ups");
  });

  it("leaves out a drill that is switched off or has no video", () => {
    const ids = drillBankGroups(bank, open).flatMap((g) => g.drills.map((d) => d.id));
    expect(ids).not.toContain(unfilmed.id);
    expect(ids).not.toContain(paused.id);
    expect(ids).toHaveLength(bank.length - 2);
  });

  it("keeps the course drills in: a member gets every course", () => {
    const groups = drillBankGroups(bank, open);
    const all = groups.flatMap((g) => g.drills);
    expect(all.find((d) => d.id === juggle.id)).toBeTruthy();
    expect(all.find((d) => d.id === sprint.id)?.area).toBe("speed");
  });

  it("puts the easier drills first inside an area, then the bank's order, a drill with no level last", () => {
    const ball = drillBankGroups(bank, open).find((g) => g.key === "ball_mastery")!;
    expect(ball.drills.map((d) => d.id)).toEqual([coneWeave.id, figure8.id, juggle.id, twoTouch.id, pushPull.id]);
    const mixed = drillBankGroups([drill({ title: "No level", pillar: "Weak Foot", sort: 1 }), drill({ title: "Hard", pillar: "Weak Foot", level: 3, sort: 9 })], open);
    expect(mixed[0].drills.map((d) => d.title)).toEqual(["Hard", "No level"]);
  });

  it("shows a drill by its own name, without the bank's label", () => {
    const all = drillBankGroups(bank, open).flatMap((g) => g.drills);
    expect(all.find((d) => d.id === plank.id)?.title).toBe("Front plank");
    expect(all.find((d) => d.id === pogo.id)?.title).toBe("Pogo jumps");
  });
});

describe("what a drill needs, and whether it can be trained", () => {
  it("tags what a drill needs from its own fields", () => {
    expect(bankTags(figure8)).toEqual(["Few yards"]);
    expect(bankTags(wallPass)).toEqual(["Wall"]);
    expect(bankTags(shot)).toEqual(["Goal"]);
    expect(bankTags(coneWeave)).toEqual([]);
  });

  it("fits is setup only: a course drill fits wherever it can be done", () => {
    expect(bankFits(juggle, open)).toBe(true);
    expect(bankFits(juggle, tight)).toBe(true); // a few yards is all it needs
    expect(bankFits(sprint, tight)).toBe(false); // a sprint needs the room
    expect(bankFits(wallPass, tight)).toBe(false);
    expect(bankFits(shot, open)).toBe(false);
    expect(bankFits(coneWeave, tight)).toBe(false);
    expect(bankFits(coneWeave, open)).toBe(true);
  });

  it("trainable is exactly the Extra Work picker's rule, so the server never refuses what the screen offers", () => {
    for (const env of [open, tight, { ...open, offer_opt_in: true, opt_in_drill_ids: [juggle.id] }]) {
      for (const d of drillBankGroups(bank, env).flatMap((g) => g.drills)) {
        const source = bank.find((b) => b.id === d.id)!;
        expect(d.trainable, d.title).toBe(isPickable(source, env));
      }
    }
  });

  it("says why in one true line when a drill is not trained on its own", () => {
    expect(bankWhy(pogo, open)).toBe(BANK_WHY.warmUp);
    expect(bankWhy(wallPass, tight)).toBe(BANK_WHY.wall);
    expect(bankWhy(shot, open)).toBe(BANK_WHY.goal);
    expect(bankWhy(coneWeave, tight)).toBe(BANK_WHY.room);
    expect(bankWhy(juggle, open)).toBe(BANK_WHY.course);
    expect(bankWhy(juggle, { ...open, offer_opt_in: true, opt_in_drill_ids: [juggle.id] })).toBeNull();
    expect(bankWhy(figure8, open)).toBeNull();
    const all = drillBankGroups(bank, open).flatMap((g) => g.drills);
    for (const d of all) expect(Boolean(d.why), d.title).toBe(!d.trainable);
  });

  it("marks a drill done before by its id", () => {
    const all = drillBankGroups(bank, open, new Set([figure8.id])).flatMap((g) => g.drills);
    expect(all.find((d) => d.id === figure8.id)?.doneBefore).toBe(true);
    expect(all.find((d) => d.id === twoTouch.id)?.doneBefore).toBe(false);
  });

  it("gives the phone whole addresses for the still and the clip", () => {
    const base = "https://thestriveapp.com";
    const media = (s: string | null) => (s && s.startsWith("/") ? base + s : s);
    const d = drillBankGroups(bank, open, new Set(), media)[0].drills[0];
    expect(d.poster).toBe(`${base}/drills/posters/${coneWeave.id}.jpg`);
    expect(d.video).toBe(coneWeave.video_url);
  });
});

describe("what we add around a drill trained on its own", () => {
  it("is the picker's own line: a warm-up first, a finisher only when the plan calls for one", () => {
    expect(drillBankPayload({ bank, env: open, finisherAdded: false }).bookends).toEqual({
      skill: "We add a warm-up first.",
      strength: "We add a warm-up first.",
    });
    expect(drillBankPayload({ bank, env: open, finisherAdded: true }).bookends).toEqual({
      skill: "We add a warm-up first and a strength finisher last.",
      strength: "We add a warm-up first.",
    });
    expect(drillBankPayload({ bank: [figure8], env: open, finisherAdded: false }).bookends.skill).toBe("");
  });

  it("knows the strength area by the one key the phone uses", () => {
    expect(isStrengthArea(STRENGTH_AREA)).toBe(true);
    expect(isStrengthArea("weak_foot")).toBe(false);
  });
});

describe("the list on the phone", () => {
  const groups = drillBankGroups(bank, tight);

  it("names a level in the players' words, level first among the tags", () => {
    expect(levelWord(1)).toBe("Easier");
    expect(levelWord(2)).toBe("Standard");
    expect(levelWord(3)).toBe("Harder");
    expect(levelWord(null)).toBeNull();
    expect(rowTags({ level: 1, tags: ["Few yards"] })).toEqual(["Easier", "Few yards"]);
    expect(rowTags({ level: null, tags: ["Wall"] })).toEqual(["Wall"]);
    expect(rowLine({ minutes: 5, level: 2, tags: ["Few yards"], doneBefore: true })).toBe("5 min · Standard · Few yards · Done before");
    expect(rowLine({ minutes: 4, level: null, tags: [], doneBefore: false })).toBe("4 min");
  });

  it("offers All and every area that has a drill", () => {
    expect(areaChips(groups).map((c) => c.key)).toEqual([ALL_AREAS, ...groups.map((g) => g.key)]);
  });

  it("shows only the drills I can do by default, and every drill with the switch off", () => {
    const fits = filterBank(groups, { query: "", area: ALL_AREAS, onlyFits: true }).flatMap((g) => g.drills);
    expect(fits.every((d) => d.fits)).toBe(true);
    expect(fits.find((d) => d.id === coneWeave.id)).toBeUndefined();
    const every = filterBank(groups, { query: "", area: ALL_AREAS, onlyFits: false }).flatMap((g) => g.drills);
    expect(every).toHaveLength(groups.flatMap((g) => g.drills).length);
  });

  it("narrows to one area, and finds a drill by the start of any word of its name or area", () => {
    expect(filterBank(groups, { query: "", area: "speed", onlyFits: false }).map((g) => g.key)).toEqual(["speed"]);
    expect(matchesSearch({ title: "Push pull, fake roll, roll across" }, "Ball mastery", "fake ro")).toBe(true);
    expect(matchesSearch({ title: "Figure-8 dribble" }, "Ball mastery", "ball")).toBe(true);
    expect(matchesSearch({ title: "Figure-8 dribble" }, "Ball mastery", "passing")).toBe(false);
    const found = filterBank(groups, { query: "plank", area: ALL_AREAS, onlyFits: false }).flatMap((g) => g.drills);
    expect(found.map((d) => d.id)).toEqual([plank.id]);
  });

  it("says what to do when nothing is left", () => {
    expect(emptyLine({ query: "", area: "passing", onlyFits: true }, 1)).toContain("Only drills I can do");
    expect(emptyLine({ query: "zzz", area: ALL_AREAS, onlyFits: false }, 0)).toBe("No drill by that name. Try another word.");
    expect(countLine(1)).toBe("1 drill");
    expect(countLine(4)).toBe("4 drills");
  });

  it("finds one drill and its area for the drill screen", () => {
    expect(findDrill(groups, plank.id)?.areaLabel).toBe("Strength");
    expect(findDrill(groups, "gone")).toBeNull();
  });
});

describe("the drill bank in the app", () => {
  const mobile = path.resolve(__dirname, "../mobile");
  const at = (f: string) => readFileSync(path.join(mobile, f), "utf8");
  it("is a route the server answers, members only, and reads nothing it writes", () => {
    expect(APP_API.bank).toBe("/api/app/drills");
    const route = readFileSync(path.resolve(__dirname, "../app/api/app/drills/route.ts"), "utf8");
    // a member, and since kid mode (116) a kid account: every drill is free for a player under 13
    expect(route).toMatch(/appRoute\(\{ name: "drills", access: "training" \}/);
    expect(route).not.toMatch(/export const POST/);
  });

  it("is a row on Home and Train that opens the list, and the list opens a drill", () => {
    const home = at("src/HomeScreen.tsx");
    expect(home).toContain('router.push("/drills" as Href)');
    expect(home).toContain("Drill bank");
    expect(at("app/drills/index.tsx")).toContain("router.push(`/drills/${d.id}` as Href)");
  });

  it("trains a drill with the Extra Work picker's own action, and opens the new session", () => {
    const one = at("app/drills/[id].tsx");
    expect(one).toContain("add.mutateAsync({ drillIds: [found.drill.id] })");
    expect(one).toContain("router.replace(`/session/${res.session}`)");
    expect(one).toContain('label="Train this drill"');
    expect(one).toContain("drill.why");
  });
});
