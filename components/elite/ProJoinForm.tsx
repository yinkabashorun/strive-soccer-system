"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { joinProblem } from "@/lib/elite/tracker";
import { PAYMENTS_OFF_MESSAGE, PRO_PAGE, PRO_PRICE_LINE, TRIAL_BUTTON, TRIAL_DAYS } from "@/lib/elite/pro";
import {
  STORY_AGE,
  STORY_AGES,
  STORY_FIX,
  STORY_OPEN,
  STORY_SPOTS,
  STORY_WHO,
  storyAgreement,
  storyClip,
  storySpot,
  storyStill,
  storyTerms,
  type StorySpot,
} from "@/lib/elite/pro-story";
import { joinLeftWords, joinProgress } from "@/lib/elite/application-bar";
import { AppLink } from "./AppLink";
import { ApplicationBar } from "./ApplicationBar";
import { openProCheckout } from "./ProCheckoutButton";
import { Foot, Input, Question, Screen } from "./JoinForm";

// Strive Elite sign-up as a short story (Jan 2 2027, lib/elite/pro-story.ts
// has every word and why): three taps, the fix playing on screen, then one
// name and one email, and the card. A tap moves on by itself. The phone's
// back button goes one screen back (the step sits in the address as #2, #3
// ...), so a back swipe never throws the sign-up away. The server checks
// every field again and creates nothing while payments are off.
type Step = "moment" | "next" | "age" | "fix" | "who";
const STEPS: Step[] = ["moment", "next", "age", "fix", "who"];
const noSubmit = (e: React.FormEvent) => e.preventDefault();

