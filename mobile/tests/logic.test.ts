import { BAR_MIN, barShare, inviteShare, landedLine, landedLines, matchupSplit, passedFriend, recordShort, SESSION_FALLBACK_MINUTES, sessionMinutes, sessionsToBeat, standingLine, standingSaid } from "@/social-view";
import { describe, expect, it } from "vitest";
import { markPosted, takePosted } from "@/just-posted";
import { POSTED_BEATS, countAt, postedView } from "@/social-view";
import { chunkedStorage, CHUNK_SIZE, MAX_CHUNKS, parseCount, splitValue, type KV } from "@/auth/chunks";
import { applyDone } from "@/week-cache";
import { overlay, outcomeOf, parseTicks, queueTick, REFUSED_LINE, retryDelayMs, settle, UNSENT_LINE, type Tick } from "@/outbox-core";
import { LOCAL_CLOCK, ONE_APP_ROUTE, hasFreeApp, areaFor, areaHome, hasTrain, homeOf, inArea, localRoute, pushRoute, tappedNotice } from "@/navigation";
import { doorDue, quizWasLater } from "@/door";
import { doorCodeFrom, friendShareText } from "@shared/free-door";
import { clockNudgeAt } from "@shared/training-clock";
import { clipOrder, clipsInView, liveClip, pickedAfterScroll, pickedAfterTap } from "@/course-view";
import { drillEyebrow, repsTiles } from "@/drill-view";
import { APP_TABS, oneAppTabBar } from "@/tabs";
import { APP_API, appCoursePath, type AppCourse } from "@shared/app-contract";
import { isStep, nextStepId, quizStepIds, stepPosition } from "@/quiz-steps";
import { JOIN_STEPS, isJoinStep, joinSteps, kidScreenOf } from "@/join-draft";
import { FREE_STEPS } from "@shared/free-intake";
import { UPGRADE_CARD_PLACES, trainCover } from "@shared/upgrade-card";
import { CLUBS_TOUR, clubsTourDue, TOUR_CLUB, TOUR_MATCHUP, TOUR_RIVAL, tourAheadLine, tourChampsNotice, tourMvp, clubMvpLine } from "@shared/clubs-tour";
import { clubChampsNotice } from "@shared/notices";
import { CLUB_CAP } from "@shared/tracker";
import { clockFace, FREE_TOUR, TOUR_ACCEPTED, TOUR_BOARD, TOUR_FRIENDS, tourBoard, tourDue, tourPassed } from "@shared/free-tour";
import { USERNAME_MESSAGES, normalizeUsername, usernameProblem } from "@shared/username";
import type { AppDrill, AppSession, AppWeek } from "@shared/app-contract";
import { NEXT_STILLS, nextCard, nextStills, rowLine, weekMinutesDone, weekRows, weekSummary } from "@/week-view";
import { QUIZ_STEPS } from "@shared/quiz";
import { WORDS_DARK, wordsShade } from "@/shade-stops";
import { START_TELL_AT_MS, cameraFirst, clockButton, clockFields, clockView, lessStep, parseClock, readyMinutes, refusalIsFinal, resendDelayMs, shotUri, startWorthTelling, type Clock } from "@/clock-core";
import { CLOCK_CAP_MINUTES, CLOCK_LIVE_SECONDS, CLOCK_MIN_SECONDS, CLOCK_WORDS } from "@shared/training-clock";
import { DOUBLE_TAP_MS, RISE_MAX, cleanFeedTab, firstPostInvite, landingTab, nextProps, ownPropsLine, riseOrder, squadRow } from "@/social-view";
import { buildSquad } from "@shared/squad-pass";
import { BOARD_MOTION, HOME_MOTION, boardCountDelay, boardRowDelay, countDone, countValue, doneKey, doneSet, easeOut3, newlyDone, overshoot, passGlow, placeRose } from "@/count-up";

function memoryKV(): KV & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    get: async (k) => map.get(k) ?? null,
    set: async (k, v) => void map.set(k, v),
    remove: async (k) => void map.delete(k),
  };
}

describe("the session in the Keychain, in pieces", () => {
  it("splits and joins any length", async () => {
    const kv = memoryKV();
    const s = chunkedStorage(kv);
    const big = "x".repeat(CHUNK_SIZE * 3 + 17);
    await s.setItem("sb", big);
    expect(kv.map.get("sb.n")).toBe("4");
    expect(await s.getItem("sb")).toBe(big);
    await s.setItem("sb", "short");
    expect(kv.map.get("sb.n")).toBe("1");
    expect(kv.map.has("sb.1")).toBe(false); // old pieces removed
    expect(await s.getItem("sb")).toBe("short");
    await s.removeItem("sb");
    expect(kv.map.size).toBe(0);
    expect(await s.getItem("sb")).toBeNull();
  });

  it("a torn or odd count reads as signed out", async () => {
    const kv = memoryKV();
    const s = chunkedStorage(kv);
    kv.map.set("sb.n", "2");
    kv.map.set("sb.0", "half");
    expect(await s.getItem("sb")).toBeNull();
    expect(parseCount("0")).toBeNull();
    expect(parseCount("abc")).toBeNull();
    expect(parseCount(String(MAX_CHUNKS + 1))).toBeNull();
    expect(splitValue("")).toEqual([""]);
  });
});

function week(): AppWeek {
  const d = (id: string, minutes: number, completed = false) => ({
    id,
    title: id,
    name: id,
    kind: "skill" as const,
    kindLabel: "Drill",
    reps: "",
    how: "",
    notes: null,
    minutes,
    trained: completed ? minutes : 0,
    video: null,
    poster: null,
    completed,
  });
  const s = (n: number, drills: ReturnType<typeof d>[], extra = false) => ({
    n,
    name: `Session ${n}`,
    extra,
    headline: null,
    image: null,
    minutesTotal: drills.reduce((a, x) => a + x.minutes, 0),
    done: drills.filter((x) => x.completed).length,
    total: drills.length,
    complete: drills.every((x) => x.completed),
    drills,
  });
  return {
    week: 2,
    range: null,
    focus: null,
    sessions: [s(1, [d("a", 10, true), d("b", 5, true)]), s(2, [d("c", 10), d("e", 5)]), s(3, [d("f", 8)])],
    current: 2,
    planCount: 3,
    sessionsLeft: 2,
    weekDone: false,
    oneMore: null,
    nextWeekLine: "",
    dropLine: "",
    lastWeekLine: null,
    ladder: [{ key: "week", label: "This week", value: "1 of 3" }],
    totalMinutes: 15,
    onBreak: null,
    hasWall: false,
  };
}

describe("a drill done shows at once, by the server's rules", () => {
  it("ticks the drill, the session and the week", () => {
    let w = applyDone(week(), "c", true);
    expect(w.totalMinutes).toBe(25);
    expect(w.sessions[1].done).toBe(1);
    expect(w.current).toBe(2);
    w = applyDone(w, "e", true);
    expect(w.sessions[1].complete).toBe(true);
    expect(w.current).toBe(3);
    expect(w.sessionsLeft).toBe(1);
    expect(w.oneMore).toBe("One more session completes your week.");
    expect(w.ladder[0].value).toBe("2 of 3");
    w = applyDone(w, "f", true);
    expect(w.weekDone).toBe(true);
    expect(w.oneMore).toBeNull();
  });

  it("undo takes the minutes back off, and a repeat changes nothing", () => {
    const w0 = week();
    expect(applyDone(w0, "a", true)).toBe(w0);
    expect(applyDone(w0, "nope", true)).toBe(w0);
    const w = applyDone(w0, "a", false);
    expect(w.totalMinutes).toBe(5);
    expect(w.current).toBe(1);
  });

  it("never counts what was missed", () => {
    expect(JSON.stringify(applyDone(week(), "c", true))).not.toMatch(/streak|missed|percent/i);
  });
});

