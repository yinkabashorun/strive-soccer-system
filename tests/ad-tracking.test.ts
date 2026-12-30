import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BREAK_EVEN, KPIS, LOSS_LIMIT, adVerdict, kpiState, kpiValue, lossLine, netOf } from "../lib/elite/ad-kpis";
import { AD_URL_PARAMETERS, cleanAdTags, hasAd, startsNewVisit } from "../lib/elite/ad-visit";
import { buildAdReport, finishedDayOne, trialOver, type VisitRow } from "../lib/elite/ad-report";
import { getMetaAds, metaAdOf } from "../lib/elite/meta-insights";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
const NOW = Date.parse("2027-01-10T17:00:00Z");
const ago = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();

// ---- a tiny database with the one table (123) ---------------------------
type Row = Record<string, unknown>;
const state = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], cookie: undefined as string | undefined, broken: false }));
vi.mock("next/headers", () => ({
  cookies: () => ({
    get: () => (state.cookie ? { value: state.cookie } : undefined),
    set: (_n: string, v: string) => void (state.cookie = v),
  }),
}));
vi.mock("../lib/elite/supabase/server", () => ({
  createServiceClient: () => ({
    from: () => {
      const tests: ((r: Row) => boolean)[] = [];
      let patch: Row | null = null;
      const run = () => {
        if (state.broken) return { data: null, error: { message: "relation does not exist" } };
        const hit = state.rows.filter((r) => tests.every((t) => t(r)));
        if (patch) hit.forEach((r) => Object.assign(r, patch));
        return { data: hit, error: null };
      };
      const q = {
        select: () => q,
        update: (p: Row) => ((patch = p), q),
        eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), q),
        is: (k: string, v: unknown) => (tests.push((r) => (r[k] ?? null) === v), q),
        maybeSingle: async () => ({ data: run().data?.[0] ?? null, error: null }),
        insert: async (r: Row) => {
          if (state.broken) return { error: { message: "relation does not exist" } };
          state.rows.push({ ...r });
          return { error: null };
        },
        then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok),
      };
      return q;
    },
  }),
}));
import { recordVisit, visitMadeAccount, visitPaid, visitStep } from "../lib/elite/ad-visit-server";

const ad = (n: string) => cleanAdTags({ utm_source: "meta", utm_campaign: "Strive Elite Trial", utm_content: `Ad ${n}`, ad_id: n });
const ME = "11111111-1111-4111-8111-111111111111";

describe("one visitor, from the ad to the first payment", () => {
  beforeEach(() => {
    state.rows = [];
    state.cookie = undefined;
    state.broken = false;
  });

  it("every step lands once on the ad that brought them", async () => {
    await recordVisit("visit", ad("101"));
    await recordVisit("visit", ad("101")); // a reload
    await recordVisit("signup", cleanAdTags({})); // the sign-up page carries no tags
    await visitMadeAccount(ME);
    await visitStep(ME, "checkout_at");
    await visitStep(ME, "trial_at");
    const trial = state.rows[0].trial_at;
    await visitStep(ME, "trial_at"); // the webhook and the return page both say it
    await visitPaid({ plan: "pro", profileId: ME, amountPaid: 0, paidAt: 1 }); // the $0 trial invoice
    expect(state.rows[0].paid_at).toBeUndefined();
    await visitPaid({ plan: "pro", profileId: ME, amountPaid: 2900, paidAt: 1_800_000_000 });
    await visitPaid({ plan: "pro", profileId: ME, amountPaid: 2900, paidAt: 1_900_000_000 }); // month 2
    expect(state.rows).toHaveLength(1);
    const r = state.rows[0];
    expect(r).toMatchObject({ ad_id: "101", profile_id: ME, paid_cents: 2900, trial_at: trial });
    expect(r.signup_at && r.account_at && r.checkout_at).toBeTruthy();
    expect(r.paid_at).toBe(new Date(1_800_000_000_000).toISOString());
  });

  it("a second ad starts its own row, and an account belongs to one", async () => {
    await recordVisit("visit", ad("101"));
    await recordVisit("visit", ad("102"));
    await visitMadeAccount(ME);
    expect(state.rows.map((r) => [r.ad_id, r.profile_id ?? null])).toEqual([["101", null], ["102", ME]]);
  });

  it("before the table exists nothing breaks and nothing is claimed", async () => {
    state.broken = true;
    await recordVisit("visit", ad("101"));
    await visitMadeAccount(ME);
    await visitStep(ME, "trial_at");
    expect(state.cookie).toBeUndefined();
  });
});

