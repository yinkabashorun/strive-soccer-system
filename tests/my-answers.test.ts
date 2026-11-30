import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  MY_ANSWERS_WORDS,
  answerSections,
  isAnswerStep,
  memberAnswersFromRow,
  memberUpdateFor,
  rowValue,
  stepSavable,
  stepsFor,
  withStep,
  type MemberRow,
} from "@/lib/elite/my-answers";
import { QUIZ_STEPS, emptyAnswers } from "@/lib/elite/quiz";
import { FREE_STEPS, type FreeAnswers } from "@/lib/elite/free-intake";

// Your goals and answers (Coach Yinka, Nov 30 2026: "you should be able to
// adjust your goals and everything you put in the intake form easily").

const row = (over: Partial<MemberRow> = {}): MemberRow => ({
  age: 14,
  position: "Winger",
  level: "Competitive",
  club: "Renegados FC U15",
  dominant_foot: "Right",
  gender: "boy",
  goals: ["Make the A team", "Start every game"],
  self_assessment: { "First touch": 3, "Weak foot": 2, Speed: 4 },
  parent_name: "Dana Bryant",
  parent_email: "",
  parent_phone: "+15550100100",
  has_wall: true,
  has_goal: false,
  space: "open",
  ...over,
});

describe("every quiz answer can be changed", () => {
  it("a member can change every question the quiz asked, a free account every one it was asked", () => {
    expect(stepsFor("member")).toEqual(QUIZ_STEPS.map((s) => s.id));
    expect(stepsFor("free")).toEqual(FREE_STEPS.map((s) => s.id));
    expect(isAnswerStep("member", "goals")).toBe(true);
    expect(isAnswerStep("free", "parent")).toBe(false);
    expect(isAnswerStep("member", "tier")).toBe(false);
  });

  it("a member's answers are read back from their player row", () => {
    const a = memberAnswersFromRow(row());
    expect(a.goals).toBe("Make the A team\nStart every game");
    expect(a.attrs.weak_foot).toBe(2);
    expect(a.wall).toBe(true);
    expect(rowValue("goals", a)).toBe("Make the A team, and 1 more");
    expect(rowValue("foot", a)).toBe("Right foot");
    // ratings from before the 1 to 5 scale are not shown as answers
    expect(memberAnswersFromRow(row({ self_assessment: { "First touch": 70 } })).attrs).toEqual({});
    expect(rowValue("onBall", memberAnswersFromRow(row({ self_assessment: {} })))).toBe("Not rated yet");
  });

  it("changing one answer changes that answer and nothing else", () => {
    const stored = memberAnswersFromRow(row());
    const typed: FreeAnswers = { ...emptyAnswers(), goals: "Play in college", position: "Striker", attrs: { speed: 1 } };
    const next = withStep(stored, typed, "goals");
    expect(next.goals).toBe("Play in college");
    expect(next.position).toBe("Winger");
    expect(next.attrs).toEqual(stored.attrs);
    // the ratings: only the page that was changed
    const typedOff: FreeAnswers = { ...emptyAnswers(), attrs: { speed: 1, weak_foot: 5 } };
    const rated = withStep(stored, typedOff, "offBall");
    expect(rated.attrs.speed).toBe(1);
    expect(rated.attrs.weak_foot).toBe(2);
  });

  it("a member's row gets only the columns of the step that changed", () => {
    const a = memberAnswersFromRow(row());
    expect(memberUpdateFor("goals", { ...a, goals: "Play in college" })).toEqual({ goals: ["Play in college"] });
    expect(memberUpdateFor("position", { ...a, position: "Striker" })).toEqual({ position: "Striker" });
    expect(memberUpdateFor("nearby", { ...a, wall: false, goal: true })).toEqual({ has_wall: false, has_goal: true });
    expect(Object.keys(memberUpdateFor("onBall", a) ?? {}).sort()).toEqual(["self_assessment", "weaknesses"]);
    // team training: nothing is written until one is picked
    expect(memberUpdateFor("team", a)).toBeNull();
    expect(memberUpdateFor("team", { ...a, team: "off" })).toEqual({ training_load: "off_season" });
    // nothing else on the row is ever in an update
    for (const id of QUIZ_STEPS.map((s) => s.id)) {
      for (const k of Object.keys(memberUpdateFor(id, { ...a, team: "3-4" }) ?? {})) {
        expect(["gender", "age", "position", "dominant_foot", "level", "club", "self_assessment", "weaknesses", "goals", "training_load", "space", "has_wall", "has_goal", "parent_email", "parent_name", "parent_phone"]).toContain(k);
      }
    }
  });

  it("a blank parent name or phone never wipes the one on file", () => {
    const a = memberAnswersFromRow(row());
    expect(memberUpdateFor("parent", { ...a, parentName: " ", parentPhone: "" })).toEqual({ parent_email: "" });
    // and the parent screen needs a name to save at all
    expect(stepSavable("member", "parent", { ...a, parentName: "" })).toBe(false);
  });

  it("goals may be left empty; a one-tap answer must be picked", () => {
    const a = memberAnswersFromRow(row());
    expect(stepSavable("member", "goals", { ...a, goals: "" })).toBe(true);
    expect(rowValue("goals", { ...a, goals: "" })).toBe("None yet");
    expect(stepSavable("member", "position", { ...a, position: undefined })).toBe(false);
  });

  it("the list reads in the quiz's own order, in its four parts", () => {
    const sections = answerSections("member", memberAnswersFromRow(row()), "in_season");
    expect(sections.map((s) => s.title)).toEqual(["About you", "Your game", "Your training", "Your parent"]);
    expect(sections.flatMap((s) => s.rows.map((r) => r.id))).toEqual(QUIZ_STEPS.map((s) => s.id));
    // a member's exact team-training answer is not kept: what it set is shown
    expect(sections[2].rows[0].value).toBe("Three or more times a week");
  });

  it("the words, said in full", () => {
    expect(MY_ANSWERS_WORDS.title).toBe("Your goals and answers");
    expect(MY_ANSWERS_WORDS.member).toBe("Change anything, any time. Your next week is built around your answers.");
  });
});

