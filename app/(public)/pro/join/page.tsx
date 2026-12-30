import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdVisit } from "@/components/elite/AdVisit";
import { ProJoinForm } from "@/components/elite/ProJoinForm";
import { getViewer } from "@/lib/elite/session";
import { isStripeConfigured } from "@/lib/stripe";
import { isSupabaseConfigured } from "@/lib/elite/supabase/server";
import { birthYears } from "@/lib/elite/tracker";
import { nyToday } from "@/lib/elite/time";
import { affiliateFromCookie, affiliateLive } from "@/lib/elite/affiliate-server";
import { PRO_PRICE_LINE } from "@/lib/elite/pro";
import { proPriceLineFor } from "@/lib/elite/affiliate";

export const metadata: Metadata = {
  title: "Start Strive Elite",
};

export const dynamic = "force-dynamic";

// Strive Elite sign-up (074). A signed-in viewer never sees this form: a
// member goes to Home (where an unpaid Pro membership shows the checkout),
// a coach to the coach side. The form is one question a screen, full
// screen, with its own back arrow to the Pro page (Nov 23 2026).
export default async function ProJoinPage() {
  const viewer = await getViewer();
  if (viewer && !viewer.demo) redirect(viewer.role === "player" ? "/dashboard" : "/coach");

  const today = nyToday();
  // came through an affiliate's link: the code goes on the account at
  // sign-up, so the price agreed to is the price with it
  const code = affiliateFromCookie();
  const live = code ? await affiliateLive(code).catch(() => null) : null;
  const priceLine = live ? proPriceLineFor(true) : PRO_PRICE_LINE;
  return (
    <div className="member-ui pro-light min-h-screen">
      <AdVisit step="signup" />
      <ProJoinForm
        configured={isSupabaseConfigured()}
        payments={isStripeConfigured()}
        today={today}
        years={birthYears(today)}
        priceLine={priceLine}
      />
    </div>
  );
}