describe("where the app belongs", () => {
  it("follows the website's member gate", () => {
    expect(areaFor(false, { kind: "ok" })).toBe("sign-in");
    expect(areaFor(true, null)).toBeNull();
    expect(areaFor(true, { kind: "ok" })).toBe("app");
    expect(areaFor(true, { kind: "consent" })).toBe("agreement");
    expect(areaFor(true, { kind: "onboarding" })).toBe("onboarding");
    expect(areaFor(true, { kind: "coach" })).toBe("gate");
    expect(areaFor(true, { kind: "membership", gate: { title: "", body: "", emailCoach: true } })).toBe("gate");
  });

  it("asks a new account for the code from its email before anything else (093)", () => {
    const owed = { username: null, hasPhoto: false, photoUrl: null, steps: ["username", "photo"] as ("username" | "photo")[], ideas: [] };
    const due = { email: "m@example.com" };
    expect(areaFor(true, { kind: "free", stage: "quiz" }, owed, due)).toBe("confirm-email");
    expect(areaFor(true, { kind: "onboarding" }, owed, due)).toBe("confirm-email");
    expect(areaFor(true, { kind: "consent" }, null, due)).toBe("confirm-email");
    expect(areaFor(true, { kind: "ok" }, null, due)).toBe("confirm-email");
    // nothing owed, or an older server that does not send it: as before
    expect(areaFor(true, { kind: "free", stage: "quiz" }, owed, null)).toBe("profile");
    expect(areaFor(true, { kind: "ok" }, null, undefined)).toBe("app");
    // a coach is never asked
    expect(areaFor(true, { kind: "coach" }, null, due)).toBe("gate");
    expect(inArea("confirm-email", ["confirm-email"])).toBe(true);
    expect(inArea("confirm-email", ["(free)"])).toBe(false);
    // Delete my account stays one tap away
    expect(inArea("confirm-email", ["delete-account"])).toBe(true);
    expect(areaHome("confirm-email")).toBe("/confirm-email");
  });

  it("asks a member from before 081 for the photo and username after the gate", () => {
    const owed = { username: null, hasPhoto: false, photoUrl: null, steps: ["username", "photo"] as ("username" | "photo")[], ideas: [] };
    expect(areaFor(true, { kind: "ok" }, owed)).toBe("profile");
    expect(areaFor(true, { kind: "ok" }, { ...owed, steps: [] })).toBe("app");
    // not applied yet: ask nothing
    expect(areaFor(true, { kind: "ok" }, null)).toBe("app");
    // the gate comes first, as on the website
    expect(areaFor(true, { kind: "consent" }, owed)).toBe("agreement");
    expect(inArea("profile", ["profile-setup"])).toBe(true);
    expect(inArea("profile", ["(tabs)"])).toBe(false);
    expect(inArea("app", ["profile-setup"])).toBe(true); // changing them from Settings
  });

  it("asks a new member for the photo BEFORE the door, so its card carries one", () => {
    const owed = { username: null, hasPhoto: false, photoUrl: null, steps: ["username", "photo"] as ("username" | "photo")[], ideas: [] };
    expect(areaFor(true, { kind: "onboarding" }, owed)).toBe("profile");
    expect(areaFor(true, { kind: "onboarding" }, { ...owed, steps: [] })).toBe("onboarding");
    // the photo is never a screen of the quiz, so nobody is asked twice
    expect(quizStepIds({ state: { kind: "onboarding" }, quizOwed: null })).not.toContain("photo");
    expect(quizStepIds({ state: { kind: "onboarding" }, quizOwed: null })).not.toContain("username");
  });

  // Nov 26 2026: the photo and @username moved AHEAD of the quiz for a free
  // account, so the door's code ("Have a code from a teammate or a club?")
  // can send a friend request or a club request that carries them.
  it("walks a free account: the photo, the door and the quiz, the offer, the free app", () => {
    const owed = { username: null, hasPhoto: false, photoUrl: null, steps: ["username", "photo"] as ("username" | "photo")[], ideas: [] };
    const set = { ...owed, username: "marcus.b", hasPhoto: true, steps: [] };
    // the photo and @username first, whatever stage the account is at
    expect(areaFor(true, { kind: "free", stage: "quiz" }, owed)).toBe("profile");
    // then the door and the quiz, on the same spot
    expect(areaFor(true, { kind: "free", stage: "quiz" }, set)).toBe("free-quiz");
    // an account from before this order still owes them before the offer
    expect(areaFor(true, { kind: "free", stage: "offer" }, owed)).toBe("profile");
    expect(areaFor(true, { kind: "free", stage: "offer" }, set)).toBe("free-offer");
    expect(areaFor(true, { kind: "free", stage: "ready" }, set)).toBe("free");
    expect(areaFor(true, { kind: "free", stage: "ready" }, owed)).toBe("profile");
    // a server that cannot store the quiz yet: the log is the website's
    expect(areaFor(true, { kind: "free", stage: "web" }, set)).toBe("gate");
    // a free account never lands on the member tabs or the member gate
    for (const stage of ["quiz", "offer", "ready"] as const) {
      expect(areaFor(true, { kind: "free", stage }, set)).not.toBe("app");
      expect(areaFor(true, { kind: "free", stage }, set)).not.toBe("gate");
    }
  });

  it("keeps each free area to its own screens", () => {
    expect(areaHome("free")).toBe("/(free)/friends");
    expect(areaHome("free-offer")).toBe("/offer");
    expect(areaHome("free-quiz")).toBe("/onboarding");
    expect(areaHome("app")).toBe("/");
    expect(areaHome("profile")).toBe("/profile-setup");
    expect(inArea("free-quiz", ["onboarding", "grade"])).toBe(true);
    expect(inArea("free-quiz", ["offer"])).toBe(false);
    // a friend's profile and the blocked list belong to the free app only
    expect(inArea("free", ["player", "f-diego"])).toBe(true);
    expect(inArea("free", ["blocked"])).toBe(true);
    expect(inArea("app", ["player", "f-diego"])).toBe(false);
    expect(inArea("free-quiz", ["player", "f-diego"])).toBe(false);
    expect(inArea("free-quiz", ["(free)"])).toBe(false);
    // an older server's stage "offer": the offer, and nothing else (the
    // week's set-up is gone, Dec 1 2026)
    expect(inArea("free-offer", ["offer"])).toBe(true);
    expect(inArea("free-offer", ["week-plan"])).toBe(false);
    expect(inArea("free-offer", ["(free)"])).toBe(false);
    expect(inArea("free-offer", ["post"])).toBe(false);
    // the free app: its tabs, posting, the offer again, its week, the profile
    for (const seg of ["(free)", "post", "offer", "profile-setup", "settings", "delete-account", "change-password"]) {
      expect(inArea("free", [seg])).toBe(true);
    }
    // a club and everything one tap from it (start, join by code, its page,
    // Manage, plan, clubs near you, how the matchup works)
    for (const segs of [["club", "[id]"], ["club", "[id]", "manage"], ["club", "[id]", "plan"], ["club", "[id]", "near"], ["club", "start"], ["club", "join"], ["club", "how"]]) {
      expect(inArea("free", segs), segs.join("/")).toBe(true);
      // and never for a member, at a gate, or before the free app is open
      for (const area of ["app", "gate", "free-offer", "free-quiz", "sign-in"] as const) expect(inArea(area, segs), `${area} ${segs.join("/")}`).toBe(false);
    }
    // never a member's screens
    for (const seg of ["(tabs)", "session", "course", "extra", "checkin", "drop"]) {
      expect(inArea("free", [seg])).toBe(false);
    }
    // THE QUIZ, LATER: a free player who came in by the door takes it from
    // the one card on Week, so its screens open over the free app for them.
    // Never for a member with Train (their quiz is behind them).
    expect(inArea("free", ["onboarding"])).toBe(true);
    expect(inArea("free", ["onboarding", "onBall"])).toBe(true);
    expect(inArea("free", ["onboarding"], true)).toBe(false);
    expect(inArea("free", ["onboarding", "onBall"], true)).toBe(false);
    expect(inArea("app", ["onboarding"])).toBe(false);
    // and a member never the free app's
    expect(inArea("app", ["(free)"])).toBe(false);
    expect(inArea("app", ["post"])).toBe(false);
    expect(inArea("app", ["offer"])).toBe(false);
    // deleting the account is never behind anything
    expect(inArea("free-quiz", ["delete-account"])).toBe(true);
    expect(inArea("free-offer", ["settings"])).toBe(true);
  });

  // THE DOOR (lib/elite/free-door.ts): asked once, of a new free account
  // that has not taken the quiz; never of anyone who is in the free app.
  it("shows the door's code screen once, to a new free account only", () => {
    const email = "marcus@example.com";
    expect(doorDue({ stage: "quiz", email, passed: "" })).toBe(true);
    expect(doorDue({ stage: "quiz", email, passed: null })).toBe(true);
    // "I don't have a code" is remembered on this phone for that account
    expect(doorDue({ stage: "quiz", email, passed: email })).toBe(false);
    expect(doorDue({ stage: "quiz", email, passed: " Marcus@Example.com " })).toBe(false);
    // another account on the same phone is asked for itself
    expect(doorDue({ stage: "quiz", email: "kai@example.com", passed: email })).toBe(true);
    // in the free app (came in by a code, or finished the quiz), at the
    // offer, or where the quiz cannot be stored: never
    for (const stage of ["ready", "offer", "web", null, undefined] as const) expect(doorDue({ stage, email, passed: "" }), String(stage)).toBe(false);
  });

  it("after a quiz taken later, the screen opens the offer itself; a new player's is the gatekeeper's", () => {
    expect(quizWasLater({ kind: "free", stage: "ready" })).toBe(true);
    expect(quizWasLater({ kind: "free", stage: "offer" })).toBe(false);
    expect(quizWasLater({ kind: "free", stage: "quiz" })).toBe(false);
    expect(quizWasLater({ kind: "ok", social: true })).toBe(false);
    expect(quizWasLater(null)).toBe(false);
  });

  it("the Train tab's lock joins straight away, for $29 a month (Dec 1 2026)", () => {
    const cover = trainCover({ member: false, area: null, price: "$29 a month" });
    expect(cover?.title).toBe("A week built around your game.");
    expect(cover?.action).toBe("Join for $29 a month");
    expect(cover?.week.line).toBe("4 to 6 sessions planned around what holds you back.");
    // never for a member; with answers it names their own area and sessions
    expect(trainCover({ member: true, area: null })).toBeNull();
    const rated = trainCover({ member: false, area: "Weak foot", sessions: 6 });
    expect(rated?.title).toBe("A week built around your weak foot.");
    expect(rated?.week.line).toBe("6 sessions planned around what holds you back.");
    expect(rated?.action).toBe("Join Strive Elite");
  });


  it("Send my link shares the code to type and the link; an older server's link alone still works", () => {
    const link = "https://thestriveapp.com/join?ref=ABCD2345";
    const text = friendShareText({ code: "ABCD2345", link });
    expect(text).toMatch(/\nhttps:\/\/thestriveapp\.com\/join\?ref=ABCD2345$/);
    expect(inviteShare({ invite: link, inviteText: text })).toEqual({ message: text });
    expect(inviteShare({ invite: link })).toEqual({ url: link });
    // what is shared is what the door reads: the whole pasted invite works
    expect(doorCodeFrom(text)).toEqual({ code: "ABCD2345", kind: "friend" });
  });

  // THE CLOCK LEFT RUNNING: one notification the phone gives itself.
  it("the clock's own notice: once, at 1h 30m, only with notifications already allowed", () => {
    const started = Date.UTC(2026, 10, 26, 21, 0, 0);
    const at = started + 90 * 60_000;
    expect(clockNudgeAt({ startedMs: started, finished: false, allowed: true, nowMs: started })).toBe(at);
    expect(clockNudgeAt({ startedMs: started, finished: false, allowed: true, nowMs: started + 60 * 60_000 })).toBe(at);
    // never asked for: with notifications not allowed there is none
    expect(clockNudgeAt({ startedMs: started, finished: false, allowed: false, nowMs: started })).toBeNull();
    // the finish photo is taken, or there is no clock: taken back
    expect(clockNudgeAt({ startedMs: started, finished: true, allowed: true, nowMs: started })).toBeNull();
    expect(clockNudgeAt({ startedMs: null, finished: false, allowed: true, nowMs: started })).toBeNull();
    // a clock opened after 1h 30m is never told about the past
    expect(clockNudgeAt({ startedMs: started, finished: false, allowed: true, nowMs: at })).toBeNull();
    expect(clockNudgeAt({ startedMs: started, finished: false, allowed: true, nowMs: at + 5 * 60_000 })).toBeNull();
    // a tap opens the clock, for whoever has the free app, and nothing else does
    expect(localRoute("free", { url: undefined, topic: undefined, open: LOCAL_CLOCK })).toBe("/post");
    expect(localRoute("app", { url: undefined, topic: undefined, open: LOCAL_CLOCK })).toBeNull();
    expect(localRoute("free", { url: "/log", topic: "friends" })).toBeNull();
    expect(localRoute("free", { url: undefined, topic: undefined, open: "settings" })).toBeNull();
    // what the phone hands over for it, as the notifications library shapes it
    expect(tappedNotice({ notification: { request: { content: { data: { open: "clock" } }, trigger: { type: "date" } } } }).open).toBe("clock");
  });

  it("lets someone signed out join free, and nothing else", () => {
    expect(inArea("sign-in", ["sign-in"])).toBe(true);
    expect(inArea("sign-in", ["join", "[step]"])).toBe(true);
    expect(inArea("sign-in", ["offer"])).toBe(false);
    expect(inArea("sign-in", ["(free)"])).toBe(false);
    expect(JOIN_STEPS[0]).toBe("age"); // the birthday first: nothing is typed by someone under 13
    expect(isJoinStep("agree")).toBe(true);
    expect(isJoinStep("offer")).toBe(false);
    // the zip code (111): one optional screen before the agreement, only
    // once the server can store it
    expect(joinSteps(true)).toEqual(["age", "name", "contact", "zip", "agree"]);
    expect(joinSteps(false)).toEqual(["age", "name", "contact", "agree"]);
    expect(inArea("free", ["friend", "zip"])).toBe(true);
    expect(inArea("free", ["friend", "suggested"])).toBe(true);
  });

  it("keeps account pages reachable and lets building finish", () => {
    expect(inArea("app", ["(tabs)"])).toBe(true);
    expect(inArea("app", ["session", "[n]"])).toBe(true);
    // a course is one tap from the Courses tab, and only inside the app
    expect(inArea("app", ["course", "[slug]"])).toBe(true);
    expect(inArea("gate", ["course", "[slug]"])).toBe(false);
    expect(inArea("agreement", ["course", "[slug]"])).toBe(false);
    expect(inArea("app", ["onboarding"])).toBe(false);
    expect(inArea("app", ["onboarding", "building"])).toBe(true);
    expect(inArea("gate", ["onboarding", "building"])).toBe(true);
    expect(inArea("gate", ["delete-account"])).toBe(true);
    expect(inArea("agreement", ["settings"])).toBe(true);
    expect(inArea("agreement", ["(tabs)"])).toBe(false);
    expect(inArea("sign-in", ["settings"])).toBe(false);
    expect(inArea("onboarding", ["onboarding", "gender"])).toBe(true);
  });
});

describe("a drill's tiles", () => {
  it("reads the coach's words by the set timer's rules", () => {
    expect(repsTiles("3 x 1 min, rest 30 sec")).toEqual([
      { big: "3 × 1 min", small: "sets" },
      { big: "30 sec", small: "rest between" },
    ]);
    expect(repsTiles("3 x 10 reps, rest 30 sec")).toEqual([
      { big: "3 × 10 reps", small: "sets" },
      { big: "30 sec", small: "rest between" },
    ]);
    expect(repsTiles("3 x 90 sec, rest 30 sec")[0].big).toBe("3 × 1 min 30 sec");
    expect(repsTiles("5 mins")).toEqual([{ big: "5 min", small: "one set" }]);
    // words it cannot time are shown exactly as written
    expect(repsTiles("Until it feels easy", 6)).toEqual([
      { big: "Until it feels easy", small: "what to do" },
      { big: "6 min", small: "about this long" },
    ]);
    expect(drillEyebrow("skill", 1, 3)).toBe("Drill 2 of 3");
    expect(drillEyebrow("warmup", -1, 3)).toBe("Warm-up");
  });
});

describe("the quiz screens", () => {
  const member = quizStepIds({ state: { kind: "onboarding" }, quizOwed: null });
  const free = quizStepIds({ state: { kind: "free", stage: "quiz" }, quizOwed: null });

  it("are the website's questions for a member, in its order", () => {
    expect(member).toEqual(QUIZ_STEPS.map((s) => s.id));
    expect(quizStepIds(null)).toEqual(member);
    expect(isStep("photo", member)).toBe(false);
    expect(isStep("gender", member)).toBe(true);
    expect(isStep(undefined, member)).toBe(false);
    expect(nextStepId("gender", member)).toBe("age");
    expect(nextStepId("parent", member)).toBeNull();
    expect(stepPosition("age", member)).toEqual({ index: 1, total: QUIZ_STEPS.length });
  });

  it("are the same quiz for a free account, minus what only a member is asked", () => {
    expect(free).toEqual(FREE_STEPS.map((s) => s.id));
    // a tap instead of a typed age and typed goals; the parent is a member's
    expect(free).toContain("grade");
    expect(free).toContain("aim");
    expect(free).not.toContain("age");
    expect(free).not.toContain("goals");
    expect(free).not.toContain("parent");
    // every other screen is the member's own
    const own = new Set(["grade", "aim"]);
    expect(free.filter((s) => !own.has(s)).every((s) => member.includes(s))).toBe(true);
    expect(nextStepId(free[free.length - 1], free)).toBeNull();
  });

  it("asks a member who took it while free only what is still owed", () => {
    const owed = quizStepIds({ state: { kind: "onboarding" }, quizOwed: ["parent"] });
    expect(owed).toEqual(["parent"]);
    expect(stepPosition("parent", owed)).toEqual({ index: 0, total: 1 });
    // nothing owed at all: the door builds the week at once
    expect(quizStepIds({ state: { kind: "onboarding" }, quizOwed: [] })).toEqual([]);
  });

  it("the phone answers a username's shape with the website's own rule", () => {
    expect(normalizeUsername(" @Marcus.B ")).toBe("marcus.b");
    expect(usernameProblem("marcus.b")).toBeNull();
    expect(USERNAME_MESSAGES[usernameProblem("ab")!]).toMatch(/at least 3/);
    expect(usernameProblem("strive.official")).toBe("reserved");
  });
});

describe("the tabs", () => {
  it("are the server's, in its order, with Courses between Week and You", () => {
    expect(APP_TABS.map((t) => t.key)).toEqual(["home", "week", "courses", "you"]);
    expect(APP_TABS.map((t) => t.route)).toEqual(["index", "week", "courses", "you"]);
  });

  // Dec 1 2026: a free player has Train too, covered by Strive Elite, and the
  // app still opens on Friends
  it("are five for a free player: Friends, Train, Week, Clubs, You (Friends first, Dec 1 2026)", () => {
    const free = oneAppTabBar(false);
    expect(free.map((t) => t.label)).toEqual(["Friends", "Train", "Week", "Crews", "You"]);
    expect(free.map((t) => t.route)).toEqual(["friends", "train", "my-week", "clubs", "me"]);
    expect(areaHome("free")).toBe("/(free)/friends");
  });
});

