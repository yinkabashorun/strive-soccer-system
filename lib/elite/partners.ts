// THE AFFILIATE RECRUITING PAGE (/partners, Dec 2 2026, Coach Yinka: "Make a
// landing page for them to simplify"). Every number comes from the one
// commission and price constant, so the page can never promise a figure the
// program does not pay. It shows math, never a promise of income.
import { AFFILIATE_COMMISSION_CENTS, AFFILIATE_DISCOUNT_PERCENT, discountedCents } from "./affiliate";
import { PRO_PRODUCT_NAME, priceLabel } from "./pro";
import { SUPPORT_EMAIL } from "./support";

export const PARTNER_EXAMPLES = [10, 25, 50, 100] as const;
export const PARTNER_SLIDER = { min: 1, max: 150, start: 20 } as const;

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
export const PARTNER_WORDS = {
  eyebrow: "Strive Soccer partners",
  title: `Get paid ${per} a month for every player you bring.`,
  body: `Share your own code. Your players get ${AFFILIATE_DISCOUNT_PERCENT}% off ${PRO_PRODUCT_NAME}. You get ${per} every month each one stays.`,
  calcLabel: "Players on your code",
  calcNote: "This is the math, not a promise. You're paid for each month a player pays.",
  steps: [
    { title: "Get your code", body: "Tell us who you are. We set up your code and your link in a few minutes." },
    { title: "Share one link", body: "Send it to your team, your group chat or your followers. We give you the graphic and the words." },
    { title: "Get paid monthly", body: `${per} for every month each player pays, for as long as they stay.` },
  ],
  playerGets: [
    `${AFFILIATE_DISCOUNT_PERCENT}% off ${PRO_PRODUCT_NAME}, every month: ${priceLabel(discountedCents())} instead of ${priceLabel()}.`,
    "A training week built around their game, every Monday.",
    "Drills they can do at home, every one on video, and every course.",
    "The free app with their friends and clubs either way.",
  ],
  whoFor: ["Coaches and trainers", "Creators with a soccer audience", "Parents who run a team chat"],
  rules: [
    "You must be 18 or older to be a partner.",
    "One code per player. Codes can't be stacked.",
    "You're paid for each month a player pays. A free month pays nothing.",
    "Your own code doesn't work on your own account.",
  ],
  applyTitle: "Want your code?",
  applyBody: "DM us PARTNER on Instagram, or email us. We'll set you up.",
  dm: "DM us PARTNER",
  email: "Email us",
} as const;
