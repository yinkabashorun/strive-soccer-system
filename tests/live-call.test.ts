import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// THE SUNDAY LIVE CALL AND STRIVE ELITE AT $29 (Coach Yinka, Dec 22 2026).
// What is held here:
//   - which call is this week's, when Join shows, when the replay shows
//   - the Zoom link leaves the server only in a member's card, only inside
//     the join window; a free player's tease and every push never carry it
//   - the members' route is member-gated and gives nothing to an offer
//     without the call
//   - the one push an hour before: its words, once per call, never at night
//   - the price: $29 for new members, a $29 member is still shown and
//     credited $29, the affiliate commission is still a fixed $7.25

const ZOOM = "https://zoom.us/j/9876543210?pwd=secret";
const ROW = {
  id: "11111111-1111-4111-8111-111111111111",
  // Sunday Jan 10 2027, 7:00 PM New York = 00:00 UTC Jan 11
  scheduled_at: "2027-01-11T00:00:00.000Z",
  zoom_url: ZOOM,
  guest_name: "Coach Gary",
  guest_line: "Armenia U19",
  guest_photo_url: "/free-demo/av-gary.jpg",
  replay_url: null as string | null,
};
const START = Date.parse(ROW.scheduled_at);
const MIN = 60_000;

// ---- the database, stood in for --------------------------------------
const db = {
  calls: [] as (typeof ROW)[],
  players: [] as { id: string; tier: string; subscription_status: string }[],
  notified: [] as { player: string; title: string; body: string; key: string | null }[],
  claimed: new Set<string>(),
};
function rows(table: string) {
  if (table === "elite_live_calls") return db.calls;
  if (table === "elite_players") return db.players;
  return [];
}
function builder(table: string) {
  let out = [...rows(table)] as Record<string, unknown>[];
  const b: Record<string, unknown> = {
    select: () => b,
    order: () => b,
    limit: () => b,
    eq: () => b,
    gte: (col: string, v: string) => ((out = out.filter((r) => String(r[col]) >= v)), b),
    lte: (col: string, v: string) => ((out = out.filter((r) => String(r[col]) <= v)), b),
    in: (col: string, vs: string[]) => ((out = out.filter((r) => vs.includes(String(r[col])))), b),
    then: (ok: (v: { data: unknown; error: null }) => unknown) => Promise.resolve({ data: out, error: null }).then(ok),
  };
  return b;
}
vi.mock("@/lib/elite/supabase/server", () => ({
  createServiceClient: () => ({ from: (t: string) => builder(t) }),
}));
vi.mock("@/lib/elite/health", () => ({ withoutPlayersOnBreak: async (_db: unknown, p: unknown[]) => p }));
vi.mock("@/lib/elite/notify", () => ({
  notifyPlayer: async (player: string, n: { title: string; body: string; key: string | null }) => {
    const k = `${player}:${n.key}`;
    if (db.claimed.has(k)) return { bell: "already", pushed: 0, held: "already" };
    db.claimed.add(k);
    db.notified.push({ player, title: n.title, body: n.body, key: n.key });
    return { bell: "written", pushed: 1, held: null };
  },
}));
vi.mock("next/cache", async (actual) => ({ ...(await actual<typeof import("next/cache")>()), unstable_noStore: () => undefined }));
// the route's gate is appRoute's (held in tests/app-api.test.ts): here the
// options it declares and the handler it wraps
vi.mock("@/lib/elite/app-api", () => ({
  appRoute: (opts: unknown, h: (ctx: unknown) => unknown) => Object.assign(h, { opts }),
}));

import {
  LIVE_JOIN,
  LIVE_REPLAY,
  LIVE_TEASE_NONE,
  currentLiveCall,
  defaultLiveCall,
  guestWords,
  liveCallCard,
  liveCallState,
  liveCallTease,
  liveReminderDue,
} from "@/lib/elite/live-call";
import { featureOn } from "@/lib/elite/tiers";
import { liveCallNotice, noticeProblems } from "@/lib/elite/notices";
import { PRO_MONTHLY_CENTS, PRO_PRICE_LINE } from "@/lib/elite/pro";
import { AFFILIATE_COMMISSION_CENTS, discountedCents, managePriceLine, proPriceLineFor } from "@/lib/elite/affiliate";

const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");

beforeEach(() => {
  db.calls = [ROW];
  db.players = [];
  db.notified = [];
  db.claimed = new Set();
});

