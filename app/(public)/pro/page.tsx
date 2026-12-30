import type { Metadata } from "next";
import { linkMetadata, linkPreview, linkPreviewImage } from "@/lib/elite/link-preview";
import Link from "next/link";
import { Wordmark } from "@/components/elite/Wordmark";
import { isStripeConfigured } from "@/lib/stripe";
import { PAYMENTS_OFF_MESSAGE, PRO_JOIN, PRO_PRICE_LINE, priceLabel } from "@/lib/elite/pro";
import { proPriceLineFor } from "@/lib/elite/affiliate";
import { affiliateFromCookie, affiliateLive } from "@/lib/elite/affiliate-server";
import { startPage } from "@/lib/elite/start-page";
import { startPageCounts } from "@/lib/elite/start-page-server";

export const metadata: Metadata = linkMetadata(linkPreview("pro"), linkPreviewImage("pro"));

export const dynamic = "force-dynamic";

// THE STRIVE PRO SALES PAGE (Dec 29 2026): the page the coaches send
// parents and players to after a call or a DM. Photos first, one offer,
// one button made three times. The words are lib/elite/start-page.ts; the
// counts are live. The button goes to the sign-up, which opens the card
// checkout with the 3 free days; the page Stripe returns to says to
// download the app, where the quiz is asked and the first week built.
export default async function ProPage() {
  const payments = isStripeConfigured();
  const code = affiliateFromCookie();
  const live = code ? await affiliateLive(code).catch(() => null) : null;
  const priceLine = live ? proPriceLineFor(true) : PRO_PRICE_LINE;
  const price = priceLine.replace(/ a month$/, "") || priceLabel();
  const counts = await startPageCounts();
  const c = startPage({ price, priceLine, drills: counts.drills, courses: counts.courses.length, lessons: counts.lessons });

  const Cta = ({ id }: { id: string }) =>
    payments ? (
      <div className="w-full text-center">
        <Link
          id={id}
          href={PRO_JOIN}
          className="tap flex h-14 w-full items-center justify-center rounded-full bg-white text-[17px] font-bold text-black"
        >
          {c.button}
        </Link>
        <p className="mx-auto mt-3 max-w-[18rem] text-[14px] leading-snug text-white/75">
          {c.underButton.replace(/ Cancel anytime\.$/, "")}
          <br />
          Cancel anytime.
        </p>
      </div>
    ) : (
      <p role="status" className="w-full rounded-2xl border border-white/10 bg-black/50 p-4 text-[15px] text-white/80">
        {PAYMENTS_OFF_MESSAGE}
      </p>
    );

  return (
    <div className="bg-black">
      {/* the photo, whole player in view, then the offer under it */}
      <section className="relative">
        <div className="relative h-[58svh] min-h-[380px] overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/pro/volley.jpg" alt="" className="absolute inset-0 h-full w-full origin-[55%_42%] scale-[1.45] object-cover object-[50%_45%]" />
          <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/60 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black to-transparent" />
          <header className="relative mx-auto flex w-full max-w-xl items-center justify-between px-5 pt-[calc(1.25rem+env(safe-area-inset-top))]">
            <Wordmark href={null} second="Soccer" />
            <Link href="/login" className="tap text-sm font-semibold text-white/85">
              Sign in
            </Link>
          </header>
        </div>
        <div className="mx-auto w-full max-w-xl px-5 pb-6 pt-2">
          <div className="text-[12px] font-semibold uppercase tracking-[0.24em] text-accent">{c.hero.eyebrow}</div>
          <h1 className="mt-2 font-display text-[44px] font-black uppercase leading-[0.92] tracking-tight">{c.hero.title}</h1>
          <p className="mt-3 text-[16px] leading-relaxed text-white/75">{c.hero.line}</p>
          <div className="mt-6">
            <Cta id="cta-top" />
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-xl px-5">
        {/* what they get, one photo each */}
        <section className="mt-6 grid grid-cols-2 gap-3">
          {c.tiles.map((t) => (
            <div key={t.title}>
              <div className="aspect-[3/4] overflow-hidden rounded-2xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={t.photo} alt="" className="h-full w-full object-cover" />
              </div>
              <h2 className="mt-3 font-display text-[20px] font-black uppercase leading-tight">{t.title}</h2>
              <p className="mt-1 text-[14px] leading-snug text-white/65">{t.body}</p>
            </div>
          ))}
        </section>

        {/* why it works, in his words */}
        <section className="mt-16">
          <p className="font-display text-[26px] font-black uppercase leading-[1.05]">&ldquo;{c.coach.quote}&rdquo;</p>
          <p className="mt-4 text-[15px] font-semibold text-accent">{c.coach.name}</p>
          <p className="mt-1 text-[14px] text-white/55">{c.coach.gary}</p>
        </section>

        {/* the price */}
        <section className="mt-16 text-center">
          <p className="text-[16px] text-white/60">{c.price.anchor}</p>
          <div className="mt-3 font-display text-[88px] font-black leading-none">{c.price.price}</div>
          <p className="mt-1 text-[15px] font-semibold uppercase tracking-[0.14em] text-white/70">{c.price.per}</p>
          <p className="mx-auto mt-4 max-w-xs text-[15px] leading-relaxed text-white/70">{c.price.free}</p>
          <div className="mt-7">
            <Cta id="cta-price" />
          </div>
        </section>

        <section className="mt-16 divide-y divide-white/[0.08] border-y border-white/[0.08]">
          {c.faq.map((f) => (
            <div key={f.q} className="py-4">
              <h3 className="text-[16px] font-semibold text-bone">{f.q}</h3>
              <p className="mt-1 text-[15px] leading-relaxed text-white/65">{f.a}</p>
            </div>
          ))}
        </section>
      </div>

      {/* the last ask */}
      <section className="relative mt-16 overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/pro/sprint.jpg" alt="" className="h-[70svh] w-full object-cover object-[50%_45%]" />
        <div className="absolute inset-0 bg-gradient-to-b from-black via-black/10 to-black" />
        <div className="absolute inset-x-0 bottom-0 mx-auto w-full max-w-xl px-5 pb-8">
          <h2 className="font-display text-[40px] font-black uppercase leading-none">{c.final}</h2>
          <div className="mt-6">
            <Cta id="cta-bottom" />
          </div>
        </div>
      </section>

      <p className="py-8 text-center text-[13px] text-white/55">
        <Link href="/terms" className="tap hover:text-white">
          Terms
        </Link>
        {" · "}
        <Link href="/privacy" className="tap hover:text-white">
          Privacy
        </Link>
        {" · "}
        <Link href="/support" className="tap hover:text-white">
          Support
        </Link>
      </p>
    </div>
  );
}