// Coach Yinka, Nov 24 2026: "pro should just add tabs" (after "why would
// they lose friends when they upgrade"). lib/elite/one-app.ts.
describe("one app: Strive Elite adds a tab and takes nothing away", () => {
  const set = { username: "marcus.b", hasPhoto: true, photoUrl: null, steps: [], ideas: [] };
  const pro = { kind: "ok", social: true } as const;

  it("a Pro member who came through the free app stays in the same tabs", () => {
    expect(areaFor(true, pro, set)).toBe("free");
    // a member with no free app behind them keeps the member app
    expect(areaFor(true, { kind: "ok" }, set)).toBe("app");
    expect(hasTrain(pro)).toBe(true);
    expect(hasTrain({ kind: "ok" })).toBe(false);
    expect(hasTrain({ kind: "free", stage: "ready" })).toBe(false);
  });

  it("their bar is the free bar: every tab, same order, same screen; Strive Elite opens Train", () => {
    const free = oneAppTabBar(false);
    const withPro = oneAppTabBar(true);
    expect(withPro.map((t) => t.label)).toEqual(["Friends", "Train", "Week", "Crews", "You"]);
    expect(withPro).toEqual(free);
    // an iPhone tab bar holds five: a sixth would hide a tab under "More"
    expect(withPro.length).toBeLessThanOrEqual(5);
    for (const t of withPro) expect(ONE_APP_ROUTE[t.key]).toBe(`/(free)/${t.route}`);
  });

  it("their Friends, Week, Clubs and You load the same data a free player's do", () => {
    // the fault the first preview showed: those tabs asked "is this a free
    // account?" before loading, and a Pro member got four empty screens
    expect(hasFreeApp(pro)).toBe(true);
    expect(hasFreeApp(pro, "ready")).toBe(true);
    expect(hasFreeApp({ kind: "free", stage: "ready" }, "ready")).toBe(true);
    expect(hasFreeApp({ kind: "free", stage: "offer" }, "ready")).toBe(false);
    expect(hasFreeApp({ kind: "free", stage: "offer" })).toBe(true);
    // a member with no free app behind them has none of it
    expect(hasFreeApp({ kind: "ok" })).toBe(false);
    expect(hasFreeApp(null)).toBe(false);
  });

  it("they open on Train; a free player opens on Friends", () => {
    expect(areaHome("free", true)).toBe("/(free)/train");
    expect(areaHome("free", false)).toBe("/(free)/friends");
    expect(homeOf(pro)).toBe("/(free)/train");
    expect(homeOf({ kind: "free", stage: "ready" })).toBe("/(free)/friends");
    expect(homeOf({ kind: "ok" })).toBe("/");
  });

  it("what Train opens (a session, the drop, extra work, a course, the Inbox) is theirs, and only theirs", () => {
    for (const seg of ["session", "drop", "extra", "checkin", "course", "inbox"]) {
      expect(inArea("free", [seg], true), seg).toBe(true);
      expect(inArea("free", [seg], false), seg).toBe(false);
    }
    // everything the free app had is still one tap away
    for (const seg of ["(free)", "post", "club", "settings"]) expect(inArea("free", [seg], true), seg).toBe(true);
  });

  it("their notices open the right tab: the week on Train, a friend on Friends, a medal on You", () => {
    expect(pushRoute("free", "/dashboard", "week", true)).toBe("/(free)/train");
    expect(pushRoute("free", "/homework", "week", true)).toBe("/(free)/train");
    expect(pushRoute("free", "/log", "friends", true)).toBe("/(free)/friends");
    expect(pushRoute("free", "/log/week", undefined, true)).toBe("/(free)/my-week");
    expect(pushRoute("free", "/you", undefined, true)).toBe("/(free)/me");
    expect(pushRoute("free", "/courses/keep-it-up", undefined, true)).toBe("/course/keep-it-up");
    expect(pushRoute("free", undefined, undefined, true)).toBe("/(free)/train");
    // a free player's notices are unchanged
    expect(pushRoute("free", "/dashboard", "week", false)).toBe("/(free)/friends");
  });
});

describe("a tapped notification", () => {
  const CLUB = "22222222-2222-4222-8222-222222222222";
  it("opens where the person lives", () => {
    expect(pushRoute("app", "/dashboard")).toBe("/");
    expect(pushRoute("free", "/log")).toBe("/(free)/friends");
    expect(pushRoute("free", undefined)).toBe("/(free)/friends");
    expect(pushRoute(null, "/log")).toBe("/");
  });
  it("opens the club itself for a club's session or game, in the free app only", () => {
    expect(pushRoute("free", `/log/club/${CLUB}`)).toBe(`/club/${CLUB}`);
    expect(pushRoute("app", `/log/club/${CLUB}`)).toBe("/");
    expect(pushRoute("free-offer", `/log/club/${CLUB}`)).toBe("/offer");
  });
  it("opens the screen the notice is about", () => {
    // a new week, a reminder: Home. A medal: You. The week itself: Week.
    expect(pushRoute("app", "/dashboard", "week")).toBe("/");
    expect(pushRoute("app", "/you", "week")).toBe("/you");
    expect(pushRoute("app", "/homework", "week")).toBe("/week");
    expect(pushRoute("app", "/courses/keep-it-up")).toBe("/course/keep-it-up");
    expect(pushRoute("free", "/log/week", "friends")).toBe("/(free)/my-week");
    expect(pushRoute("free", "/log/clubs", "clubs")).toBe("/(free)/clubs");
  });
  it("opens the Inbox for anything from the coach: the note is read there", () => {
    expect(pushRoute("app", "/messages", "coach")).toBe("/inbox");
    expect(pushRoute("app", "/film", "coach")).toBe("/inbox");
    expect(pushRoute("app", "/dashboard", "coach")).toBe("/inbox");
    expect(pushRoute("app", "/messages")).toBe("/inbox");
    // a topic the app does not know changes nothing
    expect(pushRoute("app", "/dashboard", "sales")).toBe("/");
    expect(pushRoute("app", "/dashboard", 7)).toBe("/");
  });
  it("never jumps a gate: someone not in the app yet is sent where they belong", () => {
    for (const area of ["sign-in", "agreement", "onboarding", "gate", "profile", "free-quiz", "free-offer"] as const) {
      expect(pushRoute(area, "/messages", "coach"), area).toBe(areaHome(area));
      expect(pushRoute(area, "/you", "week"), area).toBe(areaHome(area));
    }
  });
  it("the Inbox belongs to the member app, and to nobody else", () => {
    expect(inArea("app", ["inbox"])).toBe(true);
    expect(inArea("free", ["inbox"])).toBe(false);
    expect(inArea("gate", ["inbox"])).toBe(false);
    expect(inArea("agreement", ["inbox"])).toBe(false);
    expect(inArea("sign-in", ["inbox"])).toBe(false);
  });
  it("reads the address and the topic from Apple's own payload", () => {
    const res = (trigger: unknown, data?: unknown) => ({ notification: { request: { trigger, content: { data } } } });
    expect(tappedNotice(res({ type: "push", payload: { aps: {}, url: "/you", topic: "week", kind: "earned" } }))).toEqual({ url: "/you", topic: "week" });
    // the library's own data, when a relay filled it
    expect(tappedNotice(res({ type: "push", payload: null }, { url: "/log", topic: "friends" }))).toEqual({ url: "/log", topic: "friends" });
    // a local notification, or nothing at all
    expect(tappedNotice(res(null))).toEqual({ url: undefined, topic: undefined });
    expect(tappedNotice(null)).toEqual({ url: undefined, topic: undefined });
    expect(tappedNotice({})).toEqual({ url: undefined, topic: undefined });
  });
  it("never opens anything else an address asks for", () => {
    for (const url of ["/log/club/../settings", "/log/club/abc", `https://evil.example/log/club/${CLUB}`, `/log/club/${CLUB}/manage`, 7, null]) {
      expect(pushRoute("free", url), String(url)).toBe("/(free)/friends");
    }
  });
});

describe("the one upgrade prompt: the Train tab's cover", () => {
  const base = { member: false, area: "Weak foot", price: "$29 a month" };

  it("has one place in the whole free app", () => {
    expect(UPGRADE_CARD_PLACES).toEqual(["train"]);
    expect(trainCover(base)).not.toBeNull();
    expect(trainCover({ ...base, place: "week" })).toBeNull();
  });

  it("says what a week would be, with the price it was sent and no pressure or invented number", () => {
    const c = trainCover(base)!;
    expect(c.title).toMatch(/weak foot/);
    expect(c.action).toBe("Join for $29 a month");
    expect(c.cancel).toBe("Cancel anytime.");
    const said = JSON.stringify({ ...c, action: null });
    expect(said).not.toMatch(/\$|%|only|last chance|hurry|limited|guarantee|\bAI\b|automated|algorithm|\u2014/i);
  });
});

describe("the first-run tour", () => {
  it("is three cards: friends, the board, the first post", () => {
    expect(FREE_TOUR.map((c) => c.key)).toEqual(["friends", "board", "post"]);
    expect(FREE_TOUR[0].extra).toBe("Send my link");
  });

  it("the friends are the coaches, with their own photos (never a player's)", () => {
    expect(TOUR_FRIENDS.map((f) => f.name)).toEqual(["Yinka", "Gary"]);
    expect(TOUR_ACCEPTED.name).toBe("Gary");
    expect(TOUR_BOARD.friends.map((f) => f.key).sort()).toEqual(["gary", "yinka"]);
  });

  it("one session moves you up the board past exactly one friend", () => {
    expect(tourBoard(TOUR_BOARD.youFrom).findIndex((r) => r.you)).toBe(2);
    expect(tourBoard(TOUR_BOARD.youTo).findIndex((r) => r.you)).toBe(1);
    expect(tourPassed(TOUR_BOARD.youFrom, TOUR_BOARD.youTo)).toEqual(["Yinka"]);
    // a tie keeps the friend in front: passing means getting ahead
    expect(tourBoard(125).findIndex((r) => r.you)).toBe(2);
  });

  it("the clock reads the way the clock reads", () => {
    expect(clockFace(0)).toBe("0:00");
    expect(clockFace(45 * 60)).toBe("45:00");
    expect(clockFace(3 * 60 + 7)).toBe("3:07");
    expect(clockFace(3600 + 65)).toBe("1:01:05");
  });

  it("shows once per account on this phone, and only to a free player", () => {
    expect(tourDue({ free: true, email: "a@b.co", seen: "" })).toBe(true);
    expect(tourDue({ free: true, email: "A@b.co", seen: "a@b.co" })).toBe(false);
    expect(tourDue({ free: true, email: "c@d.co", seen: "a@b.co" })).toBe(true);
    expect(tourDue({ free: false, email: "a@b.co", seen: "" })).toBe(false);
    expect(tourDue({ free: true, email: "", seen: "" })).toBe(false);
  });
});

describe("the first look at Clubs", () => {
  it("is three cards: start your club, win the week, champs of the week", () => {
    expect(CLUBS_TOUR.map((c) => c.key)).toEqual(["club", "matchup", "mvp", "champs"]);
    expect(CLUBS_TOUR[0].line).toContain(`Up to ${CLUB_CAP} players.`);
  });

  it("your club pulls ahead, and the line names the club that is up", () => {
    expect(TOUR_MATCHUP.youTo).toBeGreaterThan(TOUR_MATCHUP.themTo);
    expect(tourAheadLine(84, 72)).toBe(`${TOUR_CLUB.name} is up 12 minutes per player.`);
    expect(tourAheadLine(58, 66)).toBe(`${TOUR_RIVAL.name} is up 8 minutes per player.`);
    expect(tourAheadLine(70, 71)).toBe(`${TOUR_RIVAL.name} is up 1 minute per player.`);
    expect(tourAheadLine(70, 70)).toBe("It's tied.");
  });

  it("the champs notification is the app's own, word for word", () => {
    const real = clubChampsNotice({ club: TOUR_CLUB.name, clubId: TOUR_CLUB.id, other: TOUR_RIVAL.name, gap: TOUR_MATCHUP.youTo - TOUR_MATCHUP.themTo, weekMonday: "2026-11-30" });
    expect(tourChampsNotice()).toEqual({ title: real.title, body: real.body });
    expect(tourChampsNotice().title).toBe("RENEGADOS FC IS STRIVE CHAMPS OF THE WEEK");
  });

  it("names Coach Gary as the club's MVP of the week", () => {
    expect(tourMvp()).toEqual({ title: "Gary is Renegados FC's MVP of the week", body: "6h 10m last week. Most in the crew." });
    expect(clubMvpLine({ first: "Kai", club: "Sunday Pickup", minutes: 45 }).body).toBe("45m last week. Most in the crew.");
    expect(clubMvpLine({ first: "Kai", club: "Sunday Pickup", minutes: 120 }).body).toBe("2h last week. Most in the crew.");
  });

  it("shows once per account on this phone", () => {
    expect(clubsTourDue({ email: "a@b.co", seen: "" })).toBe(true);
    expect(clubsTourDue({ email: "A@b.co", seen: "a@b.co" })).toBe(false);
    expect(clubsTourDue({ email: "", seen: "" })).toBe(false);
  });
});

