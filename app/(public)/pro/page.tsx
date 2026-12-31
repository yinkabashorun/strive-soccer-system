import type { Metadata } from "next";
import { linkMetadata, linkPreview, linkPreviewImage } from "@/lib/elite/link-preview";
import { headers } from "next/headers";
import Link from "next/link";
import { isStripeConfigured } from "@/lib/stripe";
import { PAYMENTS_OFF_MESSAGE, PRO_JOIN, PRO_PRICE_LINE, priceLabel } from "@/lib/elite/pro";
import { proPriceLineFor } from "@/lib/elite/affiliate";
import { affiliateFromCookie, affiliateLive } from "@/lib/elite/affiliate-server";
import { startPage } from "@/lib/elite/start-page";
import { startPageCounts } from "@/lib/elite/start-page-server";
import { AdVisit } from "@/components/elite/AdVisit";
import { MetaPixel } from "@/components/elite/MetaPixel";
import { ProStartLink } from "@/components/elite/ProStartLink";
import { META_PIXEL_ID } from "@/lib/elite/ad-visit";
import { pixelAllowed } from "@/lib/elite/app-links";
import { VslFilePlayer } from "@/components/elite/VslFilePlayer";

export const metadata: Metadata = linkMetadata(linkPreview("pro"), linkPreviewImage("pro"));

export const dynamic = "force-dynamic";

// THE STRIVE ELITE SALES PAGE (Dec 29 2026; restyled Dec 30 2026 on Coach
// Yinka's "this doesn't look corporate ... make the landing page with this
// level of professionalism"): white, one plain typeface, near-black text,
// one black button, even spacing, the price at a normal size. The words
// are lib/elite/start-page.ts; the counts and course names are live.
const ink = "text-[#111]";
const soft = "text-[#4a4a4a]";
const quiet = "text-[#6b6b6b]";

