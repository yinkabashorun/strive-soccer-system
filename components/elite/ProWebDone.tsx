"use client";

import { useState } from "react";
import { APP_STORE_SEARCH } from "@/lib/elite/start-page";
import { FIRST_PASSWORD } from "@/lib/elite/pro-story";
import { FirstPassword } from "./FirstPassword";

// The page a Strive Elite checkout started on the website comes back to
// (Dec 29 2026, Coach Yinka: "pay on the site then download it"). The
// membership is on; the player quiz and the first week happen in the app,
// so the one thing to do here is download it and sign in. In the website's
// white look since Dec 30 2026, to match /pro.
export function WebDone({
  state,
  trialDays,
  appLink,
  needsPassword = false,
}: {
  state: "trial" | "paid" | "confirming" | "on";
  trialDays: number;
  appLink: string | null;
  needsPassword?: boolean;
}) {
  const [asking, setAsking] = useState(needsPassword);
  const head = state === "confirming" ? "Almost there." : "You're in.";
  if (asking) return <FirstPassword onDone={() => setAsking(false)} />;
  const line =
    state === "trial"
      ? `Your ${trialDays} free days of Strive Elite have started.`
      : state === "confirming"
        ? "Your payment is being confirmed. Strive Elite turns on by itself in a minute."
        : "Your Strive Elite is on.";
  return (
    <div className="min-h-[100svh] bg-white text-[#111] antialiased" style={{ fontFamily: "var(--font-inter), system-ui, -apple-system, sans-serif" }}>
      <div className="mx-auto flex min-h-[100svh] w-full max-w-md flex-col px-6 pb-12 pt-[calc(1.25rem+env(safe-area-inset-top))]">
        <div className="flex items-center gap-2 text-[15px] font-semibold">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/strive-logo-512.png" alt="" className="h-7 w-7 rounded-md" />
          Strive Soccer
        </div>

        <div className="mt-12">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#111]" aria-hidden>
            <svg viewBox="0 0 10 10" className="h-5 w-5">
              <path d="M2 5.2l2 2 4-4.4" stroke="#fff" strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <h1 className="mt-6 text-[34px] font-semibold leading-[1.12] tracking-[-0.02em]">{head}</h1>
          <p className="mt-3 text-[17px] leading-relaxed text-[#4a4a4a]">{line}</p>
        </div>

        <section className="mt-10 rounded-2xl border border-[#e6e6e6] p-6">
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#6b6b6b]">Next steps</h2>
          <ol className="mt-2">
            <Step n={1} title="Download Strive Soccer" body="Free on the App Store, iPhone." />
            <Step n={2} title="Sign in" body={`Tap Sign in and use your email and password. ${FIRST_PASSWORD.lost.replace(" in the app", "")}`} />
            <Step n={3} title="Answer the quiz" body="A few taps about the player's game. Their first week is built around the answers." last />
          </ol>
        </section>

        {appLink ? (
          <a href={appLink} className="no-press mt-8 flex h-[52px] w-full items-center justify-center rounded-xl bg-[#111] text-[16px] font-semibold text-white">
            Download on the App Store
          </a>
        ) : null}
        <p className="mt-3 text-center text-[13px] text-[#6b6b6b]">{APP_STORE_SEARCH}</p>
      </div>
    </div>
  );
}

function Step({ n, title, body, last = false }: { n: number; title: string; body: string; last?: boolean }) {
  return (
    <li className={"flex gap-4 py-4 " + (last ? "" : "border-b border-[#eee]")}>
      <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full border border-[#e1e1e1] text-[14px] font-semibold">{n}</span>
      <div>
        <div className="text-[16px] font-semibold">{title}</div>
        <p className="mt-0.5 text-[15px] leading-relaxed text-[#4a4a4a]">{body}</p>
      </div>
    </li>
  );
}