describe("the ad's tags", () => {
  it("reads Meta's own, and drops what is not one", () => {
    expect(AD_URL_PARAMETERS).toBe("utm_source=meta&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&ad_id={{ad.id}}");
    expect(cleanAdTags({ utm_content: "{{ad.name}}", ad_id: "{{ad.id}}" })).toEqual({ source: null, campaign: null, ad_name: null, ad_id: null });
    expect(cleanAdTags({ ad_id: "1; drop" }).ad_id).toBeNull();
    expect(cleanAdTags({ utm_content: "x".repeat(999) }).ad_name).toHaveLength(160);
    expect(hasAd(cleanAdTags({}))).toBe(false);
  });
  it("coming back with no tag stays with the ad", () => {
    expect(startsNewVisit(ad("1"), cleanAdTags({}))).toBe(false);
    expect(startsNewVisit(cleanAdTags({}), ad("1"))).toBe(true);
  });
});

describe("his numbers", () => {
  it("break even and the $500 limit, as given to him", () => {
    expect(netOf(2900)).toBe(2786);
    expect(BREAK_EVEN).toEqual({ members: 54, trials: 83, costPerTrial: 18, costPerMember: 27 });
    expect(LOSS_LIMIT).toEqual({ members: 36, trials: 56, costPerTrial: 27, costPerMember: 41 });
  });
  it("the written copy says the same", () => {
    const doc = read("marketing/ads/strive-elite-trial-kpis.md");
    for (const k of KPIS) {
      expect(doc).toContain(`| ${k.label} | ${kpiValue(k, k.goal)} ${k.good === "low" ? "or less" : "or more"} | ${kpiValue(k, k.limit)} ${k.good === "low" ? "or less" : "or more"} |`);
    }
    expect(doc).toContain(AD_URL_PARAMETERS);
  });
  it("on target, inside the limit, off", () => {
    const cpt = KPIS.find((k) => k.key === "costPerTrial")!;
    expect([18, 27, 28, null].map((v) => kpiState(cpt, v))).toEqual(["good", "ok", "bad", "none"]);
  });
  it("the rules for one ad", () => {
    const v = (spend: number | null, ctr: number | null, trials: number) => adVerdict({ spend, ctr, trials }).verdict;
    expect(v(null, null, 3)).toBe("unknown");
    expect(v(15, 0.001, 0)).toBe("early");
    expect(v(20, 0.009, 0)).toBe("kill");
    expect(v(39, 0.02, 0)).toBe("early");
    expect(v(40, 0.02, 0)).toBe("kill");
    expect(v(54, 0.02, 3)).toBe("scale");
    expect(v(54, 0.02, 2)).toBe("keep");
    expect(v(60, 0.02, 2)).toBe("kill");
  });
  it("never more than $500 down", () => {
    expect(lossLine(700, 250)).toEqual({ stop: false, down: 450, left: 50 });
    expect(lossLine(500, 0).stop).toBe(true);
    expect(lossLine(100, 300)).toEqual({ stop: false, down: 0, left: 500 });
  });
});

const row = (o: Partial<VisitRow>): VisitRow => ({
  id: "x", created_at: ago(100), source: "meta", campaign: null, ad_name: "Ad 101", ad_id: "101", profile_id: null,
  signup_at: null, account_at: null, checkout_at: null, trial_at: null, paid_at: null, paid_cents: null, ...o,
});

