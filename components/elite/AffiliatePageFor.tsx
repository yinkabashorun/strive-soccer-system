import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AffiliateLanding } from "./AffiliateLanding";
import { AFFILIATE_LANDING_MISSING, affiliateLanding, affiliateStoreRedirect, cleanAffiliateCode } from "@/lib/elite/affiliate";
import { safeDecode } from "@/lib/elite/affiliate-checkout";
import { affiliateLive } from "@/lib/elite/affiliate-server";
import { getAppVersion } from "@/lib/elite/tracker-server";

// An affiliate's link, /a/CODE and /a?fpr=CODE (server): straight to the App
// Store when its link is saved; the page below for Android or with no link.
export async function AffiliatePageFor({ raw }: { raw: unknown }) {
  const code = cleanAffiliateCode(typeof raw === "string" ? safeDecode(raw) : raw);
  const affiliate = code ? await affiliateLive(code).catch(() => null) : null;
  if (!affiliate) {
    return (
      <div className="mx-auto flex min-h-[100svh] w-full max-w-md flex-col justify-end px-6 pb-[calc(40px+env(safe-area-inset-bottom))]">
        <p className="text-[16px] leading-relaxed text-white/80">{AFFILIATE_LANDING_MISSING}</p>
        <Link href="/join" className="tap mt-5 flex h-[54px] items-center justify-center rounded-[18px] bg-bone font-display text-[21px] font-black uppercase text-black">
          Join free
        </Link>
      </div>
    );
  }
  const app = (await getAppVersion().catch(() => null))?.link ?? null;
  // Straight to the App Store (affiliateStoreRedirect); Android keeps the page.
  const store = affiliateStoreRedirect(headers().get("user-agent"), app);
  if (store) redirect(store);
  return <AffiliateLanding words={affiliateLanding(affiliate.name)} code={affiliate.code} appLink={app} />;
}
