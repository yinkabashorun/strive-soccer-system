"use server";

import { revalidatePath } from "next/cache";
import { createServiceClient } from "./supabase/server";
import { getViewer } from "./session";
import { cleanAffiliateCode, cleanAffiliateForm, possessive } from "./affiliate";
import { attachAffiliate } from "./affiliate-server";
import { addPromoter } from "./firstpromoter";

// The coach's side of the affiliate program (/coach/affiliates): add an
// affiliate, switch one off, and put a code on an account by hand for a
// player who used it but whose code did not stick. Coaches only; writes
// go through the service client after that check (the tables have no
// write policy, migration 099).
async function requireCoach() {
  const viewer = await getViewer();
  if (!viewer || viewer.demo || viewer.role === "player") return null;
  return viewer;
}

type Result = { ok: true; line?: string } | { ok: false; error: string };

export async function createAffiliate(input: { code: string; name: string; kind: string; email: string }): Promise<Result> {
  const viewer = await requireCoach();
  if (!viewer) return { ok: false, error: "unauthorized" };
  const form = cleanAffiliateForm(input);
  if (!form.ok) return form;
  const admin = createServiceClient();
  if (!admin) return { ok: false, error: "That didn't go through. Try again." };
  // the affiliate's own account, when the email has one: their own code
  // never works on it (lib/elite/affiliate.ts attachRefusal)
  let profileId: string | null = null;
  if (form.email) {
    const { data } = await admin.from("elite_profiles").select("id").eq("email", form.email).maybeSingle();
    profileId = (data as { id: string } | null)?.id ?? null;
  }
  const { error } = await admin.from("elite_affiliates").insert({
    code: form.code,
    name: form.name,
    kind: form.kind,
    email: form.email,
    profile_id: profileId,
    created_by: viewer.profile.id,
  });
  if (error) {
    return { ok: false, error: error.code === "23505" ? "That code is taken. Pick another." : "That didn't go through. Try again." };
  }
  // an affiliate a coach adds with an email goes into FirstPromoter too
  let line: string | undefined;
  if (form.email) {
    const fp = await addPromoter({ email: form.email, name: form.name, code: form.code }).catch(() => ({ done: "failed" as const }));
    line =
      fp.done === "added"
        ? "Added to FirstPromoter. They get an email to set up how they get paid."
        : fp.done === "added_no_code"
          ? `Added to FirstPromoter, but set their referral id to ${form.code} there by hand.`
          : fp.done === "failed"
            ? "Saved here, but FirstPromoter did not take it. Add them there by hand."
            : undefined;
  }
  revalidatePath("/coach/affiliates");
  return { ok: true, line };
}

export async function setAffiliateActive(rawCode: string, active: boolean): Promise<Result> {
  const viewer = await requireCoach();
  if (!viewer) return { ok: false, error: "unauthorized" };
  const code = cleanAffiliateCode(rawCode);
  const admin = createServiceClient();
  if (!code || !admin) return { ok: false, error: "That didn't go through. Try again." };
  const { error } = await admin.from("elite_affiliates").update({ active }).eq("code", code);
  if (error) return { ok: false, error: "That didn't go through. Try again." };
  revalidatePath("/coach/affiliates");
  return { ok: true };
}

// A player says they used a code that did not stick: the coach puts it on
// their account by email. The same rules as the box beside Join (one code,
// before the first payment, never the affiliate's own).
export async function addCodeToAccount(rawEmail: string, rawCode: string): Promise<Result> {
  const viewer = await requireCoach();
  if (!viewer) return { ok: false, error: "unauthorized" };
  const admin = createServiceClient();
  if (!admin) return { ok: false, error: "That didn't go through. Try again." };
  const email = rawEmail.trim().toLowerCase();
  const { data } = await admin.from("elite_profiles").select("id, email").eq("email", email).maybeSingle();
  const profile = data as { id: string; email: string } | null;
  if (!profile) return { ok: false, error: "No account has that email." };
  const res = await attachAffiliate(profile.id, rawCode, "coach", profile.email);
  if (!res.ok) return { ok: false, error: res.error };
  revalidatePath("/coach/affiliates");
  return { ok: true, line: `${possessive(res.view.name)} code is on ${email}.` };
}

// Puts every partner with an email into FirstPromoter, which emails each
// one to set up how they get paid. For partners made while FirstPromoter
// refused new promoters (Dec 4 2026). A partner already there is left as
// is (FirstPromoter refuses a second promoter on one email); safe to tap
// again. One at a time, so FirstPromoter is never hit all at once.
export async function sendFirstPromoterInvites(): Promise<
  { ok: true; added: number; already: number; failed: string[] } | { ok: false; error: string }
> {
  const viewer = await requireCoach();
  if (!viewer) return { ok: false, error: "unauthorized" };
  const admin = createServiceClient();
  if (!admin) return { ok: false, error: "That didn't go through. Try again." };
  const { data, error } = await admin
    .from("elite_affiliates")
    .select("code, name, email")
    .eq("active", true)
    .not("email", "is", null)
    .order("created_at", { ascending: true });
  if (error) return { ok: false, error: "That didn't go through. Try again." };
  let added = 0;
  let already = 0;
  const failed: string[] = [];
  for (const a of (data ?? []) as { code: string; name: string; email: string }[]) {
    const fp = await addPromoter({ email: a.email, name: a.name, code: a.code }).catch(() => ({ done: "failed" as const }));
    if (fp.done === "added" || fp.done === "added_no_code") added++;
    else if (fp.done === "exists") already++;
    else if (fp.done === "off") return { ok: false, error: "FirstPromoter is not switched on (its two keys in Vercel)." };
    else failed.push(a.code);
  }
  return { ok: true, added, already, failed };
}