describe("the report", () => {
  const visits = [
    row({}),
    row({ signup_at: ago(99) }),
    row({ signup_at: ago(99), account_at: ago(99), trial_at: ago(99), paid_at: ago(20), paid_cents: 2900 }),
    row({ signup_at: ago(99), account_at: ago(99), trial_at: ago(99) }), // over, did not pay
    row({ signup_at: ago(9), account_at: ago(9), trial_at: ago(9) }), // still free
    row({ source: null, ad_id: null, ad_name: null, trial_at: ago(9) }), // from a DM
  ];
  const meta = [
    { adId: "101", name: "Ad 101", spend: 45, impressions: 3000, linkClicks: 60, watched3: 900 },
    { adId: "102", name: "Ad 102", spend: 41, impressions: 2000, linkClicks: 40, watched3: 0 },
  ];

  it("adds up by ad, keeps other traffic out, and shows an ad with no visits", () => {
    const r = buildAdReport({ visits, meta, now: NOW });
    expect(r.ads.map((a) => [a.key, a.visits, a.trials, a.trialsEnded, a.paid, a.verdict])).toEqual([
      ["101", 5, 3, 2, 1, "scale"],
      ["102", 0, 0, 0, 0, "kill"],
    ]);
    expect(r.other.trials).toBe(1);
    expect(r.kpis.trialsPay).toBe(0.5); // the one still free is not a no
    expect(r.kpis.visitToTrial).toBe(0.6);
    expect(r.kpis.costPerTrial).toBeCloseTo(86 / 3);
    expect(r.kpis.cashBack).toBeCloseTo(27.86 / 86);
    expect(r.kpis.monthTwo).toBeNull();
  });
  it("with no Meta, every cost is empty and nothing is guessed", () => {
    const r = buildAdReport({ visits, meta: null, now: NOW });
    expect([r.kpis.costPerTrial, r.kpis.cpm, r.kpis.cashBack, r.loss]).toEqual([null, null, null, null]);
    expect(r.ads[0].verdict).toBe("unknown");
    expect(r.kpis.startSignup).toBe(0.8);
  });
  it("says to pause at $500 while cards are still to be charged", () => {
    expect(buildAdReport({ visits, meta: [{ ...meta[0], spend: 500 }], now: NOW }).pause).toBe(true);
    expect(buildAdReport({ visits: [visits[2]], meta: [{ ...meta[0], spend: 500 }], now: NOW }).pause).toBe(false);
  });
  it("a trial is over only after Stripe has had time to charge", () => {
    expect(trialOver(row({ trial_at: ago(73) }), NOW)).toBe(false);
    expect(trialOver(row({ trial_at: ago(79) }), NOW)).toBe(true);
  });
  it("day one is session 1, every drill, inside 24 hours, extras left out", () => {
    const d = (o: object) => ({ week: 1, session: 1, is_extra: false, completed: true, completed_at: ago(40), ...o });
    expect(finishedDayOne([d({}), d({ session: 2, completed: false }), d({ is_extra: true, completed: false })], ago(48), NOW)).toBe(true);
    expect(finishedDayOne([d({}), d({ completed: false, completed_at: null })], ago(48), NOW)).toBe(false);
    expect(finishedDayOne([d({ completed_at: ago(10) })], ago(48), NOW)).toBe(false);
    expect(finishedDayOne([], ago(48), NOW)).toBe(false);
    expect(finishedDayOne([d({})], ago(5), NOW)).toBeNull();
  });
});

describe("Meta's side", () => {
  it("reads a row, and is off with no token", async () => {
    expect(metaAdOf({ ad_id: "9", ad_name: "A", spend: "12.50", impressions: "1000", inline_link_clicks: "20", actions: [{ action_type: "video_view", value: "300" }] })).toEqual({
      adId: "9", name: "A", spend: 12.5, impressions: 1000, linkClicks: 20, watched3: 300,
    });
    vi.stubEnv("META_ADS_TOKEN", "");
    expect(await getMetaAds("2027-01-01", "2027-01-02")).toEqual({ state: "off" });
    vi.unstubAllEnvs();
  });
  it("the token travels in a header, never in the address", async () => {
    vi.stubEnv("META_ADS_TOKEN", "secret-token");
    vi.stubEnv("META_AD_ACCOUNT_ID", "act_55");
    const f = vi.fn(async (_u: string, _o: RequestInit) => new Response(JSON.stringify({ data: [] })));
    vi.stubGlobal("fetch", f);
    expect(await getMetaAds("2027-01-01", "2027-01-02")).toEqual({ state: "on", ads: [] });
    expect(f.mock.calls[0][0]).toContain("/act_55/insights?");
    expect(f.mock.calls[0][0]).not.toContain("secret-token");
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
});

describe("what Meta never gets", () => {
  it("its script never runs on the sign-up: no pixel there, and the button is a full page load", () => {
    expect(read("app/(public)/pro/join/page.tsx")).not.toMatch(/MetaPixel|fbq/);
    expect(read("components/elite/ProJoinForm.tsx")).not.toMatch(/MetaPixel|fbq/);
    const link = read("components/elite/ProStartLink.tsx");
    expect(link).toContain("<a id={id} href={href}");
    expect(link).not.toContain("next/link");
  });
  it("it is told not to read the page, and Stripe's session id is taken off the address first", () => {
    const pixel = read("components/elite/MetaPixel.tsx");
    expect(pixel).toContain("fbq('set','autoConfig',false");
    expect(pixel.indexOf('delete("session_id")')).toBeLessThan(pixel.indexOf("setAllowed(pixelAllowed"));
    // the no-script image would send the address before it is cleaned
    expect(pixel).toMatch(/\{!strict && \(\s*<noscript>/);
    expect(pixel).not.toMatch(/\bem:|\bph:|email|phone/);
  });
  it("our own table holds no name, email, phone or age", () => {
    const sql = read("supabase/migrations/123_ad_visits.sql").replace(/--.*$/gm, "");
    expect(sql).not.toMatch(/email|phone|\bage\b|birth|full_name/);
    expect(sql).toContain("enable row level security");
    expect(sql).not.toMatch(/\bdrop\b/i);
  });
  it("the privacy policy says so", () => {
    const p = read("app/privacy/page.tsx");
    expect(p).toContain("on /pro, that a free trial was started");
    expect(p).toContain("which ad a visitor to /pro");
  });
});
