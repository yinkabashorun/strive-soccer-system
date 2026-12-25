import { describe, expect, it, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { postRows, postWeek, rankAll, timeLabel, weekLabel, type LeaderboardEntry } from "@/lib/elite/leaderboard-post";
import { readFeature } from "@/lib/elite/discovery-read";
import { FEATURE_DETAIL, FEATURE_ROW } from "@/lib/elite/discovery";

const e = (id: string, minutes: number, featured = true, role = "player"): LeaderboardEntry => ({ id, fullName: `Player ${id}`, username: id, minutes, role, featured });

describe("the weekly top-5 post", () => {
  it("is last full week by default, this week on ask", () => {
    expect(postWeek("2026-12-14", null)).toEqual({ monday: "2026-12-07", sunday: "2026-12-13" });
    expect(postWeek("2026-12-16", null)).toEqual({ monday: "2026-12-07", sunday: "2026-12-13" });
    expect(postWeek("2026-12-16", "current")).toEqual({ monday: "2026-12-14", sunday: "2026-12-20" });
    expect(postWeek("2026-12-16", "2026-11-25")).toEqual({ monday: "2026-11-23", sunday: "2026-11-29" });
    // a day in the future or junk falls back to last week
    expect(postWeek("2026-12-16", "2027-01-05")).toEqual({ monday: "2026-12-07", sunday: "2026-12-13" });
    expect(postWeek("2026-12-16", "x")).toEqual({ monday: "2026-12-07", sunday: "2026-12-13" });
  });

  it("features only players who said yes, numbered among themselves", () => {
    const rows = postRows([e("a", 500), e("b", 450, false), e("c", 300), e("d", 200), e("e", 100), e("f", 90), e("g", 80)]);
    expect(rows.map((r) => [r.rank, r.id])).toEqual([
      [1, "a"],
      [2, "c"],
      [3, "d"],
      [4, "e"],
      [5, "f"],
    ]);
  });

  it("never features a coach, nobody with no time, and ties keep one order", () => {
    const all = rankAll([e("coach", 900, true, "admin"), e("z", 0), e("b", 300), e("a", 300)]);
    expect(all.map((r) => r.id)).toEqual(["a", "b"]);
    expect(postRows([e("x", 10, false)])).toEqual([]);
  });

  it("says times and weeks the way a player reads them", () => {
    expect(timeLabel(448)).toBe("7h 28m");
    expect(timeLabel(45)).toBe("45m");
    expect(timeLabel(120)).toBe("2h");
    expect(weekLabel({ monday: "2026-12-07", sunday: "2026-12-13" })).toBe("Dec 7 to 13");
    expect(weekLabel({ monday: "2026-12-28", sunday: "2027-01-03" })).toBe("Dec 28 to Jan 3");
  });
});

describe("the Feature me switch", () => {
  const admin = (r: { data: unknown; error: unknown }) =>
    ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => r }) }) }) }) as never;

  it("is off and not offered until 106 is there, and off by default", async () => {
    expect(await readFeature(admin({ data: null, error: { code: "42703" } }), "p")).toEqual({ available: false, on: false });
    expect(await readFeature(admin({ data: { feature_instagram: false }, error: null }), "p")).toEqual({ available: true, on: false });
    expect(await readFeature(admin({ data: { feature_instagram: true }, error: null }), "p")).toEqual({ available: true, on: true });
  });

  it("says what is posted and asks under-18s to ask a parent", () => {
    expect(FEATURE_ROW).toBe("Feature me on Strive's Instagram");
    expect(FEATURE_DETAIL).toMatch(/profile photo, name, @username and training time/);
    expect(FEATURE_DETAIL).toMatch(/Turn it off anytime\. Under 18\? Talk to a parent about it\./);
    expect(readFileSync("supabase/migrations/113_feature_instagram_on.sql", "utf8")).toMatch(/set default true/);
  });

  it("is off for everyone in the migration, and in Settings in the app", () => {
    expect(readFileSync("supabase/migrations/106_feature_on_instagram.sql", "utf8")).toMatch(/feature_instagram boolean not null default false/);
    const settings = readFileSync("mobile/app/settings.tsx", "utf8");
    expect(settings).toMatch(/FEATURE_ROW/);
    expect(settings).toMatch(/setDiscovery\(\{ feature: on \}\)/);
    expect(readFileSync("app/privacy/page.tsx", "utf8")).toMatch(/Feature me on Strive&apos;s/);
  });
});