describe("this week's call", () => {
  it("defaults the coach's form to the next Sunday at 7:00 PM", () => {
    expect(defaultLiveCall("2026-12-22")).toEqual({ day: "2026-12-27", time: "19:00" }); // a Tuesday
    expect(defaultLiveCall("2027-01-10")).toEqual({ day: "2027-01-10", time: "19:00" }); // a Sunday: today
  });

  it("is the next call not yet ended; with none coming, the last one with its replay, for a week", () => {
    const next = { ...ROW, id: "b", scheduled_at: new Date(START + 7 * 864e5).toISOString() };
    expect(currentLiveCall([next, ROW], START - 864e5)?.id).toBe(ROW.id);
    // during the call it is still this week's call
    expect(currentLiveCall([next, ROW], START + 59 * MIN)?.id).toBe(ROW.id);
    expect(currentLiveCall([next, ROW], START + 61 * MIN)?.id).toBe("b");
    // ended, no next call: only with a replay, and only for a week
    expect(currentLiveCall([ROW], START + 2 * 3_600_000)).toBeNull();
    const replay = { ...ROW, replay_url: "https://youtu.be/abc" };
    expect(currentLiveCall([replay], START + 2 * 3_600_000)?.id).toBe(ROW.id);
    expect(currentLiveCall([replay], START + 9 * 864e5)).toBeNull();
  });

  it("shows Join from 15 minutes before the start to the end of the hour", () => {
    expect(liveCallState(ROW, START - 16 * MIN)).toBe("upcoming");
    expect(liveCallState(ROW, START - 15 * MIN)).toBe("join");
    expect(liveCallState(ROW, START + 59 * MIN)).toBe("join");
    expect(liveCallState(ROW, START + 60 * MIN)).toBe("ended");
    expect(liveCallState({ ...ROW, replay_url: "https://youtu.be/abc" }, START + 60 * MIN)).toBe("replay");
  });
});

describe("the member's card", () => {
  it("names the guest, says when, and carries the Zoom link only inside the join window", () => {
    const early = liveCallCard(ROW, START - 3 * 864e5, "https://thestriveapp.com");
    expect(early.eyebrow).toBe("Live Sunday 7 PM ET");
    expect(early.title).toBe("with Coach Gary, Armenia U19");
    expect(early.when).toBe("This Sunday at 7 PM ET");
    expect(early.action).toBeNull();
    expect(JSON.stringify(early)).not.toContain("zoom.us");
    expect(early.photo).toBe("https://thestriveapp.com/free-demo/av-gary.jpg");

    const now = liveCallCard(ROW, START - 5 * MIN);
    expect(now.action).toEqual({ label: LIVE_JOIN, url: ZOOM });

    const after = liveCallCard({ ...ROW, replay_url: "https://youtu.be/abc" }, START + 2 * 3_600_000);
    expect(after.action).toEqual({ label: LIVE_REPLAY, url: "https://youtu.be/abc" });
    expect(JSON.stringify(after)).not.toContain("zoom.us");
  });

  it("is Coach Yinka's own call when no guest is written yet, and dates a call further out", () => {
    expect(guestWords({ guest_name: "", guest_line: "" })).toBe("with Coach Yinka");
    expect(guestWords({ guest_name: "Gary", guest_line: "" })).toBe("with Gary");
    // Dec 22 2026: Jan 10 is not this Sunday
    expect(liveCallCard(ROW, Date.parse("2026-12-22T15:00:00Z")).when).toBe("Sunday, Jan 10 at 7 PM ET");
  });

  it("never shows a photo from another host", () => {
    expect(liveCallCard({ ...ROW, guest_photo_url: "https://evil.example/x.jpg" }, START).photo).toBeNull();
  });
});