describe("on the server and the phone", () => {
  const root = path.resolve(__dirname, "..");
  const read = (f: string) => readFileSync(path.join(root, f), "utf8");

  it("the server writes one step's columns to the viewer's own row, and the free save for a free account", () => {
    const server = read("lib/elite/my-answers-server.ts");
    expect(server).toContain("const update = memberUpdateFor(step as QuizStepId, next);");
    expect(server).toContain('.from("elite_players").update(update).eq("id", who.playerId)');
    expect(server).toContain("saveFreeIntake(who.profileId, next, await getTargetTable())");
    // the finished quiz is never run again: no onboarded_at, no coach email
    expect(server).not.toMatch(/onboarded_at: new Date|sendCoachEmail|completeOnboarding/);
    const route = read("app/api/app/answers/route.ts");
    expect(route).toContain('access: "person"');
    expect(route).toContain("profileId: viewer.profile.id");
  });

  it("the change screen uses the quiz's own answers and only saves on Save", () => {
    const quiz = read("mobile/app/onboarding/[step].tsx");
    expect(quiz).toContain("<QuizAnswer id={quiz.id} a={a} pick={pick} set={set} />");
    const change = read("mobile/app/answers/[step].tsx");
    expect(change).toContain("<QuizAnswer id={id as QuizStepId | FreeStepId} a={a} pick={(p) => set(p)} set={set} />");
    expect(change).toContain("await save.mutateAsync({ step: id, answers: a });");
    // reachable from Settings and from both You tabs
    for (const f of ["mobile/app/settings.tsx", "mobile/app/(tabs)/you.tsx", "mobile/app/(free)/me.tsx"]) {
      expect(read(f)).toContain('router.push("/answers" as Href)');
    }
  });
});
