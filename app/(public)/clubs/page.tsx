import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/elite/Wordmark";
import { SUPPORT_EMAIL } from "@/lib/elite/support";
import { getViewer } from "@/lib/elite/session";
import { isStripeConfigured } from "@/lib/stripe";
import { directedOrgsFor } from "@/lib/elite/club-pass-server";
import { choosePlanAction, managePlanAction } from "@/lib/elite/club-pass-actions";
import {
  CLUB_OFFER_WORDS as W,
  CLUB_PLANS,
  CLUB_PLAN_FACTS,
  COMING_SOON,
  PLAN_ITEMS,
  clubPriceLine,
  dollarsOf,
  CLUB_COMMISSION_CENTS,
  planFits,
  renewsLine,
  teamsLine,
} from "@/lib/elite/club-offer";

export const metadata: Metadata = { title: "Strive for clubs", description: W.pageLine };
export const dynamic = "force-dynamic";

// STRIVE FOR CLUBS (Coach Yinka, Dec 27 2026: "make 2 options, for the club
// to pay and for your pick"; lib/elite/club-offer.ts). Website only: the
// iPhone app opens it in Safari from "Give every player Strive Elite". Both
// options, the four plans, and a card checkout for the club's own director.
// No sales call. Nothing is sold that is not in the app: what is still to
// come says "Coming this spring".
export default async function ClubsPage({ searchParams }: { searchParams: { org?: string; paid?: string; error?: string } }) {
  const viewer = await getViewer();
  const orgs = viewer ? await directedOrgsFor(viewer).catch(() => []) : [];
  const org = orgs.find((o) => o.id === searchParams.org) ?? orgs[0] ?? null;
  const payments = isStripeConfigured();
  const signedIn = Boolean(viewer && viewer.role === "player" && !viewer.demo);
  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-16 pt-[calc(1.5rem+env(safe-area-inset-top))] sm:px-6">
      <header className="flex items-center justify-between">
        <Wordmark href={null} />
        {signedIn ? null : (
          <Link href="/login?next=/clubs" className="tap text-sm font-semibold text-white/70 hover:text-white">
            Sign in
          </Link>
        )}
      </header>

      <section className="mt-10">
        <div className="text-[11px] font-semibold uppercase tracking-[0.24em] text-accent">{W.pageTitle}</div>
        <h1 className="mt-3 font-display text-[40px] font-black uppercase leading-[0.95] tracking-tight sm:text-5xl">{W.pageLine}</h1>
        {org ? <p className="mt-4 text-[16px] text-white/70">{org.name}</p> : null}
      </section>

      {searchParams.paid && org?.plan ? (
        <p role="status" className="mt-6 rounded-2xl border border-accent/30 bg-accent/[0.06] p-4 text-[15px] text-bone">{W.paid}</p>
      ) : null}
      {searchParams.error ? (
        <p role="alert" className="mt-6 rounded-2xl border border-red-500/30 bg-red-500/[0.06] p-4 text-[15px] text-bone">{searchParams.error}</p>
      ) : null}

      {/* OPTION 1: the club pays nothing */}
      <section aria-label={W.optionOne} className="mt-10 rounded-3xl border border-white/[0.08] bg-white/[0.03] p-6">
        <div className="text-[11px] font-semibold uppercase tracking-[0.24em] text-white/55">{W.freeForClub}</div>
        <h2 className="mt-2 font-display text-3xl font-black uppercase leading-none">{W.optionOne}</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-white/70">{W.optionOneLine}</p>
        <ul className="mt-4 space-y-2 text-[15px] text-white/80">
          <li>{`Your players see Strive Elite at ${clubPriceLine()}, instead of the full price.`}</li>
          <li>{`Your club earns ${dollarsOf(CLUB_COMMISSION_CENTS)} every month for each family that pays.`}</li>
          <li>Coaches set the week&apos;s drills and see who did them. Free.</li>
        </ul>
        {!signedIn ? (
          <Link href="/login?next=/clubs" className="mt-5 flex h-12 items-center justify-center rounded-2xl border border-white/15 font-display text-lg font-black uppercase tracking-wide">
            {W.signIn}
          </Link>
        ) : !org ? (
          <Link href="/log/clubs" className="mt-5 flex h-12 items-center justify-center rounded-2xl border border-white/15 font-display text-lg font-black uppercase tracking-wide">
            {W.startClub}
          </Link>
        ) : !org.verified && !org.plan ? (
          <p className="mt-5 text-[14px] text-white/60">{W.notVerified("your club")}</p>
        ) : null}
      </section>

      {/* OPTION 2: the club pays */}
      <section aria-label={W.optionTwo} className="mt-6">
        <h2 className="font-display text-3xl font-black uppercase leading-none">{W.optionTwo}</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-white/70">{W.optionTwoLine}</p>
        {org?.plan ? (
          <div className="mt-5 rounded-3xl border border-accent/30 bg-accent/[0.05] p-6">
            <div className="text-[11px] font-semibold uppercase tracking-[0.24em] text-accent">{W.current}</div>
            <div className="mt-2 font-display text-3xl font-black uppercase">{`${CLUB_PLAN_FACTS[org.plan].name} · ${dollarsOf(CLUB_PLAN_FACTS[org.plan].cents)} a month`}</div>
            {renewsLine(org.renewsAt) ? <p className="mt-2 text-[15px] text-white/65">{renewsLine(org.renewsAt)}</p> : null}
            <form action={managePlanAction} className="mt-5">
              <input type="hidden" name="org" value={org.id} />
              <button className="flex h-12 w-full items-center justify-center rounded-2xl bg-white font-display text-lg font-black uppercase tracking-wide text-black">{W.managePlan}</button>
            </form>
          </div>
        ) : null}
        <div className="mt-5 space-y-3">
          {CLUB_PLANS.map((p) => {
            const f = CLUB_PLAN_FACTS[p];
            const fits = org ? planFits(p, org.teams) : true;
            return (
              <div key={p} className={`rounded-3xl border p-5 ${org?.plan === p ? "border-accent/40" : "border-white/[0.08]"} bg-white/[0.03]`}>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-display text-2xl font-black uppercase">{f.name}</h3>
                  <div className="text-right">
                    <span className="font-display text-2xl font-black">{dollarsOf(f.cents)}</span>
                    <span className="text-[13px] text-white/60"> a month</span>
                  </div>
                </div>
                <div className="mt-1 text-[14px] font-semibold text-white/70">{teamsLine(p)}</div>
                <ul className="mt-3 space-y-1.5 text-[14px] text-white/75">
                  {PLAN_ITEMS[p].map((it) => (
                    <li key={it.line}>
                      {it.line}
                      {it.ready ? null : <span className="ml-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-white/50">{COMING_SOON}</span>}
                    </li>
                  ))}
                </ul>
                {org && !org.plan && payments ? (
                  fits ? (
                    <form action={choosePlanAction} className="mt-4">
                      <input type="hidden" name="org" value={org.id} />
                      <input type="hidden" name="plan" value={p} />
                      <button className="flex h-12 w-full items-center justify-center rounded-2xl bg-white font-display text-lg font-black uppercase tracking-wide text-black">{W.choose(f.name)}</button>
                    </form>
                  ) : (
                    <p className="mt-4 text-[13px] text-white/55">{W.tooSmall(org.teams)}</p>
                  )
                ) : null}
              </div>
            );
          })}
        </div>
        <p className="mt-5 text-[14px] leading-relaxed text-white/60">{W.sundayOut}</p>
        <p className="mt-2 text-[14px] leading-relaxed text-white/60">
          {W.season}{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="tap font-semibold text-accent hover:underline">{SUPPORT_EMAIL}</a>
        </p>
        <p className="mt-2 text-[14px] leading-relaxed text-white/60">{W.founding}</p>
      </section>

      <p className="mt-8 text-center text-[13px] text-white/55">
        <Link href="/terms" className="tap hover:text-white">Terms</Link>
        {" · "}
        <Link href="/privacy" className="tap hover:text-white">Privacy</Link>
        {" · "}
        <Link href="/support" className="tap hover:text-white">Support</Link>
      </p>
    </div>
  );
}
