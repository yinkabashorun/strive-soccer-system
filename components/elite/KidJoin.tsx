"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FREE_QUIZ, MONTH_NAMES } from "@/lib/elite/tracker";
import {
  KID_ACCOUNT_LINE,
  KID_ACCOUNT_TITLE,
  KID_AGREEMENT_POINTS,
  KID_AGREE_LINE,
  KID_AGREE_TITLE,
  KID_CREATE,
  KID_NAME_LINE,
  KID_NAME_TITLE,
  KID_PARENT_LINE,
  KID_PARENT_READY,
  KID_PARENT_STATEMENT,
  KID_PARENT_TITLE,
  KID_TICK_BOX,
  kidJoinProblem,
  type KidJoinStep,
} from "@/lib/elite/kid-mode";
import { AppLink } from "./AppLink";
import { Foot, Input, Question, Screen } from "./JoinForm";
import { UnderAge } from "./UnderAge";
import { Wheel, WheelColumn } from "./WheelPicker";

// KID MODE (116, lib/elite/kid-mode.ts), on the website's /join: the
// birthday said under 13, so a PARENT finishes the sign-up. The player's
// first name and last initial, the player's birthday, then the parent's
// own name, email and password, then the parent's one box. The server
// makes the kid account (app/api/elite/auth/join, lib/elite/kid-join-server.ts)
// and records the parent's agreement with the parent's typed name.
type Step = "intro" | KidJoinStep;
const STEPS: Step[] = ["intro", "kid", "parent", "agree"];

export function KidJoin({ years, birth }: { years: number[]; birth?: { month: number; year: number } }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("intro");
  const oldestFirst = [...years].sort((a, b) => a - b);
  const [month, setMonth] = useState(birth?.month ?? 1);
  const [year, setYear] = useState(birth?.year ?? years[0]);
  const [kidFirst, setKidFirst] = useState("");
  const [kidInitial, setKidInitial] = useState("");
  const [parentName, setParentName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // the parent's box: ticked by the parent, never by default
  const [parent, setParent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);

  function go(to: Step) {
    setError(null);
    setStep(to);
  }

  function nextIfValid(e: React.FormEvent, here: KidJoinStep, to: Step) {
    e.preventDefault();
    const problem = kidJoinProblem({ kidFirst, kidInitial, parentName, email, password }, here);
    if (problem) return setError(problem.message);
    go(to);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!parent) return setError(KID_TICK_BOX);
    setLoading(true);
    let res: Response;
    try {
      res = await fetch("/api/elite/auth/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kid: true,
          kidFirst,
          kidInitial,
          parentName,
          email,
          password,
          birth: { month: Number(month), year: Number(year) },
          agreed: { parent },
        }),
      });
    } catch {
      setLoading(false);
      return setError("We could not reach the server. Check your connection and try again.");
    }
    const data = await res.json().catch(() => ({}));
    setLoading(false);
    // kid mode is not switched on (or the birthday says 13 or older)
    if (data.reason === "age") return setRefused(true);
    if (data.reason === "field" && typeof data.step === "string" && STEPS.includes(data.step as Step)) {
      setStep(data.step as Step);
      return setError(data.error || "Check this and try again.");
    }
    if (!res.ok) return setError(data.error || "Something went wrong. Please try again.");
    if (!data.signedIn) {
      router.push("/login");
      return;
    }
    router.push(typeof data.next === "string" ? data.next : FREE_QUIZ);
    router.refresh();
  }

  if (refused) return <UnderAge />;

  if (step === "intro") {
    return (
      <Screen step="intro" steps={STEPS} onBack={() => router.push("/login")} onSubmit={(e) => (e.preventDefault(), go("kid"))}>
        <Question title={KID_PARENT_TITLE} line={KID_PARENT_LINE} />
        <Foot loading={false} label={KID_PARENT_READY} error={error} />
      </Screen>
    );
  }

  if (step === "kid") {
    return (
      <Screen step="kid" steps={STEPS} onBack={() => go("intro")} onSubmit={(e) => nextIfValid(e, "kid", "parent")}>
        <Question title={KID_NAME_TITLE} line={KID_NAME_LINE} />
        <div className="mt-8 space-y-3 px-[22px]">
          <Input label="Player's first name" value={kidFirst} onChange={setKidFirst} autoComplete="off" autoFocus />
          <Input label="First letter of the last name" value={kidInitial} onChange={(v) => setKidInitial(v.slice(0, 1))} autoComplete="off" />
          <span className="block pt-2 text-[14px] font-semibold text-white/70">When was your player born?</span>
        </div>
        <Wheel>
          <WheelColumn
            label="Month"
            options={MONTH_NAMES.map((_, i) => i + 1)}
            value={month}
            onChange={setMonth}
            render={(m) => MONTH_NAMES[m - 1]}
            className="flex-1"
          />
          <WheelColumn label="Year" options={oldestFirst} value={year} onChange={setYear} className="flex-[0.7]" />
        </Wheel>
        <Foot loading={false} label="Next" error={error} />
      </Screen>
    );
  }

  if (step === "parent") {
    return (
      <Screen step="parent" steps={STEPS} onBack={() => go("kid")} onSubmit={(e) => nextIfValid(e, "parent", "agree")}>
        <Question title={KID_ACCOUNT_TITLE} line={KID_ACCOUNT_LINE} />
        <div className="mt-8 space-y-3 px-[22px]">
          <Input label="Your full name" value={parentName} onChange={setParentName} autoComplete="name" autoFocus />
          <Input label="Your email" type="email" value={email} onChange={setEmail} autoComplete="username" />
          <Input label="Password, at least 8 characters" type="password" value={password} onChange={setPassword} autoComplete="new-password" minLength={8} />
        </div>
        <Foot loading={false} label="Next" error={error} />
      </Screen>
    );
  }

  return (
    <Screen step="agree" steps={STEPS} onBack={() => go("parent")} onSubmit={onSubmit}>
      <Question title={KID_AGREE_TITLE} line={KID_AGREE_LINE} />
      <div className="mt-6 space-y-3 px-[22px]">
        <ul className="space-y-2">
          {KID_AGREEMENT_POINTS.map((line) => (
            <li key={line} className="flex gap-2.5 text-[14px] leading-relaxed text-white/70">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-bone" />
              {line}
            </li>
          ))}
        </ul>
        <p className="text-[14px] text-white/70">
          <AppLink href="/terms" title="Terms of Service" className="tap underline underline-offset-2">
            Terms of Service
          </AppLink>
          {" · "}
          <AppLink href="/privacy" title="Privacy Policy" className="tap underline underline-offset-2">
            Privacy Policy
          </AppLink>
          {" · "}
          <AppLink href="/parents" title="For parents" className="tap underline underline-offset-2">
            For parents
          </AppLink>
        </p>
        <label className="flex min-h-[44px] items-start gap-3 rounded-2xl bg-[#141414] p-4 text-[15px] leading-snug text-bone">
          <input
            type="checkbox"
            required
            checked={parent}
            onChange={(e) => setParent(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-white"
          />
          <span>{KID_PARENT_STATEMENT}</span>
        </label>
      </div>
      <Foot loading={loading} label={KID_CREATE} error={error} />
    </Screen>
  );
}
