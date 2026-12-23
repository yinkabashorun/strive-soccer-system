"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "./session";
import { questionsForCoach, setQuestionAsked, setQuestionHidden } from "./live-questions-server";
import type { CoachLiveQuestions } from "./live-questions";

// The coach side of the live call's questions (108), from /coach/calls:
// read this week's list (the page asks again every 15 seconds during the
// call), mark a question asked, hide one. Coaches only (the viewer is
// checked here); writes go through the service client after that check.

async function isCoach(): Promise<boolean> {
  const viewer = await getViewer();
  return Boolean(viewer && viewer.role !== "player" && !viewer.demo);
}

const isId = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x);

export async function loadLiveQuestionsForCoach(): Promise<CoachLiveQuestions | null> {
  if (!(await isCoach())) return null;
  return questionsForCoach();
}

export async function markQuestionAsked(id: string, asked: boolean): Promise<{ ok: boolean }> {
  if (!(await isCoach()) || !isId(id)) return { ok: false };
  const ok = await setQuestionAsked(id, asked === true);
  if (ok) revalidatePath("/coach/calls");
  return { ok };
}

export async function hideQuestion(id: string, hidden: boolean): Promise<{ ok: boolean }> {
  if (!(await isCoach()) || !isId(id)) return { ok: false };
  const ok = await setQuestionHidden(id, hidden === true);
  if (ok) revalidatePath("/coach/calls");
  return { ok };
}
