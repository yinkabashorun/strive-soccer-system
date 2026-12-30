import { beforeEach, describe, expect, it, vi } from "vitest";

// THE AFFILIATE PROGRAM, END TO END: the real server code
// (lib/elite/affiliate-server.ts and the one Strive Elite checkout,
// lib/elite/pro-server.ts openProCheckout) against an in-memory copy of
// the tables it touches, with migration 099's lock played by the fake
// database exactly as the trigger does it (a code already on an account
// can never change, whoever asks). Stripe is stood in for, and records
// every checkout it is asked to open.

type Row = Record<string, unknown>;
let db: Record<string, Row[]> = {};
const KEYS: Record<string, string> = { elite_affiliates: "code", elite_profiles: "id", elite_affiliate_payments: "invoice_id" };

class Query {
  private filters: ((r: Row) => boolean)[] = [];
  private op: "select" | "insert" | "update" | "upsert" = "select";
  private payload: Row = {};
  private returning = false;
  private ignoreDup = false;
  constructor(private table: string) {}
  select() {
    if (this.op !== "select") this.returning = true;
    return this;
  }
  insert(row: Row) {
    this.op = "insert";
    this.payload = row;
    return this;
  }
  update(row: Row) {
    this.op = "update";
    this.payload = row;
    return this;
  }
  upsert(row: Row, opts?: { ignoreDuplicates?: boolean }) {
    this.op = "upsert";
    this.payload = row;
    this.ignoreDup = Boolean(opts?.ignoreDuplicates);
    return this;
  }
  eq(c: string, v: unknown) { this.filters.push((r) => r[c] === v); return this; }
  is(c: string, v: unknown) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
  in(c: string, vs: unknown[]) { this.filters.push((r) => vs.includes(r[c])); return this; }
  not(c: string, _op: string, v: unknown) { this.filters.push((r) => (r[c] ?? null) !== v); return this; }
  order() { return this; }
  limit() { return this; }
  range() { return this; }
  maybeSingle() { return this.run().then((r) => ({ data: (r.data as Row[] | null)?.[0] ?? null, error: r.error })); }
  then<T>(ok: (v: { data: unknown; error: unknown }) => T, bad?: (e: unknown) => T) { return this.run().then(ok, bad); }
  private async run(): Promise<{ data: unknown; error: unknown }> {
    const rows = (db[this.table] ??= []);
    const key = KEYS[this.table];
    if (this.op === "insert" || this.op === "upsert") {
      if (key && rows.some((r) => r[key] === this.payload[key])) {
        return this.ignoreDup ? { data: [], error: null } : { data: null, error: { code: "23505" } };
      }
      rows.push({ ...this.payload });
      return { data: [this.payload], error: null };
    }
    if (failProfileRead && this.table === "elite_profiles" && this.op === "select") {
      return { data: null, error: { message: "connection reset" } };
    }
    const hit = rows.filter((r) => this.filters.every((f) => f(r)));
    if (this.op === "update") {
      for (const r of hit) {
        // MIGRATION 099, THE LOCK: no caller may change a code that is set
        if (this.table === "elite_profiles" && r.affiliate_code != null && "affiliate_code" in this.payload && this.payload.affiliate_code !== r.affiliate_code) {
          return { data: null, error: { message: "affiliate code is locked" } };
        }
      }
      hit.forEach((r) => Object.assign(r, this.payload));
      return { data: this.returning ? hit : null, error: null };
    }
    return { data: hit, error: null };
  }
}
const fake = { from: (t: string) => new Query(t) };

