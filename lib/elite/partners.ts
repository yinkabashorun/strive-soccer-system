// THE AFFILIATE RECRUITING PAGE (/partners, Dec 2 2026, Coach Yinka: "Make a
// landing page for them to simplify"). Every number comes from the one
// commission and price constant, so the page can never promise a figure the
// program does not pay. It shows math, never a promise of income.
import { AFFILIATE_COMMISSION_CENTS, AFFILIATE_DISCOUNT_PERCENT, discountedCents } from "./affiliate";
import { PRO_PRODUCT_NAME, priceLabel } from "./pro";
import { SUPPORT_EMAIL } from "./support";

export const PARTNER_EXAMPLES = [10, 25, 50, 100] as const;
// "$145" or "$72.50": whole dollars without cents.
export function money(cents: number): string {
  const d = cents / 100;
  return Number.isInteger(d)
    ? `$${d.toLocaleString("en-US")}`
    : `$${d.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function partnerEarnings(players: number): { month: string; year: string } {
  const n = Math.max(0, Math.floor(players));
  return { month: money(n * AFFILIATE_COMMISSION_CENTS), year: money(n * AFFILIATE_COMMISSION_CENTS * 12) };
}

export const PARTNER_APPLY_SUBJECT = "Strive Soccer partner";
export function partnerApplyMailto(): string {
  const body = "Name:\nI coach / create / am a parent:\nRoughly how many players I reach:\nMy Instagram:\n";
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(PARTNER_APPLY_SUBJECT)}&body=${encodeURIComponent(body)}`;
}
export const PARTNER_DM = "https://ig.me/m/strivesoccerfc";

const per = money(AFFILIATE_COMMISSION_CENTS);
// PLAIN ON PURPOSE (Dec 3 2026, Coach Yinka: "the page looks WAYYYY TO AI,
// just make it easy to injest"): one headline, one line, a short table,
// three steps, the rules, one button. No glow, no animation, no mock-ups.
export const PARTNER_WORDS = {
  title: `Get paid ${per} a month for every player you bring.`,
  body: `Share your code. Your players get ${AFFILIATE_DISCOUNT_PERCENT}% off ${PRO_PRODUCT_NAME}. You get ${per} every month each one stays.`,
  tableTitle: "What it adds up to",
  calcNote: "This is the math, not a promise.",
  steps: [
    { title: "Get your code", body: "DM us and we set it up." },
    { title: "Put it in your bio", body: "Share it with your team and your group chat too." },
    { title: "Get paid every month", body: `${per} for each month a player pays.` },
  ],
  playerGets: [
    `Your players pay ${priceLabel(discountedCents())} instead of ${priceLabel()}.`,
  ],
  rules: [
    "You must be 18 or older.",
    "One code per player.",
    "A free month pays nothing.",
  ],
  dm: "DM us PARTNER",
  email: "Or email us",
} as const;
