"use server";

import { headers } from "next/headers";
import { rateLimit } from "@/lib/rate-limit";
import { createServiceClient } from "./supabase/server";
import { affiliateLink } from "./affiliate";
import { APP_URL } from "./app-url";
import { textCoaches } from "./coach-alerts";
import { cleanPartnerSignup, partnerBioLine } from "./partners";
import { addPromoter, newPartnerText } from "./firstpromoter";

// A PARTNER MAKES THEIR OWN CODE (/partners, Dec 3 2026, Coach Yinka: "make
// it so they can make their own code ... the most simple form"). Instant:
// the code works the moment it is made, the coaches get one text, and a
// coach can switch it off at /coach/affiliates. One code per email. The
// partner's own code never works on their own account (the same email,
// lib/elite/affiliate.ts attachRefusal).
export type PartnerSignupResult =
  | { ok: true; code: string; link: string; bio: string }
  | { ok: false; error: string };

const TRY_AGAIN = "That didn't go through. Try again.";

export async function partnerSignup(input: {
  name: string;
  email: string;
  code: string;
  adult: boolean;
}): Promise<PartnerSignupResult> {
  const ip = headers().get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`partner-signup:${ip}`, 5, 60 * 60_000)) return { ok: false, error: "Too many tries. Try again later." };
  const form = cleanPartnerSignup(input);
  if (!form.ok) return form;
  const admin = createServiceClient();
  if (!admin) return { ok: false, error: TRY_AGAIN };

  const { data: existing, error: readError } = await admin
    .from("elite_affiliates")
    .select("code")
    .eq("email", form.email)
    .limit(1);
  if (readError) return { ok: false, error: TRY_AGAIN };
  if ((existing ?? []).length > 0) {
    return { ok: false, error: "That email already has a code. Questions? DM us on Instagram." };
  }

  const { data: profile } = await admin.from("elite_profiles").select("id").eq("email", form.email).maybeSingle();
  const { error } = await admin.from("elite_affiliates").insert({
    code: form.code,
    name: form.name,
    kind: "creator",
    email: form.email,
    profile_id: (profile as { id: string } | null)?.id ?? null,
    created_by: null,
    active: true,
  });
  if (error) return { ok: false, error: error.code === "23505" ? "That code is taken. Pick another." : TRY_AGAIN };

  const link = affiliateLink(APP_URL, form.code);
  // into FirstPromoter by itself, which emails them its invite (never holds
  // up the code: it is already live on our side)
  const fp = await addPromoter({ email: form.email, name: form.name, code: form.code }).catch(() => ({ done: "failed" as const }));
  await textCoaches(newPartnerText(form, fp.done)).catch(() => 0);
  return { ok: true, code: form.code, link, bio: partnerBioLine(form.code, link) };
}
