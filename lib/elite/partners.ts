// THE AFFILIATE RECRUITING PAGE (/partners, Dec 2 2026, Coach Yinka: "Make a
// landing page for them to simplify"). Every number comes from the one
// commission and price constant, so the page can never promise a figure the
// program does not pay. It shows math, never a promise of income.
import { AFFILIATE_COMMISSION_CENTS, AFFILIATE_DISCOUNT_PERCENT, discountedCents } from "./affiliate";
import { cleanAffiliateCode } from "./affiliate-checkout";
import { isOffensive, OFFENSIVE_MESSAGE } from "./text-filter";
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
// Coach Yinka's walkthrough video for partners (Dec 3 2026), hosted on Manus like the VSL.
export const PARTNER_VIDEO =
  "https://files.manuscdn.com/user_upload_by_module/session_file/310519663373072550/WFkqFmyItZkcAUOZ.mp4";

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
    { title: "Make your code", body: "Right here. It works the second you make it." },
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
  formTitle: "Make your code",
  nameLabel: "Your name",
  nameHint: "Players see it when they use your code, like Coach Mike.",
  emailLabel: "Your email",
  codeLabel: "Your code",
  codeHint: "3 to 20 letters or numbers.",
  adult: "I'm 18 or older and I agree to the rules above.",
  make: "Make my code",
  doneTitle: "Your code is live.",
  linkLabel: "Your link",
  bioLabel: "Put this in your bio",
  copy: "Copy",
  copied: "Copied",
  payoutLine: "We'll email you to set up how you get paid.",
  questions: "Questions? DM us on Instagram.",
  dm: "DM us PARTNER",
  email: "Or email us.",
} as const;

// Codes nobody can make for themselves: they read as Strive's own.
export const PARTNER_RESERVED = ["STRIVE", "ADMIN", "OFFICIAL", "SUPPORT", "YINKA", "GARY"] as const;

// A partner's code from their own name, as the form's first guess:
// "Coach Mike Jones" -> "COACHMIKE". They can change it.
export function suggestCode(name: string): string {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, "").split(/\s+/).filter(Boolean);
  return words.slice(0, 2).join("").slice(0, 20);
}

// The line a partner pastes in their bio. Pure.
export function partnerBioLine(code: string, link: string): string {
  return `${AFFILIATE_DISCOUNT_PERCENT}% off ${PRO_PRODUCT_NAME} with my code ${code}: ${link.replace(/^https:\/\//, "")}`;
}

// The self-serve form (Dec 3 2026, Coach Yinka: "they can make their own
// code ... the most simple form"): name, email, code, 18 or older. Cleaned
// here, or the one line that says what is wrong.
export function cleanPartnerSignup(i: { name?: unknown; email?: unknown; code?: unknown; adult?: unknown }):
  | { ok: true; name: string; email: string; code: string }
  | { ok: false; error: string } {
  const name = typeof i.name === "string" ? i.name.trim().replace(/\s+/g, " ") : "";
  if (name.length < 2 || name.length > 60) return { ok: false, error: "Add your name, like Coach Mike." };
  const email = typeof i.email === "string" ? i.email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "That email doesn't look right." };
  const code = cleanAffiliateCode(i.code);
  if (!code) return { ok: false, error: "A code is 3 to 20 letters or numbers, no spaces." };
  if (isOffensive(name) || isOffensive(code)) return { ok: false, error: OFFENSIVE_MESSAGE };
  if (PARTNER_RESERVED.some((r) => code.includes(r))) return { ok: false, error: "That code is taken. Pick another." };
  if (i.adult !== true) return { ok: false, error: "Partners must be 18 or older." };
  return { ok: true, name, email, code };
}
