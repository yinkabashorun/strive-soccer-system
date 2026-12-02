// YOUR GOALS AND ANSWERS (Coach Yinka, Nov 30 2026: "you should be able to
// adjust your goals and everything you put in the intake form easily").
//
// Every answer from the quiz, one row each, and a tap changes that one
// answer. Only the answer that was changed is ever written: the rest of the
// row stays exactly as it was (a player who joined before the 1 to 5 scale
// keeps everything else when they rate themselves again).
//
// The same rules for a member (their answers are on their player row) and a
// free account (their answers are stored whole on their free row). Pure: the
// server (my-answers-server.ts) and the iPhone app share it.
import {
  ATTRIBUTES,
  FEET,
  QUIZ_QUESTIONS,
  QUIZ_STEPS,
  SPACES,
  TEAM_TRAINING,
  attributesIn,
  cleanSelfAssessment,
  emptyAnswers,
  lowestAttributes,
  quizInput,
  selfScale,
  stepReady,
  validRating,
  type AttributeId,
  type QuizAnswers,
  type QuizSection,
  type QuizStepId,
} from "./quiz";
import { FREE_QUESTIONS, FREE_STEPS, freeStepReady, type FreeAnswers, type FreeStepId } from "./free-intake";
import { GOALS, GRADES } from "./tracker";
import type { PlayerLevel, TrainingLoad } from "./types";

export type AnswerKind = "member" | "free";
export type AnswerStep = QuizStepId | FreeStepId;

export const MY_ANSWERS_WORDS = {
  title: "Your goals and answers",
  row: "Your goals and answers",
  rowDetail: "Change anything you told us in the quiz.",
  member: "Change anything, any time. Your next week is built around your answers.",
  free: "Change anything, any time.",
  save: "Save",
  saved: "Saved",
  noQuiz: "You haven't taken the quiz yet.",
  takeQuiz: "Take the quiz",
} as const;

// The steps a player can change, in the quiz's own order.
export function stepsFor(kind: AnswerKind): AnswerStep[] {
  return kind === "free" ? FREE_STEPS.map((s) => s.id) : QUIZ_STEPS.map((s) => s.id);
}

export function sectionOf(kind: AnswerKind, id: AnswerStep): QuizSection | null {
  const s = kind === "free" ? FREE_STEPS.find((x) => x.id === id) : QUIZ_STEPS.find((x) => x.id === id);
  return s?.section ?? null;
}

export function questionOf(kind: AnswerKind, id: AnswerStep): { title: string; sub?: string } | null {
  if (kind === "free") return FREE_QUESTIONS[id as FreeStepId] ?? null;
  return QUIZ_QUESTIONS[id as QuizStepId] ?? null;
}

export function isAnswerStep(kind: AnswerKind, id: unknown): id is AnswerStep {
  return typeof id === "string" && (stepsFor(kind) as string[]).includes(id);
}

// The name of each row, short.
const ROW_LABELS: Record<AnswerStep, string> = {
  gender: "Boy or girl",
  age: "Age",
  grade: "Grade",
  position: "Position",
  foot: "Strong foot",
  level: "Level",
  club: "Your team",
  onBall: "On the ball",
  offBall: "Off the ball",
  goals: "Your goals",
  aim: "Working toward",
  team: "Team training",
  space: "Where you train",
  nearby: "Near where you train",
  parent: "Parent or guardian",
};

export function rowLabel(id: AnswerStep): string {
  return ROW_LABELS[id];
}

