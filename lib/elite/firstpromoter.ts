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
// which code (a "signup"). The payments it pays commission on come from
// its own Stripe integration, which reads the metadata our checkout puts
// on every session and subscription (affiliate_code, fp_uid = the account
// id; lib/elite/affiliate.ts affiliateCheckoutParts). The campaign's
// reward is set in FirstPromoter as a FIXED $7.25 per payment, every
// month (a percentage there would be read off the discounted price).
//
// THE ENDPOINT AND HEADERS BELOW ARE FROM FIRSTPROMOTER'S PUBLIC API V2
// DOCUMENTATION AS REMEMBERED, NOT READ: check them against the account's
// own API page when the key arrives, before switching it on.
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
    return res.ok ? { sent: true } : { sent: false, reason: "failed" };
  } catch {
    return { sent: false, reason: "failed" };
  }
}
