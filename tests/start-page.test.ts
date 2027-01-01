import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { courseSalesName, startButton, startPage } from "@/lib/elite/start-page";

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

// The page itself (Jan 1 2027, Coach Yinka: "Just have the vsl and CTA",
// "make sure it loads as fast as freaking possible").
describe("the Strive Elite page is the video and the button", () => {
  const read = (f: string) => readFileSync(path.join(__dirname, "..", f), "utf8");
  const page = read("app/(public)/pro/page.tsx");
  const player = read("components/elite/VslFilePlayer.tsx");
  it("carries one video, one button, the price line, and no photo or count", () => {
    expect(page.match(/<VslFilePlayer/g)).toHaveLength(1);
    expect(page.match(/<ProStartLink/g)).toHaveLength(1);
    expect(page).toContain("{c.underButton}");
    expect(page).not.toMatch(/<img|<h2|<section|startPageCounts|start-page-server/);
    expect(startButton()).toEqual({ button: startPage({ drills: 1, courses: 1 }).button, underButton: startPage({ drills: 1, courses: 1 }).underButton });
  });
  it("the video starts from the tag itself, in the small format first, and is kept by the browser", () => {
    expect(player).toMatch(/autoPlay\s+muted=\{!unmuted\}/);
    expect(player.indexOf("src={hevc}")).toBeLessThan(player.indexOf('<source src={src}'));
    expect(read("next.config.js")).toContain("immutable");
    for (const f of ["vsl.mp4", "vsl-hevc.mp4"]) {
      const b = readFileSync(path.join(__dirname, "../public/pro", f));
      // the index sits at the front, so playing starts before the whole file is in
      expect(b.indexOf("moov"), f).toBeLessThan(64);
      expect(b.length, f).toBeLessThan(20_000_000);
    }
  });
  it("no page waits on Google's font file before it draws", () => {
    expect(read("app/layout.tsx").replace(/<noscript>[\s\S]*?<\/noscript>/, "")).not.toMatch(/rel="stylesheet"\s*\/?>/);
  });
});