// What the player told us, as one short line. `load` is a member's team
// training as their week reads it (their exact answer to "How often does
// your team train?" is not kept, only what it set).
export function rowValue(id: AnswerStep, a: FreeAnswers, load?: TrainingLoad | null): string {
  switch (id) {
    case "gender":
      return a.gender === "girl" ? "Girl" : a.gender === "boy" ? "Boy" : "";
    case "age":
      return typeof a.age === "number" && a.age > 0 ? String(a.age) : "";
    case "grade":
      return GRADES.find((g) => g.id === a.grade)?.label ?? "";
    case "position":
      return a.position ?? "";
    case "foot":
      return a.foot === "Both" ? "Both feet" : a.foot ? `${a.foot} foot` : "";
    case "level":
      return a.level ?? "";
    case "club":
      return a.club.trim() || "No team right now";
    case "onBall":
    case "offBall":
      return ratingsLine(id === "onBall" ? "on" : "off", a.attrs);
    case "goals": {
      const goals = a.goals.split(/\n/).map((g) => g.trim()).filter(Boolean);
      if (!goals.length) return "None yet";
      return goals.length === 1 ? goals[0] : `${goals[0]}, and ${goals.length - 1} more`;
    }
    case "aim":
      return GOALS.find((g) => g.id === a.aim)?.label ?? "";
    case "team": {
      const picked = TEAM_TRAINING.find((t) => t.id === a.team);
      if (picked) return picked.label;
      if (load === "in_season") return "Three or more times a week";
      if (load === "off_season") return "Twice a week or less, or off season";
      return "";
    }
    case "space":
      return SPACES.find((s) => s.id === a.space)?.label ?? "";
    case "nearby":
      return a.wall && a.goal ? "A wall and a goal" : a.wall ? "A wall" : a.goal ? "A goal" : "Neither";
    case "parent":
      return a.parentName.trim();
    default:
      return "";
  }
}

// "Lowest: Weak foot, First touch", or every rating at 4 or 5: "All 4s and 5s".
function ratingsLine(group: "on" | "off", attrs: QuizAnswers["attrs"]): string {
  const list = attributesIn(group);
  if (!list.every((x) => validRating(attrs[x.id]))) return "Not rated yet";
  const low = list
    .map((x) => ({ label: x.label, v: attrs[x.id] as number }))
    .filter((x) => x.v <= 3)
    .sort((x, y) => x.v - y.v)
    .slice(0, 2)
    .map((x) => x.label);
  return low.length ? `Lowest: ${low.join(", ")}` : "All 4s and 5s";
}

// A member's answers read back from their player row.
export type MemberRow = {
  age: number | null;
  position: string | null;
  level: string | null;
  club: string | null;
  dominant_foot: string | null;
  gender: string | null;
  goals: string[] | null;
  self_assessment: Record<string, unknown> | null;
  parent_name: string | null;
  parent_email: string | null;
  parent_phone: string | null;
  has_wall: boolean | null;
  has_goal: boolean | null;
  space: string | null;
};

export function memberAnswersFromRow(row: MemberRow): QuizAnswers {
  const a = emptyAnswers();
  if (row.gender === "boy" || row.gender === "girl") a.gender = row.gender;
  if (typeof row.age === "number" && row.age > 0) a.age = row.age;
  if (row.position) a.position = row.position;
  if ((FEET as readonly unknown[]).includes(row.dominant_foot)) a.foot = row.dominant_foot as QuizAnswers["foot"];
  if (row.level) a.level = row.level as PlayerLevel;
  a.club = row.club ?? "";
  a.goals = (row.goals ?? []).filter(Boolean).join("\n");
  // ratings from before the 1 to 5 scale are not shown as answers
  if (selfScale(row.self_assessment) === 5) {
    const self = cleanSelfAssessment(row.self_assessment);
    for (const x of ATTRIBUTES) if (validRating(self[x.label])) a.attrs[x.id] = self[x.label];
  }
  a.parentName = row.parent_name ?? "";
  a.parentEmail = row.parent_email ?? "";
  a.parentPhone = row.parent_phone ?? "";
  a.wall = row.has_wall === true;
  a.goal = row.has_goal === true;
  a.nearbyAnswered = true;
  if (row.space === "open" || row.space === "tight") a.space = row.space;
  return a;
}

