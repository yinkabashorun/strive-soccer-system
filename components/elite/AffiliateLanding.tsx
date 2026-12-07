"use client";

import { useState } from "react";
import Link from "next/link";
import { JoinGraphic } from "./JoinLanding";
import type { AffiliateLandingWords } from "@/lib/elite/affiliate";

// AN AFFILIATE'S LINK (lib/elite/affiliate.ts): who sent them, the 10% in
// plain words, and the code big with Copy, because an iPhone forgets a
// link through an App Store install. The middleware has already kept the
// code in a cookie, so a sign-up on this website carries it by itself.
export function AffiliateLanding({
  words,
  code,
  appLink,
}: {
  words: AffiliateLandingWords;
  code: string;
  appLink: string | null;
}) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // the code is on the screen to read
    }
  }
  return (
    <div className="mx-auto flex min-h-[100svh] w-full max-w-md flex-col overflow-hidden">
      <JoinGraphic />

      <div className="relative z-[2] px-[22px] pb-[calc(32px+env(safe-area-inset-bottom))]">
        <p className="font-display text-[15px] font-black tracking-[3px] text-bone">
          STRIVE <span className="text-accent">SOCCER</span>
        </p>
        <p className="mt-4 text-[13px] font-semibold uppercase tracking-[0.14em] text-accent">{words.eyebrow}</p>
        <h1 className="mt-2 font-display text-[38px] font-black uppercase leading-[0.95] tracking-[-0.5px]">{words.title}</h1>
        <p className="mt-3.5 text-[16px] leading-[1.4] text-white/80">{words.body}</p>

        <button
          type="button"
          onClick={copy}
          className="mt-5 flex min-h-[64px] w-full items-center justify-between rounded-[18px] border border-accent/40 bg-white/[0.06] px-4 text-left"
          aria-label={`${words.codeLabel}: ${code}. Tap to copy.`}
        >
          <span>
            <span className="block text-[12px] font-semibold uppercase tracking-[0.14em] text-white/55">{words.codeLabel}</span>
            <span className="mt-0.5 block select-all font-display text-[28px] font-black tracking-[3px] text-accent">{code}</span>
          </span>
          <span className="text-[14px] font-semibold text-white/70">{copied ? "Copied" : "Copy"}</span>
        </button>
        <p className="mt-2 text-[14px] leading-[1.4] text-white/60">{words.codeHint}</p>

        {appLink ? (
          <a
            href={appLink}
            className="mt-4 flex h-[58px] w-full items-center justify-center rounded-[18px] bg-bone font-display text-[23px] font-black uppercase tracking-[0.5px] text-black"
          >
            {words.app}
          </a>
        ) : null}
        <p className="mt-2 text-center text-[15px] font-semibold text-white/60">
          <Link href="/join" className="tap inline-flex min-h-[44px] items-center text-bone">
            {words.web}
          </Link>
        </p>
      </div>
    </div>
  );
}
