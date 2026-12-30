// THE AD TEST'S NUMBERS (Coach Yinka, Dec 30 2026: "all kpis?", then "can
// you save these metrics"). The Strive Elite trial: 3 days free, then $29 a
// month, $1,500 to spend, his own estimate that 65% of trials stay, and his
// rule: break even in the first month or lose $500 at most. The written
// copy is marketing/ads/strive-elite-trial-kpis.md. Pure.
import { PRO_MONTHLY_CENTS } from "./pro";

export const AD_TEST = {
  budget: 1500,
  maxLoss: 500,
  stayRate: 0.65, // his estimate, not measured yet
  // only campaigns with this in their name count on /coach/ads
  campaign: "Strive Elite Trial",
};

// What a card payment leaves after Stripe's standard 2.9% + 30 cents.
export function netOf(cents: number): number {
  return cents <= 0 ? 0 : cents - Math.round(cents * 0.029) - 30;
}

// Trials, members and cost per trial that bring `back` dollars home.
export function targetFor(back: number, spend: number = AD_TEST.budget, stay: number = AD_TEST.stayRate) {
  const net = netOf(PRO_MONTHLY_CENTS) / 100;
  return {
    members: Math.ceil(back / net),
    trials: Math.ceil(back / (net * stay)),
    costPerTrial: Math.floor((spend * net * stay) / back),
    costPerMember: Math.floor((spend * net) / back),
  };
}
export const BREAK_EVEN = targetFor(AD_TEST.budget);
export const LOSS_LIMIT = targetFor(AD_TEST.budget - AD_TEST.maxLoss);

export type KpiKey =
  | "cpm" | "watch3" | "ctr" | "cpc" | "costPerVisit"
  | "startSignup" | "finishSignup" | "enterCard" | "visitToTrial"
  | "costPerTrial" | "dayOne" | "trialsPay"
  | "costPerMember" | "cashBack" | "monthTwo";

export type Kpi = {
  key: KpiKey;
  group: "The ad" | "The page" | "The trial" | "The money";
  label: string;
  unit: "usd" | "pct" | "ratio";
  good: "low" | "high";
  goal: number; // break even
  limit: number; // lose $500 at most
};

export const KPIS: Kpi[] = [
  { key: "cpm", group: "The ad", label: "Cost per 1,000 views", unit: "usd", good: "low", goal: 15, limit: 15 },
  { key: "watch3", group: "The ad", label: "Watch 3 seconds", unit: "pct", good: "high", goal: 0.3, limit: 0.25 },
  { key: "ctr", group: "The ad", label: "Link click rate", unit: "pct", good: "high", goal: 0.018, limit: 0.018 },
  { key: "cpc", group: "The ad", label: "Cost per link click", unit: "usd", good: "low", goal: 0.85, limit: 0.85 },
  { key: "costPerVisit", group: "The ad", label: "Cost per page visit", unit: "usd", good: "low", goal: 1, limit: 1 },
  { key: "startSignup", group: "The page", label: "Visitors who start sign-up", unit: "pct", good: "high", goal: 0.14, limit: 0.11 },
  { key: "finishSignup", group: "The page", label: "Of those, finish sign-up", unit: "pct", good: "high", goal: 0.6, limit: 0.55 },
  { key: "enterCard", group: "The page", label: "Of those, enter a card", unit: "pct", good: "high", goal: 0.66, limit: 0.62 },
  { key: "visitToTrial", group: "The page", label: "Visitors who start a trial", unit: "pct", good: "high", goal: 0.055, limit: 0.037 },
  { key: "costPerTrial", group: "The trial", label: "Cost per trial", unit: "usd", good: "low", goal: BREAK_EVEN.costPerTrial, limit: LOSS_LIMIT.costPerTrial },
  { key: "dayOne", group: "The trial", label: "Finish session 1 on day 1", unit: "pct", good: "high", goal: 0.6, limit: 0.6 },
  { key: "trialsPay", group: "The trial", label: "Trials that pay", unit: "pct", good: "high", goal: AD_TEST.stayRate, limit: AD_TEST.stayRate },
  { key: "costPerMember", group: "The money", label: "Ad cost per paying member", unit: "usd", good: "low", goal: BREAK_EVEN.costPerMember, limit: LOSS_LIMIT.costPerMember },
  { key: "cashBack", group: "The money", label: "Cash back per $1 spent", unit: "ratio", good: "high", goal: 1, limit: 0.67 },
  { key: "monthTwo", group: "The money", label: "Still paying in month 2", unit: "pct", good: "high", goal: 0.7, limit: 0.7 },
];

export type KpiState = "good" | "ok" | "bad" | "none";
export function kpiState(k: Kpi, v: number | null): KpiState {
  if (v === null) return "none";
  const meets = (t: number) => (k.good === "low" ? v <= t : v >= t);
  return meets(k.goal) ? "good" : meets(k.limit) ? "ok" : "bad";
}
export function kpiValue(k: Kpi, v: number | null): string {
  if (v === null) return "No data yet";
  if (k.unit === "pct") return `${(v * 100).toFixed(1).replace(/\.0$/, "")}%`;
  return `$${v.toFixed(2).replace(/\.00$/, "")}`;
}

// THE RULES for one ad, as given to him.
export type Verdict = "early" | "kill" | "keep" | "scale" | "unknown";
export function adVerdict(a: { spend: number | null; ctr: number | null; trials: number }): { verdict: Verdict; why: string } {
  if (a.spend === null) return { verdict: "unknown", why: "Needs ad spend from Meta" };
  const cost = a.trials > 0 ? a.spend / a.trials : null;
  if (a.spend >= 20 && a.ctr !== null && a.ctr < 0.01) return { verdict: "kill", why: "$20 spent and under 1% click" };
  if (a.spend >= 40 && cost === null) return { verdict: "kill", why: "$40 spent and no trials" };
  if (a.spend < 40) return { verdict: "early", why: "Under $40 spent" };
  if (cost! <= BREAK_EVEN.costPerTrial) return { verdict: "scale", why: `$${BREAK_EVEN.costPerTrial} a trial or less` };
  if (cost! <= LOSS_LIMIT.costPerTrial) return { verdict: "keep", why: `$${LOSS_LIMIT.costPerTrial} a trial or less` };
  return { verdict: "kill", why: `Over $${LOSS_LIMIT.costPerTrial} a trial` };
}

// Never more than $500 down: ad spend minus cash collected (after fees).
export function lossLine(spend: number, cash: number): { stop: boolean; down: number; left: number } {
  const down = Math.max(0, spend - cash);
  return { stop: down >= AD_TEST.maxLoss, down, left: Math.max(0, AD_TEST.maxLoss - down) };
}