describe("a course's clips", () => {
  const step = (id: string, video: string | null) => ({
    id,
    kind: "drill" as const,
    title: id,
    tag: null,
    cue: null,
    passMark: null,
    blocks: [],
    video,
    poster: null,
    download: null,
  });
  const course: Pick<AppCourse, "levels"> = {
    levels: [
      { no: 1, label: "Level 1", name: "One touch", steps: [step("a", "https://x/a.mp4"), step("page", null), step("b", "https://x/b.mp4")] },
      { no: 2, label: "Level 2", name: null, steps: [step("c", "https://x/c.mp4")] },
    ],
  };
  const order = clipOrder(course);

  it("are the steps with a clip, in the course's order, however the list reports them", () => {
    expect(order).toEqual(["a", "b", "c"]);
    expect(clipsInView(order, ["c", "page", "b"])).toEqual(["b", "c"]);
    expect(clipsInView(order, [])).toEqual([]);
  });

  it("play one at a time: the top one on screen when demos play on their own", () => {
    expect(liveClip({ autoplay: true, picked: undefined, inView: ["b", "c"] })).toBe("b");
    expect(liveClip({ autoplay: true, picked: undefined, inView: [] })).toBeNull();
  });

  it("stay still until tapped when demos are switched off", () => {
    expect(liveClip({ autoplay: false, picked: undefined, inView: ["b", "c"] })).toBeNull();
    const picked = pickedAfterTap(null, "c");
    expect(liveClip({ autoplay: false, picked, inView: ["b", "c"] })).toBe("c");
  });

  it("a tap plays that clip, a tap on the live one pauses it", () => {
    expect(pickedAfterTap("b", "c")).toBe("c");
    expect(pickedAfterTap("b", "b")).toBeNull();
    expect(liveClip({ autoplay: true, picked: null, inView: ["b", "c"] })).toBeNull();
  });

  it("a tapped clip plays while it is on screen, then the setting decides again", () => {
    expect(pickedAfterScroll("c", ["b", "c"])).toBe("c");
    expect(pickedAfterScroll("c", ["a"])).toBeUndefined();
    // a pause by hand lasts until what is on screen changes
    expect(pickedAfterScroll(null, ["a"])).toBeUndefined();
    expect(pickedAfterScroll(undefined, ["a"])).toBeUndefined();
  });

  it("are asked for by the course's slug", () => {
    expect(APP_API.courses).toBe("/api/app/courses");
    expect(appCoursePath("keep-it-up")).toBe("/api/app/courses/keep-it-up");
    expect(appCoursePath("a b/../c")).toBe("/api/app/courses/a%20b%2F..%2Fc");
  });
});


// The Week tab (Nov 24 2026, Coach Yinka on build 7: five equal cards,
// "I don't think that screen is super addicting"): the week is a path with
// one big card, the session it is waiting on.
describe("the Week tab's path", () => {
  const drillOf = (id: string, minutes: number, completed: boolean): AppDrill => ({
    id,
    title: id,
    name: id,
    kind: "skill",
    kindLabel: "Drill",
    reps: "3 x 1 min",
    how: "",
    notes: null,
    minutes,
    trained: completed ? minutes : 0,
    video: null,
    poster: `https://example.test/${id}.jpg`,
    completed,
  });
  const session = (n: number, done: number, total = 4, extra = false): AppSession => {
    const drills = Array.from({ length: total }, (_, i) => drillOf(`s${n}d${i}`, 5, i < done));
    return { n, name: extra ? "Extra session" : `Session ${n}`, extra, headline: "Weak foot and passing", image: null, minutesTotal: total * 5, done, total, complete: done === total, drills };
  };
  const week = (sessions: AppSession[], current: number | null) => ({ sessions, current });

  it("a finished session is done, the one the week waits on is next, the rest are ahead", () => {
    const rows = weekRows(week([session(1, 4), session(2, 4), session(3, 0), session(4, 0)], 3));
    expect(rows.map((r) => r.state)).toEqual(["done", "done", "next", "open"]);
    // one big card, never two
    expect(rows.filter((r) => r.state === "next")).toHaveLength(1);
  });

  it("the line is gold as far as the player has got, and stops at both ends", () => {
    const rows = weekRows(week([session(1, 4), session(2, 4), session(3, 0), session(4, 0)], 3));
    expect(rows.map((r) => [r.lineAbove, r.lineBelow])).toEqual([
      [null, "gold"],
      ["gold", "gold"],
      ["gold", "grey"],
      ["grey", null],
    ]);
  });

  it("a session done out of order is still done, and nothing is marked as missed", () => {
    const rows = weekRows(week([session(1, 4), session(2, 0), session(3, 4), session(4, 0)], 2));
    expect(rows.map((r) => r.state)).toEqual(["done", "next", "done", "open"]);
    const words = JSON.stringify([rows.map((r) => rowLine(r.s, r.state)), weekSummary(week([session(1, 4), session(2, 0)], 2))]);
    expect(words).not.toMatch(/miss|late|behind|overdue|streak|%/i);
  });

  it("a finished week has no big card", () => {
    expect(weekRows(week([session(1, 4), session(2, 4)], null)).map((r) => r.state)).toEqual(["done", "done"]);
  });

  it("the summary counts the plan and the minutes ticked off, extra work included", () => {
    expect(weekSummary(week([session(1, 0), session(2, 0)], 1))).toBe("2 sessions this week");
    expect(weekSummary(week([session(1, 4), session(2, 1), session(3, 0)], 2))).toBe("1 of 3 sessions done · 25 min trained");
    expect(weekSummary(week([session(1, 4), session(2, 4)], null))).toBe("All 2 sessions done · 40 min trained");
    expect(weekSummary(week([session(1, 0)], 1))).toBe("1 session this week");
    // an extra session adds minutes, never a session to the plan's count
    expect(weekSummary(week([session(1, 4), session(2, 0), session(3, 4, 4, true)], 2))).toBe("1 of 2 sessions done · 40 min trained");
    expect(weekMinutesDone([session(1, 2), session(2, 4)])).toBe(30);
  });

  it("the big card says Start, or Continue once a drill of it is done", () => {
    expect(nextCard(session(3, 0))).toEqual({ eyebrow: "Up next", line: "4 drills · 20 min", button: "Start" });
    expect(nextCard(session(3, 1))).toEqual({ eyebrow: "Keep going", line: "1 of 4 drills done · 20 min", button: "Continue" });
    expect(nextCard(session(3, 0, 1)).line).toBe("1 drill · 5 min");
  });

  it("shows five drill stills at most, then how many more", () => {
    expect(nextStills(session(3, 1)).more).toBe(0);
    const big = nextStills(session(3, 2, 8));
    expect(big.stills).toHaveLength(NEXT_STILLS);
    expect(big.more).toBe(3);
    expect(big.stills.map((d) => d.done)).toEqual([true, true, false, false, false]);
  });

  it("the other rows carry what the session works on", () => {
    expect(rowLine(session(1, 4), "done")).toBe("Weak foot and passing · 20 min");
    expect(rowLine(session(4, 0), "open")).toBe("Weak foot and passing · 4 drills · 20 min");
    expect(rowLine({ ...session(4, 0), headline: null }, "open")).toBe("4 drills · 20 min");
  });
});

// Session tracking (Nov 24 2026, Coach Yinka: "absolutely and utterly on
// point"). A tick is kept on the phone and sent until the server answers;
// it is never taken back off the screen because the signal dropped, and
// never counted as saved when it is not.
describe("a drill ticked on the phone", () => {
  const d = (id: string, minutes: number, completed: boolean): AppDrill => ({
    id, title: id, name: id, kind: "skill", kindLabel: "Drill", reps: "", how: "", notes: null, minutes, trained: completed ? minutes : 0, video: null, poster: null, completed,
  });
  const serverWeek = (): AppWeek => {
    const s1 = [d("a", 5, true), d("b", 6, true)];
    const s2 = [d("c", 7, false), d("e", 8, false)];
    const session = (n: number, drills: AppDrill[]): AppSession => {
      const done = drills.filter((x) => x.completed).length;
      return { n, name: `Session ${n}`, extra: false, headline: null, image: null, minutesTotal: drills.reduce((a, x) => a + x.minutes, 0), done, total: drills.length, complete: done === drills.length, drills };
    };
    return {
      week: 3, range: null, focus: null, sessions: [session(1, s1), session(2, s2)], current: 2, planCount: 2, sessionsLeft: 1, weekDone: false,
      oneMore: null, nextWeekLine: "", dropLine: "", lastWeekLine: null, ladder: [], totalMinutes: 100, onBreak: null, hasWall: true,
    };
  };

  it("the newest tap on a drill is the one that is sent", () => {
    let list: Tick[] = queueTick([], "c", true, 1);
    list = queueTick(list, "e", true, 2);
    list = queueTick(list, "c", false, 3);
    expect(list.map((t) => [t.id, t.completed])).toEqual([["e", true], ["c", false]]);
  });

  it("an unsent tick shows as done over the server's week, minutes and all", () => {
    const shown = overlay(serverWeek(), queueTick(queueTick([], "c", true, 1), "e", true, 2));
    expect(shown.sessions[1].complete).toBe(true);
    expect(shown.weekDone).toBe(true);
    expect(shown.totalMinutes).toBe(115);
    // and a refresh that brings the same server week back changes nothing
    expect(overlay(serverWeek(), queueTick(queueTick([], "c", true, 1), "e", true, 2))).toEqual(shown);
  });

  it("once the server holds it, laying the tick over again adds nothing twice", () => {
    const tick = queueTick([], "c", true, 1);
    const saved = { ...applyDone(serverWeek(), "c", true), totalMinutes: 107 };
    expect(overlay(saved, tick).totalMinutes).toBe(107);
    expect(overlay(saved, []).totalMinutes).toBe(107);
  });

  it("a tick carries the time the drill really took, and that is what it adds", () => {
    // drill c is planned at 7 minutes; it took 4m10s
    const shown = overlay(serverWeek(), queueTick([], "c", true, 1, 250));
    expect(shown.totalMinutes).toBe(104);
    expect(shown.sessions[1].drills[0]).toMatchObject({ completed: true, trained: 4 });
    // ticked off in a few seconds: done, and nothing added
    const quick = overlay(serverWeek(), queueTick([], "c", true, 1, 12));
    expect(quick.totalMinutes).toBe(100);
    expect(quick.sessions[1].drills[0]).toMatchObject({ completed: true, trained: 0 });
    // left open all night: capped at twice the plan
    expect(overlay(serverWeek(), queueTick([], "c", true, 1, 30000)).totalMinutes).toBe(114);
    // unticking a done drill takes back exactly what it had added
    expect(applyDone(shown, "c", false).totalMinutes).toBe(100);
  });

  it("no answer keeps the tick; only an answer removes it", () => {
    const list = queueTick([], "c", true, 1);
    const sent = list[0];
    expect(settle(list, sent, "retry")).toEqual([{ ...sent, tries: 1 }]);
    expect(settle(list, sent, "saved")).toEqual([]);
    expect(settle(list, sent, "refused")).toEqual([]);
  });

  it("a tap made while the first was on its way is kept whatever the answer", () => {
    const first = queueTick([], "c", true, 1)[0];
    const now = queueTick([first], "c", false, 2);
    expect(settle(now, first, "saved")).toEqual(now);
    expect(settle(now, first, "refused")).toEqual(now);
  });

  it("no signal, a busy server or a session being renewed mean send again", () => {
    for (const status of [0, 401, 408, 429, 500, 502, 503, 504]) expect(outcomeOf(status), String(status)).toBe("retry");
    for (const status of [400, 403, 404, 409, 422]) expect(outcomeOf(status), String(status)).toBe("refused");
  });

  it("waits a little longer each time, and never gives up", () => {
    expect([0, 1, 2, 3, 4, 5, 50].map(retryDelayMs)).toEqual([2000, 5000, 15000, 30000, 60000, 60000, 60000]);
  });

  it("reads back only well-formed ticks from the phone's storage", () => {
    expect(parseTicks(null)).toEqual([]);
    expect(parseTicks("not json")).toEqual([]);
    expect(parseTicks(JSON.stringify({ id: "c" }))).toEqual([]);
    expect(parseTicks(JSON.stringify([{ id: "c", completed: true, at: 5, tries: 9 }, { id: 1 }, null]))).toEqual([{ id: "c", completed: true, at: 5, tries: 0 }]);
  });

  it("says what is true about saving, in plain words", () => {
    for (const line of [UNSENT_LINE, REFUSED_LINE]) {
      expect(line).not.toMatch(/\u2014|sync|queue|outbox|error|server|retry/i);
      expect(line.endsWith(".")).toBe(true);
    }
  });
});

// Home's photo card (simulator, Nov 24 2026): a two-line headline with the
// goal under it pushed the small gold line up onto the clear part of the
// photo. The shade is worked out from where the words start.
describe("the shade under words on a photo", () => {
  it("is already dark where the words start, wherever that is", () => {
    for (const top of [0, 0.1, 0.22, 0.4, 0.55, 0.78, 0.95]) {
      const stops = wordsShade(top);
      const at = stops.find(([, alpha]) => alpha >= WORDS_DARK)!;
      // the dark part begins at or above the first word (never lower than 78% down)
      expect(at[0], String(top)).toBeLessThanOrEqual(Math.max(0.1, Math.min(0.78, top)) + 1e-9);
    }
  });
  it("only ever gets darker going down, and ends black", () => {
    for (const top of [0, 0.05, 0.3, 0.6, 0.9, 1]) {
      const stops = wordsShade(top);
      for (let i = 1; i < stops.length; i++) {
        expect(stops[i][0], String(top)).toBeGreaterThan(stops[i - 1][0]);
        expect(stops[i][1], String(top)).toBeGreaterThanOrEqual(stops[i - 1][1]);
      }
      expect(stops[0][1]).toBe(0);
      expect(stops[stops.length - 1][1]).toBe(1);
    }
  });
});