function Check() {
  return (
    <span className="mt-[2px] flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full bg-[#111]">
      <svg viewBox="0 0 10 10" className="h-[10px] w-[10px]" aria-hidden>
        <path d="M2 5.2l2 2 4-4.4" stroke="#fff" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export default async function ProPage() {
  const userAgent = headers().get("user-agent");
  const payments = isStripeConfigured();
  const code = affiliateFromCookie();
  const live = code ? await affiliateLive(code).catch(() => null) : null;
  const priceLine = live ? proPriceLineFor(true) : PRO_PRICE_LINE;
  const price = priceLine.replace(/ a month$/, "") || priceLabel();
  const counts = await startPageCounts();
  const c = startPage({ price, priceLine, drills: counts.drills, courses: counts.courses.length, lessons: counts.lessons, courseNames: counts.courses });

  const Cta = ({ id }: { id: string }) =>
    payments ? (
      <div className="w-full">
        <ProStartLink id={id} href={PRO_JOIN} className="no-press flex h-[52px] w-full items-center justify-center rounded-xl bg-[#111] text-[16px] font-semibold text-white">
          {c.button}
        </ProStartLink>
        <p className={`mt-3 text-center text-[13px] ${quiet}`}>{c.underButton}</p>
      </div>
    ) : (
      <p role="status" className={`w-full rounded-xl border border-[#e6e6e6] p-4 text-[15px] ${soft}`}>
        {PAYMENTS_OFF_MESSAGE}
      </p>
    );

  const Row = ({ item, note, list }: { item: string; note: string; list?: string[] }) => (
    <li className="flex items-start gap-3 border-b border-[#eee] py-3 text-[14.5px] font-medium leading-snug">
      <Check />
      <div className="flex-1">
        {item}
        {list && list.length > 0 ? (
          <ul className="mt-2 space-y-1.5">
            {list.map((name) => (
              <li key={name} className={`flex items-center gap-2 text-[14px] font-medium ${soft}`}>
                <span className="h-1 w-1 flex-none rounded-full bg-[#8a6d2b]" aria-hidden />
                {name}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <span className={`whitespace-nowrap pt-[2px] text-[12px] ${quiet}`}>{note}</span>
    </li>
  );

  return (
    <div className={`min-h-screen bg-white ${ink} antialiased`} style={{ fontFamily: "var(--font-inter), system-ui, -apple-system, sans-serif" }}>
      <AdVisit step="visit" />
      {pixelAllowed(userAgent) && <MetaPixel id={META_PIXEL_ID} strict />}
      <header className="mx-auto flex w-full max-w-xl items-center justify-between px-6 pt-[calc(1.25rem+env(safe-area-inset-top))]">
        <div className="flex items-center gap-2 text-[15px] font-semibold">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/strive-logo-512.png" alt="" className="h-7 w-7 rounded-md" />
          Strive Soccer
        </div>
        <Link href="/login" className={`tap text-[14px] font-medium ${soft}`}>
          Sign in
        </Link>
      </header>

      <main className="mx-auto w-full max-w-xl px-5">
        {/* the offer, said once, then the button */}
        <section className="pt-10">
          <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#8a6d2b]">{c.hero.eyebrow}</p>
          <h1 className="mt-3 text-[36px] font-semibold leading-[1.12] tracking-[-0.02em]">{c.hero.title}</h1>
          <p className={`mt-4 text-[17px] leading-relaxed ${soft}`}>{c.hero.line}</p>
          {/* the VSL ends on "start your three free days, right below this video" */}
          <div className="mt-7">
            <VslFilePlayer src="/pro/vsl.mp4" poster="/pro/vsl-poster.jpg" vertical />
          </div>
          <div className="mt-6">
            <Cta id="cta-top" />
          </div>
        </section>

        {/* what they get */}
        <section className="mt-16 rounded-2xl border border-[#e6e6e6] px-5 py-6">
          <h2 className="text-[22px] font-semibold tracking-[-0.01em]">Everything in Strive Elite</h2>
          <p className={`mt-1 text-[12px] font-semibold uppercase tracking-[0.08em] ${quiet} pt-5`}>What you get today</p>
          <ul>
            {c.offer.today.map((r) => (
              <Row key={r.item} {...r} />
            ))}
          </ul>
          <p className={`text-[12px] font-semibold uppercase tracking-[0.08em] ${quiet} pt-6`}>Every week</p>
          <ul>
            {c.offer.month.map((r) => (
              <Row key={r.item} {...r} />
            ))}
          </ul>
          {/* the price drop: total value, the regular price, the sale */}
          <div className="mt-6 space-y-2 border-t border-[#111] pt-5">
            <div className="flex items-baseline justify-between text-[15px] font-semibold">
              <span>{c.offer.total.replace(/ \$.*/, "")}</span>
              <span className={`line-through ${quiet}`}>{c.offer.total.replace(/^.* (?=\$)/, "")}</span>
            </div>
            <div className={`flex items-baseline justify-between text-[15px] ${quiet}`}>
              <span>{c.offer.regular.replace(/ \$.*/, "")}</span>
              <span className="line-through">{c.offer.regular.replace(/^\S+ /, "")}</span>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between rounded-xl bg-[#f6f1e4] px-4 py-4">
            <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#8a6d2b]">{c.offer.sale}</span>
            <span className="whitespace-nowrap text-[28px] font-semibold tracking-[-0.01em]">
              {c.price.price}
              <span className={`text-[14px] font-medium ${quiet}`}> / month</span>
            </span>
          </div>
          <div className="mt-5">
            <Cta id="cta-price" />
          </div>
        </section>

        {/* Coach Gary's credentials (Dec 30 2026, Coach Yinka: "add coach
            Gary's credentials back"); his face only, so the strip stays the
            page's only photos */}
        <section className="mt-4">
          <div className="rounded-2xl border border-[#e6e6e6] p-6">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/pro/gary-face.jpg" alt="Coach Gary" className="h-12 w-12 rounded-full object-cover" />
              <div>
                <p className="text-[15px] font-semibold">{c.gary.name}</p>
                <p className={`text-[13px] ${quiet}`}>{c.gary.role}</p>
              </div>
            </div>
            <ul className="mt-4">
              {c.gary.credentials.map((line) => (
                <li key={line} className="flex items-start gap-3 border-b border-[#eee] py-3 text-[14.5px] font-medium leading-snug last:border-b-0">
                  <Check />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* how it works */}
        <section className="mt-16">
          <h2 className="text-[22px] font-semibold tracking-[-0.01em]">How it works</h2>
          <ol className="mt-6 space-y-6">
            {c.steps.map((s, i) => (
              <li key={s.title} className="flex gap-4">
                <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full border border-[#e1e1e1] text-[14px] font-semibold">{i + 1}</span>
                <div>
                  <h3 className="text-[16px] font-semibold">{s.title}</h3>
                  <p className={`mt-1 text-[15px] leading-relaxed ${soft}`}>{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="-mx-3 mt-10 grid grid-cols-3 gap-1.5">
            {["/pro/cones.jpg", "/pro/volley.jpg", "/pro/hurdles.jpg"].map((src) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={src} src={src} alt="" className="aspect-[2/3] w-full rounded-xl object-cover" />
            ))}
          </div>
        </section>

        {/* questions */}
        <section className="mt-16">
          <h2 className="text-[22px] font-semibold tracking-[-0.01em]">Questions</h2>
          <div className="mt-4 divide-y divide-[#eee] border-y border-[#eee]">
            {c.faq.map((f) => (
              <div key={f.q} className="py-5">
                <h3 className="text-[16px] font-semibold">{f.q}</h3>
                <p className={`mt-1 text-[15px] leading-relaxed ${soft}`}>{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* the last ask */}
        <section className="mt-16 pb-6 text-center">
          <h2 className="text-[28px] font-semibold tracking-[-0.02em]">{c.final}</h2>
          <div className="mt-6">
            <Cta id="cta-bottom" />
          </div>
        </section>
      </main>

      <footer className={`mx-auto max-w-xl border-t border-[#eee] px-6 py-8 text-center text-[13px] ${quiet}`}>
        <Link href="/terms" className="tap hover:text-[#111]">
          Terms
        </Link>
        {" · "}
        <Link href="/privacy" className="tap hover:text-[#111]">
          Privacy
        </Link>
        {" · "}
        <Link href="/support" className="tap hover:text-[#111]">
          Support
        </Link>
      </footer>
    </div>
  );
}
