import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cancelAsk, manageDay, manageLine, PRO_MANAGE_ROW } from "@/lib/elite/pro-manage";

// MANAGE STRIVE ELITE (Dec 3 2026, Coach Yinka: a player cancels inside the
// iPhone app, not only on the website). What is held here: the words for
// each state, where the card stands is read from Stripe itself (our own
// row stays "active" until a cancelled one ends), a Stripe that cannot be
// reached is never read as "nothing to cancel", the take-back only touches
// a subscription set to stop, and the row is in the app's Settings.

const read = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8");

const subs: Record<string, Record<string, unknown>> = {};
const updates: { id: string; patch: Record<string, unknown> }[] = [];
let stripeDown = false;
let rows: Record<string, unknown>[] = [];

class Q {
  then(res: (v: unknown) => void) {
    return res({ data: rows, error: null });
  }
  select() {
    return this;
  }
  eq() {
    return this;
  }
  in() {
    return this;
  }
  not() {
    return this;
  }
}
vi.mock("@/lib/elite/supabase/server", () => ({ createServiceClient: () => ({ from: () => new Q() }) }));
vi.mock("@/lib/stripe", () => ({
  isStripeConfigured: () => true,
  stripe: () => ({
    subscriptions: {
      retrieve: async (id: string) => {
        if (stripeDown) throw new Error("down");
        return subs[id];
      },
      update: async (id: string, patch: Record<string, unknown>) => {
        updates.push({ id, patch });
        Object.assign(subs[id], patch);
        return subs[id];
      },
    },
  }),
}));

const JAN3 = Date.UTC(2027, 0, 3, 17) / 1000;

beforeEach(() => {
  for (const k of Object.keys(subs)) delete subs[k];
  updates.length = 0;
  stripeDown = false;
  rows = [{ stripe_subscription_id: "sub_1", status: "active" }];
  subs.sub_1 = { status: "active", cancel_at_period_end: false, cancel_at: null, current_period_end: JAN3 };
});

describe("the words", () => {
  const on = { state: "on" as const, date: new Date(JAN3 * 1000).toISOString(), price: "$29 a month" };
  it("says the next payment, the cancel and nothing to cancel in plain words", () => {
    expect(manageDay(on.date)).toBe("January 3");
    expect(manageLine(on)).toBe("Your next payment is January 3.");
    expect(manageLine({ ...on, state: "ending" })).toBe(
      "Cancelled. You won't be charged again. Strive Elite stays on until January 3."
    );
    expect(manageLine({ ...on, state: "none", date: null })).toMatch(/nothing to cancel/);
    expect(cancelAsk(on)).toMatch(/stays on until January 3/);
    expect(cancelAsk(on)).toMatch(/friends and your clubs all stay/);
  });
  it("has no em dash and never says they", () => {
    const all = [manageLine(on), manageLine({ ...on, state: "ending" }), cancelAsk(on), PRO_MANAGE_ROW].join(" ");
    expect(all).not.toMatch(/—/);
    expect(all).not.toMatch(/\b(they|them|their)\b/i);
  });
});

describe("where the card stands (Stripe, not our own row)", () => {
  it("a running card is on, with its next payment", async () => {
    const { proManageStatus } = await import("@/lib/elite/pro-server");
    const s = await proManageStatus("prof");
    expect(s).toEqual({ ok: true, state: "on", date: new Date(JAN3 * 1000).toISOString() });
  });
  it("says the price the card was opened at: a member from before Dec 22 2026 pays $29, not $29", async () => {
    (subs.sub_1 as Record<string, unknown>).items = { data: [{ price: { unit_amount: 2900 } }] };
    const { proManageStatus } = await import("@/lib/elite/pro-server");
    expect(await proManageStatus("prof")).toMatchObject({ ok: true, state: "on", monthCents: 2900 });
  });
  it("a cancelled card reads as ending although our row still says active", async () => {
    subs.sub_1.cancel_at_period_end = true;
    const { proManageStatus } = await import("@/lib/elite/pro-server");
    expect(await proManageStatus("prof")).toMatchObject({ ok: true, state: "ending" });
  });
  it("no running row is none; Stripe down is an error, never none", async () => {
    const { proManageStatus } = await import("@/lib/elite/pro-server");
    stripeDown = true;
    expect(await proManageStatus("prof")).toEqual({ ok: false });
    rows = [];
    expect(await proManageStatus("prof")).toEqual({ ok: true, state: "none", date: null });
  });
  it("cancel stops at the end of the paid month; keep takes it back", async () => {
    const { cancelSubscriptions, resumeSubscriptions, proManageStatus } = await import("@/lib/elite/pro-server");
    expect((await cancelSubscriptions("prof", "period_end")).ok).toBe(true);
    expect(updates[0]).toEqual({ id: "sub_1", patch: { cancel_at_period_end: true } });
    expect((await proManageStatus("prof")) as { state?: string }).toMatchObject({ state: "ending" });
    expect((await resumeSubscriptions("prof")).ok).toBe(true);
    expect(updates[1]).toEqual({ id: "sub_1", patch: { cancel_at_period_end: false } });
    // nothing set to stop: nothing to take back
    expect((await resumeSubscriptions("prof")).ok).toBe(false);
  });
});

describe("in the iPhone app", () => {
  it("Settings has the row for a Strive Elite player, opening the screen", () => {
    const settings = read("mobile/app/settings.tsx");
    expect(settings).toMatch(/isPro\(me\.data\?\.player\?\.tier\)/);
    expect(settings).toMatch(/router\.push\("\/pro-manage"/);
  });
  it("the screen is always reachable, like delete account", () => {
    expect(read("mobile/src/navigation.ts")).toMatch(/const ALWAYS = new Set\(\[[^\]]*"pro-manage"/);
    expect(read("mobile/app/_layout.tsx")).toMatch(/<Stack.Screen name="pro-manage" \/>/);
  });
  it("cancels through the server, asking once first", () => {
    const screen = read("mobile/app/pro-manage.tsx");
    expect(screen).toMatch(/cancelAsk\(m\)/);
    expect(screen).toMatch(/go\("cancel"\)/);
    expect(screen).toMatch(/go\("resume"\)/);
    const route = read("app/api/app/pro/route.ts");
    expect(route).toMatch(/cancelSubscriptions\(viewer\.profile\.id, "period_end"\)/);
    expect(route).toMatch(/isPro\(player\.tier\)/);
  });
});
