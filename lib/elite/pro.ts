// Strive Elite (Nov 20 2026): the pure rules. The low-ticket membership,
// paid by card, no invite code: sign up, pay, take the quiz (the existing
// onboarding), and the hourly plan builder gives week 1 within the hour.
//
// THE PRICE IS ONE NUMBER. Change PRO_MONTHLY_CENTS and every page, the
// checkout and the tests follow. Coach Yinka's number: $29 from Nov 18
// 2026. $49 for new members is decided (Dec 22 2026) but held: "merge but
// keep the 29 bucks", so it stays $29 until he says. The checkout writes the
// price inline (price_data), so a subscription keeps the price it was opened
// at: raising this number later never changes what a member pays today.
import type Stripe from "stripe";
import { GUARDIAN_STATEMENT } from "./legal";
import { FREE_AGE_STATEMENT, FREE_MIN_AGE, ageFromBirth, type Birth } from "./tracker";
import { affiliateCheckoutParts } from "./affiliate-checkout";

export const PRO_MONTHLY_CENTS = 2900;
export const PRO_CURRENCY = "usd";
// What the member reads on their Stripe receipt beside the credit that
// makes an earned month free (lib/elite/pro-server.ts creditNextMonth).
export const NEXT_MONTH_FREE_NOTE = "Free month: friends joined";
// The membership's name everywhere a person sees it (tier "pro" in the
// code). It was "Strive Pro" until Dec 30 2026, when it became Strive Elite
// ("change the payment link to say Strive Elite", then the whole app); the
// old coaching membership (tier "elite") is now called Strive Coaching.
export const PRO_PRODUCT_NAME = "Strive Elite";
// The name on the Stripe checkout page and on receipts: the same name. Only
// new checkouts carry it; a subscription already running keeps the name it
// was opened with.
export const CHECKOUT_PRODUCT_NAME = PRO_PRODUCT_NAME;

// "$49": whole dollars drop the cents, anything else keeps them.
export function priceLabel(cents: number = PRO_MONTHLY_CENTS): string {
  const dollars = cents / 100;
  return Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}

export const PRO_PRICE_LINE = `${priceLabel()} a month`;

// THE 3-DAY TRIAL (Coach Yinka, Dec 12 2026: "move the quiz to before a
// free trial and give them 3 days free", card up front). The card is taken
// at the checkout, nothing is charged for TRIAL_DAYS days, then the month's
// price every month until cancelled. One trial per account: an account
// that ever had a Strive Elite card subscription starts at the price.
export const TRIAL_DAYS = 3;
export const TRIAL_BUTTON = `Start my ${TRIAL_DAYS} days free`;
// under the button: what happens after, with the price the card is charged
export function trialLine(priceLine: string = PRO_PRICE_LINE): string {
  return `Free for ${TRIAL_DAYS} days, then ${priceLine}. Cancel anytime.`;
}

// Where things live.
export const PRO_PAGE = "/pro";
export const PRO_JOIN = "/pro/join";
export const PRO_AFTER_PAYMENT = "/onboarding"; // the quiz, then Home
export const PRO_SESSION_PARAM = "session_id";
// on the page a checkout comes back to: it was a parent who paid
export const PRO_PARENT_PARAM = "parent";
// Where a checkout opened from inside the iPhone app comes back to: a plain
// page in the sheet that says what happened and to close it. The sheet has
// no sign-in of its own, so it can never be a page that needs one.
export const PRO_APP_RETURN = "/pro/done";
// A checkout started on the website comes back to the same page with this
// flag: it says the membership is on and to download the app and sign in
// there, where the player quiz is asked (Coach Yinka, Dec 29 2026: "pay on
// the site then download it", quiz "In the app").
export const PRO_WEB_PARAM = "web";
export const PRO_PLAN = "pro"; // the checkout's metadata.plan

// ---- Copy ---------------------------------------------------------------

export const PAYMENTS_OFF_MESSAGE =
  "Payments are not switched on yet, so Strive Elite cannot be started today. Check back soon.";

