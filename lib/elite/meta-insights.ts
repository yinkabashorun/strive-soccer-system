// What Meta says each ad cost (read only). OFF until META_ADS_TOKEN (a
// token with ads_read) and META_AD_ACCOUNT_ID are both set in Vercel; until
// then /coach/ads shows our own half and says the spend is missing. The
// token goes in a header, never in an address or a log.
import { AD_TEST } from "./ad-kpis";

const GRAPH = "https://graph.facebook.com/v26.0";

export type MetaAd = {
  adId: string;
  name: string;
  spend: number;
  impressions: number;
  linkClicks: number;
  watched3: number;
};
export type MetaAds = { state: "off" } | { state: "failed" } | { state: "on"; ads: MetaAd[] };

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function metaAdOf(row: Record<string, unknown>): MetaAd {
  const actions = (row.actions as { action_type?: string; value?: unknown }[] | undefined) ?? [];
  return {
    adId: String(row.ad_id ?? ""),
    name: String(row.ad_name ?? ""),
    spend: num(row.spend),
    impressions: num(row.impressions),
    linkClicks: num(row.inline_link_clicks),
    // Meta's "video_view" action is a 3 second play
    watched3: num(actions.find((a) => a.action_type === "video_view")?.value),
  };
}

export async function getMetaAds(since: string, until: string): Promise<MetaAds> {
  const token = process.env.META_ADS_TOKEN?.trim();
  const account = process.env.META_AD_ACCOUNT_ID?.trim().replace(/^act_/, "");
  if (!token || !account || !/^[0-9]+$/.test(account)) return { state: "off" };
  const q = new URLSearchParams({
    level: "ad",
    fields: "ad_id,ad_name,spend,impressions,inline_link_clicks,actions",
    time_range: JSON.stringify({ since, until }),
    filtering: JSON.stringify([{ field: "campaign.name", operator: "CONTAIN", value: AD_TEST.campaign }]),
    limit: "200",
  });
  try {
    const res = await fetch(`${GRAPH}/act_${account}/insights?${q}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error(`[meta-insights] ${res.status}`);
      return { state: "failed" };
    }
    const data = (await res.json()) as { data?: Record<string, unknown>[] };
    return { state: "on", ads: (data.data ?? []).map(metaAdOf) };
  } catch {
    console.error("[meta-insights] no answer");
    return { state: "failed" };
  }
}
