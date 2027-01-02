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
import { GuestSwipe } from "@/components/elite/GuestSwipe";
import { Reveal } from "@/components/elite/Reveal";
import { StickyStart } from "@/components/elite/StickyStart";
import { FIRST_GUEST, guestLabel, guestShows } from "@/lib/elite/first-guest";
import { GUEST_VIDEO } from "@/lib/elite/pro-story";

export const metadata: Metadata = linkMetadata(linkPreview("pro"), linkPreviewImage("pro"));

export const dynamic = "force-dynamic";

// THE STRIVE ELITE SALES PAGE, in black (Jan 1 2027, Coach Yinka: "Make the
// landing page more engaging ... maybe black ... at the top have a bar ...
// add our first sunday guest below ... more sticky"). The application bar,
// the video and the button fill the first screen, Instagram's short browser
// included; under them the first Sunday guest with the time left to the
// call. The button stays at the bottom once it has scrolled away.
//
// VSL_V goes up by one whenever the video files change: they are kept by
// the browser for a year (next.config.js headers).
const VSL_V = 24;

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
          <section className="mb-10 mt-12 overflow-hidden rounded-3xl border border-[#c8a858]/40 bg-[#121212]">
            {g.photo && <GuestSwipe photo={g.photo} name={g.name} first={g.name.split(" ")[0]} clip={GUEST_VIDEO.clip} still={GUEST_VIDEO.still} />}
            <div className="p-5">
              <p className="text-[17px] font-semibold text-[#d8bd78]">{guestLabel(now)}</p>
              <p className="mt-0.5 text-[14px] text-white/80">Live {g.when}</p>
              <h2 className="mt-2 text-[46px] uppercase leading-[1.06]" style={{ fontFamily: "var(--font-oswald), sans-serif", fontWeight: 700 }}>
                {g.headline[0]}
                <span className="block text-[#d8bd78]">{g.headline[1]}</span>
              </h2>
              <p className="mt-3 text-[19px] font-semibold leading-snug">{g.claim}</p>
              <p className="mt-2 text-[15px] leading-snug text-white/80">{g.proof}</p>
              <p className="mt-8 text-[26px] uppercase leading-tight" style={{ fontFamily: "var(--font-oswald), sans-serif", fontWeight: 700 }}>
                Your player could ask
              </p>
              {/* Coach Yinka, Jan 2 2027: "Make the questions pop". Sent
                  messages in gold, popping in one after the other. */}
              <ul className="mt-4 space-y-3">
                {g.questions.map((q, i) => (
                  <li key={q}>
                    <Reveal variant="build" delay={i * 220} className="ml-auto w-[92%] rounded-3xl rounded-br-md bg-gradient-to-br from-[#f0dca0] to-[#c8a858] px-5 py-4 text-[21px] font-bold leading-[1.25] text-black">
                      {q}
                    </Reveal>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-[15px] leading-snug text-white/80">{g.line}</p>
              <p className="mb-3 mt-6 text-[15px] font-semibold">{g.close}</p>
              <CallCountdown from={now.toISOString()} startsAt={g.startsAt} />
              <p className="mt-4 text-[15px] leading-snug text-white/80">Sunday calls with pros and D1 standouts come with Strive Elite.</p>
            </div>
          </section>
        )}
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
