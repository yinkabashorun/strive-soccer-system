"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { joinProblem } from "@/lib/elite/tracker";
import { PAYMENTS_OFF_MESSAGE, PRO_PAGE, PRO_PRICE_LINE, TRIAL_BUTTON, TRIAL_DAYS } from "@/lib/elite/pro";
import {
  STORY_AGE,
  STORY_AGES,
  STORY_LOADING,
  STORY_PICK,
  STORY_SPOTS,
  STORY_WHO,
  loadingAt,
  loadingPlan,
  storyAgreement,
  storyClip,
  storySpots,
  storyStill,
  storyTerms,
  storyTile,
  storyTileStill,
  type StorySpot,
} from "@/lib/elite/pro-story";
import { joinLeftWords, joinProgress } from "@/lib/elite/application-bar";
import { AppLink } from "./AppLink";
import { ApplicationBar } from "./ApplicationBar";
import { openProCheckout } from "./ProCheckoutButton";
import { Foot, Input, Question, Screen } from "./JoinForm";

// Strive Elite sign-up (Jan 2 2027, lib/elite/pro-story.ts has every word
// and why): pick everything that needs work, the age, the week loading, then
// one name and one email, and the card. The phone's back button goes one
// screen back (the step sits in the address as #2, #3 ...), so a back swipe
// never throws the sign-up away; the loading screen is never gone back to.
// The server checks every field again and creates nothing while payments
// are off.
type Step = "pick" | "age" | "loading" | "who";
const STEPS: Step[] = ["pick", "age", "loading", "who"];
// Which part of a box's clip a short phone keeps, so the ball and the face
// both stay in it.
const TILE_Y: Record<StorySpot, string> = { weak_foot: "100%", first_touch: "23%", speed: "37%", one_v_one: "100%", shooting: "40%", strength: "40%" };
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
  const [picked, setPicked] = useState<StorySpot[]>([]);
  const [age, setAge] = useState<number | null>(null);
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exists, setExists] = useState(false);

  const spots = storySpots(picked);
  const [shown, setShown] = useState(0);
  const open = configured && payments;
  // an answer that is missing (a reload on #4) starts again
  const step: Step = !spots.length ? "pick" : at > 1 && age === null ? "age" : STEPS[at];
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

  function go(to: number, replace = false) {
    setError(null);
    window.history[replace ? "replaceState" : "pushState"](null, "", `#${to + 1}`);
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
      body: JSON.stringify({ age, spots: picked, firstName, email, agreed: { guardian: agreed, terms: agreed } }),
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

  if (step === "pick") {
    return (
      <Screen {...screen} onSubmit={(e) => (e.preventDefault(), picked.length > 0 && go(1))}>
        <Question title={STORY_PICK.title} line={STORY_PICK.line} />
        {!open && (
          <p role="status" className="mx-[22px] mt-5 rounded-2xl bg-white/[0.05] px-4 py-3 text-[15px] text-bone">
            {PAYMENTS_OFF_MESSAGE}
          </p>
        )}
        <div className="my-auto grid grid-cols-3 gap-2.5 px-4 py-4">
          {STORY_SPOTS.map((s, i) => {
            const on = picked.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={on}
                onClick={() => setPicked((p) => (p.includes(s.id) ? p.filter((x) => x !== s.id) : [...p, s.id]))}
                style={{ animationDelay: `${i * 50}ms` }}
                className={
                  "story-in relative overflow-hidden rounded-[18px] text-left transition-[transform,box-shadow,background-color] duration-200 active:scale-[0.95] " +
                  (on ? "bg-[#d8bd78] ring-[3px] ring-[#d8bd78]" : "bg-[#161616] ring-1 ring-white/10")
                }
              >
                <video
                  src={storyTile(s.id)}
                  poster={storyTileStill(s.id)}
                  autoPlay
                  muted
                  loop
                  playsInline
                  aria-hidden
                  className={"pointer-events-none block h-[clamp(96px,calc(50svh-232px),172px)] w-full object-cover transition-opacity duration-200 " + (on || !picked.length ? "opacity-100" : "opacity-60")}
                  style={{ objectPosition: `50% ${TILE_Y[s.id]}` }}
                />
                <span className={"flex h-[38px] items-center justify-center whitespace-nowrap text-[14.5px] font-semibold " + (on ? "text-black" : "text-white")}>{s.tile}</span>
                <span
                  aria-hidden
                  className={"absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-[#d8bd78] transition-transform duration-200 " + (on ? "scale-100" : "scale-0")}
                >
                  <Tick />
                </span>
              </button>
            );
          })}
        </div>
        <div className="sticky bottom-0 bg-black px-[22px] pb-1 pt-2">
          <button
            type="submit"
            disabled={!picked.length}
            className="flex h-[58px] w-full items-center justify-center rounded-[18px] bg-bone text-[18px] font-semibold text-black transition-[transform,opacity] duration-150 active:scale-[0.97] disabled:bg-[#262626] disabled:text-white/60"
          >
            {picked.length ? STORY_PICK.button : STORY_PICK.none}
          </button>
        </div>
      </Screen>
    );
  }

  const details = () => (
    <Screen {...screen} onSubmit={onSubmit}>
      <Question title={STORY_WHO.title} line={STORY_WHO.line(spots)} />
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

  // From here the first thing they picked is the screen: dark black and
  // white, and the color comes on as the week loads. One wrapper for every
  // step, so the same video keeps playing from screen to screen.
  // while it loads, the screen cuts to each pick as its drills are found
  const first = (step === "loading" ? spots[shown] : null) ?? spots[0];
  const loading = step === "loading";
  const inside = () => {
    if (step === "age") {
      return (
        <Screen {...screen} onSubmit={noSubmit}>
          <Question title={STORY_AGE.title} line={STORY_AGE.line} />
          <div className="mt-auto grid grid-cols-4 gap-2.5 px-[22px]">
            {STORY_AGES.map((a) => (
              <button
                key={a.age}
                type="button"
                onClick={() => {
                  setAge(a.age);
                  go(2);
                }}
                className="h-[62px] rounded-2xl bg-black/55 text-[20px] font-semibold text-white ring-1 ring-white/20 backdrop-blur-md transition-transform duration-150 active:scale-[0.94] active:bg-white active:text-black"
              >
                {a.label}
              </button>
            ))}
          </div>
        </Screen>
      );
    }
    if (loading) {
      return (
        <Screen {...screen} onSubmit={noSubmit}>
          <WeekLoading spots={spots} onPick={setShown} onDone={() => go(3, true)} />
        </Screen>
      );
    }
    return details();
  };

  return (
    <div className="relative">
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-0 mx-auto h-[100svh] max-w-md overflow-hidden bg-black">
        <video
          key={first.id}
          src={storyClip(first.id)}
          poster={storyStill(first.id)}
          autoPlay
          muted
          loop
          playsInline
          className={"absolute inset-x-0 top-0 h-[calc(100svh-205px)] w-full object-cover transition-[filter,opacity,transform] ease-out " + (loading ? "story-cut duration-300 " : "duration-500 ") + (first.id === "speed" ? "object-top " : "object-center ") + (loading ? "scale-100 opacity-100" : step === "who" ? "scale-105 opacity-0" : "scale-105 opacity-[0.38] grayscale")}
        />
        {/* dark under the bar, and dark under the words at the bottom */}
        <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/95 via-black/60 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-[205px] bg-black" />
        <div className="absolute inset-x-0 bottom-[204px] h-40 bg-gradient-to-t from-black to-transparent" />
      </div>
      <div className="relative z-10">{inside()}</div>
    </div>
  );
}