// The social half's pictures (Nov 24 2026: polished to the training loop).
describe("the social half's small rules", () => {
  it("a board bar is this player's time against the most on the board, and never nothing for someone who trained", () => {
    expect(barShare(195, 195)).toBe(1);
    expect(barShare(120, 240)).toBe(0.5);
    expect(barShare(1, 600)).toBe(BAR_MIN);
    expect(barShare(0, 600)).toBe(0);
    expect(barShare(30, 0)).toBe(0);
  });

  it("a matchup bar is this club's share of the two times, level at half, and never empties a side", () => {
    expect(matchupSplit(60, 60)).toBe(0.5);
    expect(matchupSplit(0, 0)).toBe(0.5);
    expect(matchupSplit(111, 99)).toBeCloseTo(111 / 210);
    expect(matchupSplit(500, 0)).toBe(0.94);
    expect(matchupSplit(0, 500)).toBe(0.06);
  });

  it("a record reads as the numbers a player says, from the plain line the server sends", () => {
    expect(recordShort("Weeks won: 3. Weeks lost: 1. Draws: 0.")).toBe("3-1");
    expect(recordShort("Games won: 4. Games lost: 1. Draws: 2.")).toBe("4-1-2");
    expect(recordShort("Weeks won: 0. Weeks lost: 0. Draws: 0.")).toBe("0-0");
    expect(recordShort("")).toBeNull();
    expect(recordShort(null)).toBeNull();
  });
});

describe("the version line in Settings", () => {
  it("names the version and the build, and leaves out what it does not know", async () => {
    const { versionLine } = await import("@/version");
    expect(versionLine("1.0.0", "9")).toBe("Strive Soccer 1.0.0 (9)");
    expect(versionLine("1.0.0", null)).toBe("Strive Soccer 1.0.0");
    expect(versionLine(undefined, " ")).toBe("Strive Soccer");
  });
});

// The training clock as the phone keeps it (src/clock-core.ts; the rules
// are lib/elite/training-clock.ts). It has to survive the app being closed
// and a field with no signal, and it never sends a length.
describe("the training clock on the phone", () => {
  const T = 1_800_000_000_000;
  const MIN = 60_000;
  const running: Clock = { owner: "m@example.com", start: { atMs: T, b64: "AAAA", uri: null }, finish: null, heard: false, post: null };
  const ready: Clock = { ...running, finish: { atMs: T + 47 * MIN, b64: "BBBB", uri: null } };

  it("comes back from storage whole, or not at all", () => {
    expect(parseClock(JSON.stringify(running))).toEqual(running);
    expect(parseClock(JSON.stringify(ready))).toEqual(ready);
    // the example build keeps where the picked photo is, not its bytes
    expect(parseClock(JSON.stringify({ ...running, start: { atMs: T, b64: null, uri: "file:///x.jpg" } }))?.start.uri).toBe("file:///x.jpg");
    for (const bad of [null, "", "nope", "{}", JSON.stringify({ ...running, owner: "" }), JSON.stringify({ ...running, start: { atMs: T } }), JSON.stringify({ ...running, start: { atMs: "soon", b64: "AAAA" } })]) {
      expect(parseClock(bad), String(bad)).toBeNull();
    }
    // a finish before its start is not a clock
    expect(parseClock(JSON.stringify({ ...running, finish: { atMs: T - 1, b64: "BBBB" } }))).toBeNull();
    expect(shotUri(running.start)).toBe("data:image/jpeg;base64,AAAA");
  });

  it("says where it stands: none, running, capped, expired, ready", () => {
    expect(clockView(null, T)).toEqual({ at: "none" });
    expect(clockView(running, T + 42 * MIN + 10_000)).toEqual({ at: "running", seconds: 42 * 60 + 10 });
    expect(clockView(running, T + 160 * MIN)).toEqual({ at: "capped", seconds: CLOCK_CAP_MINUTES * 60 });
    expect(clockView(running, T + 181 * MIN)).toEqual({ at: "expired" });
    // once both photos are taken the clock no longer moves, whatever time it is
    expect(clockView(ready, T + 500 * MIN)).toEqual({ at: "ready", minutes: 47, waiting: false });
  });

  it("a finished clock shows the time between the photos, never past the cap", () => {
    expect(readyMinutes(ready)).toBe(47);
    expect(readyMinutes({ ...ready, finish: { atMs: T + 170 * MIN, b64: "B", uri: null } })).toBe(CLOCK_CAP_MINUTES);
    expect(readyMinutes({ ...ready, finish: { atMs: T + 70_000, b64: "B", uri: null } })).toBe(1);
    expect(readyMinutes(running)).toBe(0);
  });

  it("the one button says where the clock stands", () => {
    expect(clockButton({ at: "none" })).toBe(CLOCK_WORDS.start);
    expect(clockButton({ at: "running", seconds: 5 })).toBe(CLOCK_WORDS.finishShort);
    expect(clockButton({ at: "capped", seconds: 9000 })).toBe(CLOCK_WORDS.finishShort);
    expect(clockButton({ at: "expired" })).toBe(CLOCK_WORDS.finishShort);
    expect(clockButton({ at: "ready", minutes: 47, waiting: false })).toBe(CLOCK_WORDS.postShort);
    expect([CLOCK_WORDS.start, CLOCK_WORDS.finishShort, CLOCK_WORDS.postShort]).toEqual(["Start training", "Finish my training", "Post my training"]);
  });

  it("tells the server the clock started only while that word can still arrive live", () => {
    expect(startWorthTelling(running, T + 5_000)).toBe(true);
    expect(startWorthTelling(running, T + CLOCK_LIVE_SECONDS * 1000)).toBe(true);
    expect(startWorthTelling(running, T + CLOCK_LIVE_SECONDS * 1000 + 1)).toBe(false);
    expect(startWorthTelling({ ...running, heard: true }, T + 5_000)).toBe(false);
    expect(startWorthTelling(ready, T + 5_000)).toBe(false);
    expect(startWorthTelling(null, T)).toBe(false);
    // every try lands inside the live window, the first at once
    expect(START_TELL_AT_MS[0]).toBe(0);
    expect(Math.max(...START_TELL_AT_MS)).toBeLessThan(CLOCK_LIVE_SECONDS * 1000);
  });

  it("sends the two times, when it was sent, and what the player chose: never a length", () => {
    expect(clockFields(ready, T + 48 * MIN, { kind: "training", caption: "  Weak foot only.  ", less: 10 })).toEqual({
      started: String(T),
      ended: String(T + 47 * MIN),
      sent: String(T + 48 * MIN),
      kind: "training",
      caption: "Weak foot only.",
      less: "10",
      // who sees it (Nov 30 2026): a post kept without one is Friends and clubs
      audience: "all",
      // the small photo's corner and the big photo (Dec 26 2026, 115): as before
      corner: "tr",
      lead: "finish",
    });
    expect(clockFields(ready, T + 48 * MIN, { kind: "training", caption: "", less: 0, corner: "bl", lead: "start" })).toMatchObject({ corner: "bl", lead: "start" });
    expect(clockFields(ready, T + 48 * MIN, { kind: "training", caption: "", less: 0, audience: "clubs" })?.audience).toBe("clubs");
    expect(clockFields(running, T, { kind: "training", caption: "", less: 0 })).toBeNull();
  });

  it("a post that could not be sent stays with the clock, through the app being closed", () => {
    const waiting: Clock = { ...ready, post: { kind: "gym", caption: "Legs.", less: 5, audience: "friends", corner: "bl", lead: "start" } };
    expect(parseClock(JSON.stringify(waiting))).toEqual(waiting);
    // a post kept by an older build has no audience: it reads as Friends and clubs
    expect(parseClock(JSON.stringify({ ...ready, post: { kind: "gym", caption: "Legs.", less: 5 } }))?.post?.audience).toBe("all");
    expect(parseClock(JSON.stringify({ ...ready, post: { kind: "gym", caption: "Legs.", less: 5, audience: "everyone" } }))?.post?.audience).toBe("all");
    expect(parseClock(JSON.stringify({ ...ready, post: { kind: "gym", caption: "Legs.", less: 5, audience: "public" } }))?.post?.audience).toBe("all");
    // it shows as waiting, at the time it will count
    expect(clockView(waiting, T + 500 * MIN)).toEqual({ at: "ready", minutes: 42, waiting: true });
    // a post is only ever waiting on a finished clock, and only a whole one is kept
    expect(parseClock(JSON.stringify({ ...running, post: waiting.post }))?.post).toBeNull();
    expect(parseClock(JSON.stringify({ ...ready, post: { kind: "nap", caption: "", less: 0 } }))?.post).toBeNull();
    // tried again soon, then every minute while the app is open
    expect([0, 1, 2, 3, 40].map(resendDelayMs)).toEqual([10_000, 30_000, 60_000, 60_000, 60_000]);
  });

  it("time can only come off a finished clock, five minutes a tap, never down to nothing", () => {
    expect(lessStep(47, 0, -1)).toBe(5);
    expect(lessStep(47, 5, -1)).toBe(10);
    expect(lessStep(47, 45, -1)).toBe(45); // 2 minutes left: no further
    expect(lessStep(47, 5, 1)).toBe(0);
    expect(lessStep(47, 0, 1)).toBe(0); // never adds time
    expect(lessStep(4, 0, -1)).toBe(0); // too short to take anything off
  });

  it("one tap goes to the camera only where a photo is the one thing to do next", () => {
    // the first clock ever shows how it works first
    expect(cameraFirst({ at: "none" }, false, CLOCK_MIN_SECONDS)).toBeNull();
    expect(cameraFirst({ at: "none" }, true, CLOCK_MIN_SECONDS)).toBe("start");
    // under a minute there is nothing to finish yet
    expect(cameraFirst({ at: "running", seconds: 30 }, true, CLOCK_MIN_SECONDS)).toBeNull();
    expect(cameraFirst({ at: "running", seconds: 60 }, true, CLOCK_MIN_SECONDS)).toBe("finish");
    expect(cameraFirst({ at: "capped", seconds: 9000 }, false, CLOCK_MIN_SECONDS)).toBe("finish");
    // nothing to photograph once both photos are taken, or it can no longer be timed
    expect(cameraFirst({ at: "ready", minutes: 47, waiting: false }, true, CLOCK_MIN_SECONDS)).toBeNull();
    expect(cameraFirst({ at: "expired" }, true, CLOCK_MIN_SECONDS)).toBeNull();
  });

  it("keeps a clock the server could not be reached for, and lets go of one it will never take", () => {
    for (const reason of ["short", "expired", "bad", "overlap", "day_cap"]) expect(refusalIsFinal(reason), reason).toBe(true);
    for (const reason of [null, undefined, "", "server", "offline", 7]) expect(refusalIsFinal(reason), String(reason)).toBe(false);
  });
});

