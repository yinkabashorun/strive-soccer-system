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
import { PageApplicationBar } from "@/components/elite/ApplicationBar";
import { CallCountdown } from "@/components/elite/CallCountdown";
import { StickyStart } from "@/components/elite/StickyStart";
import { WeakSpotPick } from "@/components/elite/WeakSpotPick";
import { FIRST_GUEST, guestShows } from "@/lib/elite/first-guest";

export const metadata: Metadata = linkMetadata(linkPreview("pro"), linkPreviewImage("pro"));

export const dynamic = "force-dynamic";

// THE STRIVE ELITE SALES PAGE, in black (Jan 1 2027, Coach Yinka: "Make the
// landing page more engaging ... maybe black ... at the top have a bar ...
// add our first sunday guest below ... more sticky"). The application bar,
// the video and the button fill the first screen, Instagram's short browser
// included; under them the first Sunday guest with the time left to the
// call, and one tap about their own player. The button stays at the bottom
// once it has scrolled away. Nothing under the first screen is fetched
// before the video (the drill clips wait for a tap), so the page still
// opens right away.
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

  const now = new Date();
  const g = FIRST_GUEST;

  return (
    <div className="flex min-h-[100svh] flex-col bg-black text-white antialiased" style={{ fontFamily: "var(--font-inter), system-ui, -apple-system, sans-serif" }}>
      <link rel="preload" as="image" href={`/pro/vsl-poster.jpg?v=${VSL_V}`} fetchPriority="high" />
      <AdVisit step="visit" />
      {pixelAllowed(userAgent) && <MetaPixel id={META_PIXEL_ID} strict />}
      <PageApplicationBar />
      <main className="mx-auto w-full max-w-[420px] flex-1 px-4 pt-3">
        <h1 className="sr-only">Strive Elite</h1>
        <div id="vsl" className="mx-auto" style={{ maxWidth: "max(200px, calc((100svh - 176px) * 9 / 16))" }}>
          <VslFilePlayer src={`/pro/vsl.mp4?v=${VSL_V}`} hevc={`/pro/vsl-hevc.mp4?v=${VSL_V}`} poster={`/pro/vsl-poster.jpg?v=${VSL_V}`} vertical />
        </div>
        <div className="mt-4">
          {payments ? (
            <>
              <ProStartLink id="cta-top" href={PRO_JOIN} className="no-press flex h-[54px] w-full items-center justify-center rounded-xl bg-white text-[17px] font-bold text-black">
                {c.button}
              </ProStartLink>
              <p className="mt-2 text-center text-[13px] text-white/70">{c.underButton}</p>
            </>
          ) : (
            <p role="status" className="w-full rounded-xl border border-white/15 p-4 text-[15px] text-white/80">
              {PAYMENTS_OFF_MESSAGE}
            </p>
          )}
        </div>

        {guestShows(now) && (
          <section className="mt-12 overflow-hidden rounded-3xl border border-[#c8a858]/40 bg-[#121212]">
            {g.photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={g.photo} alt={g.name} loading="lazy" className="aspect-[4/5] w-full object-cover object-top" />
            )}
            <div className="p-5">
              <p className="text-[14px] font-semibold text-[#d8bd78]">Our first Sunday guest</p>
              <h2 className="mt-2 text-[56px] uppercase leading-[1.02]" style={{ fontFamily: "var(--font-oswald), sans-serif", fontWeight: 700 }}>
                {g.name}
              </h2>
              <p className="mt-3 text-[20px] font-semibold leading-snug">{g.claim}</p>
              <ul className="mt-4 space-y-2 text-[15px] text-white/80">
                {g.facts.map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-[#c8a858]" />
                    {f}
                  </li>
                ))}
              </ul>
              <p className="mb-3 mt-5 text-[15px] font-semibold">Live {g.when}</p>
              <CallCountdown from={now.toISOString()} startsAt={g.startsAt} />
              <p className="mt-4 text-[15px] leading-snug text-white/80">{g.line}</p>
              <p className="mt-2 text-[15px] leading-snug text-white/80">Sunday calls with pros and D1 standouts come with Strive Elite.</p>
            </div>
          </section>
        )}

        <section className="mt-12 pb-10">
          <WeakSpotPick v={VSL_V} />
        </section>
      </main>
      {payments && <StickyStart href={PRO_JOIN} button={c.button} line={c.underButton} />}
      <footer className="px-6 pb-[calc(7rem+env(safe-area-inset-bottom))] text-center text-[12px] text-white/60">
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