export function ProJoinForm({
  configured,
  payments,
  priceLine = PRO_PRICE_LINE,
}: {
  configured: boolean;
  payments: boolean;
  // the price with the code when the visit came through an affiliate's link
  priceLine?: string;
}) {
  const router = useRouter();
  const [at, setAt] = useState(0);
  const [spotId, setSpotId] = useState<StorySpot | null>(null);
  const [age, setAge] = useState<number | null>(null);
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exists, setExists] = useState(false);

  const spot = storySpot(spotId);
  const open = configured && payments;
  // an answer that is missing (a reload on #4) starts the story again
  const step: Step = !spot ? "moment" : at > 2 && age === null ? "age" : STEPS[at];
  const here = STEPS.indexOf(step);

  useEffect(() => {
    const read = () => {
      const n = Number(window.location.hash.slice(1));
      setError(null);
      setAt(n >= 2 && n <= STEPS.length ? n - 1 : 0);
    };
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  function go(to: number) {
    setError(null);
    window.history.pushState(null, "", `#${to + 1}`);
    setAt(to);
    window.scrollTo(0, 0);
  }
  const back = () => (here === 0 ? router.push(PRO_PAGE) : window.history.back());

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setExists(false);
    if (!open) return setError(PAYMENTS_OFF_MESSAGE);
    const typed = { firstName, lastName: "", email, phone: "" };
    const optional = { phone: "optional", lastName: "optional" } as const;
    const problem = joinProblem(typed, "name", optional) ?? joinProblem(typed, "contact", optional);
    if (problem) return setError(problem.message);
    if (!agreed) return setError("Tick the box to go on.");
    setBusy(true);
    const res = await fetch("/api/elite/pro/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ age, spot: spotId, firstName, email, agreed: { guardian: agreed, terms: agreed } }),
    }).catch(() => null);
    const data = ((await res?.json().catch(() => ({}))) ?? {}) as { error?: string; reason?: string; signedIn?: boolean };
    if (!res || !res.ok) {
      setError(data.error || "Something went wrong. Please try again.");
      setExists(data.reason === "exists" || data.reason === "free_account");
      setBusy(false);
      return;
    }
    if (!data.signedIn) {
      setError("We couldn't open the checkout. Please try again in a minute.");
      setBusy(false);
      return;
    }
    // Signed in: straight to the card checkout. If it cannot open, Home
    // shows the same Start button with the reason.
    const checkout = await openProCheckout();
    if (checkout.error) router.push("/dashboard");
  }

  const bar = <ApplicationBar value={joinProgress(here, STEPS.length)} left={joinLeftWords(here, STEPS.length)} />;
  const screen = { tight: true, step, steps: STEPS, bar, onBack: back };

  if (step === "moment" || !spot) {
    return (
      <Screen {...screen} onSubmit={noSubmit}>
        <Question title={STORY_OPEN.title} line={STORY_OPEN.line} />
        {!open && (
          <p role="status" className="mx-[22px] mt-5 rounded-2xl bg-white/[0.05] px-4 py-3 text-[15px] text-bone">
            {PAYMENTS_OFF_MESSAGE}
          </p>
        )}
        <div className="mt-6 grid grid-cols-2 gap-3 px-[22px]">
          {STORY_SPOTS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSpotId(s.id);
                go(1);
              }}
              className="relative h-[min(210px,26svh)] overflow-hidden rounded-2xl bg-[#141414] text-left"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={storyStill(s.id)} alt="" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: s.id === "speed" ? "50% 62%" : "50% 88%" }} />
              {/* the words sit on top, so the ball at the bottom is never covered */}
              <span className="absolute inset-0 bg-gradient-to-b from-black/90 via-black/30 via-45% to-transparent" />
              <span className="absolute inset-x-3 top-3 text-[17px] font-semibold leading-tight text-white">{s.tile}</span>
            </button>
          ))}
        </div>
      </Screen>
    );
  }

  if (step === "next") {
    return (
      <Screen {...screen} onSubmit={noSubmit}>
        <Question title={spot.next.title} line={spot.next.line} />
        <div className="mt-7 space-y-3 px-[22px]">
          {spot.next.taps.map((t) => (
            <button key={t} type="button" onClick={() => go(2)} className="flex min-h-[64px] w-full items-center rounded-2xl bg-[#171717] px-5 text-left text-[18px] font-semibold text-bone active:bg-[#262626]">
              {t}
            </button>
          ))}
        </div>
        {/* the clip two screens on, fetched while they answer */}
        <video src={storyClip(spot.id)} preload="auto" muted playsInline className="hidden" aria-hidden />
      </Screen>
    );
  }

  if (step === "age") {
    return (
      <Screen {...screen} onSubmit={noSubmit}>
        <Question title={STORY_AGE.title} line={STORY_AGE.line} />
        <div className="mt-7 grid grid-cols-4 gap-2.5 px-[22px]">
          {STORY_AGES.map((a) => (
            <button
              key={a.age}
              type="button"
              onClick={() => {
                setAge(a.age);
                go(3);
              }}
              className="h-[62px] rounded-2xl bg-[#171717] text-[20px] font-semibold text-bone active:bg-[#262626]"
            >
              {a.label}
            </button>
          ))}
        </div>
      </Screen>
    );
  }

  if (step === "fix") {
    return (
      <Screen {...screen} onSubmit={(e) => (e.preventDefault(), go(4))}>
        <Question title={spot.fix.title} line={STORY_FIX.line} />
        <div className="mt-5 px-[22px]">
          <video
            src={storyClip(spot.id)}
            poster={storyStill(spot.id)}
            autoPlay
            muted
            loop
            playsInline
            className="h-[calc(100svh-390px)] max-h-[520px] min-h-[220px] w-full rounded-2xl bg-[#141414] object-cover object-[50%_88%]"
          />
          <p className="mt-4 text-[16px] font-semibold leading-snug text-bone">{STORY_FIX.more}</p>
        </div>
        <div className="sticky bottom-0 mt-auto bg-black px-[22px] pb-1 pt-4">
          <button type="submit" className="flex h-[58px] w-full items-center justify-center rounded-[18px] bg-bone font-display text-[23px] font-black uppercase tracking-[0.5px] text-black">
            {STORY_FIX.button}
          </button>
        </div>
      </Screen>
    );
  }

  return (
    <Screen {...screen} onSubmit={onSubmit}>
      <Question title={STORY_WHO.title} line={STORY_WHO.line} />
      <div className="mt-4 space-y-3 px-[22px]">
        <Input label="Player's first name" value={firstName} onChange={setFirstName} autoComplete="off" autoFocus />
        <Input label="Your email" type="email" value={email} onChange={setEmail} placeholder="you@example.com" autoComplete="email" />
        <label className="flex min-h-[44px] items-start gap-3 py-1 text-[14px] leading-snug text-white/80">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-white" />
          <span>
            {storyAgreement(age ?? 0)}{" "}
            <AppLink href="/terms" title="Terms of Service" className="underline underline-offset-2">
              Terms
            </AppLink>{" "}
            and{" "}
            <AppLink href="/privacy" title="Privacy Policy" className="underline underline-offset-2">
              Privacy Policy
            </AppLink>
            .
          </span>
        </label>
        {exists && (
          <p className="text-[14px] text-white/80">
            <Link href="/login" className="tap font-semibold text-bone underline underline-offset-4">
              Sign in
            </Link>{" "}
            or{" "}
            <Link href="/forgot" className="tap font-semibold text-bone underline underline-offset-4">
              set a password
            </Link>{" "}
            to pick up where you left off.
          </p>
        )}
      </div>
      <Foot loading={busy} label={TRIAL_BUTTON} note={storyTerms(priceLine, TRIAL_DAYS)} error={error} />
    </Screen>
  );
}
