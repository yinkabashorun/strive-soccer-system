// The coach's list of affiliates (/coach/affiliates), read with the
// service client by the coach page only.
import { createServiceClient } from "./supabase/server";
import { APP_URL } from "./app-url";
import { affiliateLink, affiliateNumbers, type AffiliateRowView, type AffiliateKind } from "./affiliate";
import { firstPromoterOn } from "./firstpromoter";
import { everyRow } from "./supabase/every-row";

export type AffiliatesOverview = {
  ready: boolean; // migration 099 is applied
  firstPromoter: boolean;
  rows: AffiliateRowView[];
  totals: { players: number; paying: number; paidMonths: number; owedCents: number };
};

export async function getAffiliatesOverview(): Promise<AffiliatesOverview> {
  const empty: AffiliatesOverview = { ready: false, firstPromoter: firstPromoterOn(), rows: [], totals: { players: 0, paying: 0, paidMonths: 0, owedCents: 0 } };
  const admin = createServiceClient();
  if (!admin) return empty;
  const { data: list, error } = await admin
    .from("elite_affiliates")
    .select("code, name, kind, email, active, created_at")
    .order("created_at", { ascending: true });
  if (error) return empty;
  const withCode = await everyRow<{ id: string; affiliate_code: string }>((from, to) =>
    admin.from("elite_profiles").select("id, affiliate_code").not("affiliate_code", "is", null).order("id").range(from, to)
  ).catch(() => []);
  const ids = withCode.map((p) => p.id);
  const { data: players } = ids.length
    ? await admin.from("elite_players").select("profile_id, tier, subscription_status").in("profile_id", ids)
    : { data: [] };
  const payingIds = new Set(
    ((players as { profile_id: string; tier: string | null; subscription_status: string | null }[] | null) ?? [])
      .filter((p) => p.tier === "pro" && p.subscription_status === "active")
      .map((p) => p.profile_id)
  );
  const accounts = withCode.map((p) => ({ code: p.affiliate_code, paying: payingIds.has(p.id) }));
  const payments = await everyRow<{ invoice_id: string; code: string; commission_cents: number }>((from, to) =>
    admin.from("elite_affiliate_payments").select("invoice_id, code, commission_cents").order("invoice_id").range(from, to)
  ).catch(() => []);
  const rows: AffiliateRowView[] = ((list as { code: string; name: string; kind: AffiliateKind; email: string | null; active: boolean }[] | null) ?? []).map((a) => ({
    code: a.code,
    name: a.name,
    kind: a.kind,
    email: a.email,
    active: a.active,
    link: affiliateLink(APP_URL, a.code),
    ...affiliateNumbers(a.code, accounts, payments),
  }));
  const totals = rows.reduce(
    (t, r) => ({ players: t.players + r.players, paying: t.paying + r.paying, paidMonths: t.paidMonths + r.paidMonths, owedCents: t.owedCents + r.owedCents }),
    { players: 0, paying: 0, paidMonths: 0, owedCents: 0 }
  );
  return { ready: true, firstPromoter: firstPromoterOn(), rows, totals };
}