describe("a free player's tease", () => {
  it("names the guest only once a real photo is uploaded (Dec 27 2026)", () => {
    const t = liveCallTease({ ...ROW, guest_photo_url: null }, START - 3 * 864e5);
    expect(t.line).toBe("This Sunday at 7 PM ET: Coach Yinka.");
    expect(JSON.stringify(t)).not.toContain("Gary");
    expect(JSON.stringify(t)).not.toMatch(/watching|\d+ members/);
  });
  it("names the guest and when, and never carries a link", () => {
    const t = liveCallTease(ROW, START - 3 * 864e5);
    expect(t).toEqual({
      label: "Every Sunday, live",
      line: "This Sunday at 7 PM ET: Coach Gary, Armenia U19.",
      members: "Strive Elite members are on the call.",
    });
    for (const at of [START - 3 * 864e5, START - 5 * MIN, START + 2 * 3_600_000]) {
      expect(JSON.stringify(liveCallTease({ ...ROW, replay_url: "https://youtu.be/abc" }, at))).not.toMatch(/https?:/);
    }
  });

  it("says what Strive Elite gets when no call is set", () => {
    expect(liveCallTease(null).line).toBe(LIVE_TEASE_NONE);
    expect(LIVE_TEASE_NONE).toBe("Every Sunday at 7 PM ET, Strive Elite members get a live call with Coach Yinka and a guest.");
  });

  it("is built from the tease alone on the server, never the member's card", async () => {
    const free = read("lib/elite/free-app-server.ts");
    expect(free).toContain("liveCallTeaseNow()");
    expect(free).not.toMatch(/liveCallCard|zoom_url/);
    const { liveCallTeaseNow } = await import("@/lib/elite/live-call-data");
    expect(JSON.stringify(await liveCallTeaseNow(START - 5 * MIN))).not.toContain("zoom");
  });
});

describe("who gets the call", () => {
  it("every paying member: Strive Elite, Elite (the lifetime families) and Complete", () => {
    for (const t of ["pro", "elite", "complete"]) expect(featureOn(t, "liveCall"), t).toBe(true);
  });

  it("the members' route is member-gated and gives nothing to an offer without the call", async () => {
    const mod = (await import("@/app/api/app/live/route")) as unknown as {
      GET: ((ctx: { player: { tier: string } | null }) => Promise<{ live: unknown }>) & { opts: { access: string } };
      dynamic: string;
    };
    expect(mod.GET.opts.access).toBe("member");
    expect(mod.dynamic).toBe("force-dynamic");
    vi.useFakeTimers();
    vi.setSystemTime(START - 5 * MIN);
    try {
      const pro = await mod.GET({ player: { tier: "pro" } });
      expect(JSON.stringify(pro.live)).toContain(ZOOM);
      // no player row (a free account never passes the member gate; if it
      // did, it still gets nothing)
      expect((await mod.GET({ player: null })).live).toBeNull();
      vi.setSystemTime(START - 3 * 864e5);
      expect(JSON.stringify((await mod.GET({ player: { tier: "pro" } })).live)).not.toContain("zoom");
    } finally {
      vi.useRealTimers();
    }
  });

  it("the coach actions are coaches only and check every link", () => {
    const actions = read("lib/elite/live-call-actions.ts");
    expect(actions).toMatch(/^"use server";/);
    expect(actions).toContain('if (!viewer || viewer.role === "player") return null;');
    expect(actions).toContain("cleanHttps(input.zoom_url)");
    expect(actions).toContain("cleanOwnPhoto(photoRaw)");
    const sql = read("supabase/migrations/107_live_calls.sql");
    expect(sql).toContain("enable row level security");
    expect(sql).toContain("public.elite_is_coach()");
    expect(sql).not.toMatch(/\bdrop\b/i);
    expect(sql).not.toMatch(/for select using \(true\)/);
  });
});

