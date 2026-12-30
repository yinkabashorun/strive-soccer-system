// THE AFFILIATE PROGRAM, the pure rules (Coach Yinka, Dec 1 2026).
//
//   who        coaches, creators and parents, 18 and older, each with one
//              code (elite_affiliates, migration 099)
//   the player 10% off Strive Elite EVERY MONTH THEY STAY: one Stripe coupon
//              that lasts forever, put on the checkout by our server.
//              There is no promo-code box on Stripe's page.
//   no stacking  ONE code per account, set once and never changed (the
//              database refuses it, 099). A code is only taken before the
//              account's first Strive Elite payment, never from the
//              affiliate's own account, and the checkout carries exactly
//              one discount. The free month from 5 friends is earned, not
//              a code, so it still works on top (a credit).
//   commission a FIXED $7.25 for every month the player pays (25% of the
//              full $29, his word), $0 on a month that cost them nothing.
//              FirstPromoter pays it once switched on
//              (lib/elite/firstpromoter.ts); until then the record is
//              elite_affiliate_payments and the /coach/affiliates list.
//
// Pure: tested in tests/affiliate.test.ts.
import { PRO_MONTHLY_CENTS, PRO_PRODUCT_NAME, priceLabel } from "./pro";
import { CLUB_COMMISSION_CENTS, clubPriceLine } from "./club-offer";

export const AFFILIATE_DISCOUNT_PERCENT = 10;
// 25% of the full price, written as the fixed amount it is (his word:
// "a fixed $7.25 per payment")
export const AFFILIATE_COMMISSION_CENTS = 725;
export const AFFILIATE_KINDS = ["coach", "creator", "parent"] as const;
export type AffiliateKind = (typeof AFFILIATE_KINDS)[number];
export type AffiliateVia = "link" | "typed" | "coach";

// The affiliate's own page and link: thestriveapp.com/a/MIKE. FirstPromoter
// adds ?fpr=REF to the address a campaign points at, so /a?fpr=MIKE lands
// on the same page (the campaign's address is set to thestriveapp.com/a).
export const AFFILIATE_PATH = "/a";
// the code's shape, its cookie and cleanAffiliateCode live in
// affiliate-checkout.ts (no imports, so the middleware can use them)
export {
  AFFILIATE_CODE,
  AFFILIATE_COOKIE,
  AFFILIATE_COOKIE_DAYS,
  cleanAffiliateCode,
} from "./affiliate-checkout";
import { cleanAffiliateCode } from "./affiliate-checkout";

export function affiliatePath(code: string): string {
  return `${AFFILIATE_PATH}/${code}`;
}
export function affiliateLink(appUrl: string, code: string): string {
  return `${appUrl.replace(/\/+$/, "")}${affiliatePath(code)}`;
}

// ---- The price ----------------------------------------------------------

export function discountedCents(cents: number = PRO_MONTHLY_CENTS): number {
  return Math.round((cents * (100 - AFFILIATE_DISCOUNT_PERCENT)) / 100);
}

// "$44.10 a month"
export function proPriceLineFor(hasCode: boolean): string {
  return `${priceLabel(hasCode ? discountedCents() : PRO_MONTHLY_CENTS)} a month`;
}

// The price line on Manage Strive Elite: what THIS member's subscription
// charges. A member who joined before Dec 22 2026 pays $29 (their checkout
// wrote the price it was opened at), so they are never shown the $49 a new
// member pays. `monthCents`: the subscription's own price, from Stripe;
// `current`: the line for today's price (with a code, the code's words).
export function managePriceLine(monthCents: number | null | undefined, hasCode: boolean, current: string, club = false): string {
  if (!monthCents || monthCents === PRO_MONTHLY_CENTS || club) return current;
  return `${priceLabel(hasCode ? discountedCents(monthCents) : monthCents)} a month`;
}

// "Coach Mike's" (a name ending in s takes the apostrophe alone)
export function possessive(name: string): string {
  const n = name.trim();
  return /s$/i.test(n) ? `${n}'` : `${n}'s`;
}

// What the screens say once an account has a code.
export type AffiliateView = {
  code: string;
  name: string;
  // "$44.10 a month", or a club's "$19 a month": the price this account
  // pays, said wherever the price is said
  month: string;
  // "$49 a month", shown struck through
  regular: string;
  // "$44.10 a month with Coach Mike's code"
  price: string;
  // "Coach Mike's code is on. 10% off Strive Elite, every month you stay."
  on: string;
  // "Join for $44.10 a month"
  join: string;
  // a verified club's member perk (no code is ever shown)
  perk?: boolean;
};

