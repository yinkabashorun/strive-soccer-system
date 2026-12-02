"use client";

import { useState } from "react";
import { JOIN_PHOTO } from "./JoinLanding";
import {
  PARTNER_DM,
  PARTNER_EXAMPLES,
  PARTNER_SLIDER,
  PARTNER_WORDS as W,
  partnerApplyMailto,
  partnerEarnings,
} from "@/lib/elite/partners";

// THE PARTNERS PAGE (/partners): one screen of promise, the earnings
// calculator, three steps, what the player gets, the rules, and two ways to
// ask for a code. Every number is from lib/elite/partners.ts.
export function PartnersLanding() {
  const [players, setPlayers] = useState<number>(PARTNER_SLIDER.start);
  const earn = partnerEarnings(players);

  return (
    <div className="mx-auto w-full max-w-md pb-[calc(40px+env(safe-area-inset-bottom))]">
      <section className="relative min-h-[78svh] overflow-hidden">
        <div className="absolute inset-0" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={JOIN_PHOTO} alt="" className="h-full w-full object-cover object-[50%_20%]" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.55)_0,rgba(0,0,0,0)_22%,rgba(0,0,0,.15)_35%,rgba(0,0,0,.92)_62%,#000)]" />
        </div>
        <div className="absolute inset-x-[22px] bottom-6 z-[2]">
          <p className="font-display text-[15px] font-black tracking-[3px] text-bone">
            STRIVE <span className="text-accent">SOCCER</span>
          </p>
          <p className="mt-4 text-[13px] font-semibold uppercase tracking-[0.14em] text-accent">{W.eyebrow}</p>
          <h1 className="mt-2 font-display text-[40px] font-black uppercase leading-[0.95] tracking-[-0.5px]">{W.title}</h1>
          <p className="mt-3.5 text-[16px] leading-[1.45] text-white/80">{W.body}</p>
          <a
            href="#apply"
            className="mt-5 flex h-[58px] w-full items-center justify-center rounded-[18px] bg-bone font-display text-[23px] font-black uppercase tracking-[0.5px] text-black"
          >
            {W.applyTitle}
          </a>
        </div>
      </section>

      <section className="px-[22px] pt-8">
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