export const PRO_ALREADY_ACTIVE_MESSAGE = "Your Strive Elite membership is already on.";

export const PRO_FREE_ACCOUNT_MESSAGE =
  "This email already has a free training log account, so it cannot also become a Strive Elite account. Use a different email, or email us and we will sort it out.";

export const PRO_EMAIL_EXISTS_MESSAGE = "An account with that email already exists. Sign in instead.";

// What a member who has not paid, or whose membership ended, sees in place
// of the app (lib/elite/gates.ts reads these).
export const PRO_UNPAID_GATE = {
  title: "One step left",
  body: "Your account is ready. Start your Strive Elite membership, answer a few questions about your game, and your first week is built around your answers.",
};

export const PRO_ENDED_GATE = {
  title: "Strive Elite is off",
  body: "Your membership is not active right now. Everything you trained is saved. Start it again and pick up right where you left off.",
};

// ---- Who agrees at sign-up ----------------------------------------------

// ONE rule, from the player's birth month and year (asked first):
//   13 or older: the person signing up ticks "I am 13 or older." (the
//     free app's box), with the line that anyone under 18 should go over
//     the terms with a parent. A parent signing up a 14 year old can tick
//     it truthfully too.
//   under 13: only a parent or guardian signs up, with the members' box.
export function proAgeStatement(birth: Birth, today: string): string {
  return ageFromBirth(birth, today) >= FREE_MIN_AGE ? FREE_AGE_STATEMENT : GUARDIAN_STATEMENT;
}

export const PRO_UNDER_13_LINE = "The player is under 13, so a parent or guardian creates this account.";
export const PRO_UNDER_18_LINE = "Under 18? A parent or guardian should review these terms with you.";

// What the agreement covers, above the two boxes. Written so it reads
// right to a player or a parent. The second line is the Privacy Policy's
// own wording (the members' agreement uses it, lib/elite/legal.ts).
// priceLine: "$44.10 a month" when the sign-up came through an
// affiliate's link, so what is agreed to is what is charged
export function proAgreementPoints(priceLine: string = PRO_PRICE_LINE, trial = false): string[] {
  return [
    "We store the player's profile, quiz answers and training to build each week.",
    "Some of that information is handled by the service providers named in the Privacy Policy, including automated tools that help our coaches prepare training plans. Payments are handled by Stripe.",
    trial
      ? `Strive Elite is free for ${TRIAL_DAYS} days, then ${priceLine}, charged every month until you cancel. Cancel before the ${TRIAL_DAYS} days end and nothing is charged. Cancel anytime in the app, in Settings.`
      : `Strive Elite is ${priceLine}, charged every month until you cancel. Cancel anytime from Account.`,
    "We text the number you give us about training. Message and data rates may apply. Reply STOP to any text to end them.",
  ];
}
export const PRO_AGREEMENT_POINTS: string[] = proAgreementPoints();

// ---- Checkout -------------------------------------------------------------

