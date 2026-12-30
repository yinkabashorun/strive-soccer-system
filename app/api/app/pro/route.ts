import { appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { cancelSubscriptions, proManageStatus, resumeSubscriptions } from "@/lib/elite/pro-server";
import { affiliateFor } from "@/lib/elite/affiliate-server";
import { managePriceLine } from "@/lib/elite/affiliate";
import { PRO_PRICE_LINE } from "@/lib/elite/pro";
import { isPro } from "@/lib/elite/tiers";
import { CANCEL_FAILED, RESUME_FAILED, type ProManage } from "@/lib/elite/pro-manage";

// MANAGE STRIVE ELITE inside the iPhone app (pro-manage.ts): where the card
// subscription stands, cancel it (no more charges, Strive Elite runs to the
// end of the month already paid for, the same as the website's Account
// page), or turn a cancel back. Only the signed-in member's own
// subscription, found from the session, never from the body.
//   GET                     -> { manage: ProManage }
//   POST { do: "cancel" }   -> { ok, manage } | { ok: false, error }
//   POST { do: "resume" }   -> { ok, manage } | { ok: false, error }
export const dynamic = "force-dynamic";

async function view(profileId: string): Promise<ProManage | null> {
  const status = await proManageStatus(profileId);
  if (!status.ok) return null;
  const aff = await affiliateFor(profileId).catch(() => null);
  // a member from before Dec 22 2026 is shown the $29 their card pays
  const price = managePriceLine(status.ok ? status.monthCents : null, Boolean(aff), aff?.price ?? PRO_PRICE_LINE, aff?.perk === true);
  return { state: status.state, date: status.date, price, ...(status.trial ? { trial: true } : {}) };
}

export const GET = appRoute({ name: "pro-manage", access: "player" }, async ({ viewer, player }) => {
  if (!player || !isPro(player.tier)) return appJson({ error: "This account is not a Strive Elite account." }, 409);
  const manage = await view(viewer.profile.id);
  return manage ? { manage } : appJson({ error: "We couldn't reach the payment system. Try again in a minute." }, 503);
});

export const POST = appRoute({ name: "pro-manage-change", access: "player", limit: 6, windowMs: 10 * 60_000 }, async ({ req, viewer, player }) => {
  if (!player || !isPro(player.tier)) return appJson({ ok: false, error: "This account is not a Strive Elite account." }, 409);
  const body = await readJson(req);
  const what = body?.do;
  if (what === "cancel") {
    const res = await cancelSubscriptions(viewer.profile.id, "period_end");
    if (!res.ok) return appJson({ ok: false, error: CANCEL_FAILED }, 503);
  } else if (what === "resume") {
    const res = await resumeSubscriptions(viewer.profile.id);
    if (!res.ok) return appJson({ ok: false, error: RESUME_FAILED }, 503);
  } else {
    return appJson({ ok: false, error: "Unknown request." }, 400);
  }
  return { ok: true, manage: await view(viewer.profile.id) };
});