// THE CLUB PRICE (Dec 27 2026, lib/elite/club-offer.ts): a verified club's
// players see Strive Elite at the club price, not 10% off.
export function clubPerkLine(club: string): string {
  return `${club} players get ${PRO_PRODUCT_NAME} for ${clubPriceLine()}.`;
}

// `club`: the code is a verified club's (103), so it is a MEMBER PERK
// (Coach Yinka, Dec 7 2026: "they just think they get 10% off for being in
// the organization"). A player and a parent never read "code", the code
// itself, or anything about the club being paid: "$44.10 a month for
// Loudoun FC players" / "Loudoun FC players get 10% off Strive Elite."
export function affiliateView(a: { code: string; name: string }, club?: string | null): AffiliateView {
  const price = proPriceLineFor(true);
  if (club) {
    const month = clubPriceLine();
    return {
      code: "",
      name: club,
      month,
      regular: proPriceLineFor(false),
      price: `${month} for ${club} players`,
      on: clubPerkLine(club),
      join: `Join for ${month}`,
      perk: true,
    };
  }
  return {
    code: a.code,
    name: a.name,
    month: price,
    regular: proPriceLineFor(false),
    price: `${price} with ${possessive(a.name)} code`,
    on: codeOnLine(a.name),
    join: `Join for ${price}`,
  };
}

export function codeOnLine(name: string): string {
  return `${possessive(name)} code is on. ${AFFILIATE_DISCOUNT_PERCENT}% off ${PRO_PRODUCT_NAME}, every month you stay.`;
}

// ---- The code box beside Join ------------------------------------------

// the box's words live in affiliate-checkout.ts (no imports: the iPhone
// app reads them)
export { CODE_BOX_APPLY, CODE_BOX_ASK, CODE_BOX_PLACEHOLDER } from "./affiliate-checkout";

export type AttachResult =
  | { ok: true; view: AffiliateView }
  | { ok: false; reason: AttachRefusal; error: string };
export type AttachRefusal = "not_found" | "own" | "has_code" | "paid" | "failed";

export const ATTACH_ERRORS: Record<AttachRefusal, string> = {
  not_found: "We couldn't find that code. Check the spelling and try again.",
  own: "That's your own code. It works for the players you send it to.",
  has_code: "Your account already has a code. One code works on an account.",
  paid: "A code is added before your first payment, so it can't be added now.",
  failed: "That didn't go through. Try again.",
};

// The whole rule for whether a code may go on an account. `current` is
// the code the account already carries (the database is the lock; this is
// the answer the person reads). The same code again is not a second code.
export function attachRefusal(i: {
  affiliate: { code: string; active: boolean; profileId: string | null; email?: string | null } | null;
  profileId: string;
  // the account's own email: an affiliate added before they had an account
  // is still recognised as themselves
  email?: string | null;
  current: string | null;
  hasPaid: boolean;
}): AttachRefusal | "same" | null {
  if (!i.affiliate || !i.affiliate.active) return "not_found";
  if (i.current) return i.current === i.affiliate.code ? "same" : "has_code";
  if (i.affiliate.profileId && i.affiliate.profileId === i.profileId) return "own";
  const mine = i.email?.trim().toLowerCase();
  if (mine && i.affiliate.email && i.affiliate.email.trim().toLowerCase() === mine) return "own";
  if (i.hasPaid) return "paid";
  return null;
}

// ---- The checkout ------------------------------------------------------

// (lib/elite/affiliate-checkout.ts, kept apart so lib/elite/pro.ts can use
// it without the two files importing each other)
export { AFFILIATE_COUPON_ID, affiliateCheckoutParts } from "./affiliate-checkout";

// ---- The commission ------------------------------------------------------

// A club's partner code earns the club's own amount (club-offer.ts).
export function commissionFor(amountPaidCents: number, club = false): number {
  if (amountPaidCents <= 0) return 0;
  return club ? CLUB_COMMISSION_CENTS : AFFILIATE_COMMISSION_CENTS;
}