// The Checkout Session for one signed-in Pro member. Pure, so the price,
// the plan tag and where the member lands are held by a test. The price is
// written inline (price_data), so no Price ID has to be set anywhere.
export function proCheckoutParams(input: {
  profileId: string;
  email: string;
  appUrl: string;
  customerId?: string | null;
  // "app": opened in a sheet over the iPhone app (PRO_APP_RETURN).
  // "parent": opened by a parent from the link their player sent them
  // (lib/elite/parent-link.ts); nobody is signed in on that browser.
  returnTo?: "site" | "app" | "parent";
  // where a parent who backs out of the checkout lands: their player's page
  cancelPath?: string;
  // the account's affiliate code (lib/elite/affiliate.ts): the one 10%
  // coupon, every month, and the code on the session and the subscription
  affiliateCode?: string | null;
  // the code is a verified club's (Club Price, lib/elite/club-offer.ts):
  // its coupon brings the month to the club price instead of 10% off
  clubCoupon?: string | null;
  // the 3-day trial (TRIAL_DAYS): nothing charged for those days, the card
  // still taken at the checkout. Only for an account that never had one.
  trialDays?: number | null;
}): Stripe.Checkout.SessionCreateParams {
  const base = input.appUrl.replace(/\/+$/, "");
  const inApp = input.returnTo === "app";
  const byParent = input.returnTo === "parent";
  const aff = affiliateCheckoutParts(input.affiliateCode ?? null, input.profileId, input.clubCoupon ?? null);
  const trial = input.trialDays && input.trialDays > 0 ? Math.floor(input.trialDays) : null;
  const meta = {
    plan: PRO_PLAN,
    profile_id: input.profileId,
    ...(aff?.metadata ?? {}),
    ...(trial ? { trial_days: String(trial) } : {}),
  };
  return {
    mode: "subscription",
    client_reference_id: input.profileId,
    metadata: meta,
    subscription_data: { metadata: meta, ...(trial ? { trial_period_days: trial } : {}) },
    // card up front, on a trial too: nothing is free without a card
    ...(trial ? { payment_method_collection: "always" as const } : {}),
    // exactly one discount, and never a promo-code box (no
    // allow_promotion_codes anywhere): codes cannot stack
    ...(aff ? { discounts: aff.discounts } : {}),
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: PRO_CURRENCY,
          unit_amount: PRO_MONTHLY_CENTS,
          recurring: { interval: "month" },
          product_data: { name: CHECKOUT_PRODUCT_NAME },
        },
      },
    ],
    ...(input.customerId ? { customer: input.customerId } : { customer_email: input.email }),
    // Stripe fills in {CHECKOUT_SESSION_ID}; the quiz page reads it to
    // switch the membership on if the webhook has not landed yet.
    success_url: byParent
      ? `${base}${PRO_APP_RETURN}?${PRO_PARENT_PARAM}=1&${PRO_SESSION_PARAM}={CHECKOUT_SESSION_ID}`
      : inApp
        ? `${base}${PRO_APP_RETURN}?${PRO_SESSION_PARAM}={CHECKOUT_SESSION_ID}`
        : `${base}${PRO_APP_RETURN}?${PRO_WEB_PARAM}=1&${PRO_SESSION_PARAM}={CHECKOUT_SESSION_ID}`,
    cancel_url: byParent && input.cancelPath ? `${base}${input.cancelPath}` : `${base}${inApp ? PRO_APP_RETURN : PRO_PAGE}`,
  };
}

// ---- The webhook ------------------------------------------------------------

// A finished checkout that should switch a Pro membership on: the profile
// it belongs to, or null when it is not one of ours. The profile comes
// from what our own server put on the session; when both places carry it
// they must agree.
export function proActivation(session: {
  mode?: string | null;
  payment_status?: string | null;
  client_reference_id?: string | null;
  metadata?: Record<string, string> | null;
}): { profileId: string } | null {
  if (session.metadata?.plan !== PRO_PLAN) return null;
  if (session.mode !== "subscription") return null;
  if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") return null;
  const ref = session.client_reference_id ?? null;
  const meta = session.metadata?.profile_id ?? null;
  if (ref && meta && ref !== meta) return null;
  const profileId = ref ?? meta;
  if (!profileId || !/^[0-9a-f-]{36}$/i.test(profileId)) return null;
  return { profileId };
}

// What a subscription change does to a Pro member's access. Only a
// subscription that is running (active, trialing) or over (canceled)
// changes it. A first "incomplete" event that lands after the checkout
// already switched the member on, and a card that failed once (past_due,
// Stripe retries it), leave access as it is: null.
//
// A CARD trial (Stripe "trialing", the 3 free days) is "active" on the
// member row: on our side "trialing" means an EARNED month with no card
// behind it (lib/elite/squad-pass.ts), and a card trial is a paid start.
export function proAccessFor(stripeStatus: string, deleted: boolean): "active" | "canceled" | null {
  if (deleted) return "canceled";
  if (stripeStatus === "active" || stripeStatus === "trialing") return "active";
  if (stripeStatus === "canceled" || stripeStatus === "unpaid" || stripeStatus === "incomplete_expired") return "canceled";
  return null;
}
