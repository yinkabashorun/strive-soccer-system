import { describe, expect, it } from "vitest";
import { courseSalesName, startPage } from "@/lib/elite/start-page";

// The Strive Elite sales page (Dec 29 2026): the house copy rules, and only
// true numbers.
describe("the Strive Elite sales page words", () => {
  const c = startPage({ drills: 83, courses: 8 });
  const all = JSON.stringify(c);
  it("keeps the house rules", () => {
    expect(all).not.toMatch(/\u2014/);
    expect(all).not.toMatch(/your (child|kid)/i);
    expect(all).not.toMatch(/\bAI\b|algorithm|automated/);
    expect(all).not.toMatch(/guarantee/i);
  });
  it("offers the 3 free days and the real price", () => {
    expect(c.button).toBe("Start my 3 days free");
    expect(c.underButton).toBe("Free for 3 days, then $29 a month. Cancel anytime.");
    expect(c.price.anchor).toContain("$100");
  });
  it("uses live counts and never shows a zero", () => {
    expect(all).toContain("83 drills on video, plus");
    expect(startPage({ drills: 83, courses: 8, lessons: 86 }).tiles[1].title).toBe("100+ drills and lessons");
    expect(startPage({ drills: 83, courses: 8, lessons: 10 }).tiles[1].title).toBe("83 drills on video");
    expect(all).toContain("8 courses");
    expect(JSON.stringify(startPage({ drills: 0, courses: 0 }))).not.toMatch(/\b0 (drills|courses)/);
  });
  it("names the courses for the page, First Touch for Keep It Up, and keeps an unknown name", () => {
    const list = startPage({ drills: 83, courses: 2, courseNames: ["Keep It Up", "Something New"] }).offer.today[2].list;
    expect(list).toEqual(["First Touch Mastery", "Something New"]);
    expect(courseSalesName("General Nutrition Guide")).toMatch(/General/);
  });
});