export function dollars(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

// ---- A paid invoice ------------------------------------------------------

export type PaidInvoice = {
  id: string;
  amountPaid: number;
  paidAt: number | null;
  plan: string | null;
  profileId: string | null;
  // the code the subscription itself carries (its metadata, put there by
  // the checkout or by matchSubscriptionToCode): a commission is only ever
  // booked on a month that was really charged with the code's 10%
  code: string | null;
  // the month was charged with a club's code (its metadata "club")
  club?: boolean;
};

// What an invoice.paid event carries, across Stripe API versions: the
// subscription's metadata sits on subscription_details (older) or under
// parent.subscription_details (newer).
export function paidInvoiceOf(inv: Record<string, unknown>): PaidInvoice {
  const parent = (inv.parent as { subscription_details?: { metadata?: Record<string, string> } } | null) ?? null;
  const details = (inv.subscription_details as { metadata?: Record<string, string> } | null) ?? null;
  const meta = details?.metadata ?? parent?.subscription_details?.metadata ?? {};
  const transitions = inv.status_transitions as { paid_at?: number | null } | undefined;
  return {
    id: String(inv.id ?? ""),
    amountPaid: Number(inv.amount_paid ?? 0),
    paidAt: transitions?.paid_at ?? null,
    plan: meta.plan ?? null,
    profileId: meta.profile_id ?? null,
    code: cleanAffiliateCode(meta.affiliate_code),
    club: meta.club === "1",
  };
}

// ---- The affiliate's own page (/a/CODE) ----------------------------------

export type AffiliateLandingWords = {
  eyebrow: string;
  title: string;
  body: string;
  codeLabel: string;
  codeHint: string;
  app: string;
  web: string;
};

export function affiliateLanding(name: string): AffiliateLandingWords {
  return {
    eyebrow: `${name} sent you`,
    title: `${AFFILIATE_DISCOUNT_PERCENT}% off ${PRO_PRODUCT_NAME}, every month you stay.`,
    body: `Strive Soccer is free. If you start ${PRO_PRODUCT_NAME}, this code takes ${AFFILIATE_DISCOUNT_PERCENT}% off every month: ${priceLabel(discountedCents())} instead of ${priceLabel()}.`,
    codeLabel: "Your code",
    codeHint: "In the app, type it on the Train tab, next to Join.",
    app: "Get the app",
    web: "Join free on the web",
  };
}

export const AFFILIATE_LANDING_MISSING = "That code isn't active. You can still join Strive Soccer free.";

// ---- The coach's list (/coach/affiliates) ---------------------------------

export const AFFILIATE_KIND_LABEL: Record<AffiliateKind, string> = { coach: "Coach", creator: "Creator", parent: "Parent" };

// A new affiliate from the coach's form, cleaned, or the one line that
// says what is wrong. Affiliates are paid cash, so they are 18 and older:
// the form says so beside the button (FirstPromoter's own sign-up asks too).
export function cleanAffiliateForm(i: { code?: unknown; name?: unknown; kind?: unknown; email?: unknown }):
  | { ok: true; code: string; name: string; kind: AffiliateKind; email: string | null }
  | { ok: false; error: string } {
  const code = cleanAffiliateCode(i.code);
  if (!code) return { ok: false, error: "A code is 3 to 20 letters or numbers, no spaces." };
  const name = typeof i.name === "string" ? i.name.trim().replace(/\s+/g, " ") : "";
  if (name.length < 2 || name.length > 60) return { ok: false, error: "Add the name players will see, like Coach Mike." };
  const kind = (AFFILIATE_KINDS as readonly string[]).includes(String(i.kind)) ? (i.kind as AffiliateKind) : null;
  if (!kind) return { ok: false, error: "Pick coach, creator or parent." };
  const rawEmail = typeof i.email === "string" ? i.email.trim().toLowerCase() : "";
  if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) return { ok: false, error: "That email doesn't look right." };
  return { ok: true, code, name, kind, email: rawEmail || null };
}

export type AffiliateRowView = {
  code: string;
  name: string;
  kind: AffiliateKind;
  email: string | null;
  active: boolean;
  link: string;
  players: number;
  paying: number;
  paidMonths: number;
  owedCents: number;
};

// One affiliate's numbers from the accounts that carry its code and the
// paid invoices recorded for them. Pure.
export function affiliateNumbers(
  code: string,
  accounts: { code: string; paying: boolean }[],
  payments: { code: string; commission_cents: number }[]
): { players: number; paying: number; paidMonths: number; owedCents: number } {
  const mine = accounts.filter((a) => a.code === code);
  const paid = payments.filter((p) => p.code === code);
  return {
    players: mine.length,
    paying: mine.filter((a) => a.paying).length,
    paidMonths: paid.filter((p) => p.commission_cents > 0).length,
    owedCents: paid.reduce((n, p) => n + p.commission_cents, 0),
  };
}

// Where an affiliate's link goes (Coach Yinka, Dec 4 2026: "I just want the
// affiliate link to send them straight to the App Store to download"). With
// the App Store link saved (the app link on /coach/free), the link sends the
// player straight there. An Android phone cannot install the iPhone app, so
// it keeps the page (the code, and Join free on the web). No saved link
// keeps the page too. The code itself does not survive an App Store
// install: the player types it on the Train tab, next to Join.
export function affiliateStoreRedirect(userAgent: string | null | undefined, appLink: string | null | undefined): string | null {
  if (!appLink) return null;
  if (/android/i.test(userAgent ?? "")) return null;
  return appLink;
}
