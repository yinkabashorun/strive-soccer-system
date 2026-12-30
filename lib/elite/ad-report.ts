// The ad test added up (/coach/ads). Pure: our own visits (123) beside
// Meta's spend, by ad. Nothing is estimated: a number with nothing behind
// it is null, and the page says so.
import { AD_TEST, adVerdict, lossLine, netOf, type KpiKey, type Verdict } from "./ad-kpis";
import { TRIAL_DAYS } from "./pro";
import type { MetaAd } from "./meta-insights";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// Stripe drafts the first bill when the free days end and charges about an
// hour later, so a trial is only counted as "did not pay" after that.
const CHARGE_BY = TRIAL_DAYS * DAY + 6 * HOUR;

export type VisitRow = {
  id: string;
  created_at: string;
  source: string | null;
  campaign: string | null;
  ad_name: string | null;
  ad_id: string | null;
  profile_id: string | null;
  signup_at: string | null;
  account_at: string | null;
  checkout_at: string | null;
  trial_at: string | null;
  paid_at: string | null;
  paid_cents: number | null;
};

export type AdLine = {
  key: string;
  name: string;
  spend: number | null;
  impressions: number | null;
  linkClicks: number | null;
  watched3: number | null;
  visits: number;
  signups: number;
  accounts: number;
  trials: number;
  trialsEnded: number;
  paid: number;
  cash: number; // dollars, after card fees
  costPerTrial: number | null;
  ctr: number | null;
  verdict: Verdict;
  why: string;
};

const per = (a: number | null, b: number | null): number | null => (a === null || b === null || b <= 0 ? null : a / b);
const at = (iso: string) => new Date(iso).getTime();

export function trialOver(v: VisitRow, now: number): boolean {
  return Boolean(v.trial_at) && (Boolean(v.paid_at) || now - at(v.trial_at!) >= CHARGE_BY);
}
// Did this visit come from a paid ad (and not a text or a DM)?
export function fromAd(v: VisitRow): boolean {
  return Boolean(v.ad_id) || v.source === "meta";
}

function count(rows: VisitRow[], now: number) {
  return {
    visits: rows.length,
    signups: rows.filter((r) => r.signup_at || r.account_at).length,
    accounts: rows.filter((r) => r.account_at).length,
    trials: rows.filter((r) => r.trial_at).length,
    trialsEnded: rows.filter((r) => trialOver(r, now)).length,
    paid: rows.filter((r) => r.paid_at).length,
    cash: rows.reduce((s, r) => s + netOf(r.paid_cents ?? 0), 0) / 100,
  };
}

export type AdReport = {
  ads: AdLine[];
  other: ReturnType<typeof count>; // visitors no ad brought
  totals: Omit<AdLine, "key" | "name" | "verdict" | "why">;
  kpis: Record<KpiKey, number | null>;
  loss: ReturnType<typeof lossLine> | null;
  pause: boolean; // $500 is out: wait for the cards to charge
};

export function buildAdReport(input: {
  visits: VisitRow[];
  meta: MetaAd[] | null; // null: Meta not connected
  now: number;
  // accounts whose day-one could be read, and whether session 1 was done
  dayOne?: Map<string, boolean>;
  // accounts with a payment over a month old, and whether still paying
  monthTwo?: Map<string, boolean>;
}): AdReport {
  const { meta, now } = input;
  const mine = input.visits.filter(fromAd);
  const groups = new Map<string, { name: string; rows: VisitRow[]; ad: MetaAd | null }>();
  for (const a of meta ?? []) groups.set(a.adId, { name: a.name || a.adId, rows: [], ad: a });
  for (const v of mine) {
    const key = v.ad_id ?? `name:${v.ad_name ?? ""}`;
    const g = groups.get(key) ?? { name: v.ad_name ?? "An ad with no name on its link", rows: [], ad: null };
    g.rows.push(v);
    groups.set(key, g);
  }
  const ads: AdLine[] = [...groups.entries()].map(([key, g]) => {
    const c = count(g.rows, now);
    const spend = g.ad?.spend ?? null;
    const ctr = per(g.ad?.linkClicks ?? null, g.ad?.impressions ?? null);
    return {
      key,
      name: g.name,
      spend,
      impressions: g.ad?.impressions ?? null,
      linkClicks: g.ad?.linkClicks ?? null,
      watched3: g.ad?.watched3 ?? null,
      ...c,
      costPerTrial: per(spend, c.trials),
      ctr,
      ...adVerdict({ spend, ctr, trials: c.trials }),
    };
  });
  ads.sort((a, b) => b.trials - a.trials || (b.spend ?? 0) - (a.spend ?? 0) || b.visits - a.visits || a.name.localeCompare(b.name));

  const t = count(mine, now);
  const sum = (f: (a: MetaAd) => number) => (meta ? meta.reduce((s, a) => s + f(a), 0) : null);
  const spend = sum((a) => a.spend);
  const impressions = sum((a) => a.impressions);
  const linkClicks = sum((a) => a.linkClicks);
  const watched3 = sum((a) => a.watched3);
  const ctr = per(linkClicks, impressions);
  const share = (m?: Map<string, boolean>) => (m && m.size > 0 ? [...m.values()].filter(Boolean).length / m.size : null);
  const cpm = per(spend, impressions);
  const loss = spend === null ? null : lossLine(spend, t.cash);
  return {
    ads,
    other: count(input.visits.filter((v) => !fromAd(v)), now),
    totals: { spend, impressions, linkClicks, watched3, ...t, costPerTrial: per(spend, t.trials), ctr },
    kpis: {
      cpm: cpm === null ? null : cpm * 1000,
      watch3: watched3 ? per(watched3, impressions) : null, // pictures have no plays
      ctr,
      cpc: per(spend, linkClicks),
      costPerVisit: per(spend, t.visits),
      startSignup: per(t.signups, t.visits),
      finishSignup: per(t.accounts, t.signups),
      enterCard: per(t.trials, t.accounts),
      visitToTrial: per(t.trials, t.visits),
      costPerTrial: per(spend, t.trials),
      dayOne: share(input.dayOne),
      trialsPay: per(mine.filter((v) => v.trial_at && v.paid_at).length, t.trialsEnded),
      costPerMember: per(spend, t.paid),
      cashBack: per(t.cash, spend),
      monthTwo: share(input.monthTwo),
    },
    loss,
    // the first $500 is out and some trials have not been charged yet
    pause: spend !== null && spend >= AD_TEST.maxLoss && t.trials > t.trialsEnded,
  };
}

// Session 1 finished inside the first 24 hours: every drill the plan gave
// it, extras left out. null while it cannot be said yet.
export function finishedDayOne(
  rows: { week: number; session: number | null; is_extra: boolean | null; completed: boolean | null; completed_at: string | null }[],
  trialAt: string,
  now: number
): boolean | null {
  const by = at(trialAt) + DAY;
  if (now < by) return null;
  const plan = rows.filter((r) => !r.is_extra);
  if (plan.length === 0) return false;
  const week = Math.min(...plan.map((r) => r.week));
  const inWeek = plan.filter((r) => r.week === week);
  const session = Math.min(...inWeek.map((r) => r.session ?? 1));
  const first = inWeek.filter((r) => (r.session ?? 1) === session);
  return first.every((r) => r.completed && r.completed_at && at(r.completed_at) <= by);
}
