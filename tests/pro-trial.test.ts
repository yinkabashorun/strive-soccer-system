// THE 3 FREE DAYS OF STRIVE ELITE (Coach Yinka, Dec 12 2026: "move the quiz
// to before a free trial and give them 3 days free", card up front, "one
// reminder the day before it charges").
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PRO_MONTHLY_CENTS, TRIAL_BUTTON, TRIAL_DAYS, proAccessFor, proActivation, proCheckoutParams, trialLine } from "@/lib/elite/pro";
import { offerTrial } from "@/lib/elite/offer";
import { cancelAsk, manageLine } from "@/lib/elite/pro-manage";
import { noticeProblems, trialEndNotice } from "@/lib/elite/notices";
import { nativeRouteFor } from "@/lib/elite/notice-routes";
import { TRIAL_REMIND_FROM_HOURS, TRIAL_REMIND_TO_HOURS, trialReminderDue } from "@/lib/elite/pro-trial-server";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const P = "11111111-1111-4111-8111-111111111111";

describe("the checkout", () => {
  it("3 days free, the card taken up front, then the month's price", () => {
    const params = proCheckoutParams({ profileId: P, email: "a@b.co", appUrl: "https://x.com", returnTo: "app", trialDays: TRIAL_DAYS });
    expect(TRIAL_DAYS).toBe(3);
    expect(params.subscription_data?.trial_period_days).toBe(3);
    expect(params.payment_method_collection).toBe("always");
    expect(params.metadata?.trial_days).toBe("3");
    expect(params.line_items?.[0].price_data?.unit_amount).toBe(PRO_MONTHLY_CENTS);
  });

  it("no trial asked, no trial given: the checkout is as it always was", () => {
    const params = proCheckoutParams({ profileId: P, email: "a@b.co", appUrl: "https://x.com" });
    expect(params.subscription_data?.trial_period_days).toBeUndefined();
    expect(params.payment_method_collection).toBeUndefined();
    expect(params.metadata?.trial_days).toBeUndefined();
  });

  it("a trial checkout (nothing paid yet) switches the member on", () => {
    expect(proActivation({ mode: "subscription", payment_status: "no_payment_required", client_reference_id: P, metadata: { plan: "pro", profile_id: P } })).toEqual({ profileId: P });
  });

  it("a card trial is 'active' on the member row; 'trialing' stays an earned month", () => {
    expect(proAccessFor("trialing", false)).toBe("active");
  });

  it("one trial per account, checked on the server, never taken from the request", () => {
    const server = read("lib/elite/pro-server.ts");
    expect(server).toContain("export async function proTrialEligible(");
    expect(server).toContain('.eq("plan", PRO_PLAN)');
    expect(server).toContain("input.trial === true ? await proTrialEligible(input.profileId)");
    const route = read("app/api/app/free/upgrade/route.ts");
    expect(route).not.toMatch(/trial\s*:\s*body/);
  });
});

describe("the quiz and the card", () => {
  // Jan 2 2027: build 33 never asks for it first (pick, load, start); builds
  // 29 to 32 still say quizFirst and are still answered
  it("only an older build is sent to the quiz before the trial", () => {
    const up = read("lib/elite/free-upgrade-server.ts");
    const check = up.indexOf("if (trial && opts.quizFirst)");
    expect(check).toBeGreaterThan(-1);
    expect(up.indexOf("needsQuiz: true")).toBeGreaterThan(check);
    expect(up.indexOf("needsQuiz: true")).toBeLessThan(up.indexOf("openProCheckout("));
    expect(read("mobile/src/api/free.ts")).toContain("body: { spots }");
    expect(read("mobile/src/api/free.ts")).not.toContain("quizFirst");
  });

  it("what was picked before the card stays in front of the quiz's own low ratings", () => {
    expect(read("lib/elite/player-actions.ts")).toContain("weaknesses: [...new Set([...asked, ...input.weaknesses])]");
    // and a pick never rewrites a member who is already on
    expect(read("lib/elite/pro-server.ts")).toMatch(/keepPicks[\s\S]{0,400}\.eq\("subscription_status", "none"\)\.is\("onboarded_at", null\)/);
  });

  it("after the card, the answers carry: nothing is asked twice", () => {
    expect(read("app/api/app/onboarding/route.ts")).toContain("const carried = await memberAnswersFor(viewer.profile.id)");
  });
});

describe("the words", () => {
  it("the button and the line under it", () => {
    expect(TRIAL_BUTTON).toBe("Start my 3 days free");
    expect(trialLine()).toBe("Free for 3 days, then $29 a month. Cancel anytime.");
    expect(trialLine("$26.10 a month")).toBe("Free for 3 days, then $26.10 a month. Cancel anytime.");
  });

  it("the offer says the free days and the price after them", () => {
    const t = offerTrial(null);
    expect(t.start).toBe(TRIAL_BUTTON);
    expect(t.terms).toContain("free for 3 days, then $29 a month");
    expect(t.terms).toContain("charged every month until you cancel");
    expect(t.terms).not.toMatch(/pay nothing|Cancel before/);
    expect(offerTrial({ name: "Mike" }).terms).toContain("$26.10 a month with Mike's code");
    for (const w of [t.start, t.price, t.terms]) expect(w).not.toMatch(/[—–]/);
  });

  it("Manage Strive Elite in the free days", () => {
    const date = "2026-12-15T17:00:00.000Z";
    expect(manageLine({ state: "on", date, price: "$29 a month", trial: true })).toBe("Your free days end December 15. Your first payment is that day.");
    expect(manageLine({ state: "ending", date, price: "$29 a month", trial: true })).toBe("Cancelled. You won't be charged. Strive Elite stays on until December 15.");
    expect(cancelAsk({ state: "on", date, price: "$29 a month", trial: true })).toContain("You won't be charged, and Strive Elite stays on until December 15.");
  });
});

describe("the one reminder", () => {
  it("passes the notice rules, opens the week, never asks to cancel", () => {
    const n = trialEndNotice({ subscriptionId: "sub_123", days: 3 });
    expect(noticeProblems(n)).toEqual([]);
    expect(n.title).toBe("Your week is built around your game");
    expect(`${n.title} ${n.body}`).not.toMatch(/cancel|charge|\$/i);
    expect(n.key).toBe("trial_end:sub_123");
    expect(n.bell).toBe(true);
    expect(nativeRouteFor(n.path, "social")).not.toBe("/pro-manage");
    expect(nativeRouteFor(n.path, "member")).not.toBe("/pro-manage");
  });

  it("only 18 to 30 hours before the free days end", () => {
    const at = new Date("2026-12-14T15:00:00.000Z");
    const inH = (h: number) => new Date(at.getTime() + h * 3_600_000).toISOString();
    expect(TRIAL_REMIND_FROM_HOURS).toBe(18);
    expect(TRIAL_REMIND_TO_HOURS).toBe(30);
    expect(trialReminderDue(inH(24), at)).toBe(true);
    expect(trialReminderDue(inH(17), at)).toBe(false);
    expect(trialReminderDue(inH(31), at)).toBe(false);
    expect(trialReminderDue(null, at)).toBe(false);
  });

  it("never at night, never to a trial already cancelled, and run every hour", () => {
    const src = read("lib/elite/pro-trial-server.ts");
    expect(src).toContain("if (isQuietTime(nyClock(at))) return { sent: 0 };");
    expect(src).toContain('if (sub.status !== "trialing" || sub.cancel_at_period_end || sub.cancel_at) continue;');
    expect(read("app/api/elite/cron/weekly-plans/route.ts")).toContain("await remindTrialEnds()");
  });
});
