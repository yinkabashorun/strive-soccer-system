// The affiliate code on a Strive Elite checkout, and the code's shape (the
// rules are lib/elite/affiliate.ts). No imports, so lib/elite/pro.ts and
// the middleware can use it.

export const AFFILIATE_CODE = /^[A-Z0-9]{3,20}$/;

// What a person typed or a link carried, as a code, or null. Case and
// spaces are forgiven: "mike " is MIKE.
export function cleanAffiliateCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  return AFFILIATE_CODE.test(code) ? code : null;
}

// A website visit that came through an affiliate's link (/a/CODE, or
// /a?fpr=CODE from FirstPromoter) keeps the code in this cookie, set by
// the middleware, until the account is made.
export const AFFILIATE_COOKIE = "strive_aff";
export const AFFILIATE_COOKIE_DAYS = 60;

// The code an address carries, or null: /a/MIKE, or /a?fpr=MIKE.
export function affiliateCodeInPath(path: string, fpr: string | null): string | null {
  if (path === "/a") return cleanAffiliateCode(fpr);
  const m = /^\/a\/([^/]+)\/?$/.exec(path);
  return m ? cleanAffiliateCode(safeDecode(m[1])) : null;
}

// a malformed address (/a/%E0) is no code, never an error
export function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return "";
  }
}

// the one Stripe coupon every code uses (10% off, forever; made once, on
// first use, by lib/elite/affiliate-server.ts ensureAffiliateCoupon)
export const AFFILIATE_COUPON_ID = "strive-affiliate-10";

// What a checkout for an account with a code adds to the Checkout Session:
// the one coupon, and the code on the session and on the subscription so
// a payment can always be traced to it. Exactly one discount; never
// allow_promotion_codes (Stripe refuses the two together, and no box
// means nothing else can be typed in).
// A club's partner code (103) carries the club price's coupon instead of
// the 10% (lib/elite/club-offer.ts clubCouponId), and "club" on the
// metadata, so a payment can always be told apart.
export function affiliateCheckoutParts(code: string | null, profileId: string, clubCoupon?: string | null) {
  if (!code) return null;
  return {
    discounts: [{ coupon: clubCoupon ?? AFFILIATE_COUPON_ID }],
    metadata: { affiliate_code: code, fp_uid: profileId, ...(clubCoupon ? { club: "1" } : {}) },
  };
}

// The box beside Join, in the player's words (the iPhone app reads these).
// 10 is AFFILIATE_DISCOUNT_PERCENT (lib/elite/affiliate.ts; a test holds
// the two together).
export const CODE_BOX_ASK = "Have a code? Get 10% off";
export const CODE_BOX_PLACEHOLDER = "Your code";
export const CODE_BOX_APPLY = "Use code";
