import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AFFILIATE_COMMISSION_CENTS,
  AFFILIATE_COUPON_ID,
  AFFILIATE_DISCOUNT_PERCENT,
  ATTACH_ERRORS,
  CODE_BOX_ASK,
  affiliateCheckoutParts,
  affiliateLanding,
  affiliateStoreRedirect,
  affiliateNumbers,
  affiliateView,
  attachRefusal,
  cleanAffiliateCode,
  cleanAffiliateForm,
  codeOnLine,
  commissionFor,
  discountedCents,
  paidInvoiceOf,
  possessive,
  proPriceLineFor,
} from "@/lib/elite/affiliate";
import { affiliateCodeInPath } from "@/lib/elite/affiliate-checkout";
import { PRO_MONTHLY_CENTS, proCheckoutParams } from "@/lib/elite/pro";
import { offerPriceWith, offerTermsWith, OFFER_PRICE, OFFER_TERMS } from "@/lib/elite/offer";
import { createPromoterRequest, firstPromoterOn, nameParts, newPartnerText, refTokenRequest, signupRequest } from "@/lib/elite/firstpromoter";

// THE AFFILIATE PROGRAM (Coach Yinka, Dec 1 2026): 10% off every month the
// player stays, one code per account and never stacked, a fixed $7.25 to
// the affiliate for every month the player pays.

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

describe("the code", () => {
  it("forgives case and spaces, refuses anything else", () => {
    expect(cleanAffiliateCode(" mike ")).toBe("MIKE");
    expect(cleanAffiliateCode("COACH10")).toBe("COACH10");
    expect(cleanAffiliateCode("MI")).toBeNull();
    expect(cleanAffiliateCode("MIKE JONES")).toBeNull();
    expect(cleanAffiliateCode("MIKE-1")).toBeNull();
    expect(cleanAffiliateCode("A".repeat(21))).toBeNull();
    expect(cleanAffiliateCode(42)).toBeNull();
  });
  it("is read off /a/CODE and off FirstPromoter's /a?fpr=CODE, and nowhere else", () => {
    expect(affiliateCodeInPath("/a/mike", null)).toBe("MIKE");
    expect(affiliateCodeInPath("/a/MIKE/", null)).toBe("MIKE");
    expect(affiliateCodeInPath("/a", "mike")).toBe("MIKE");
    expect(affiliateCodeInPath("/a", null)).toBeNull();
    expect(affiliateCodeInPath("/a/mike/x", null)).toBeNull();
    expect(affiliateCodeInPath("/about", "MIKE")).toBeNull();
    expect(affiliateCodeInPath("/join", "MIKE")).toBeNull();
  });
});

describe("the price: 10% off, every month", () => {
  it("is $26.10 against $29, from the one price constant", () => {
    expect(AFFILIATE_DISCOUNT_PERCENT).toBe(10);
    expect(discountedCents()).toBe(2610);
    expect(discountedCents(PRO_MONTHLY_CENTS)).toBe(Math.round(PRO_MONTHLY_CENTS * 0.9));
    expect(proPriceLineFor(true)).toBe("$26.10 a month");
    expect(proPriceLineFor(false)).toBe("$29 a month");
  });
  it("names the code wherever the price is shown", () => {
    const v = affiliateView({ code: "MIKE", name: "Coach Mike" });
    expect(v.regular).toBe("$29 a month");
    expect(v.price).toBe("$26.10 a month with Coach Mike's code");
    expect(v.join).toBe("Join for $26.10 a month");
    expect(v.on).toBe("Coach Mike's code is on. 10% off Strive Elite, every month you stay.");
    expect(codeOnLine("Coach James")).toBe("Coach James' code is on. 10% off Strive Elite, every month you stay.");
    expect(possessive("Mike")).toBe("Mike's");
    expect(possessive("Chris")).toBe("Chris'");
  });
  it("the offer's price and the line under its buttons say the same number", () => {
    const v = affiliateView({ code: "MIKE", name: "Coach Mike" });
    expect(offerPriceWith(v)).toBe("$26.10 a month with Coach Mike's code. Cancel anytime.");
    expect(offerTermsWith(v)).toContain("$26.10 a month with Coach Mike's code");
    expect(offerPriceWith(null)).toBe(OFFER_PRICE);
    expect(offerTermsWith(null)).toBe(OFFER_TERMS);
  });
  it("the box's words carry the same percent", () => {
    expect(CODE_BOX_ASK).toBe(`Have a code? Get ${AFFILIATE_DISCOUNT_PERCENT}% off`);
  });
});