describe("where you stand this week (Friends and Week)", () => {
  const row = (name: string, minutes: number, me = false) => ({ name, minutes, me });
  it("says the one thing a player cares about: how many of their own sessions beat the next friend up", () => {
    // a 1 hour session (4h over 4 days), 18 minutes back: one session does it
    const s = standingLine([row("Diego R.", 75), row("Marcus B.", 57, true), row("Kai T.", 30), row("Nico A.", 0)], 60);
    expect(s).toEqual({ strong: "You're 1 session away from beating Diego", rest: null });
    expect(standingSaid(s!)).toBe("You're 1 session away from beating Diego.");
    // the friend named is the next one up, never the leader two places away
    expect(standingLine([row("A One", 200), row("B Two", 90), row("Me", 60, true)], 60)!.strong).toBe("You're 1 session away from beating B");
    // a longer gap takes more sessions, and a shorter session takes more of them
    expect(standingLine([row("A One", 200), row("Me", 65, true)], 60)!.strong).toBe("You're 3 sessions away from beating A");
    expect(standingLine([row("A One", 200), row("Me", 65, true)], 45)!.strong).toBe("You're 4 sessions away from beating A");
    // no time yet: the same line, aimed at the closest friend with time
    expect(standingLine([row("Me", 0, true), row("Diego R.", 75), row("Kai T.", 20)], 60)!.strong).toBe("You're 1 session away from beating Kai");
  });
  it("a session is the player's own planned day, and beating means passing, not tying", () => {
    expect(sessionMinutes(45)).toBe(45);
    expect(sessionMinutes(0)).toBe(SESSION_FALLBACK_MINUTES);
    expect(sessionMinutes(null)).toBe(60);
    expect(sessionsToBeat(18, 60)).toBe(1);
    expect(sessionsToBeat(59, 60)).toBe(1);
    // exactly one session back: one session only ties, so it takes two
    expect(sessionsToBeat(60, 60)).toBe(2);
    expect(sessionsToBeat(0, 60)).toBe(1);
    // with no plan given, a session is one hour
    expect(standingLine([row("A One", 130), row("Me", 65, true)])!.strong).toBe("You're 2 sessions away from beating A");
  });
  it("in front: says so, and how close the next friend is", () => {
    expect(standingLine([row("Me", 90, true), row("Diego R.", 78), row("Kai T.", 0)], 60)).toEqual({ strong: "You're beating all your friends this week", rest: "Diego is 12m from catching you." });
    expect(standingLine([row("Me", 90, true), row("Diego R.", 78)], 60)).toEqual({ strong: "You're beating Diego this week", rest: "Diego is 12m from catching you." });
    // nobody else has time yet: nothing is said about anyone
    expect(standingLine([row("Me", 90, true), row("Kai T.", 0), row("Nico A.", 0)], 60)).toEqual({ strong: "You're beating all your friends this week", rest: null });
    expect(standingLine([row("Me", 60, true), row("Diego R.", 60)], 60)).toEqual({ strong: "You and Diego are tied", rest: "Your next session puts you in front." });
  });
  it("never says what a player has not done", () => {
    // nobody has trained, or no friends on the board: no line at all
    expect(standingLine([row("Me", 0, true), row("Diego R.", 0)], 60)).toBeNull();
    expect(standingLine([row("Me", 40, true)], 60)).toBeNull();
    expect(standingLine([], 60)).toBeNull();
    for (const board of [
      [row("Me", 0, true), row("Diego R.", 75), row("Kai T.", 0)],
      [row("Me", 10, true), row("Diego R.", 75), row("Kai T.", 0)],
      [row("Me", 90, true), row("Diego R.", 75), row("Kai T.", 0)],
    ]) {
      const said = standingSaid(standingLine(board, 60)!);
      expect(said).not.toMatch(/Kai|has not|hasn't|missed|behind|last|streak|\b(they|them|their)\b/i);
    }
  });
  it("the payoff: names the friend the player's own training just passed", () => {
    const before = [row("Diego R.", 75), row("Nico A.", 60), row("Me", 30, true)];
    expect(passedFriend(before, [row("Diego R.", 75), row("Nico A.", 60), row("Me", 70, true)])).toBe("Nico");
    // passed both: the one passed last is named
    expect(passedFriend(before, [row("Diego R.", 75), row("Nico A.", 60), row("Me", 90, true)])).toBe("Diego");
    // level is not passed; nothing on the first read; nothing when the player's time did not go up
    expect(passedFriend(before, [row("Diego R.", 75), row("Nico A.", 60), row("Me", 60, true)])).toBeNull();
    expect(passedFriend(null, before)).toBeNull();
    expect(passedFriend(before, [row("Diego R.", 75), row("Nico A.", 10), row("Me", 30, true)])).toBeNull();
    // a friend who was already behind is not "passed"
    expect(passedFriend([row("Kai T.", 10), row("Me", 30, true)], [row("Kai T.", 10), row("Me", 90, true)])).toBeNull();
  });
  it("right after your own training lands: a gold line, the friend passed named, else one of three", () => {
    const before = [row("Diego R.", 75), row("Nico A.", 60), row("Me", 30, true)];
    expect(landedLine(before, [row("Diego R.", 75), row("Nico A.", 60), row("Me", 70, true)], "2026-11-28")).toBe("You just passed Nico.");
    // time up, nobody passed: one of the three, with the minutes it added
    const kai = [row("Kai T.", 10), row("Me", 30, true)];
    const after = [row("Kai T.", 10), row("Me", 75, true)];
    expect(landedLines(45)).toEqual(["45m locked in. Excellent work.", "Posted. Keep outworking the competition.", "Another one in the books. Let's work."]);
    const said = landedLine(kai, after, "2026-11-28");
    expect(landedLines(45)).toContain(said);
    // held still: the same reads, the same line
    expect(landedLine(kai, after, "2026-11-28")).toBe(said);
    // every one of the three is reachable
    const seen = new Set<string>();
    for (let m = 31; m < 200; m++) seen.add(landedLine(kai, [row("Kai T.", 10), row("Me", m, true)], "2026-11-28")!.replace(/^\d+(h \d+m|h|m)/, "{t}"));
    expect(seen.size).toBe(3);
    // a player alone on the board still gets it
    expect(landedLine([row("Me", 0, true)], [row("Me", 20, true)], "2026-11-28")).toMatch(/20m locked in|Posted|in the books/);
    // nothing on the first read, nothing when the time did not go up
    expect(landedLine(null, after, "2026-11-28")).toBeNull();
    expect(landedLine(after, after, "2026-11-28")).toBeNull();
    expect(landedLine(after, kai, "2026-11-28")).toBeNull();
  });
});

// Coach Yinka, Nov 28 2026, from build 11: "When I post it should take me
// directly to the friends feed where I see my post." The post screen leaves
// a note; Friends takes it once.
describe("a post just went up", () => {
  it("Friends is told once, and only for a post from moments ago", () => {
    expect(takePosted(1_000)).toBe(false);
    markPosted(1_000);
    expect(takePosted(3_000)).toBe(true);
    // taken: opening Friends again does not replay it
    expect(takePosted(3_500)).toBe(false);
    // an old note (the app sat on the notifications ask for a minute) is dropped, not replayed later
    markPosted(10_000);
    expect(takePosted(10_000 + 60_000)).toBe(false);
    expect(takePosted(10_000 + 1_000)).toBe(false);
    // a phone whose clock went backwards never counts as fresh
    markPosted(50_000);
    expect(takePosted(40_000)).toBe(false);
  });
});

// "animations after posting and noises to actually make the vibe feel like
// the video": what the moment after a post shows (src/PostedMoment.tsx).
describe("the moment a post goes up", () => {
  const row = (name: string, minutes: number, me = false) => ({ name, minutes, me });
  const before = [row("Diego R.", 195), row("Nico A.", 150), row("Me", 120, true)];
  const after = [row("Diego R.", 195), row("Me", 165, true), row("Nico A.", 150)];
  const base = { minutes: 45, counted: true, before, after, weekMinutes: 165, friendsToday: 2, day: "2026-11-28" };

  it("a timed post: its minutes, the ring from where the week stood, the friend passed named", () => {
    const v = postedView(base);
    expect(v.added).toBe(45);
    // against the friend with the most time this week (Diego, 195), never a target
    expect(v.from).toBeCloseTo(120 / 195);
    expect(v.to).toBeCloseTo(165 / 195);
    expect(v.line).toBe("You just passed Nico.");
    expect(v.passed).toBe(true);
    expect(v.friends).toBe("2 friends trained today. See who put in work.");
  });
  it("nobody passed, or no board read yet: one of the three lines with the minutes, held still", () => {
    const lines = ["45m locked in. Excellent work.", "Posted. Keep outworking the competition.", "Another one in the books. Let's work."];
    const quiet = postedView({ ...base, before: null, after: null });
    expect(lines).toContain(quiet.line);
    expect(quiet.passed).toBe(false);
    expect(postedView({ ...base, before: null, after: null }).line).toBe(quiet.line);
    expect(lines).toContain(postedView({ ...base, after: before }).line);
  });
  it("a finished session's photo adds no minutes: the ring stays, and the line claims none", () => {
    const v = postedView({ ...base, counted: false, minutes: 22 });
    expect(v.added).toBe(0);
    expect(v.from).toBe(v.to);
    expect(v.line).toBe("Posted. Keep outworking the competition.");
    expect(v.line).not.toMatch(/\d/);
    expect(v.passed).toBe(false);
  });
  it("the ring is full on top of the board, never past full or under empty", () => {
    const top = [row("Diego R.", 195), row("Me", 500, true)];
    expect(postedView({ ...base, weekMinutes: 500, after: top }).to).toBe(1);
    expect(postedView({ ...base, weekMinutes: 20 }).from).toBe(0);
    // alone on the board with training: a full ring, nothing owed
    expect(postedView({ ...base, before: null, after: null }).to).toBe(1);
  });
  it("friends are only mentioned when one trained today", () => {
    expect(postedView({ ...base, friendsToday: 0 }).friends).toBeNull();
    expect(postedView({ ...base, friendsToday: 1 }).friends).toBe("1 friend trained today. See who put in work.");
  });
  it("the count starts at nothing, ends on the whole number, and never runs past it", () => {
    expect(countAt(45, 0)).toBe(0);
    expect(countAt(45, 1)).toBe(45);
    expect(countAt(45, 5)).toBe(45);
    expect(countAt(45, -1)).toBe(0);
    let last = 0;
    for (let k = 0; k <= 1.0001; k += 0.05) {
      const n = countAt(45, k);
      expect(n).toBeGreaterThanOrEqual(last);
      expect(n).toBeLessThanOrEqual(45);
      last = n;
    }
  });
  it("the beats come in order, and the whole moment is about three seconds", () => {
    expect(POSTED_BEATS.count).toBeLessThan(POSTED_BEATS.line);
    expect(POSTED_BEATS.count + POSTED_BEATS.countFor).toBeLessThanOrEqual(POSTED_BEATS.line);
    expect(POSTED_BEATS.line).toBeLessThan(POSTED_BEATS.friends);
    expect(POSTED_BEATS.friends).toBeLessThan(POSTED_BEATS.done);
    expect(POSTED_BEATS.done).toBeLessThanOrEqual(3500);
    expect(POSTED_BEATS.doneStill).toBeLessThan(POSTED_BEATS.done);
  });
});

// Nov 29 2026, Coach Yinka: "Make sure the props is on point", and "the most
// important piece is the moment after you post or logging on to see a
// friend's post. think tiktok or instagram".
describe("props, and the feed opening", () => {
  it("the count moves by one only when props really change, never under zero", () => {
    expect(nextProps({ count: 2, on: false }, true)).toEqual({ count: 3, on: true });
    expect(nextProps({ count: 3, on: true }, false)).toEqual({ count: 2, on: false });
    // a double tap on a post already given props changes nothing
    const on = { count: 3, on: true };
    expect(nextProps(on, true)).toBe(on);
    expect(nextProps({ count: 0, on: true }, false)).toEqual({ count: 0, on: false });
    // two quick taps end where they started
    expect(nextProps(nextProps({ count: 1, on: false }, true), false)).toEqual({ count: 1, on: false });
  });
  it("the player's own post says what friends gave it", () => {
    expect(ownPropsLine(0)).toBe("Your friends can see it now.");
    // no friends yet: it never says friends can see it
    expect(ownPropsLine(0, true)).toBe("Add a friend to share your training.");
    expect(ownPropsLine(2, true)).toBe("Props from 2 friends");
    expect(ownPropsLine(1)).toBe("Props from 1 friend");
    expect(ownPropsLine(4)).toBe("Props from 4 friends");
    expect(DOUBLE_TAP_MS).toBeLessThanOrEqual(350);
  });
  it("posts not seen yet rise in order, a seen one stands still, an order never changes", () => {
    const first = riseOrder(["a", "b", "c"], new Set(["b"]), new Map());
    expect([...first]).toEqual([["a", 0], ["c", 1]]);
    // a new post arriving later takes the next place; the earlier ones keep theirs
    const later = riseOrder(["n", "a", "b", "c"], new Set(["b"]), first);
    expect(later.get("a")).toBe(0);
    expect(later.get("c")).toBe(1);
    expect(later.get("n")).toBe(2);
    // a long feed: the late ones rise together, never after a long wait
    const many = riseOrder(Array.from({ length: 12 }, (_, i) => `p${i}`), new Set(), new Map());
    expect(Math.max(...many.values())).toBe(RISE_MAX);
  });
});


// The session's moments, as the walkthrough film has them (src/session-moment.ts).
import {
  BURST_FLECKS,
  COUNT_BEATS,
  DONE_BEATS,
  FINISH_BEATS,
  SESSIONS_WORTH_SAYING,
  TIMER_BEATS,
  countInEyebrow,
  countInLine,
  countInRing,
  durationWords,
  finishCount,
  fleckAt,
  medalAwayLine,
  numberLook,
  popScale,
  pulseScale,
  timerRingTarget,
} from "@/session-moment";

describe("the count-in", () => {
  it("names the session the way Home counts it", () => {
    const sessions = [
      { n: 1, extra: false },
      { n: 2, extra: false },
      { n: 3, extra: false },
      { n: 4, extra: false },
      { n: 5, extra: true },
    ];
    expect(countInEyebrow(sessions, 2)).toBe("Session 2 of 4");
    expect(countInEyebrow(sessions, 5)).toBe("Extra session");
  });

  it("says the session's own numbers, singular when it is one", () => {
    expect(countInLine(4, 22)).toBe("4 drills · about 22 minutes. Grab your ball.");
    expect(countInLine(1, 1)).toBe("1 drill · about 1 minute. Grab your ball.");
    expect(countInLine(3, 0)).toBe("3 drills. Grab your ball.");
    expect(countInLine(4, 22)).not.toMatch(/—/);
  });

  it("fills the ring a third with each number and closes it as the session starts", () => {
    expect(countInRing("intro")).toBe(0);
    expect(countInRing(3)).toBeCloseTo(1 / 3);
    expect(countInRing(2)).toBeCloseTo(2 / 3);
    expect(countInRing(1)).toBe(1);
    expect(countInRing("go")).toBe(1);
  });

  it("each number lands big, settles to 0.9 and fades, in the film's timing", () => {
    expect(numberLook(0)).toEqual({ opacity: 0, scale: 1.35 });
    expect(numberLook(0.35).opacity).toBeCloseTo(1);
    expect(numberLook(1).opacity).toBeCloseTo(0);
    expect(numberLook(1).scale).toBeCloseTo(0.9);
    // the next number arrives as this one is gone
    expect(COUNT_BEATS.step).toBeGreaterThanOrEqual(COUNT_BEATS.number);
    expect(COUNT_BEATS.grow).toBe(600);
    // the photo has grown and the words are in before the 3
    expect(COUNT_BEATS.words + COUNT_BEATS.wordsFor).toBeLessThanOrEqual(COUNT_BEATS.first);
  });
});

describe("a drill ticked Done", () => {
  it("shows the check for 0.44 s, pops 3%, and slides only 40 points", () => {
    expect(DONE_BEATS.check).toBe(440);
    expect(DONE_BEATS.slide).toBe(40);
    expect(popScale(0)).toBe(1);
    expect(popScale(0.5)).toBeCloseTo(1.03);
    expect(popScale(1)).toBeCloseTo(1);
  });
});

describe("the set timer's ring", () => {
  it("runs down to empty over exactly the seconds left, and holds on a pause", () => {
    expect(timerRingTarget("work", 60, 45, false)).toEqual({ from: 0.75, to: 0, ms: 45000 });
    expect(timerRingTarget("work", 60, 45, true)).toEqual({ from: 0.75, to: 0.75, ms: 0 });
    expect(timerRingTarget("done", null, null, false)).toEqual({ from: 1, to: 1, ms: 0 });
    // counted reps, or between sets: nothing is timed, the ring is empty
    expect(timerRingTarget("work", null, null, false)).toEqual({ from: 0, to: 0, ms: 0 });
    expect(timerRingTarget("between", null, null, false)).toEqual({ from: 0, to: 0, ms: 0 });
    expect(TIMER_BEATS.up).toBe(500);
  });
});

describe("the finish", () => {
  it("pulses to 1.05 as the ring closes", () => {
    expect(FINISH_BEATS.pulse).toBe(FINISH_BEATS.ring);
    expect(pulseScale(0.5)).toBeCloseTo(1.05);
    expect(pulseScale(1)).toBeCloseTo(1);
  });

  it("bursts eight flecks from the ring's centre to 150 to 206 points, in and then gone", () => {
    expect(BURST_FLECKS).toHaveLength(8);
    for (let i = 0; i < 8; i++) {
      const start = fleckAt(i, 0);
      expect(Math.hypot(start.x, start.y)).toBeCloseTo(0);
      expect(start.opacity).toBe(0);
      const end = fleckAt(i, 1);
      expect(Math.hypot(end.x, end.y)).toBeCloseTo(150 + (i % 3) * 28);
      expect(end.opacity).toBeCloseTo(0);
      expect(fleckAt(i, 0.25).opacity).toBeCloseTo(1);
    }
  });

  it("counts the minutes up to exactly what was added", () => {
    expect(finishCount(22, 0)).toBe(0);
    expect(finishCount(22, 1)).toBe(22);
    expect(finishCount(22, 0.5)).toBeLessThanOrEqual(22);
    expect(finishCount(0, 0.7)).toBe(0);
  });

  it("says the next medal in whole words, and how many sessions like this one get there only when that is true and short", () => {
    expect(durationWords(38)).toBe("38 minutes");
    expect(durationWords(1)).toBe("1 minute");
    expect(durationWords(60)).toBe("1 hour");
    expect(durationWords(158)).toBe("2 hours 38 minutes");
    expect(medalAwayLine(38, 22)).toBe("38 minutes away. Two more sessions like this one get you there.");
    expect(medalAwayLine(20, 22)).toBe("20 minutes away. One more session like this one gets you there.");
    // a session that added no time says only how far
    expect(medalAwayLine(38, 0)).toBe("38 minutes away.");
    // too many to be worth saying
    expect(medalAwayLine(600, 20)).toBe("10 hours away.");
    expect(Math.ceil(600 / 20)).toBeGreaterThan(SESSIONS_WORTH_SAYING);
    // it is arithmetic on the two numbers, never more sessions than it takes
    for (const [away, per] of [[38, 22], [100, 25], [44, 11]] as const) {
      const line = medalAwayLine(away, per);
      const n = Math.ceil(away / per);
      if (n <= SESSIONS_WORTH_SAYING) expect(line).toContain(["One", "Two", "Three", "Four", "Five"][n - 1]);
    }
  });
});

// The film's numbers that count up, rows that rise and dots that pop
// (src/count-up.ts; Nov 29 2026: "at least as good as the film").
describe("counting up, rising, popping", () => {
  it("a count runs the film's out-cubic from where it was to the new number, and lands exactly", () => {
    expect(easeOut3(0)).toBe(0);
    expect(easeOut3(1)).toBe(1);
    expect(easeOut3(0.5)).toBeCloseTo(0.875);
    expect(countValue(0, 195, 0, 1200)).toBe(0);
    expect(countValue(0, 195, 600, 1200)).toBe(171);
    expect(countValue(0, 195, 1200, 1200)).toBe(195);
    expect(countValue(0, 195, 9999, 1200)).toBe(195);
    // a later count starts from what was on screen
    expect(countValue(195, 210, 0, 900)).toBe(195);
    expect(countValue(195, 210, 900, 900)).toBe(210);
    // a delay holds the number where it was until it starts
    expect(countValue(0, 90, 150, 1200, 200)).toBe(0);
    expect(countDone(1300, 1200, 200)).toBe(false);
    expect(countDone(1400, 1200, 200)).toBe(true);
    // nothing to count over: the number just shows
    expect(countValue(10, 42, 0, 0)).toBe(42);
    expect(countDone(0, 0)).toBe(true);
  });

  it("the board rises a row at a time, 0.1 s apart, each time counting a beat after its row, over 1.2 s", () => {
    expect(BOARD_MOTION.riseMs).toBe(450);
    expect(BOARD_MOTION.countMs).toBe(1200);
    expect([0, 1, 2, 3].map(boardRowDelay)).toEqual([0, 100, 200, 300]);
    expect([0, 1, 2].map(boardCountDelay)).toEqual([100, 200, 300]);
    // a long board never keeps its last rows waiting
    expect(boardRowDelay(40)).toBe(BOARD_MOTION.maxSteps * BOARD_MOTION.stepMs);
    expect(boardRowDelay(-1)).toBe(0);
  });

  it("passing a friend washes the row gold: up and away again over 1.2 s", () => {
    expect(passGlow(0)).toBe(0);
    expect(passGlow(600)).toBeCloseTo(BOARD_MOTION.glowAlpha);
    expect(passGlow(1200)).toBe(0);
    expect(passGlow(5000)).toBe(0);
    expect(passGlow(300)).toBeGreaterThan(0);
    expect(passGlow(300)).toBeLessThan(BOARD_MOTION.glowAlpha);
  });

  it("only a place that went up is a climb: never the first look, never on the way down", () => {
    expect(placeRose(3, 2)).toBe(true);
    expect(placeRose(2, 1)).toBe(true);
    expect(placeRose(null, 1)).toBe(false);
    expect(placeRose(undefined, 1)).toBe(false);
    expect(placeRose(2, 3)).toBe(false);
    expect(placeRose(2, 2)).toBe(false);
    expect(placeRose(2, null)).toBe(false);
  });

  it("the done dot pops with the film's overshoot: from nothing, a touch past full size, then full", () => {
    expect(overshoot(0)).toBeCloseTo(0);
    expect(overshoot(1)).toBe(1);
    expect(Math.max(...Array.from({ length: 21 }, (_, i) => overshoot(i / 20)))).toBeGreaterThan(1.05);
    expect(HOME_MOTION).toEqual({ ringMs: 900, countMs: 800, popMs: 520 });
  });

  it("only a session done since the player last looked pops, and nothing pops on the first look", () => {
    const s = (n: number, complete: boolean, extra = false) => ({ n, complete, extra });
    expect(doneKey([s(3, true), s(1, true), s(2, false), s(9, true, true)])).toBe("1,3");
    expect(doneKey([])).toBe("");
    expect(doneSet("1,3")).toEqual([1, 3]);
    expect(doneSet("")).toEqual([]);
    expect(doneSet(undefined)).toEqual([]);
    expect(newlyDone(undefined, "1,2")).toEqual([]);
    expect(newlyDone(null, "1")).toEqual([]);
    expect(newlyDone("", "1")).toEqual([1]);
    expect(newlyDone("1", "1,2")).toEqual([2]);
    expect(newlyDone("1,2", "1,2")).toEqual([]);
    // a session un-done (a drill unticked) pops nothing
    expect(newlyDone("1,2", "1")).toEqual([]);
  });
});


// The film's moments (Nov 29 2026): marketing/app-redesign/film/film.src.js.
describe("the film's moments", () => {
  it("the overshoot passes home a little and lands exactly on it", async () => {
    const { backOut } = await import("@/film-motion");
    expect(backOut(0)).toBeCloseTo(0, 6);
    expect(backOut(1)).toBe(1);
    const peak = Math.max(...Array.from({ length: 101 }, (_, i) => backOut(i / 100)));
    expect(peak).toBeGreaterThan(1.05);
    expect(peak).toBeLessThan(1.2);
  });
  it("the drop's cards rise 40 points from 96%, 130 ms apart, over 620 ms", async () => {
    const { DROP_CARD, dropCardDelay, dropCardLands, dropRise } = await import("@/film-motion");
    expect(DROP_CARD).toMatchObject({ gap: 130, rise: 620, lift: 40, from: 0.96 });
    expect(dropCardDelay(1) - dropCardDelay(0)).toBe(130);
    expect(dropCardLands(2)).toBeGreaterThan(dropCardDelay(2));
    expect(dropRise(0)).toEqual({ opacity: 0, translateY: 40, scale: 0.96 });
    expect(dropRise(1)).toEqual({ opacity: 1, translateY: 0, scale: 1 });
    // past home on the way: above its place and a touch large
    expect(dropRise(0.6).translateY).toBeLessThan(0);
    expect(dropRise(0.6).scale).toBeGreaterThan(1);
  });
  it("the week's focus is gold only when the line ends on the player's own words for it", async () => {
    const { dropLineParts } = await import("@/film-motion");
    expect(dropLineParts("Four sessions. This week goes after your weak foot and first touch.")).toEqual({
      plain: "Four sessions. This week goes after ",
      gold: "your weak foot and first touch.",
    });
    expect(dropLineParts("Six sessions. This week is built around your game.").gold).toBe("your game.");
    // anything else is plain, nothing guessed
    expect(dropLineParts("Four sessions. Built from your answers and how your training goes.")).toEqual({
      plain: "Four sessions. Built from your answers and how your training goes.",
      gold: "",
    });
    expect(dropLineParts("Four sessions. Back to the pillars: ball mastery, passing.").gold).toBe("");
    expect(dropLineParts("").gold).toBe("");
  });
  it("the quiz's photo tiles sit two across, sized to the phone, and the others step back once one is picked", async () => {
    const { photoTileSize, tileLook, segments, PICK_WAIT } = await import("@/film-motion");
    const s = photoTileSize(393);
    expect(s.width * 2 + 10 + 48).toBeLessThanOrEqual(393);
    expect(s.height).toBeGreaterThanOrEqual(200);
    expect(s.height).toBeLessThanOrEqual(240);
    expect(photoTileSize(320).height).toBeGreaterThanOrEqual(170);
    expect(photoTileSize(1024).height).toBe(240);
    // one row of two has the room to stand taller, never past 280
    expect(photoTileSize(393, 24, 10, 2).height).toBeGreaterThan(s.height);
    expect(photoTileSize(1024, 24, 10, 2).height).toBe(280);
    expect(tileLook(false, false)).toEqual({ opacity: 1, scale: 1 });
    expect(tileLook(true, true)).toEqual({ opacity: 1, scale: 1 });
    expect(tileLook(false, true)).toEqual({ opacity: 0.28, scale: 0.97 });
    expect(PICK_WAIT.photo).toBeGreaterThan(PICK_WAIT.plain);
    expect(segments(2, 5)).toEqual(["done", "done", "now", "next", "next"]);
    expect(segments(0, 0)).toEqual(["now"]);
  });
  it("a profile's level pill and the latest photo's words are the real ones", async () => {
    const { levelPill, postStamp, dayWord, PROFILE_BEATS } = await import("@/film-motion");
    expect(levelPill(5)).toBe("LVL 5");
    expect(levelPill(0)).toBe("LVL 1");
    expect(postStamp("training", "2026-11-29", "2026-11-29")).toBe("Training · Today");
    expect(postStamp("gym", "2026-11-28", "2026-11-29")).toBe("Gym · Yesterday");
    expect(dayWord("2026-11-25", "2026-11-29")).toBe("Wed");
    expect(dayWord("2026-11-16", "2026-11-29")).toBe("Nov 16");
    expect(postStamp("training", "not a day", "2026-11-29")).toBe("Training");
    // the time of day it was posted, New York time, when the server sends it
    expect(postStamp("training", "2026-11-29", "2026-11-29", "2026-11-29T23:42:00Z")).toBe("Training · Today · 6:42 PM");
    // the star comes after the ring has closed, the pill as it closes
    expect(PROFILE_BEATS.star).toBeGreaterThan(PROFILE_BEATS.ring);
    expect(PROFILE_BEATS.pill).toBeLessThanOrEqual(PROFILE_BEATS.ring);
  });
  it("every training photo on a profile says the day and the time it was posted", async () => {
    const { postClock, postWhen, postFullWhen } = await import("@/film-motion");
    // New York time, in winter and in summer
    expect(postClock("2026-11-24T23:42:00Z")).toBe("6:42 PM");
    expect(postClock("2026-07-04T13:05:00Z")).toBe("9:05 AM");
    // nothing known, nothing made up
    expect(postClock(undefined)).toBe("");
    expect(postClock("not a time")).toBe("");
    expect(postWhen("2026-11-29", "2026-11-29", "2026-11-29T23:42:00Z")).toBe("Today, 6:42 PM");
    expect(postWhen("2026-11-24", "2026-11-29", "2026-11-24T23:42:00Z")).toBe("Tue, 6:42 PM");
    expect(postWhen("2026-11-16", "2026-11-29", "2026-11-16T15:00:00Z")).toBe("Nov 16, 10:00 AM");
    expect(postWhen("2026-11-16", "2026-11-29")).toBe("Nov 16");
    expect(postFullWhen("2026-11-24", "2026-11-24T23:42:00Z")).toBe("Tue, Nov 24 at 6:42 PM");
    expect(postFullWhen("2026-11-24")).toBe("Tue, Nov 24");
  });
  it("the medals catch the card's light after it has crossed, one after another", async () => {
    const { MEDAL_SHINE, medalShineAt } = await import("@/film-motion");
    // the card's band: 350 ms in, 1100 ms across (src/MemberCard.tsx)
    expect(medalShineAt(0)).toBeGreaterThanOrEqual(350 + 1100 - 300);
    expect(medalShineAt(2) - medalShineAt(1)).toBe(MEDAL_SHINE.gap);
  });
});

// TWO FEEDS, WHO SEES IT, AND THE QUIETER INVITE (Coach Yinka, Nov 30 2026)
describe("the two feeds and who sees a post", () => {
  it("under your own post: who can see it now, by who it is for", () => {
    expect(ownPropsLine(0, false, "all", true)).toBe("Your friends and your crews can see it now.");
    expect(ownPropsLine(0, false, "all", false)).toBe("Your friends can see it now.");
    expect(ownPropsLine(0, true, "all", true)).toBe("Your crews can see it now.");
    expect(ownPropsLine(0, false, "friends", true)).toBe("Your friends can see it now.");
    expect(ownPropsLine(0, false, "clubs", true)).toBe("Your crews can see it now.");
    expect(ownPropsLine(0, false, "clubs", false)).toBe("Join a crew to share your training.");
    expect(ownPropsLine(0, true, "friends", true)).toBe("Add a friend to share your training.");
    expect(ownPropsLine(3, true, "clubs", false)).toBe("Props from 3 friends");
  });

  it("the feed the phone remembers is read back strictly, and a post lands where it is", () => {
    expect(cleanFeedTab("clubs")).toBe("clubs");
    for (const x of ["friends", null, undefined, "", "CLUBS", "for-you", 7]) expect(cleanFeedTab(x), String(x)).toBe("friends");
    expect(landingTab("clubs")).toBe("clubs");
    expect(landingTab("friends")).toBe("friends");
    expect(landingTab("all")).toBe("friends");
  });
});

describe("the quieter invite", () => {
  const open = buildSquad({ trained: [{ id: "a", name: "Diego R." }], joined: [], passes: [], runningUntil: null });
  it("with one or two friends the squad card is one row: how many teammates are left", () => {
    // no round running: the whole level is still to get
    const idle = buildSquad({ trained: [], joined: [], passes: [], runningUntil: null });
    expect(squadRow(idle, 1)).toBe("Get 5 more friends in 24 hours");
    expect(squadRow(idle, 2)).toBe("Get 5 more friends in 24 hours");
    // a round is running: what is left and the deadline ride in the row
    const now = new Date("2026-12-05T12:00:00Z").getTime();
    const two = buildSquad({ trained: [{ id: "a", name: "Diego R." }, { id: "b", name: "Nico A." }], joined: [], passes: [], runningUntil: null, endsAt: "2026-12-05T19:00:00Z", endsWords: "x" });
    expect(squadRow(two, 1, now)).toBe("Get 3 more friends · 7 hours left");
    // level 2: the row counts toward ten, not the five places on the card
    const lv2 = buildSquad({ trained: [{ id: "a", name: "Diego R." }], joined: [], passes: [], runningUntil: null, level: { level: 2, need: 10, months: 2 }, endsAt: "2026-12-05T19:00:00Z", endsWords: "x" });
    expect(squadRow(lv2, 1, now)).toBe("Get 9 more friends · 7 hours left");
    // no friends yet, or three or more: the full card, not the row
    expect(squadRow(open, 0)).toBeNull();
    expect(squadRow(open, 3)).toBeNull();
    expect(squadRow(null, 1)).toBeNull();
    // an earned month waiting is the full card, with its Start button
    const ready = buildSquad({ trained: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }], joined: [], passes: [{ started: false, running: false }], runningUntil: null });
    expect(squadRow(ready, 1)).toBeNull();
  });

  it("the line under a first post is said once, right after it, never again", () => {
    expect(firstPostInvite({ justPosted: true, seen: false, ownPosts: 1 })).toBe(true);
    expect(firstPostInvite({ justPosted: true, seen: true, ownPosts: 1 })).toBe(false);
    expect(firstPostInvite({ justPosted: false, seen: false, ownPosts: 1 })).toBe(false);
    // not a first post
    expect(firstPostInvite({ justPosted: true, seen: false, ownPosts: 2 })).toBe(false);
  });
});

