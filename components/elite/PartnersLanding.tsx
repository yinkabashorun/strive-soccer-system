"use client";

import { useEffect, useState } from "react";
import {
  PARTNER_DM,
  PARTNER_EXAMPLES,
  PARTNER_HERO_PLAYERS,
  PARTNER_SAMPLE_CODE,
  PARTNER_SLIDER,
  PARTNER_WORDS as W,
  partnerApplyMailto,
  money,
  partnerEarnings,
} from "@/lib/elite/partners";
import { AFFILIATE_COMMISSION_CENTS } from "@/lib/elite/affiliate";

// THE PARTNERS PAGE (/partners): one screen of promise, the earnings
// calculator, three steps, what the player gets, the rules, and two ways to
// ask for a code. Every number is from lib/elite/partners.ts.
export function PartnersLanding() {
  const [players, setPlayers] = useState<number>(PARTNER_SLIDER.start);
  const earn = partnerEarnings(players);

  return (
    <div className="mx-auto w-full max-w-md pb-[calc(40px+env(safe-area-inset-bottom))]">
      <PartnersCover />

      <section id="math" className="scroll-mt-6 px-[22px] pt-8">
        <div className="rounded-[22px] border border-accent/30 bg-white/[0.04] p-5">
          <label htmlFor="players" className="block text-[13px] font-semibold uppercase tracking-[0.14em] text-white/60">
            {W.calcLabel}
          </label>
          <p className="mt-1 font-display text-[44px] font-black leading-none text-bone">{players}</p>
          <input
            id="players"
            type="range"
            min={PARTNER_SLIDER.min}
            max={PARTNER_SLIDER.max}
            value={players}
            onChange={(e) => setPlayers(Number(e.target.value))}
            className="mt-4 h-11 w-full accent-[#c8a858]"
          />
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-white/55">A month</p>
              <p className="font-display text-[34px] font-black text-accent">{earn.month}</p>
            </div>
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-white/55">A year</p>
              <p className="font-display text-[34px] font-black text-accent">{earn.year}</p>
            </div>
          </div>
          <p className="mt-2 text-[13px] leading-[1.4] text-white/55">{W.calcNote}</p>
        </div>

        <table className="mt-5 w-full text-left text-[15px]">
          <thead>
            <tr className="text-[12px] uppercase tracking-[0.14em] text-white/55">
              <th className="py-2 font-semibold">Players</th>
              <th className="py-2 font-semibold">A month</th>
              <th className="py-2 font-semibold">A year</th>
            </tr>
          </thead>
          <tbody>
            {PARTNER_EXAMPLES.map((n) => {
              const e = partnerEarnings(n);
              return (
                <tr key={n} className="border-t border-white/10">
                  <td className="py-2.5 font-semibold text-bone">{n}</td>
                  <td className="py-2.5 text-accent">{e.month}</td>
                  <td className="py-2.5 text-white/80">{e.year}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="px-[22px] pt-10">
        <h2 className="font-display text-[28px] font-black uppercase">How it works</h2>
        <ol className="mt-4 space-y-4">
          {W.steps.map((s, i) => (
            <li key={s.title} className="flex gap-4">
              <span className="font-display text-[28px] font-black leading-none text-accent">{i + 1}</span>
              <span>
                <span className="block text-[17px] font-semibold text-bone">{s.title}</span>
                <span className="mt-1 block text-[15px] leading-[1.45] text-white/70">{s.body}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="px-[22px] pt-10">
        <h2 className="font-display text-[28px] font-black uppercase">What your players get</h2>
        <ul className="mt-4 space-y-3">
          {W.playerGets.map((l) => (
            <li key={l} className="flex gap-3 text-[15px] leading-[1.45] text-white/80">
              <span className="mt-[7px] h-2 w-2 shrink-0 rounded-full bg-accent" aria-hidden />
              {l}
            </li>
          ))}
        </ul>
      </section>

      <section className="px-[22px] pt-10">
        <h2 className="font-display text-[28px] font-black uppercase">Who it&apos;s for</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {W.whoFor.map((w) => (
            <span key={w} className="rounded-full border border-white/15 px-4 py-2 text-[14px] font-semibold text-bone">
              {w}
            </span>
          ))}
        </div>
        <ul className="mt-6 space-y-2">
          {W.rules.map((r) => (
            <li key={r} className="text-[14px] leading-[1.45] text-white/55">
              {r}
            </li>
          ))}
        </ul>
      </section>

      <section id="apply" className="scroll-mt-6 px-[22px] pt-12">
        <h2 className="font-display text-[34px] font-black uppercase">{W.applyTitle}</h2>
        <p className="mt-2 text-[16px] leading-[1.45] text-white/75">{W.applyBody}</p>
        <a
          href={PARTNER_DM}
          className="mt-5 flex h-[58px] w-full items-center justify-center rounded-[18px] bg-bone font-display text-[23px] font-black uppercase tracking-[0.5px] text-black"
        >
          {W.dm}
        </a>
        <a
          href={partnerApplyMailto()}
          className="mt-3 flex h-[52px] w-full items-center justify-center rounded-[18px] border border-white/20 text-[16px] font-semibold text-bone"
        >
          {W.email}
        </a>
      </section>
    </div>
  );
}

// THE COVER: the partner's own profile with their code in the bio, the
// promise in two lines, and a card where the players join one at a time and the month adds up to the
// real number. Every figure comes from the commission constant.
function PartnersCover() {
  const total = PARTNER_HERO_PLAYERS;
  const [filled, setFilled] = useState(0);

  useEffect(() => {
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (still) {
      setFilled(total);
      return;
    }
    let n = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      n += 1;
      setFilled(n);
      if (n < total) timer = setTimeout(tick, n < 4 ? 170 : 85);
    };
    timer = setTimeout(tick, 650);
    return () => clearTimeout(timer);
  }, [total]);

  const month = money(filled * AFFILIATE_COMMISSION_CENTS);
  const year = money(filled * AFFILIATE_COMMISSION_CENTS * 12);

  return (
    <section className="relative overflow-hidden">
      <div className="absolute inset-0" aria-hidden>
        <div className="absolute inset-0 bg-[radial-gradient(90%_55%_at_50%_22%,rgba(200,168,88,.28),transparent_70%)]" />
        <div className="absolute inset-0 opacity-[.07] [background-image:linear-gradient(rgba(255,255,255,1)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,1)_1px,transparent_1px)] [background-size:28px_28px] [mask-image:linear-gradient(180deg,#000,transparent_70%)]" />
      </div>

      <div className="relative z-[2] flex items-center justify-between px-[22px] pt-[calc(18px+env(safe-area-inset-top))]">
        <p className="font-display text-[15px] font-black tracking-[3px] text-bone">
          STRIVE <span className="text-accent">SOCCER</span>
        </p>
        <span className="rounded-full border border-accent/60 bg-black/40 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
          Partners
        </span>
      </div>

      <div className="relative z-[2] px-[22px] pt-7">
        <BioCard />
      </div>

      <div className="relative z-[2] px-[22px] pt-7">
        <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-accent">{W.heroFor}</p>
        <h1 className="mt-2 font-display font-black uppercase leading-[0.95] tracking-[-0.5px]">
          <span className="block text-[44px] text-bone">{W.heroLine1}</span>
          <span className="block bg-[linear-gradient(180deg,#f0dca0_0%,#c8a858_55%,#8c6d2c_100%)] bg-clip-text text-[44px] text-transparent">
            {W.heroLine2}
          </span>
        </h1>
        <p className="mt-3 text-[16px] leading-[1.45] text-white/80">{W.heroSub}</p>

        <div className="mt-5 rounded-[22px] border border-accent/35 bg-[linear-gradient(160deg,rgba(255,255,255,.07),rgba(255,255,255,.02))] p-4 shadow-[0_20px_60px_rgba(0,0,0,.6)] backdrop-blur">
          <div className="flex items-baseline justify-between">
            <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-white/60">{W.heroCard}</p>
            <p className="font-display text-[20px] font-black text-bone">
              {filled}
              <span className="text-white/40">/{total}</span>
            </p>
          </div>
          <div className="mt-3 grid grid-cols-10 gap-[7px]" aria-hidden>
            {Array.from({ length: total }, (_, i) => {
              const on = i < filled;
              return (
                <span
                  key={i}
                  className={`aspect-square rounded-full transition-all duration-300 ${
                    on
                      ? "scale-100 bg-[radial-gradient(circle_at_35%_30%,#f0dca0,#c8a858_55%,#8c6d2c)] shadow-[0_0_10px_rgba(200,168,88,.55)]"
                      : "scale-90 border border-white/15 bg-white/[0.03]"
                  }`}
                />
              );
            })}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">A month</p>
              <p className="font-display text-[32px] font-black leading-none text-accent tabular-nums">{month}</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">A year</p>
              <p className="font-display text-[32px] font-black leading-none text-bone tabular-nums">{year}</p>
            </div>
          </div>
          <p className="sr-only">
            {total} players on your code: {partnerEarnings(total).month} a month, {partnerEarnings(total).year} a year.
          </p>
        </div>

        <a
          href="#apply"
          className="mt-5 flex h-[58px] w-full items-center justify-center rounded-[18px] bg-bone font-display text-[23px] font-black uppercase tracking-[0.5px] text-black"
        >
          {W.applyTitle}
        </a>
        <a href="#math" className="mt-3 block text-center text-[15px] font-semibold text-white/70 underline-offset-4">
          {W.seeMath}
        </a>
      </div>
    </section>
  );
}

// The partner's profile as it will look: their code and their link in the
// bio. A sample, no real person; the partner's own name and code go here.
function BioCard() {
  const code = PARTNER_SAMPLE_CODE;
  return (
    <div className="relative mx-auto max-w-[340px]">
      <span className="absolute -top-3 right-4 z-[1] rounded-full bg-accent px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-black">
        {W.bioTag}
      </span>
      <div className="rounded-[26px] border border-white/12 bg-[#0b0b0b] p-5 shadow-[0_30px_80px_rgba(0,0,0,.7),0_0_0_1px_rgba(200,168,88,.15)]">
        <div className="flex items-center gap-4">
          <div className="grid h-[68px] w-[68px] shrink-0 place-items-center rounded-full bg-[conic-gradient(from_200deg,#f0dca0,#c8a858,#8c6d2c,#f0dca0)] p-[3px]">
            <div className="grid h-full w-full place-items-center rounded-full bg-[#161616]">
              <svg viewBox="0 0 24 24" className="h-8 w-8 text-white/35" fill="currentColor" aria-hidden>
                <circle cx="12" cy="8.5" r="4" />
                <path d="M4 20.5c.8-4 4-6 8-6s7.2 2 8 6" />
              </svg>
            </div>
          </div>
          <div className="min-w-0">
            <p className="truncate text-[17px] font-semibold text-bone">{W.bioName}</p>
            <p className="truncate text-[14px] text-white/50">{W.bioHandle}</p>
          </div>
        </div>
        <div className="mt-4 space-y-1 text-[15px] leading-[1.4]">
          <p className="text-white/70">{W.bioRole}</p>
          <p className="text-bone">{W.bioLine}</p>
          <p className="mt-2 inline-flex items-center gap-2 rounded-[10px] border border-accent/50 bg-accent/10 px-3 py-1.5 font-display text-[20px] font-black tracking-[1px] text-accent">
            {code}
          </p>
          <p className="pt-1 font-semibold text-[#7fb2ff]">thestriveapp.com/a/{code}</p>
        </div>
      </div>
    </div>
  );
}