describe("no stacking", () => {
  const live = { code: "MIKE", active: true, profileId: "aff-1" };
  const base = { affiliate: live, profileId: "p-1", current: null, hasPaid: false };
  it("takes a live code on an account with none that has never paid", () => {
    expect(attachRefusal(base)).toBeNull();
  });
  it("never a second code: one code per account, ever", () => {
    expect(attachRefusal({ ...base, current: "SARA" })).toBe("has_code");
    // the same code again is not a second code
    expect(attachRefusal({ ...base, current: "MIKE" })).toBe("same");
  });
  it("never after the first payment, never the affiliate's own, never an unknown or switched-off code", () => {
    expect(attachRefusal({ ...base, hasPaid: true })).toBe("paid");
    expect(attachRefusal({ ...base, profileId: "aff-1" })).toBe("own");
    expect(attachRefusal({ ...base, affiliate: null })).toBe("not_found");
    expect(attachRefusal({ ...base, affiliate: { ...live, active: false } })).toBe("not_found");
  });
  it("every refusal has its own plain line", () => {
    for (const line of Object.values(ATTACH_ERRORS)) {
      expect(line).toMatch(/\.$/);
      expect(line).not.toMatch(/—|\bthey\b|\bthem\b|\btheir\b/i);
    }
  });
});

describe("the checkout carries exactly one discount, every month", () => {
  const args = { profileId: "11111111-1111-1111-1111-111111111111", email: "a@b.co", appUrl: "https://thestriveapp.com" };
  it("with a code: the one coupon, the code on the session and on the subscription", () => {
    const p = proCheckoutParams({ ...args, affiliateCode: "MIKE" });
    expect(p.discounts).toEqual([{ coupon: AFFILIATE_COUPON_ID }]);
    expect(p.metadata).toMatchObject({ plan: "pro", profile_id: args.profileId, affiliate_code: "MIKE", fp_uid: args.profileId });
    expect(p.subscription_data?.metadata).toMatchObject({ affiliate_code: "MIKE", profile_id: args.profileId });
    expect("allow_promotion_codes" in p).toBe(false);
  });
  it("without a code: no discount at all, and still no promo-code box", () => {
    const p = proCheckoutParams(args);
    expect(p.discounts).toBeUndefined();
    expect(p.metadata).not.toHaveProperty("affiliate_code");
    expect("allow_promotion_codes" in p).toBe(false);
    expect(affiliateCheckoutParts(null, args.profileId)).toBeNull();
  });
  it("the coupon lasts forever (made with duration forever)", () => {
    expect(read("lib/elite/affiliate-server.ts")).toMatch(/duration:\s*"forever"/);
  });
  // app/api/elite/stripe/checkout is the old COACHING checkout (Strive
  // Elite by Price IDs, never Strive Elite), linked from nothing in the app:
  // left as it is and named here, so any other place that opens a box fails.
  const OLD_COACHING_CHECKOUT = "app/api/elite/stripe/checkout/route.ts";
  it("no Strive Elite checkout opens a promo-code box", () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(join(root, dir))) {
        const p = join(dir, f);
        if (statSync(join(root, p)).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(f) && /allow_promotion_codes\s*:/.test(read(p))) hits.push(p);
      }
    };
    walk("lib");
    walk("app");
    // the Club Pass (club-pass-server.ts) is a club's own plan, never Strive
    // Pro: its season and founding codes are Stripe codes Coach Yinka hands out
    expect(hits.filter((h) => h !== OLD_COACHING_CHECKOUT && h !== "lib/elite/club-pass-server.ts")).toEqual([]);
    expect(read("lib/elite/club-pass-server.ts")).not.toMatch(/PRO_PLAN|proCheckoutParams/);
    expect(read(OLD_COACHING_CHECKOUT)).not.toMatch(/PRO_PLAN|proCheckoutParams/);
  });
  it("every Strive Elite checkout reads the account's code: the one path, openProCheckout", () => {
    const server = read("lib/elite/pro-server.ts");
    expect(server).toMatch(/checkoutCodeFor\(input\.profileId\)/);
    expect(server).toMatch(/affiliateCode,/);
    // a player shown $26.10 is never charged $49: no coupon, no checkout
    expect(server).toContain("if (affiliateCode && (club ? !clubCoupon : !(await ensureAffiliateCoupon()))) {");
  });
});

