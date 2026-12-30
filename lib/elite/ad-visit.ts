// THE AD A VISITOR CAME FROM (migration 123). Pure rules, shared by the
// page and the server. The link's tags come from Meta's own URL parameters
// box (AD_URL_PARAMETERS), so nobody tags ten ads by hand.
export const AD_VISIT_COOKIE = "strive_visit";
export const AD_VISIT_DAYS = 30;
export const META_PIXEL_ID = "1655175349021847";

export const AD_URL_PARAMETERS =
  "utm_source=meta&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&ad_id={{ad.id}}";

export type AdTags = { source: string | null; campaign: string | null; ad_name: string | null; ad_id: string | null };

function text(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
  // a tag Meta did not fill in ("{{ad.name}}") names nothing
  return t && !/\{\{|\}\}/.test(t) ? t : null;
}

export function cleanAdTags(q: Record<string, unknown> | null | undefined): AdTags {
  const id = typeof q?.ad_id === "string" && /^[0-9]{1,30}$/.test(q.ad_id) ? q.ad_id : null;
  return { source: text(q?.utm_source, 60), campaign: text(q?.utm_campaign, 160), ad_name: text(q?.utm_content, 160), ad_id: id };
}
export function hasAd(t: AdTags): boolean {
  return Boolean(t.source || t.campaign || t.ad_name || t.ad_id);
}
// One row per visitor per ad: a new ad starts a new row, coming back with no
// tag (typed the address, a text) stays with the ad that brought them.
export function startsNewVisit(current: AdTags | null, next: AdTags): boolean {
  if (!current) return true;
  if (!hasAd(next)) return false;
  if (current.ad_id || next.ad_id) return current.ad_id !== next.ad_id;
  return current.ad_name !== next.ad_name || current.campaign !== next.campaign || current.source !== next.source;
}
export function visitId(v: unknown): string | null {
  return typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ? v : null;
}
