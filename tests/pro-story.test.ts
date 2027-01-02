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
      expect(s.next.taps).toHaveLength(3);
      expect(s.fix.drill).toBeTruthy();
    }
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
  it("keeps the house words", () => {
    expect(JSON.stringify(story)).not.toMatch(/—|\bAI\b|your child|your kid|guarantee|\b(they|them|their)\b/i);
  });
  it("the first password is set once, by the signed-in account that has none", () => {
    const a = read("lib/elite/auth-actions.ts");
    expect(a).toContain("data.user.app_metadata?.[NEEDS_PASSWORD] !== true");
  });
});