describe("the commission: a fixed $7.25 for every month the player pays", () => {
  it("is a fixed $7.25 a paid month, whatever the price (25% of the old $29; his call at $29 is still open)", () => {
    expect(AFFILIATE_COMMISSION_CENTS).toBe(725);
    expect(commissionFor(2610)).toBe(725);
    expect(commissionFor(2900)).toBe(725);
  });
  it("is nothing on a month that cost the player nothing (the 5-friends free month)", () => {
    expect(commissionFor(0)).toBe(0);
  });
  it("reads a paid invoice in the older and the newer Stripe shapes", () => {
    const meta = { plan: "pro", profile_id: "11111111-1111-1111-1111-111111111111" };
    expect(paidInvoiceOf({ id: "in_1", amount_paid: 2610, status_transitions: { paid_at: 100 }, subscription_details: { metadata: meta } })).toEqual({
      id: "in_1",
      amountPaid: 2610,
      paidAt: 100,
      plan: "pro",
      profileId: meta.profile_id,
      code: null,
      club: false,
    });
    // a month charged with a club's code says so (club-offer.ts)
    expect(paidInvoiceOf({ id: "in_4", amount_paid: 1900, subscription_details: { metadata: { ...meta, affiliate_code: "LOUDOUNFC", club: "1" } } })).toMatchObject({ code: "LOUDOUNFC", club: true });
    expect(commissionFor(1900, true)).toBe(500);
    expect(commissionFor(0, true)).toBe(0);
    expect(paidInvoiceOf({ id: "in_2", amount_paid: 0, parent: { subscription_details: { metadata: meta } } })).toMatchObject({ amountPaid: 0, plan: "pro" });
    expect(paidInvoiceOf({ id: "in_3", amount_paid: 500 })).toMatchObject({ plan: null, profileId: null });
  });
  it("the coach's list counts players, paying players, paid months and what is owed", () => {
    const n = affiliateNumbers(
      "MIKE",
      [
        { code: "MIKE", paying: true },
        { code: "MIKE", paying: false },
        { code: "SARA", paying: true },
      ],
      [
        { code: "MIKE", commission_cents: 725 },
        { code: "MIKE", commission_cents: 725 },
        { code: "MIKE", commission_cents: 0 },
        { code: "SARA", commission_cents: 725 },
      ]
    );
    expect(n).toEqual({ players: 2, paying: 1, paidMonths: 2, owedCents: 1450 });
  });
});

describe("the coach's form", () => {
  it("cleans a new affiliate, or says what is wrong", () => {
    expect(cleanAffiliateForm({ code: "mike", name: " Coach  Mike ", kind: "coach", email: "MIKE@x.com " })).toEqual({
      ok: true,
      code: "MIKE",
      name: "Coach Mike",
      kind: "coach",
      email: "mike@x.com",
    });
    expect(cleanAffiliateForm({ code: "m", name: "Coach Mike", kind: "coach" }).ok).toBe(false);
    expect(cleanAffiliateForm({ code: "MIKE", name: "", kind: "coach" }).ok).toBe(false);
    expect(cleanAffiliateForm({ code: "MIKE", name: "Coach Mike", kind: "agent" }).ok).toBe(false);
    expect(cleanAffiliateForm({ code: "MIKE", name: "Coach Mike", kind: "parent", email: "nope" }).ok).toBe(false);
  });
});