function Tick() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#000" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

// The week loading (pro-story.ts loadingPlan): the number climbs in surges,
// each pick is found with its drill count, then the sign-up opens by itself.
function WeekLoading({ spots, onPick, onDone }: { spots: ReturnType<typeof storySpots>; onPick: (i: number) => void; onDone: () => void }) {
  const [plan] = useState(() => loadingPlan(spots));
  const [ms, setMs] = useState(0);
  const calls = useRef({ onPick, onDone });
  calls.current = { onPick, onDone };
  useEffect(() => {
    const t0 = performance.now();
    const id = setInterval(() => setMs(performance.now() - t0), 50);
    return () => clearInterval(id);
  }, []);
  const at = loadingAt(plan, ms);
  useEffect(() => calls.current.onPick(at.pick), [at.pick]);
  useEffect(() => {
    if (at.over) calls.current.onDone();
  }, [at.over]);
  const ready = at.pct === 100;
  return (
    <div className="mt-auto px-[22px]">
      <div className="flex items-end justify-between gap-3">
        <h1 className="text-[27px] font-semibold leading-[1.1] text-white">{STORY_LOADING.title}</h1>
        <span aria-hidden className={"text-[27px] font-semibold leading-[1.1] tabular-nums transition-colors duration-300 " + (ready ? "text-[#d8bd78]" : "text-white")}>
          {at.pct}%
        </span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15">
        <div className="h-full rounded-full bg-gradient-to-r from-[#8c6d2c] via-[#c8a858] to-[#f0dca0]" style={{ width: `${at.pct}%` }} />
      </div>
      <p role="status" className="mt-2.5 text-[14.5px] leading-snug text-white/75">
        {ready ? STORY_LOADING.last : at.line}
      </p>
      <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 pb-2">
        {spots.map((s, i) => {
          const on = i < at.found;
          return (
            <li key={s.id} className={"flex items-center gap-[7px] text-[14px] font-semibold transition-colors duration-200 " + (on ? "text-white" : "text-white/60")}>
              <span className={"grid h-6 w-6 shrink-0 place-items-center rounded-full transition-[background-color,transform] duration-200 " + (on ? "scale-100 bg-[#d8bd78]" : "scale-90 bg-white/15")}>{on && <Tick />}</span>
              <span className="whitespace-nowrap">{s.tile}</span>
              {on && s.drills > 0 && <span className="story-in ml-auto whitespace-nowrap text-[12px] text-[#d8bd78]">{s.drills} drills</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
