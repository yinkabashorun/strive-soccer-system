// The ad record on the server (123). Everything here is BEST EFFORT: it
// never stops a page, a sign-up or a payment, and before 123 is applied it
// does nothing at all.
import { cookies } from "next/headers";
import { createServiceClient } from "./supabase/server";
import { AD_VISIT_COOKIE, AD_VISIT_DAYS, startsNewVisit, visitId, type AdTags } from "./ad-visit";
import { PRO_PLAN } from "./pro";
import type { PaidInvoice } from "./affiliate";

const now = () => new Date().toISOString();

function keep(id: string) {
  cookies().set(AD_VISIT_COOKIE, id, {
    maxAge: AD_VISIT_DAYS * 24 * 60 * 60,
    sameSite: "lax",
    secure: true,
    httpOnly: true,
    path: "/",
  });
}

// The page opened ("visit") or the sign-up opened ("signup").
export async function recordVisit(step: "visit" | "signup", tags: AdTags): Promise<void> {
  const admin = createServiceClient();
  if (!admin) return;
  const id = visitId(cookies().get(AD_VISIT_COOKIE)?.value);
  const cur = id
    ? ((await admin.from("elite_ad_visits").select("source, campaign, ad_name, ad_id").eq("id", id).maybeSingle()).data as AdTags | null)
    : null;
  if (startsNewVisit(cur, tags)) {
    const fresh = crypto.randomUUID();
    const { error } = await admin
      .from("elite_ad_visits")
      .insert({ id: fresh, ...tags, ...(step === "signup" ? { signup_at: now() } : {}) });
    if (!error) keep(fresh);
    return;
  }
  if (step === "signup") {
    await admin.from("elite_ad_visits").update({ signup_at: now() }).eq("id", id!).is("signup_at", null);
  }
}

// The account was made in this browser: the visit is that account's.
export async function visitMadeAccount(profileId: string): Promise<void> {
  const id = visitId(cookies().get(AD_VISIT_COOKIE)?.value);
  const admin = createServiceClient();
  if (!id || !admin) return;
  await admin.from("elite_ad_visits").update({ profile_id: profileId, account_at: now() }).eq("id", id).is("profile_id", null);
}

export async function visitStep(profileId: string, step: "checkout_at" | "trial_at"): Promise<void> {
  const admin = createServiceClient();
  if (!admin) return;
  await admin.from("elite_ad_visits").update({ [step]: now() }).eq("profile_id", profileId).is(step, null);
}

// The first real payment (the $0 invoice that opens a trial is not one).
export async function visitPaid(inv: Pick<PaidInvoice, "plan" | "profileId" | "amountPaid" | "paidAt">): Promise<void> {
  if (inv.plan !== PRO_PLAN || !inv.profileId || !(inv.amountPaid > 0)) return;
  const admin = createServiceClient();
  if (!admin) return;
  await admin
    .from("elite_ad_visits")
    .update({
      paid_at: inv.paidAt ? new Date(inv.paidAt * 1000).toISOString() : now(),
      paid_cents: Math.round(inv.amountPaid),
    })
    .eq("profile_id", inv.profileId)
    .is("paid_at", null);
}