describe("the hidden graphic link", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("is a 404 for everyone without the right key, and with no key set", async () => {
    vi.doMock("@/lib/elite/leaderboard-post-server", () => ({ leaderboardPostData: vi.fn(async () => ({ rows: [], check: [] })) }));
    vi.doMock("@/lib/elite/leaderboard-picture", () => ({ leaderboardPicture: vi.fn(), playerSlide: vi.fn() }));
    const { GET } = await import("@/app/api/og/leaderboard/route");
    delete process.env.LEADERBOARD_POST_KEY;
    expect((await GET(new Request("https://x/api/og/leaderboard?key=anything"))).status).toBe(404);
    process.env.LEADERBOARD_POST_KEY = "a-long-enough-secret-key";
    expect((await GET(new Request("https://x/api/og/leaderboard"))).status).toBe(404);
    expect((await GET(new Request("https://x/api/og/leaderboard?key=wrong"))).status).toBe(404);
    const ok = await GET(new Request("https://x/api/og/leaderboard?key=a-long-enough-secret-key&format=json"));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("Cache-Control")).toBe("no-store");
    delete process.env.LEADERBOARD_POST_KEY;
  });

  it("gives each featured player their own slide, and nothing past the last one", async () => {
    const row = { rank: 1, id: "a", name: "Lane L.", username: "lane", minutes: 448, featured: true, photo: null };
    const playerSlide = vi.fn(async () => new Response("png"));
    vi.doMock("@/lib/elite/leaderboard-post-server", () => ({ leaderboardPostData: vi.fn(async () => ({ rows: [row], check: [] })) }));
    vi.doMock("@/lib/elite/leaderboard-picture", () => ({ leaderboardPicture: vi.fn(), playerSlide }));
    const { GET } = await import("@/app/api/og/leaderboard/route");
    process.env.LEADERBOARD_POST_KEY = "a-long-enough-secret-key";
    expect((await GET(new Request("https://x/api/og/leaderboard?key=a-long-enough-secret-key&slide=1"))).status).toBe(200);
    expect(playerSlide).toHaveBeenCalledWith(row, expect.any(Object), 1);
    expect((await GET(new Request("https://x/api/og/leaderboard?key=a-long-enough-secret-key&slide=2"))).status).toBe(404);
    expect((await GET(new Request("https://x/api/og/leaderboard?key=a-long-enough-secret-key&slide=x"))).status).toBe(404);
    const b64 = await GET(new Request("https://x/api/og/leaderboard?key=a-long-enough-secret-key&slide=1&format=base64"));
    expect(await b64.text()).toBe(Buffer.from("png").toString("base64"));
    expect(b64.headers.get("Cache-Control")).toBe("no-store");
    // A player with no profile photo has no photo to hand back.
    expect((await GET(new Request("https://x/api/og/leaderboard?key=a-long-enough-secret-key&slide=1&format=photo"))).status).toBe(404);
    delete process.env.LEADERBOARD_POST_KEY;
  });

  it("reads only featured players' photos, and never typed or removed time", () => {
    const server = readFileSync("lib/elite/leaderboard-post-server.ts", "utf8");
    expect(server).toMatch(/\.neq\("proof", TYPED\)/);
    expect(server).toMatch(/\.is\("removed_at", null\)/);
    expect(server).toMatch(/avatarUrlsOf\(admin, rows\.map/);
  });
});
