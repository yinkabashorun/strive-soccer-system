import type { Metadata } from "next";
import { linkMetadata, linkPreview, linkPreviewImage } from "@/lib/elite/link-preview";
import { headers } from "next/headers";
import Link from "next/link";
import { isStripeConfigured } from "@/lib/stripe";
import { PAYMENTS_OFF_MESSAGE, PRO_JOIN, PRO_PRICE_LINE } from "@/lib/elite/pro";
import { proPriceLineFor } from "@/lib/elite/affiliate";
import { affiliateFromCookie, affiliateLive } from "@/lib/elite/affiliate-server";
import { startButton } from "@/lib/elite/start-page";
import { AdVisit } from "@/components/elite/AdVisit";
import { MetaPixel } from "@/components/elite/MetaPixel";
import { ProStartLink } from "@/components/elite/ProStartLink";
import { META_PIXEL_ID } from "@/lib/elite/ad-visit";
import { pixelAllowed } from "@/lib/elite/app-links";
import { VslFilePlayer } from "@/components/elite/VslFilePlayer";

export const metadata: Metadata = linkMetadata(linkPreview("pro"), linkPreviewImage("pro"));

export const dynamic = "force-dynamic";

// THE STRIVE ELITE SALES PAGE: the video and the button, nothing else
// (Jan 1 2027, Coach Yinka: "remove everything else. Just have the vsl and
// CTA" and "make sure it loads as fast as freaking possible"). No count is
// looked up and no photo but the video's own still is fetched, so the page
// opens right away. The price line under the button and the small legal
// links stay: a card is taken after this page. The video is sized so the
// button shows without a scroll, Instagram's short browser included.
//
// VSL_V goes up by one whenever the video files change: they are kept by
// the browser for a year (next.config.js headers).
const VSL_V = 19;

export default async function ProPage() {
  const userAgent = headers().get("user-agent");
  const payments = isStripeConfigured();
  const code = affiliateFromCookie();
  const live = code ? await affiliateLive(code).catch(() => null) : null;
  const c = startButton(live ? proPriceLineFor(true) : PRO_PRICE_LINE);

  return (
    <div className="flex min-h-[100svh] flex-col bg-white text-[#111] antialiased" style={{ fontFamily: "var(--font-inter), system-ui, -apple-system, sans-serif" }}>
      <link rel="preload" as="image" href={`/pro/vsl-poster.jpg?v=${VSL_V}`} fetchPriority="high" />
      <AdVisit step="visit" />
      {pixelAllowed(userAgent) && <MetaPixel id={META_PIXEL_ID} strict />}
      <main className="mx-auto w-full max-w-[420px] flex-1 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <h1 className="sr-only">Strive Elite</h1>
        <div className="mx-auto" style={{ maxWidth: "max(220px, calc((100svh - 128px) * 9 / 16))" }}>
          <VslFilePlayer src={`/pro/vsl.mp4?v=${VSL_V}`} hevc={`/pro/vsl-hevc.mp4?v=${VSL_V}`} poster={`/pro/vsl-poster.jpg?v=${VSL_V}`} vertical />
        </div>
        <div className="mt-4">
          {payments ? (
            <>
              <ProStartLink id="cta-top" href={PRO_JOIN} className="no-press flex h-[54px] w-full items-center justify-center rounded-xl bg-[#111] text-[17px] font-semibold text-white">
                {c.button}
              </ProStartLink>
              <p className="mt-2 text-center text-[13px] text-[#6b6b6b]">{c.underButton}</p>
            </>
          ) : (
            <p role="status" className="w-full rounded-xl border border-[#e6e6e6] p-4 text-[15px] text-[#4a4a4a]">
              {PAYMENTS_OFF_MESSAGE}
            </p>
          )}
        </div>
      </main>
      <footer className="px-6 py-4 text-center text-[12px] text-[#6b6b6b]">
        <Link href="/terms" prefetch={false} className="tap">
          Terms
        </Link>
        {" · "}
        <Link href="/privacy" prefetch={false} className="tap">
          Privacy
        </Link>
      </footer>
    </div>
  );
}
