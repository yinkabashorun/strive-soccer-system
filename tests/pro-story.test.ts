import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "fs";
import path from "path";
import * as story from "@/lib/elite/pro-story";
import { ATTRIBUTES } from "@/lib/elite/quiz";

const root = path.join(__dirname, "..");
const read = (f: string) => readFileSync(path.join(root, f), "utf8");

describe("the Strive Elite sign-up story", () => {
  it("every answer leads to a clip, a still and a name the quiz knows", () => {
    for (const s of story.STORY_SPOTS) {
      for (const f of [story.storyClip(s.id), story.storyStill(s.id), story.storyTile(s.id)]) expect(existsSync(path.join(root, "public", f)), f).toBe(true);
      // light enough to be playing by the time it is reached
      expect(statSync(path.join(root, "public", story.storyClip(s.id))).size).toBeLessThan(1_600_000);
      // four of these play at once on the first screen
      expect(statSync(path.join(root, "public", story.storyTile(s.id))).size).toBeLessThan(450_000);
      expect(ATTRIBUTES.map((a) => a.label) as string[]).toContain(s.weakness);
    }
  });
  it("keeps the picks in the order they were tapped, and drops anything else", () => {
    expect(story.storySpots(["speed", "weak_foot", "speed", "nope", 3]).map((s) => s.id)).toEqual(["speed", "weak_foot"]);
    expect(story.storySpots("speed")).toEqual([]);
    expect(story.STORY_WHO.line(story.storySpots(["speed"]))).toBe("Built around speed.");
    expect(story.STORY_WHO.line(story.storySpots(["speed", "weak_foot", "shooting"]))).toBe("Built around speed, weak foot and shooting.");
    expect(story.STORY_WHO.line(story.STORY_SPOTS)).toBe("Built around weak foot, first touch, speed and 3 more.");
  });
  it("the week loads like a real load: uneven, always forward, and under five seconds", () => {
    for (let n = 1; n <= 6; n++) {
      const plan = story.loadingPlan(story.STORY_SPOTS.slice(0, n));
      const total = story.loadingTotal(plan);
      expect(total, `${n}`).toBeLessThan(5000);
      expect(total, `${n}`).toBeGreaterThan(2800);
      let last = { pct: 0, found: 0 };
      for (let ms = 0; ms <= total + 25; ms += 25) {
        const at = story.loadingAt(plan, ms);
        expect(at.pct).toBeGreaterThanOrEqual(last.pct);
        expect(at.found).toBeGreaterThanOrEqual(last.found);
        expect(at.pick).toBeLessThan(n);
        last = at;
      }
      expect(last).toMatchObject({ pct: 100, found: n, over: true });
    }
  });
  it("shows a drill count only for what the bank really holds", () => {
    for (const s of story.STORY_SPOTS) expect(s.drills).toBeGreaterThan(0);
    // one with nothing filmed claims no count
    expect(story.loadingPlan([{ said: "heading", drills: 0 }])[0].line).toBe("Adding heading");
    // counted in the bank Jan 2 2027: 67 filmed drills across the six
    expect(story.STORY_SPOTS.reduce((a, s) => a + s.drills, 0)).toBe(67);
  });
  it("asks for two typed things and nothing more before the card", () => {
    const form = read("components/elite/ProJoinForm.tsx");
    expect(form.match(/<Input /g)).toHaveLength(2);
    expect(form).not.toMatch(/type="(password|tel)"/);
  });
  it("says the price, the monthly charge and iPhone only where the button is", () => {
    const t = story.storyTerms("$29 a month", 3);
    expect(t).toContain("Free for 3 days, then $29 a month, charged every month until you cancel.");
    expect(t).toContain("iPhone only");
  });
  it("a player under 13 needs a parent's word, and only the listed ages pass", () => {
    expect(story.storyAgreement(12)).not.toContain("I'm the player or");
    expect(story.storyAgreement(13)).toContain("I'm the player or");
    for (const v of [6, 99, "13", null, 12.5]) expect(story.cleanStoryAge(v)).toBeNull();
    expect(story.cleanStoryAge(18)).toBe(18);
  });
  it("the guest's video can be heard only until the call he invites them to is over", () => {
    expect(story.guestVideoNow(Date.parse("2027-01-03T19:59:00-05:00")).sound).toBe("Hear Tom");
    expect(story.guestVideoNow(Date.parse("2027-01-03T20:00:00-05:00")).sound).toBeNull();
    for (const f of [story.GUEST_VIDEO.clip, story.GUEST_VIDEO.still]) expect(existsSync(path.join(root, "public", f)), f).toBe(true);
  });
  it("keeps the house words", () => {
    expect(JSON.stringify(story)).not.toMatch(/—|\bAI\b|your child|your kid|guarantee|\b(they|them|their)\b/i);
  });
  it("the first password is set once, by the signed-in account that has none", () => {
    const a = read("lib/elite/auth-actions.ts");
    expect(a).toContain("data.user.app_metadata?.[NEEDS_PASSWORD] !== true");
  });
});

describe("the pick boxes never sit frozen on a phone that won't start a video", () => {
  it("every clip goes through LiveClip, with a moving picture behind it", () => {
    expect(read("components/elite/ProJoinForm.tsx")).not.toMatch(/<video/);
    expect(read("components/elite/LiveClip.tsx")).toMatch(/NotAllowedError/);
    for (const s of story.STORY_SPOTS) expect(existsSync(path.join(root, "public", story.storyTileMoving(s.id)))).toBe(true);
  });
});