// The answers with ONE step changed: only that step's own answers are taken
// from `typed`; everything else stays as `stored`.
export function withStep<T extends FreeAnswers>(stored: T, typed: FreeAnswers, id: AnswerStep): T {
  const next: T = { ...stored, attrs: { ...stored.attrs } };
  switch (id) {
    case "onBall":
    case "offBall":
      for (const x of attributesIn(id === "onBall" ? "on" : "off")) {
        const v = typed.attrs[x.id as AttributeId];
        if (validRating(v)) next.attrs[x.id as AttributeId] = v;
      }
      return next;
    case "nearby":
      return { ...next, wall: typed.wall, goal: typed.goal, nearbyAnswered: true };
    case "parent":
      return { ...next, parentName: typed.parentName, parentEmail: typed.parentEmail, parentPhone: typed.parentPhone };
    case "gender":
      return { ...next, gender: typed.gender };
    case "age":
      return { ...next, age: typed.age };
    case "position":
      return { ...next, position: typed.position };
    case "foot":
      return { ...next, foot: typed.foot };
    case "level":
      return { ...next, level: typed.level };
    case "club":
      return { ...next, club: typed.club };
    case "goals":
      return { ...next, goals: typed.goals };
    case "team":
      return { ...next, team: typed.team };
    case "space":
      return { ...next, space: typed.space };
    case "grade":
      return { ...next, grade: typed.grade };
    case "aim":
      return { ...next, aim: typed.aim };
    default:
      return next;
  }
}

// Is this one step answered well enough to save?
export function stepSavable(kind: AnswerKind, id: AnswerStep, a: FreeAnswers): boolean {
  if (kind === "free") return freeStepReady(id as FreeStepId, a);
  return stepReady(id as QuizStepId, a);
}

// What a member's player row gets for ONE changed step: exactly the
// columns that step fills, as the quiz fills them. Never anything else.
// A blank parent name or phone never wipes the one on file (the same rule
// as finishing the quiz).
export function memberUpdateFor(id: QuizStepId, a: QuizAnswers): Record<string, unknown> | null {
  const input = quizInput(a);
  switch (id) {
    case "gender":
      return { gender: input.gender };
    case "age":
      return { age: input.age };
    case "position":
      return { position: input.position };
    case "foot":
      return { dominant_foot: input.dominant_foot };
    case "level":
      return { level: input.level };
    case "club":
      return { club: input.club };
    case "onBall":
    case "offBall":
      return { self_assessment: input.self_assessment, weaknesses: lowestAttributes(a.attrs).slice(0, 6) };
    case "goals":
      return { goals: input.goals.filter(Boolean).slice(0, 6) };
    case "team":
      return a.team ? { training_load: input.training_load } : null;
    case "space":
      return { space: input.space };
    case "nearby":
      return { has_wall: input.has_wall, has_goal: input.has_goal };
    case "parent": {
      const out: Record<string, unknown> = { parent_email: input.parent_email };
      if (input.parent_name) out.parent_name = input.parent_name;
      if (input.parent_phone) out.parent_phone = input.parent_phone;
      return out;
    }
    default:
      return null;
  }
}

// What the phone gets: whose answers, whether the quiz is still to be
// taken, the answers themselves and the list as it reads.
export type MyAnswers = {
  kind: AnswerKind;
  quiz: boolean;
  answers: FreeAnswers | null;
  load: TrainingLoad | null;
  sections: { title: QuizSection; rows: AnswerRowView[] }[];
};

// One section of the list: its rows in order.
export type AnswerRowView = { id: AnswerStep; label: string; value: string };
export function answerSections(kind: AnswerKind, a: FreeAnswers, load?: TrainingLoad | null): { title: QuizSection; rows: AnswerRowView[] }[] {
  const out: { title: QuizSection; rows: AnswerRowView[] }[] = [];
  for (const id of stepsFor(kind)) {
    const title = sectionOf(kind, id);
    if (!title) continue;
    let s = out.find((x) => x.title === title);
    if (!s) out.push((s = { title, rows: [] }));
    s.rows.push({ id, label: rowLabel(id), value: rowValue(id, a, load) });
  }
  return out;
}
