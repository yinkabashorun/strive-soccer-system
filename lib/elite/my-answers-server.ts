// Your goals and answers, on the server: read every answer back, and change
// ONE answer at a time (the rules are lib/elite/my-answers.ts). A member's
// answers are on their own player row; a free account's are stored whole on
// its free row and saved through the free quiz's own save, so what the free
// app works out from them (season, level, goal) follows the change.
import { createServiceClient } from "./supabase/server";
import { cleanAnswers, type QuizStepId } from "./quiz";
import { cleanFreeAnswers, type FreeAnswers } from "./free-intake";
import { readIntake, saveFreeIntake } from "./free-intake-server";
import { getTargetTable } from "./tracker-server";
import { normalizePhone } from "./sms";
import {
  answerSections,
  isAnswerStep,
  memberAnswersFromRow,
  memberUpdateFor,
  stepSavable,
  withStep,
  type AnswerKind,
  type MemberRow,
  type MyAnswers,
} from "./my-answers";
import type { TrainingLoad } from "./types";

const MEMBER_COLUMNS =
  "age, position, level, club, dominant_foot, gender, goals, self_assessment, parent_name, parent_email, parent_phone, has_wall, has_goal, space, training_load, onboarded_at";

type Who = { profileId: string; playerId: string | null; free: boolean };

async function readMember(playerId: string): Promise<(MemberRow & { training_load: string | null; onboarded_at: string | null }) | null> {
  const admin = createServiceClient();
  if (!admin) return null;
  const { data } = await admin.from("elite_players").select(MEMBER_COLUMNS).eq("id", playerId).maybeSingle();
  return (data as (MemberRow & { training_load: string | null; onboarded_at: string | null }) | null) ?? null;
}

const loadOf = (v: string | null | undefined): TrainingLoad | null => (v === "in_season" || v === "off_season" ? v : null);

export async function readMyAnswers(who: Who): Promise<MyAnswers | null> {
  if (who.free) {
    const intake = await readIntake(who.profileId);
    if (!intake.available) return null;
    const a = intake.answers;
    return { kind: "free", quiz: !a, answers: a, load: null, sections: a ? answerSections("free", a) : [] };
  }
  if (!who.playerId) return null;
  const row = await readMember(who.playerId);
  if (!row) return null;
  if (!row.onboarded_at) return { kind: "member", quiz: true, answers: null, load: null, sections: [] };
  const a = memberAnswersFromRow(row);
  const load = loadOf(row.training_load);
  return { kind: "member", quiz: false, answers: a, load, sections: answerSections("member", a, load) };
}

export type SaveAnswer = { ok: true; answers: MyAnswers } | { ok: false; error: string; status: number };

export async function saveMyAnswer(who: Who, step: unknown, raw: unknown): Promise<SaveAnswer> {
  const now = await readMyAnswers(who);
  if (!now) return { ok: false, error: "not_saved", status: 500 };
  if (now.quiz || !now.answers) return { ok: false, error: "Take the quiz first.", status: 409 };
  if (!isAnswerStep(now.kind, step)) return { ok: false, error: "That isn't one of your answers.", status: 400 };
  const typed = now.kind === "free" ? cleanFreeAnswers(raw) : cleanAnswers(raw);
  const next = withStep(now.answers, typed, step);
  if (!stepSavable(now.kind, step, next)) return { ok: false, error: "Answer this one to save it.", status: 400 };

  if (now.kind === "free") {
    const res = await saveFreeIntake(who.profileId, next, await getTargetTable());
    if (!res.ok) return { ok: false, error: res.error === "unanswered" ? "Answer this one to save it." : "That didn't save. Try again.", status: res.status };
  } else {
    const update = memberUpdateFor(step as QuizStepId, next);
    if (!update) return { ok: false, error: "Answer this one to save it.", status: 400 };
    if (typeof update.parent_phone === "string") update.parent_phone = normalizePhone(update.parent_phone) ?? update.parent_phone;
    const admin = createServiceClient();
    if (!admin || !who.playerId) return { ok: false, error: "That didn't save. Try again.", status: 500 };
    const { error } = await admin.from("elite_players").update(update).eq("id", who.playerId);
    if (error) return { ok: false, error: "That didn't save. Try again.", status: 500 };
  }
  const after = await readMyAnswers(who);
  return after ? { ok: true, answers: after } : { ok: false, error: "not_saved", status: 500 };
}
