import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { hasVoice, isTutorials } from "@/lib/elite/courses";

// The shooting course (Jan 2 2027). "Make sure only those tutorials have
// sound": a file has a sound track exactly when its name says tutorial.
const root = join(__dirname, "..");
const DRILLS = join(root, "public/drills");
const sql = readFileSync(join(root, "supabase/migrations/124_shooting_course.sql"), "utf8");

describe("only the tutorials have sound", () => {
  const clips = readdirSync(DRILLS).filter((f) => f.endsWith(".mp4"));
  it("every drill clip is silent and every tutorial talks", () => {
    for (const f of clips) {
      // an mp4's sound track declares itself with a "soun" handler
      expect([f, readFileSync(join(DRILLS, f)).includes("soun")]).toEqual([f, f.startsWith("tutorial-")]);
      expect(hasVoice(`https://thestriveapp.com/drills/${f}`)).toBe(f.startsWith("tutorial-"));
    }
    expect(clips.filter((f) => f.startsWith("tutorial-")).sort()).toEqual(["tutorial-heading.mp4", "tutorial-volley.mp4"]);
  });
  it("nothing else can turn sound on", () => {
    for (const v of [null, undefined, "", "https://x.com/tutorial.mp4", "/drills/posters/tutorial-volley.jpg"]) expect(hasVoice(v)).toBe(false);
  });
});

describe("the shooting course", () => {
  it("names only clips that are in the app", () => {
    const used = [...sql.matchAll(/\/drills\/([a-z0-9-]+\.mp4)/g)].map((m) => m[1]);
    expect(used).toHaveLength(6);
    for (const f of used) expect(readdirSync(DRILLS)).toContain(f);
  });
  it("starts with two drills, one from each side", () => {
    expect(sql).toContain("(1, 'One touch, then shoot', 'Shooting: Touch past the cones, right side'");
    expect(sql).toContain("(1, 'One touch, then shoot', 'Shooting: Touch past the cones, left side'");
  });
  it("keeps the two tutorials apart, at the bottom, with no level number", () => {
    expect(sql.match(/\(cid, 4, 'Tutorials'/g)).toHaveLength(2);
    const t = { drill: null, video_url: "https://thestriveapp.com/drills/tutorial-volley.mp4" };
    const d = { drill: null, video_url: "https://thestriveapp.com/drills/shooting-out-of-the-air.mp4" };
    expect([isTutorials({ steps: [t, t] }), isTutorials({ steps: [t, d] }), isTutorials({ steps: [] })]).toEqual([true, false, false]);
  });
  it("only adds: no update, no delete", () => {
    expect(sql.replace(/--.*$/gm, "")).not.toMatch(/\b(update|delete|drop)\b/i);
  });
});