import { tookWithFrontCamera } from "@/selfie-core";

describe("front camera photos come out as you saw them", () => {
  it("knows the front camera from the lens name", () => {
    expect(tookWithFrontCamera({ LensModel: "iPhone 15 front camera 2.69mm f/1.9" })).toBe(true);
    expect(tookWithFrontCamera({ LensModel: "iPhone 15 back dual wide camera 6.86mm f/1.6" })).toBe(false);
    expect(tookWithFrontCamera({})).toBe(false);
    expect(tookWithFrontCamera(null)).toBe(false);
    expect(tookWithFrontCamera(undefined)).toBe(false);
  });
});

import { guestVideoBox, pickTileSize, courseNameSize, crewNameSize, drillTileSize, eliteVideoSize, tourStage } from "@/layout-rules";

describe("layout rules from build 20 (Dec 2 2026)", () => {
  it("drill tiles are sized in points, three across", () => {
    const t = drillTileSize(393);
    expect(t.width).toBe(112);
    expect(t.height).toBeGreaterThan(t.width);
    expect(3 * t.width + 16).toBeLessThanOrEqual(393 - 40);
  });
  it("a long course name is set smaller so no word breaks", () => {
    expect(courseNameSize("Dribbling Transformation")).toBe(14);
    expect(crewNameSize("Sunday Pickup")).toBe(24);
    expect(crewNameSize("Renegados FC")).toBe(18);
    expect(crewNameSize("Supercalifragilistic")).toBe(16);
    expect(courseNameSize("Keep It Up")).toBe(17);
  });
  it("the tour scene leaves room for the words above the buttons", () => {
    const pager = 521;
    const words = 125;
    const stage = tourStage(pager, words);
    expect(18 + stage + 28 + words).toBeLessThanOrEqual(pager);
    expect(tourStage(300, 200)).toBe(180);
    expect(tourStage(2000, 100)).toBe(360);
  });
});

