// FIRSTPROMOTER, BEHIND ONE SWITCH (Coach Yinka, Dec 1 2026: "leave the
// FirstPromoter calls behind a clean switch to wire in when I have the
// account and key").
//
// OFF until BOTH are set in Vercel:
//   FIRSTPROMOTER_API_KEY      the account's API key (through the secure
//                              form, never in chat or this repo)
//   FIRSTPROMOTER_ACCOUNT_ID   the account's id (not a secret)
//
// Off, every call here does nothing and says so; the program still runs
// in full on our side: the code on the account, the 10% coupon at
// checkout, and every paid month with its $7.25 in
// elite_affiliate_payments and on /coach/affiliates.
//
// On, the one thing FirstPromoter is told from here is who joined with
// which code (a "signup", uid = the account id, ref_id = the code). The
// payments it pays commission on come from its own Stripe integration,
// which credits a sale when the Stripe CUSTOMER carries fp_uid = that same
// uid, or the same email (lib/elite/affiliate-server.ts
// affiliateCustomerFor tags the customer before every checkout with a
// code). The campaign's reward is set in FirstPromoter as a FIXED $7.25
// per payment, every month (a percentage there would be read off the
// discounted price).
//
// CHECKED Dec 1 2026 against FirstPromoter's v2 docs ("Tracking leads and
// sign-ups", read through search; docs.firstpromoter.com is blocked from
// the build session): POST https://api.firstpromoter.com/api/v2/track/signup,
// "Authorization: Bearer <key>" and "Account-ID: <id>", a JSON body of
// email, uid, ref_id. The key is a v2 key (Settings, Integrations, Manage
// API Keys), not the legacy one (v1 reads X-API-KEY).
export const FIRSTPROMOTER_BASE = "https://api.firstpromoter.com/api/v2";

export function firstPromoterOn(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.FIRSTPROMOTER_API_KEY?.trim() && env.FIRSTPROMOTER_ACCOUNT_ID?.trim());
}

export type FpResult = { sent: true } | { sent: false; reason: "off" | "failed" };

// The request FirstPromoter's "track signup" takes. Pure, so the shape is
// held by a test.
export function signupRequest(
  i: { email: string; uid: string; code: string },
  env: Record<string, string | undefined> = process.env
): { url: string; init: RequestInit } | null {
  if (!firstPromoterOn(env)) return null;
  return {
    url: `${FIRSTPROMOTER_BASE}/track/signup`,
    init: {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.FIRSTPROMOTER_API_KEY!.trim()}`,
        "Account-ID": env.FIRSTPROMOTER_ACCOUNT_ID!.trim(),
        "Content-Type": "application/json",
      },
      // ref_id is the affiliate's code: each affiliate's ref id in
      // FirstPromoter is set to the same code they share
      body: JSON.stringify({ email: i.email, uid: i.uid, ref_id: i.code }),
    },
  };
}

// Tell FirstPromoter an account joined with a code. Best effort: it never
// holds up a sign-up or a checkout, and our own record is already written.
export async function trackSignup(i: { email: string; uid: string; code: string }): Promise<FpResult> {
  const req = signupRequest(i);
  if (!req) return { sent: false, reason: "off" };
  try {
    const res = await fetch(req.url, { ...req.init, signal: AbortSignal.timeout(5000) });
    if (res.ok) return { sent: true };
    // in the server log (Vercel), never the key: the first real sign-up
    // with a code is the live check of the key, the account id and the path
    const why = (await res.text().catch(() => "")).slice(0, 200);
    console.warn(`[firstpromoter] track/signup ${res.status} for code ${i.code}: ${why}`);
    return { sent: false, reason: "failed" };
  } catch (e) {
    console.warn(`[firstpromoter] track/signup did not reach FirstPromoter: ${(e as Error)?.message ?? e}`);
    return { sent: false, reason: "failed" };
  }
}