describe("the one push, an hour before", () => {
  it("says who and when, never a link, and passes the notice rule", () => {
    const n = liveCallNotice({ callId: ROW.id, at: "7", guest: "Coach Gary" });
    expect({ title: n.title, body: n.body, path: n.path, key: n.key, topic: n.topic }).toEqual({
      title: "Live at 7 with Coach Gary",
      body: "Your Sunday call starts in an hour.",
      path: "/dashboard",
      key: `live_call:${ROW.id}`,
      topic: "week",
    });
    expect(noticeProblems(n)).toEqual([]);
    expect(JSON.stringify(n)).not.toMatch(/https?:|zoom/i);
  });

  it("is due from 75 to 15 minutes out: the 6 PM run for a 7 PM call", () => {
    expect(liveReminderDue(ROW.scheduled_at, START - 60 * MIN)).toBe(true);
    expect(liveReminderDue(ROW.scheduled_at, START - 120 * MIN)).toBe(false);
    expect(liveReminderDue(ROW.scheduled_at, START - 10 * MIN)).toBe(false);
  });

  it("goes once per call to each member whose offer includes it, never to anyone else", async () => {
    db.players = [
      { id: "pro", tier: "pro", subscription_status: "active" },
      { id: "elite", tier: "elite", subscription_status: "active" },
    ];
    const { remindLiveCalls } = await import("@/lib/elite/live-call-server");
    const at = new Date(START - 60 * MIN); // 6:00 PM New York
    expect(await remindLiveCalls(at)).toEqual({ sent: 2 });
    expect(await remindLiveCalls(new Date(START - 55 * MIN))).toEqual({ sent: 0 }); // a second run: nothing
    expect(db.notified.map((x) => x.player).sort()).toEqual(["elite", "pro"]);
    expect(db.notified.every((x) => x.title === "Live at 7 with Coach Gary")).toBe(true);
    // the server reads the call's time and guest, never its link
    expect(read("lib/elite/live-call-server.ts")).not.toContain("zoom_url");
  });

  it("is never sent between 9:30 PM and 7 AM New York", async () => {
    db.players = [{ id: "pro", tier: "pro", subscription_status: "active" }];
    db.calls = [{ ...ROW, scheduled_at: "2027-01-11T04:00:00.000Z" }]; // 11 PM New York
    const { remindLiveCalls } = await import("@/lib/elite/live-call-server");
    expect(await remindLiveCalls(new Date(Date.parse("2027-01-11T03:00:00.000Z")))).toEqual({ sent: 0 });
  });

  it("is run by the hourly job", () => {
    expect(read("app/api/elite/cron/weekly-plans/route.ts")).toContain("await remindLiveCalls().catch(");
  });
});

describe("the price: $29 for new members", () => {
  it("is one number, and 10% off with a code is $26.10", () => {
    expect(PRO_MONTHLY_CENTS).toBe(2900);
    expect(PRO_PRICE_LINE).toBe("$29 a month");
    expect(discountedCents()).toBe(2610);
    expect(proPriceLineFor(true)).toBe("$26.10 a month");
  });

  it("a member who joined at another price is shown and credited their own price", async () => {
    expect(managePriceLine(1900, false, PRO_PRICE_LINE)).toBe("$19 a month");
    expect(managePriceLine(1900, true, "$26.10 a month with Coach Mike's code")).toBe("$17.10 a month");
    expect(managePriceLine(2900, false, PRO_PRICE_LINE)).toBe(PRO_PRICE_LINE);
    expect(managePriceLine(null, false, PRO_PRICE_LINE)).toBe(PRO_PRICE_LINE);
    const { subscriptionMonthCents } = await import("@/lib/elite/pro-server");
    expect(subscriptionMonthCents({ items: { data: [{ price: { unit_amount: 1900 } }] } })).toBe(1900);
    expect(subscriptionMonthCents({ items: { data: [] } })).toBe(2900);
  });

  it("the checkout writes the price inline, so every existing subscription keeps its own", () => {
    const pro = read("lib/elite/pro.ts");
    expect(pro).toContain("price_data: {");
    expect(pro).toContain("unit_amount: PRO_MONTHLY_CENTS,");
    expect(pro).not.toMatch(/\bprice: ["'`]price_/);
  });

  it("leaves the affiliate commission a fixed $7.25 (his call at $29 is open)", () => {
    expect(AFFILIATE_COMMISSION_CENTS).toBe(725);
  });
});

describe("a call with no guest photo is shown to nobody (Dec 27 2026)", () => {
  it("callShown needs a real photo on our site", async () => {
    const { callShown } = await import("../lib/elite/live-call");
    expect(callShown({ guest_photo_url: "/live-guests/abc.jpg" })).toBe(true);
    expect(callShown({ guest_photo_url: null })).toBe(false);
    expect(callShown({ guest_photo_url: "" })).toBe(false);
  });
  it("every reader members, free players and the reminder use goes through it", () => {
    const data = readFileSync("lib/elite/live-call-data.ts", "utf8");
    expect(data).toMatch(/return rows\.filter\(callShown\)/);
    expect(data).toMatch(/row && callShown\(row\)/);
    expect(data).toMatch(/pastCalls\(now\)\)\.filter\(callShown\)/);
    expect(readFileSync("lib/elite/live-call-server.ts", "utf8")).toMatch(/callShown\(c\) && liveReminderDue/);
  });
});
