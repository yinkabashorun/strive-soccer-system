import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { APPLICATION_WORDS, joinLeftWords, joinProgress, pageProgress } from "@/lib/elite/application-bar";
import { FIRST_GUEST, guestLabel, guestShows, untilCall } from "@/lib/elite/first-guest";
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

// The page itself, in black (Jan 1 2027, Coach Yinka: "Make the landing
// page more engaging ... more sticky"; "loads as fast as freaking possible").
describe("the Strive Elite page", () => {
  const read = (f: string) => readFileSync(path.join(__dirname, "..", f), "utf8");
  const page = read("app/(public)/pro/page.tsx");
  const player = read("components/elite/VslFilePlayer.tsx");
  it("leads with the bar, the video and the button, then the guest", () => {
    const order = ["<PageApplicationBar", "<VslFilePlayer", 'id="cta-top"', "guestShows(now) &&", "<StickyStart"].map((x) => page.indexOf(x));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(page).toContain("{c.underButton}");
    expect(page).toContain("pros and D1 standouts");
    expect(page).not.toMatch(/startPageCounts|start-page-server/);
    expect(startButton()).toEqual({ button: startPage({ drills: 1, courses: 1 }).button, underButton: startPage({ drills: 1, courses: 1 }).underButton });
  });
  it("the application bar opens near the end, only moves forward, and is never full", () => {
    expect(pageProgress(0, false)).toBe(88);
    expect(pageProgress(NaN, false)).toBe(88);
    const walk = [pageProgress(0, false), pageProgress(1, false), pageProgress(1, true), ...[0, 1, 2, 3, 4].map((i) => joinProgress(i, 5))];
    expect([...walk].sort((a, b) => a - b)).toEqual(walk);
    expect(Math.max(...walk)).toBe(98);
    expect(joinLeftWords(0, 5)).toBe("5 quick steps left");
    expect(joinLeftWords(4, 5)).toBe("Last step");
  });
  it("says this Sunday only in the week of the call", () => {
    expect(guestLabel(new Date("2026-12-28T04:59:00Z"))).toBe("Our guest Sunday, January 3");
    expect(guestLabel(new Date("2026-12-28T05:00:00Z"))).toBe("Our guest this Sunday");
  });

  it("the guest's picture swipes to the guest's video, fetched only then and never over the sales video", () => {
    const swipe = readFileSync("components/elite/GuestSwipe.tsx", "utf8");
    expect(page).toContain("<GuestSwipe photo={g.photo}");
    expect(swipe).toContain("snap-x snap-mandatory");
    expect(swipe).toContain('preload="none"');
    expect(swipe).toContain("if (!now) return v.pause()");
    expect(swipe.match(/hushOthers\(v\)/g)).toHaveLength(2);
  });

  it("the guest leaves the page an hour after the call starts", () => {
    expect(guestShows(new Date("2027-01-04T00:59:00Z"))).toBe(true);
    expect(guestShows(new Date("2027-01-04T01:00:00Z"))).toBe(false);
    expect(untilCall(new Date("2027-01-02T22:48:00Z"))).toEqual({ days: 1, hours: 1, minutes: 12 });
    expect(untilCall(new Date("2027-01-04T00:00:00Z"))).toBeNull();
    expect(JSON.stringify([FIRST_GUEST, APPLICATION_WORDS])).not.toMatch(/\u2014|your (child|kid)/i);
  });
  it("a scroll never leaves the video stopped: a refused unmute goes back to mute", () => {
    expect(player).toMatch(/\.catch\(\(\) => \{\s*if \(cancelled\) return;\s*v\.muted = true;\s*v\.play\(\)/);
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

  // Jan 2 2027, Coach Yinka: the questions pop up over the picture like the carousel.
  it("brings the questions in over the guest's picture, not as a list under it", () => {
    const page = readFileSync("app/(public)/pro/page.tsx", "utf8");
    expect(page).toContain("questions={g.questions}");
    expect(page).not.toContain("g.questions.map");
    expect(readFileSync("components/elite/GuestSwipe.tsx", "utf8")).toContain("<GuestQuestions questions={questions} />");
  });
});