describe("the affiliate's page", () => {
  it("says who sent them and the 10% in plain words", () => {
    const w = affiliateLanding("Coach Mike");
    expect(w.eyebrow).toBe("Coach Mike sent you");
    expect(w.title).toBe("10% off Strive Elite, every month you stay.");
    expect(w.body).toContain("$26.10 instead of $29");
    for (const line of Object.values(w)) expect(line).not.toMatch(/—/);
  });
});

describe("FirstPromoter behind one switch", () => {
  it("is off until both the key and the account id are set", () => {
    expect(firstPromoterOn({})).toBe(false);
    expect(firstPromoterOn({ FIRSTPROMOTER_API_KEY: "k" })).toBe(false);
    expect(firstPromoterOn({ FIRSTPROMOTER_ACCOUNT_ID: "a" })).toBe(false);
    expect(firstPromoterOn({ FIRSTPROMOTER_API_KEY: "k", FIRSTPROMOTER_ACCOUNT_ID: "a" })).toBe(true);
    expect(signupRequest({ email: "a@b.co", uid: "u", code: "MIKE" }, {})).toBeNull();
  });
  it("on, tells it who joined with which code", () => {
    const req = signupRequest({ email: "a@b.co", uid: "u", code: "MIKE" }, { FIRSTPROMOTER_API_KEY: "k", FIRSTPROMOTER_ACCOUNT_ID: "a" });
    expect(req?.url).toBe("https://api.firstpromoter.com/api/v2/track/signup");
    expect((req?.init.headers as Record<string, string>).Authorization).toBe("Bearer k");
    expect(JSON.parse(String(req?.init.body))).toEqual({ email: "a@b.co", uid: "u", ref_id: "MIKE" });
  });
  it("adds a new partner in FirstPromoter, with the welcome email, and makes the code their referral id", () => {
    const env = { FIRSTPROMOTER_API_KEY: "k", FIRSTPROMOTER_ACCOUNT_ID: "a" };
    expect(createPromoterRequest({ email: "m@b.co", name: "Mike Jones", code: "MIKE" }, {})).toBeNull();
    const c = createPromoterRequest({ email: "m@b.co", name: "Mike Jones", code: "MIKE" }, env);
    expect(c?.url).toBe("https://api.firstpromoter.com/api/v2/company/promoters");
    expect(c?.init.method).toBe("POST");
    expect((c?.init.headers as Record<string, string>)["Account-ID"]).toBe("a");
    expect(JSON.parse(String(c?.init.body))).toEqual({
      email: "m@b.co",
      cust_id: "MIKE",
      profile: { first_name: "Mike", last_name: "Jones" },
      drip_emails: true,
    });
    const r = refTokenRequest(42, "MIKE", env);
    expect(r?.url).toBe("https://api.firstpromoter.com/api/v2/company/promoter_campaigns/42");
    expect(r?.init.method).toBe("PUT");
    expect(JSON.parse(String(r?.init.body))).toEqual({ ref_token: "MIKE" });
    expect(nameParts("Mike")).toEqual({ first_name: "Mike" });
  });
  it("the coaches' text says whether FirstPromoter took the partner", () => {
    const p = { name: "Mike", code: "MIKE", email: "m@b.co" };
    expect(newPartnerText(p, "added")).toMatch(/Added to FirstPromoter/);
    expect(newPartnerText(p, "added_no_code")).toMatch(/by hand/);
    expect(newPartnerText(p, "off")).toMatch(/Add them in FirstPromoter/);
    expect(newPartnerText(p, "failed")).toMatch(/Add them in FirstPromoter/);
  });
  it("a partner who makes a code is added in FirstPromoter by itself", () => {
    expect(read("lib/elite/partner-actions.ts")).toMatch(/addPromoter\(/);
    expect(read("lib/elite/affiliate-actions.ts")).toMatch(/addPromoter\(/);
  });
  it("no key in the repo", () => {
    expect(read("lib/elite/firstpromoter.ts")).not.toMatch(/FIRSTPROMOTER_API_KEY\s*=\s*["']/);
  });
});

describe("migration 099: the lock lives in the database", () => {
  const sql = read("supabase/migrations/099_affiliates.sql");
  it("refuses any change to a code already on an account, from every caller", () => {
    const fn = sql.slice(sql.indexOf("function public.elite_lock_affiliate_code"), sql.indexOf("create trigger elite_lock_affiliate_code_trg"));
    expect(fn).toMatch(/OLD\.affiliate_code is not null/);
    expect(fn).toMatch(/raise exception/);
    // no exemption, not even the server
    expect(fn).not.toMatch(/service_role/);
    expect(sql).toMatch(/before update on public\.elite_profiles/);
  });
  it("row security on every new table, coaches read, nothing dropped", () => {
    expect(sql).toMatch(/alter table public\.elite_affiliates enable row level security/);
    expect(sql).toMatch(/alter table public\.elite_affiliate_payments enable row level security/);
    expect(sql).not.toMatch(/\bdrop\b/i);
    expect(sql).toMatch(/primary key/);
  });
});

describe("the webhook records every paid month", () => {
  it("handles invoice.paid", () => {
    const route = read("app/api/elite/stripe/webhook/route.ts");
    expect(route).toMatch(/case "invoice\.paid"/);
    expect(route).toMatch(/recordAffiliatePayment\(paidInvoiceOf/);
  });
});

describe("the review's fixes, pure", () => {
  it("a malformed /a/ address is no code, never an error", async () => {
    const { affiliateCodeInPath, safeDecode } = await import("@/lib/elite/affiliate-checkout");
    expect(() => affiliateCodeInPath("/a/%E0", null)).not.toThrow();
    expect(affiliateCodeInPath("/a/%E0", null)).toBeNull();
    expect(safeDecode("%E0")).toBe("");
    expect(affiliateCodeInPath("/a/mike", null)).toBe("MIKE");
  });

  it("a paid invoice carries the subscription's own code", async () => {
    const { paidInvoiceOf } = await import("@/lib/elite/affiliate");
    const inv = paidInvoiceOf({ id: "in_1", amount_paid: 2610, parent: { subscription_details: { metadata: { plan: "pro", profile_id: "x", affiliate_code: "mike" } } } });
    expect(inv.code).toBe("MIKE");
    expect(paidInvoiceOf({ id: "in_2", amount_paid: 2900, subscription_details: { metadata: { plan: "pro" } } }).code).toBeNull();
  });

  it("the agreement states the price with the code when there is one", async () => {
    const { proAgreementPoints, PRO_AGREEMENT_POINTS } = await import("@/lib/elite/pro");
    expect(proAgreementPoints("$26.10 a month").join(" ")).toContain("Strive Elite is $26.10 a month, charged every month");
    expect(PRO_AGREEMENT_POINTS.join(" ")).toContain("$29 a month");
  });
});

describe("the affiliate link goes straight to the App Store", () => {
  const store = "https://apps.apple.com/us/app/strive-soccer/id6838110051";
  it("sends an iPhone and a computer to the App Store", () => {
    expect(affiliateStoreRedirect("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", store)).toBe(store);
    expect(affiliateStoreRedirect("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", store)).toBe(store);
    expect(affiliateStoreRedirect(null, store)).toBe(store);
  });
  it("keeps the page for Android, and when no App Store link is saved", () => {
    expect(affiliateStoreRedirect("Mozilla/5.0 (Linux; Android 14; Pixel 8)", store)).toBeNull();
    expect(affiliateStoreRedirect("Mozilla/5.0 (iPhone)", null)).toBeNull();
  });
});

import { alreadyThere } from "@/lib/elite/firstpromoter";
describe("FirstPromoter, a partner already there", () => {
  it("a taken email is already in, a closed account is not", () => {
    expect(alreadyThere(400, '{"errors":{"email":["has already been taken"]}}')).toBe(true);
    expect(alreadyThere(422, "Email is taken")).toBe(true);
    expect(alreadyThere(400, "At the moment we can not accept new sign ups. Please contact us!")).toBe(false);
    expect(alreadyThere(500, "already")).toBe(false);
  });
});