const sessions: Row[] = [];
const coupons: Row[] = [];
const customers: Row[] = [];
const subs: Record<string, Row> = {};
let failProfileRead = false;
vi.mock("@/lib/elite/supabase/server", () => ({ createServiceClient: () => fake, createClient: () => fake }));
vi.mock("next/headers", () => ({ cookies: () => ({ get: () => undefined }) }));
vi.mock("@/lib/stripe", () => ({
  isStripeConfigured: () => true,
  stripe: () => ({
    coupons: {
      retrieve: async (id: string) => {
        const c = coupons.find((x) => x.id === id);
        if (!c) throw new Error("No such coupon");
        return c;
      },
      create: async (c: Row) => {
        coupons.push(c);
        return c;
      },
    },
    subscriptions: {
      retrieve: async (id: string) => subs[id],
      update: async (id: string, c: Row) => Object.assign(subs[id], c),
    },
    customers: {
      search: async ({ query }: { query: string }) => {
        const id = /fp_uid'\]:'([^']+)'/.exec(query)?.[1];
        return { data: customers.filter((c) => (c.metadata as Row).fp_uid === id) };
      },
      create: async (c: Row) => {
        const made = { id: `cus_new_${customers.length + 1}`, ...c };
        customers.push(made);
        return made;
      },
      update: async (id: string, c: Row) => {
        let row = customers.find((x) => x.id === id);
        if (!row) customers.push((row = { id }));
        Object.assign(row, c);
        return row;
      },
    },
    checkout: {
      sessions: {
        create: async (params: Row) => {
          sessions.push(params);
          return { id: `cs_test_${sessions.length}xxxxxxxx`, url: "https://checkout.stripe.com/x" };
        },
      },
    },
  }),
}));

const P1 = "11111111-1111-1111-1111-111111111111";
const P2 = "22222222-2222-2222-2222-222222222222";
const MIKE_OWN = "33333333-3333-3333-3333-333333333333";

beforeEach(() => {
  sessions.length = 0;
  coupons.length = 0;
  customers.length = 0;
  failProfileRead = false;
  for (const k of Object.keys(subs)) delete subs[k];
  db = {
    elite_affiliates: [
      { code: "MIKE", name: "Coach Mike", kind: "coach", email: "mike@x.com", profile_id: MIKE_OWN, active: true, created_at: "2026-12-01" },
      { code: "SARA", name: "Sara", kind: "creator", email: null, profile_id: null, active: true, created_at: "2026-12-01" },
    ],
    elite_profiles: [
      { id: P1, email: "p1@x.com", affiliate_code: null },
      { id: P2, email: "p2@x.com", affiliate_code: null },
      { id: MIKE_OWN, email: "mike@x.com", affiliate_code: null },
    ],
    elite_players: [{ id: "player-1", profile_id: P1, tier: "pro", subscription_status: "none" }],
    elite_subscriptions: [{ id: "s-old", profile_id: P2, plan: "pro", stripe_customer_id: "cus_2", status: "canceled" }],
    elite_affiliate_payments: [],
  };
});

describe("one code per account, held on both sides", () => {
  it("a typed code goes on the account once; a second code is refused by the app and by the database", async () => {
    const { attachAffiliate } = await import("@/lib/elite/affiliate-server");
    const first = await attachAffiliate(P1, " mike ", "typed");
    expect(first.ok).toBe(true);
    expect(db.elite_profiles.find((p) => p.id === P1)?.affiliate_code).toBe("MIKE");

    // the same code again is fine (nothing changes); another code is not
    expect((await attachAffiliate(P1, "MIKE", "typed")).ok).toBe(true);
    const second = await attachAffiliate(P1, "SARA", "typed");
    expect(second).toMatchObject({ ok: false, reason: "has_code" });
    expect(db.elite_profiles.find((p) => p.id === P1)?.affiliate_code).toBe("MIKE");

    // straight at the database, past the app's own check: refused (099)
    const raw = await fake.from("elite_profiles").update({ affiliate_code: "SARA" }).eq("id", P1);
    expect(raw.error).toBeTruthy();
    expect(db.elite_profiles.find((p) => p.id === P1)?.affiliate_code).toBe("MIKE");
  });

  it("never the affiliate's own code, never after a first payment, never an unknown or switched-off code", async () => {
    const { attachAffiliate } = await import("@/lib/elite/affiliate-server");
    expect(await attachAffiliate(MIKE_OWN, "MIKE", "typed")).toMatchObject({ ok: false, reason: "own" });
    expect(await attachAffiliate(P2, "MIKE", "typed")).toMatchObject({ ok: false, reason: "paid" });
    expect(await attachAffiliate(P1, "NOBODY", "typed")).toMatchObject({ ok: false, reason: "not_found" });
    db.elite_affiliates[1].active = false;
    expect(await attachAffiliate(P1, "SARA", "typed")).toMatchObject({ ok: false, reason: "not_found" });
    // nothing was put on any of them
    expect(db.elite_profiles.every((p) => p.affiliate_code === null)).toBe(true);
  });
});

describe("the checkout", () => {
  it("an account with a code: the one 10% coupon, forever, made once, and the code traced on the subscription", async () => {
    const { attachAffiliate } = await import("@/lib/elite/affiliate-server");
    const { openProCheckout } = await import("@/lib/elite/pro-server");
    await attachAffiliate(P1, "MIKE", "typed");
    const a = await openProCheckout({ profileId: P1, playerId: "player-1", email: "p1@x.com", returnTo: "app" });
    expect(a.ok).toBe(true);
    const b = await openProCheckout({ profileId: P1, playerId: "player-1", email: "p1@x.com", returnTo: "app" });
    expect(b.ok).toBe(true);
    expect(coupons).toEqual([{ id: "strive-affiliate-10", percent_off: 10, duration: "forever", name: "Code: 10% off" }]);
    for (const s of sessions) {
      expect(s.discounts).toEqual([{ coupon: "strive-affiliate-10" }]);
      expect(s).not.toHaveProperty("allow_promotion_codes");
      expect((s.subscription_data as { metadata: Row }).metadata).toMatchObject({ affiliate_code: "MIKE", profile_id: P1 });
    }
  });

  it("the Stripe customer carries fp_uid for FirstPromoter: made once, reused, a parent's email credited all the same", async () => {
    const { attachAffiliate } = await import("@/lib/elite/affiliate-server");
    const { openProCheckout } = await import("@/lib/elite/pro-server");
    await attachAffiliate(P1, "MIKE", "typed");
    await openProCheckout({ profileId: P1, playerId: "player-1", email: "parent@x.com", returnTo: "parent" });
    await openProCheckout({ profileId: P1, playerId: "player-1", email: "p1@x.com", returnTo: "app" });
    expect(customers).toHaveLength(1);
    expect(customers[0].metadata).toEqual({ fp_uid: P1, profile_id: P1, affiliate_code: "MIKE" });
    for (const s of sessions) {
      expect(s.customer).toBe(customers[0].id);
      expect(s).not.toHaveProperty("customer_email");
    }
  });

  it("a returning customer with a code is tagged, not duplicated", async () => {
    const { attachAffiliate } = await import("@/lib/elite/affiliate-server");
    const { affiliateCustomerFor } = await import("@/lib/elite/affiliate-server");
    await attachAffiliate(P1, "MIKE", "typed");
    expect(await affiliateCustomerFor({ profileId: P1, email: "p1@x.com", code: "MIKE", customerId: "cus_old" })).toBe("cus_old");
    expect(customers).toEqual([{ id: "cus_old", metadata: { fp_uid: P1, profile_id: P1, affiliate_code: "MIKE" } }]);
  });

  it("an account with no code: no discount", async () => {
    const { openProCheckout } = await import("@/lib/elite/pro-server");
    const a = await openProCheckout({ profileId: P1, playerId: "player-1", email: "p1@x.com" });
    expect(a.ok).toBe(true);
    expect(sessions[0].discounts).toBeUndefined();
    expect(customers).toHaveLength(0);
  });

  it("an affiliate switched off: a new checkout carries no code", async () => {
    const { attachAffiliate, checkoutCodeFor } = await import("@/lib/elite/affiliate-server");
    await attachAffiliate(P1, "MIKE", "typed");
    db.elite_affiliates[0].active = false;
    expect(await checkoutCodeFor(P1)).toBeNull();
  });
});

describe("every paid month is recorded once, with $7.25 or $0", () => {
  it("records each invoice once; a free month earns nothing; an account with no code is skipped", async () => {
    const { attachAffiliate, recordAffiliatePayment } = await import("@/lib/elite/affiliate-server");
    await attachAffiliate(P1, "MIKE", "typed");
    const paid = { id: "in_1", amountPaid: 2610, paidAt: 1_800_000_000, plan: "pro", profileId: P1, code: "MIKE" as string | null };
    expect(await recordAffiliatePayment(paid)).toBe("recorded");
    expect(await recordAffiliatePayment(paid)).toBe("recorded");
    expect(await recordAffiliatePayment({ ...paid, id: "in_2", amountPaid: 0 })).toBe("recorded");
    expect(db.elite_affiliate_payments).toHaveLength(2);
    expect(db.elite_affiliate_payments.map((r) => r.commission_cents)).toEqual([725, 0]);
    // a month the subscription was charged WITHOUT the code earns nothing,
    // whatever the account carries now
    expect(await recordAffiliatePayment({ ...paid, id: "in_3", code: null })).toBe("skipped");
    expect(await recordAffiliatePayment({ ...paid, id: "in_4", plan: "elite" })).toBe("skipped");
  });
});

describe("what the screens are told", () => {
  it("before a code: the box; with a code: the price with it; after paying: no box", async () => {
    const { affiliateStatusFor, attachAffiliate } = await import("@/lib/elite/affiliate-server");
    expect(await affiliateStatusFor(P1)).toEqual({ affiliate: null, codeBox: true });
    await attachAffiliate(P1, "MIKE", "typed");
    const on = await affiliateStatusFor(P1);
    expect(on.codeBox).toBe(false);
    expect(on.affiliate?.price).toBe("$26.10 a month with Coach Mike's code");
    expect(await affiliateStatusFor(P2)).toEqual({ affiliate: null, codeBox: false });
  });
});

describe("the review's fixes", () => {
  it("a read that fails never opens a $29 checkout for an account with a code", async () => {
    const { attachAffiliate } = await import("@/lib/elite/affiliate-server");
    const { openProCheckout } = await import("@/lib/elite/pro-server");
    await attachAffiliate(P1, "MIKE", "typed");
    failProfileRead = true;
    const res = await openProCheckout({ profileId: P1, playerId: "player-1", email: "p1@x.com" });
    expect(res).toMatchObject({ ok: false, status: 502 });
    expect(sessions).toHaveLength(0);
  });

  it("a $29 checkout paid after the code went on gets the 10% and the code from its next month", async () => {
    const { attachAffiliate, matchSubscriptionToCode } = await import("@/lib/elite/affiliate-server");
    subs.sub_1 = { id: "sub_1", metadata: { plan: "pro", profile_id: P1 } };
    await attachAffiliate(P1, "MIKE", "typed");
    expect(await matchSubscriptionToCode({ profileId: P1, subscriptionId: "sub_1", customerId: null, checkoutCode: null })).toBe("matched");
    expect(subs.sub_1.discounts).toEqual([{ coupon: "strive-affiliate-10" }]);
    expect(subs.sub_1.metadata).toMatchObject({ plan: "pro", affiliate_code: "MIKE", fp_uid: P1 });
    // switched on again (webhook and the return page): nothing more happens
    expect(await matchSubscriptionToCode({ profileId: P1, subscriptionId: "sub_1", customerId: null, checkoutCode: null })).toBe("already");
    expect(await matchSubscriptionToCode({ profileId: P1, subscriptionId: "sub_1", customerId: null, checkoutCode: "MIKE" })).toBe("already");
    // no code on the account: nothing touched
    subs.sub_2 = { id: "sub_2", metadata: {} };
    expect(await matchSubscriptionToCode({ profileId: P2, subscriptionId: "sub_2", customerId: null, checkoutCode: null })).toBe("none");
    expect(subs.sub_2.discounts).toBeUndefined();
  });

  it("an affiliate added before having an account is still refused their own code, by email", async () => {
    const { attachAffiliate } = await import("@/lib/elite/affiliate-server");
    db.elite_affiliates[0].profile_id = null;
    expect(await attachAffiliate(MIKE_OWN, "MIKE", "typed", "Mike@X.com")).toMatchObject({ ok: false, reason: "own" });
  });
});
