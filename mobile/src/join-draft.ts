import { useSyncExternalStore } from "react";

// What is typed while joining free, one question a screen (app/join). Held
// in memory only, for as long as the app is open: nothing typed here is
// kept on the phone, and nothing is sent until "Create my account".
//
// `young` is an answer under 13 on the first screen: the join ends there,
// nothing is sent or stored, and it stays ended until the app is closed
// (the website keeps the same answer for the length of the visit), so the
// form cannot simply be filled in again with another date.
// FOUR SCREENS (Coach Yinka, Dec 1 2026: "Drop any other unneeded friction
// from the sign up"): the birthday, the name, the email and password on one
// screen, and the agreement. No phone: the free app texts nobody.
// THE ZIP CODE (Dec 24 2026, 111): one optional screen before the agreement,
// asked only once the server can store it (AppJoinOpen.zip), with Skip.
export const JOIN_STEPS = ["age", "name", "contact", "zip", "agree"] as const;
// KID MODE (116, lib/elite/kid-mode.ts): under 13, a parent finishes it.
// Four screens: hand the phone to a parent, the player's first name and
// last initial, the parent's name, email and password, the parent's box.
export const KID_STEPS = ["kid-intro", "kid", "kid-parent", "kid-agree"] as const;
export type KidStepId = (typeof KID_STEPS)[number];
export type JoinStepId = (typeof JOIN_STEPS)[number] | KidStepId;

export function isJoinStep(v: string | undefined): v is JoinStepId {
  return (JOIN_STEPS as readonly string[]).includes(v ?? "") || isKidStep(v);
}

export function isKidStep(v: string | undefined): v is KidStepId {
  return (KID_STEPS as readonly string[]).includes(v ?? "");
}

// The server names a kid screen by the shared rule's name (kid-mode.ts
// KidJoinStep); the screen it lives on here.
export function kidScreenOf(step: unknown): KidStepId | null {
  return step === "kid" ? "kid" : step === "parent" ? "kid-parent" : step === "agree" ? "kid-agree" : null;
}

// The screens this sign-up shows: the zip only when it can be stored.
export function joinSteps(zipAsked: boolean, kid = false): readonly JoinStepId[] {
  if (kid) return KID_STEPS;
  return zipAsked ? JOIN_STEPS : JOIN_STEPS.filter((s) => s !== "zip");
}

export type JoinDraft = {
  month: number | null;
  year: number | null;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  zip: string;
  agreedAge: boolean;
  agreedTerms: boolean;
  young: boolean;
  // kid mode (116): the player's first name and last initial, the parent's
  // own name, and the parent's one box
  kidFirst: string;
  kidInitial: string;
  parentName: string;
  agreedParent: boolean;
  // a typed detail the server turned down, and the screen it is on
  problem: { step: JoinStepId; message: string } | null;
};

const EMPTY: JoinDraft = {
  month: null,
  year: null,
  firstName: "",
  lastName: "",
  email: "",
  password: "",
  zip: "",
  agreedAge: false,
  agreedTerms: false,
  young: false,
  kidFirst: "",
  kidInitial: "",
  parentName: "",
  agreedParent: false,
  problem: null,
};

let draft: JoinDraft = EMPTY;
const listeners = new Set<() => void>();

export function setJoin(patch: Partial<JoinDraft>): void {
  draft = { ...draft, ...patch };
  listeners.forEach((l) => l());
}

// After the account is made: nothing typed is left behind.
export function clearJoin(): void {
  draft = { ...EMPTY, young: draft.young };
  listeners.forEach((l) => l());
}

export function useJoin(): JoinDraft {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => draft,
    () => draft
  );
}