// KID MODE (116, lib/elite/kid-mode.ts): a kid account's three tabs and no
// social screen, whatever a link or a notification asks for.
describe("kid mode on the phone", () => {
  it("opens on Train and keeps a kid on the kid screens only", () => {
    expect(areaHome("free", false, true)).toBe(ONE_APP_ROUTE.train);
    expect(homeOf({ kind: "free", stage: "ready" }, true)).toBe(ONE_APP_ROUTE.train);
    for (const seg of ["(free)", "post", "drills", "course", "offer", "settings", "delete-account", "onboarding"]) {
      expect(inArea("free", [seg], false, true), seg).toBe(true);
    }
    for (const seg of ["club", "player", "search", "friend", "comments", "card", "blocked", "live", "session"]) {
      expect(inArea("free", [seg], false, true), seg).toBe(false);
    }
  });

  it("with Strive Elite, the session player and the rest of Train, never the live call", () => {
    expect(inArea("free", ["session"], true, true)).toBe(true);
    expect(inArea("free", ["drop"], true, true)).toBe(true);
    expect(inArea("free", ["live"], true, true)).toBe(false);
    expect(inArea("free", ["club"], true, true)).toBe(false);
  });

  it("a player who is not a kid is unchanged", () => {
    expect(inArea("free", ["club"], false, false)).toBe(true);
    expect(areaHome("free", false, false)).toBe(ONE_APP_ROUTE.friends);
  });
});

describe("kid mode sign-up screens", () => {
  it("are their own four screens, after the birthday", () => {
    expect(joinSteps(true, true)).toEqual(["kid-intro", "kid", "kid-parent", "kid-agree"]);
    expect(joinSteps(true, false)).not.toContain("kid");
    expect(isJoinStep("kid-parent")).toBe(true);
    expect(kidScreenOf("parent")).toBe("kid-parent");
    expect(kidScreenOf("agree")).toBe("kid-agree");
    expect(kidScreenOf("nope")).toBeNull();
  });
});

// CREW INVITES (120): the view helpers the invite screens draw with.
import { CREW_INVITE_WORDS, crewStatLine as crewStat, inviteRows as rowsOfInvite, matchesSearch as searchHit } from "@shared/crew-invite";
import { nativeRouteFor } from "@shared/notice-routes";

describe("crew invites, on the phone", () => {
  it("lists friends to invite first, then invited, then the ones in the crew", () => {
    const rows = rowsOfInvite(
      [
        { id: "a", name: "Zed A.", initials: "ZA", photo: null },
        { id: "b", name: "Amy B.", initials: "AB", photo: null },
        { id: "c", name: "Cal C.", initials: "CC", photo: null },
      ],
      new Set(["c"]),
      new Set(["a"])
    );
    expect(rows.map((r) => [r.id, r.state])).toEqual([
      ["b", "invite"],
      ["a", "invited"],
      ["c", "in"],
    ]);
  });
  it("searches by the start of a name", () => {
    expect(searchHit("Diego R.", "die")).toBe(true);
    expect(searchHit("Diego R.", "")).toBe(true);
    expect(searchHit("Diego R.", "zz")).toBe(false);
  });
  it("says the crew's week, never a zero", () => {
    expect(crewStat(14, 860)).toBe("14 players · 14h 20m this week");
    expect(crewStat(1, 0)).toBe("1 player");
  });
  it("the push opens the invite screen in the free app", () => {
    const id = "33333333-3333-4333-8333-333333333333";
    expect(nativeRouteFor(`/log/clubs?invite=${id}`, "free")).toBe(`/club/invited/${id}`);
    expect(nativeRouteFor(`/log/clubs?invite=${id}`, "social")).toBe(`/club/invited/${id}`);
    expect(nativeRouteFor("/log/clubs", "free")).toBe("/(free)/clubs");
  });
  it("names the crew, never 'they'", () => {
    for (const w of Object.values(CREW_INVITE_WORDS)) expect(w).not.toMatch(/\b(they|them|their)\b/i);
  });
});

import { notifyAskDue, nextAskAfter, NOT_NOW_DAYS, SAID_NO_DAYS } from "@/notify-ask-rules";
describe("asking for notifications on open", () => {
  const now = Date.parse("2026-12-30T12:00:00Z");
  it("asks a phone that is off, never one that is on, and waits after Not now", () => {
    expect(notifyAskDue("on", "", now)).toBe(false);
    expect(notifyAskDue("ask", "", now)).toBe(true);
    expect(notifyAskDue("settings", "", now)).toBe(true);
    expect(notifyAskDue("ask", nextAskAfter("ask", now), now + (NOT_NOW_DAYS * 24 - 1) * 3600e3)).toBe(false);
    expect(notifyAskDue("ask", nextAskAfter("ask", now), now + NOT_NOW_DAYS * 24 * 3600e3)).toBe(true);
    expect(notifyAskDue("settings", nextAskAfter("settings", now), now + (SAID_NO_DAYS * 24 - 1) * 3600e3)).toBe(false);
  });
});

describe("the Strive Elite video on the locked Train tab", () => {
  it("is 9:16 and leaves room for the headline and the button on every iPhone", () => {
    for (const [w, h] of [[375, 667], [393, 852], [430, 932]]) {
      const s = eliteVideoSize(w, h);
      expect(s.width / s.height).toBeCloseTo(9 / 16, 2);
      expect(s.width).toBeLessThanOrEqual(w - 40);
      expect(s.height).toBeLessThanOrEqual(h * 0.45);
    }
  });
});

// Pick, load, start (Jan 2 2027, src/PickWork.tsx)
describe("the boxes on \"What do you need to work on?\"", () => {
  it("keep the guest's face above the words on the last screen", () => {
    for (const [w, h, room] of [[375, 667, 400], [390, 844, 434], [440, 956, 434]] as const) {
      const b = guestVideoBox(w, h, room);
      expect(b.height * 0.63 - b.up, `${h}`).toBeLessThanOrEqual(h - room + 4);
      // the eyes (36% down the video) are always on screen
      expect(b.height * 0.36 - b.up).toBeGreaterThan(40);
    }
  });
  it("fit every iPhone with the button under them", () => {
    for (const [w, h] of [[375, 667], [390, 844], [402, 874], [440, 956]] as const) {
      const t = pickTileSize(w, h);
      expect(t.width * 3 + 20 + 32, `${w}`).toBeLessThanOrEqual(w);
      expect(2 * (t.height + 42) + 400, `${h}`).toBeLessThanOrEqual(h);
      expect(t.height).toBeGreaterThanOrEqual(84);
    }
  });
});
