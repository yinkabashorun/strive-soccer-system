import { Platform, Settings } from "react-native";
import type {
  AppBootstrap,
  AppCourse,
  AppCourseList,
  AppCourseStep,
  AppBankDrill,
  AppDrill,
  AppDrillBank,
  AppExtra,
  AppFeedCard,
  AppFreeFeed,
  AppOpenCard,
  AppFriends,
  AppFreePlan,
  AppFreeWeek,
  AppFreeYou,
  AppProfile,
  AppMemberState,
  AppWeek,
  AppYou,
} from "@shared/app-contract";
import { lessonBlocks } from "@shared/app-courses";
import type { FreeAnswers, FreeStage } from "@shared/free-intake";
import { answerSections, isAnswerStep, stepSavable, withStep, type MyAnswers } from "@shared/my-answers";
import { emptyAnswers } from "@shared/quiz";
import { auraLabel, friendsBoard, initialsOf, type Face } from "@shared/tracker";
import { MEDIA_BASE } from "@/config";
import { fixtureClubs } from "./fixtures-clubs";
import { fixtureOfficial } from "./fixtures-official";
import { fixtureTeamDrills } from "./fixtures-team-drills";
import { buildSquad, countdownLine } from "@shared/squad-pass";
import { fmtWhen } from "@shared/film-room";
import { firstDays } from "@shared/first-days";
import type { AppKidHome, AppAffiliate, AppInbox, AppSuggestion, AppSuggestionContacts, AppSuggestions } from "@shared/app-contract";
import { REASON_CONTACT, REASON_NEAR, REASON_TOP, ZIP_BAD, ZIP_UNKNOWN, cleanZip, mutualReason } from "@shared/suggestions";
import type { NoticePrefs } from "@shared/notice-prefs";
import { buildNoticePrefs, withTopic } from "@shared/notice-prefs";
import { earnedNotice, newWeekNotice, welcomeNotice, type NoticeTopic } from "@shared/notices";
import { reminderChoice } from "@shared/reminders";
import { oneAppTabs } from "@shared/one-app";
import { kidTabs } from "@shared/kid-mode";
import { weekCard, weekRecap } from "@shared/week-recap";
import { shareText } from "@shared/share-link";
import { DOOR_NO_MATCH, doorCodeFrom, friendShareText } from "@shared/free-door";
import { clubRequestSentLine } from "@shared/tracker";
import type { AppDoorAnswer, AppEmailAnswer } from "@shared/app-contract";
import type { ProManage } from "@shared/pro-manage";
import type { RawContact } from "@shared/contact-invite";
import { CONFIRM_COPY, cleanCode, cleanEmail } from "@shared/email-confirm";
import { clubAskLine, friendRequestLine, requestSentLine } from "@shared/tracker";
import { personMatches } from "@shared/people-search";
import { SEARCH_MIN_CHARS, publicBoard, type Relation } from "@shared/discovery";

import { INVITE_NOT_ONE, inviteFromParams, type AppInvite } from "@shared/friend-link";
import { cleanComment, type CommentView } from "@shared/comments";
import { LIVE_CALL_TIME, guestWords, liveCallCard, liveCallEnd, liveCallIso, liveCallTease, pastShow, type LiveCallRow, type PastShow } from "@shared/live-call";
import {
  SUNDAY_LIVE_WORDS,
  askersLine,
  jumpPoints,
  liveNowTease,
  modeLine,
  onCallNow,
  sundayLiveMode,
  watchLabel,
  watchingLine,
  type LiveFace,
  type SundayLiveView,
} from "@shared/sunday-live";
import {
  LIVE_QUESTIONS_PER_CALL,
  LIVE_QUESTION_WORDS,
  cleanQuestion,
  leftWords,
  questionsRow,
  questionsTitle,
  sortQuestions,
  type LiveQuestionView,
} from "@shared/live-questions";
import { nextSunday } from "@shared/film-room";
import { nyDayOf, shiftDay } from "@shared/time";
import { CREW_SHARE_WORDS, VIDEO_WORDS, mentionHandles, monthRecap, trainingNowLine } from "@shared/social-batch";

// The example player the screens are drawn with for review screenshots
// (EXPO_PUBLIC_FIXTURES=1): the browser build (scripts/screenshots.mjs) and
// the iPhone simulator build that GitHub's Mac walks through
// (.github/workflows/ios-simulator-screens.yml). Never the build that goes
// to TestFlight. Names and numbers are examples, the drills and their
// stills are the real bank's.
//
// Which member the example is, chosen per run:
//   browser    ?state=ok|consent|onboarding|membership|pro_checkout|setup|locked|free_quiz|free_offer|free_later|social|ended|signedout|confirm
//   simulator  the launch argument -fixtureState <the same words>, which
//              iOS hands the app as a setting (sim/shots.sh, sim/flows)
//
// "locked" is a FREE account in the free app (Friends, Week, Clubs, You):
// friends, posts, a week under way and two clubs (fixtures-clubs.ts).
// "social" is that same account with Strive Elite on (lib/elite/one-app.ts):
// the same four tabs, the same friends and clubs, and Train added in
// front. "ended" is the free account again after Strive Elite ended, with
// the one calm line on Week. "free_quiz"
// is a free account that has not taken the quiz, "free_offer" one that has
// and is at the offer. "free_quiz" opens on THE DOOR ("Have a code from a
// teammate or a club?", lib/elite/free-door.ts): any code of the right
// shape is taken as a club's, and the account goes straight to the free
// app. "free_later" is that account afterwards: in the free app, the quiz
// not taken yet, the one card on Week asking for it. "recap" is the
// "locked" free account on a Monday: last week's card at the top of Week.
// A run that starts "signedout" and taps Join free
// becomes a new free account and moves on as it goes (the quiz, the
// @username and photo, the offer, the week's set-up, a post), all of it
// kept in memory only.
//
// Which screen it opens on, simulator only: the launch argument
// -fixtureRoute <screen> (week, session/3, profile-setup?edit=photo). The
// simulator's "open this link" command cannot be used for that: iOS answers
// it with an "Open in Strive Elite?" box that stays on screen and covers
// every picture after it (the first simulator run, Nov 23 2026).
// "confirm" is a new free account that has not typed the code from its
// email yet (093): it opens on the confirm-email screen, where 123456 is
// the right code and anything else is wrong, then goes on to the @username
// and photo like any new free account.
export const FIXTURE_STATES = ["ok", "consent", "onboarding", "membership", "pro_checkout", "setup", "locked", "free_quiz", "free_offer", "free_later", "social", "ended", "signedout", "update", "recap", "confirm", "alone", "tour", "clubstour", "official", "officialcoach", "invited", "livenow", "liveapp", "livereplay", "freelive", "zipask", "clubrace", "kid", "crewinvite", "ballfrom", "ballpassed", "crewempty", "crewoff", "nocrew", "socialbatch"] as const;
export const FIXTURE_EMAIL_CODE = "123456";

function chosenState(): string {
  let raw: unknown = null;
  try {
    if (Platform.OS === "web") raw = new URLSearchParams(globalThis.location?.search ?? "").get("state");
    else if (Platform.OS === "ios") raw = Settings?.get?.("fixtureState");
  } catch {
    raw = null;
  }
  return typeof raw === "string" && (FIXTURE_STATES as readonly string[]).includes(raw) ? raw : "ok";
}

// The screen the simulator run asked for, as a route the router takes, or
// null. Letters, digits, dashes and slashes, with at most one ?name=value.
export const FIXTURE_ROUTE = /^[A-Za-z0-9][A-Za-z0-9\-/]*(\?[A-Za-z]+=[A-Za-z0-9]+)?$/;

export function fixtureRoute(): string | null {
  let raw: unknown = null;
  try {
    if (Platform.OS === "ios") raw = Settings?.get?.("fixtureRoute");
  } catch {
    raw = null;
  }
  if (typeof raw !== "string" || !FIXTURE_ROUTE.test(raw)) return null;
  // A free tab is named with its group: the member tabs have a Courses
  // screen at the same address, and the run must open the free one.
  const first = raw.split(/[/?]/)[0];
  return (now().free || now().train) && FREE_TABS.has(first) ? `/(free)/${raw}` : `/${raw}`;
}
// "Who invited you?" opens by itself only in the "invited" example state
export function fixtureAsksInviter(): boolean {
  return Boolean(now().invited);
}
const FREE_TABS = new Set(["train", "friends", "my-week", "clubs", "me"]);

// Where the example account is. It starts as the run asked and, for a free
// account, moves on as the screens are used. Memory only.
type Live = {
  signedIn: boolean;
  free: boolean;
  // Strive Elite is on for an account with the free app: the free tabs + Train
  train: boolean;
  // Strive Elite was on for this free account and has ended
  ended: boolean;
  stage: FreeStage;
  owed: ("username" | "photo")[];
  username: string | null;
  posted: boolean;
  // came in by the door with a code: in the free app, the quiz not taken yet
  later: boolean;
  // the code from the email is still owed (093), and where it was sent
  emailDue?: boolean;
  email?: string;
  // "alone": a free account with no friends yet, the way a new player starts
  // (build 13: the real feed hid the player's own post in this state)
  alone?: boolean;
  // the first-run tour shows (src/FreeTour.tsx)
  tour?: boolean;
  // "Who invited you?" opens by itself on Friends (app/friend/invited.tsx);
  // only in its own state, so no other run is interrupted by it
  invited?: boolean;
  // "zipask": the zip pop-up is due on opening (lib/elite/suggestions.ts)
  zipDue?: boolean;
  zip?: string | null;
  // "kid": a kid account (kid mode, 116), made by a parent: Train, Week and
  // You, nothing social
  kid?: boolean;
};
let live: Live | null = null;
const watchers = new Set<() => void>();

function now(): Live {
  if (!live) {
    const s = chosenState();
    const free = s === "socialbatch" || s === "crewempty" || s === "crewoff" || s === "nocrew" || s === "ballfrom" || s === "ballpassed" || s === "crewinvite" || s === "kid" || s === "zipask" || s === "clubrace" || s === "alone" || s === "tour" || s === "invited" || s === "clubstour" || s === "official" || s === "officialcoach" || s === "locked" || s === "recap" || s === "ended" || s === "free_quiz" || s === "free_offer" || s === "free_later" || s === "confirm" || s === "freelive";
    live = {
      signedIn: s !== "signedout",
      free,
      train: s === "social",
      ended: s === "ended",
      stage: s === "free_quiz" || s === "confirm" ? "quiz" : s === "free_offer" ? "offer" : "ready",
      owed: s === "setup" || s === "confirm" ? ["username", "photo"] : [],
      username: s === "setup" || s === "confirm" ? null : "marcus.b",
      // the social batch (122): Marcus has posted today
      posted: s === "socialbatch",
      later: s === "free_later",
      emailDue: s === "confirm",
      alone: s === "alone" || s === "tour" || s === "invited",
      tour: s === "tour",
      invited: s === "invited",
      zipDue: s === "zipask",
      zip: null,
      kid: s === "kid",
    };
  }
  return live;
}

function moved() {
  watchers.forEach((w) => w());
}

export function onFixtureChange(fn: () => void): () => void {
  watchers.add(fn);
  return () => void watchers.delete(fn);
}

// The example build shows the first-run tour only where the run asked for
// it (?state=tour) or after joining, so every other picture is unchanged.
export function fixtureTour(): boolean {
  return now().tour === true;
}

// The first look at Clubs shows only where the run asked for it
// (?state=clubstour), a free player with friends and clubs.
export function fixtureClubsTour(): boolean {
  return chosenState() === "clubstour";
}

export function fixtureSignedIn(): boolean {
  return now().signedIn;
}

// "Create my account" on the join screens: a new free account, straight into
// the free app (Dec 1 2026), that still owes its @username and its photo,
// with the tour to come (the example friends stay, so the pictures after a
// first post show a feed).
export function fixtureJoin(): void {
  live = { signedIn: true, free: true, train: false, ended: false, stage: "ready", owed: ["username", "photo"], username: null, posted: false, later: false, tour: true };
  moved();
}

// The example sign-in: the member the run asked for.
export function fixtureSignIn(): void {
  now().signedIn = true;
  moved();
}

// A profile step saved on the example account.
export function fixtureProfileSaved(step: "username" | "photo", username?: string): void {
  const l = now();
  l.owed = l.owed.filter((s) => s !== step);
  if (step === "username" && username) l.username = username;
}

const m = (p: string) => `${MEDIA_BASE}${p}`;

function drill(id: string, title: string, name: string, kind: AppDrill["kind"], reps: string, minutes: number, file: string, completed = false): AppDrill {
  return {
    id,
    title,
    name,
    kind,
    kindLabel: kind === "warmup" ? "Warm-up" : kind === "finisher" ? "Finisher" : "Drill",
    reps,
    how: "",
    notes: null,
    minutes,
    trained: completed ? minutes : 0,
    video: m(`/drills/${file}.mp4`),
    poster: m(`/drills/posters/${file}.jpg`),
    completed,
  };
}

const sessions = [
  {
    n: 1,
    files: [
      ["Plyo warm-up: Pogo jumps", "Pogo jumps", "warmup", "3 x 15", 4, "plyo-pogo-jumps"],
      ["Weak foot pop and juggle", "Weak foot pop and juggle", "skill", "3 x 1 min, rest 30 sec", 6, "weak-foot-pop-and-juggle"],
      ["Wall juggles", "Wall juggles", "skill", "3 x 1 min, rest 30 sec", 6, "wall-juggles"],
      ["Two touch passing", "Two touch passing", "skill", "3 x 90 sec, rest 30 sec", 8, "two-touch-passing"],
    ],
    done: true,
  },
  {
    n: 2,
    files: [
      ["Plyo warm-up: Lateral hops", "Lateral hops", "warmup", "3 x 10 each way", 4, "plyo-lateral-hops"],
      ["2 touch ball mastery variation 1", "2 touch ball mastery variation 1", "skill", "3 x 1 min, rest 30 sec", 6, "two-touch-ball-mastery-v1"],
      ["L turn, roll, touch", "L turn, roll, touch", "skill", "3 x 1 min, rest 30 sec", 6, "l-turn-roll-touch"],
      ["Triangle turning", "3 cone turning drill", "skill", "3 x 90 sec, rest 30 sec", 8, "triangle-turning"],
    ],
    done: true,
  },
  {
    n: 3,
    files: [
      ["Plyo warm-up: Alternating lunge jumps", "Alternating lunge jumps", "warmup", "3 x 8 each leg", 4, "plyo-alternating-lunge-jumps"],
      ["Weak foot tap, pull, push", "Weak foot tap, pull, push", "skill", "3 x 1 min, rest 30 sec", 5, "weak-foot-tap-pull-push"],
      ["Wall pass, touch, stepover", "Wall pass, touch, stepover", "skill", "3 x 90 sec, rest 30 sec", 7, "wall-pass-touch-stepover"],
      ["Weak foot outside pull, inside pull", "Weak foot outside pull, inside pull", "skill", "3 x 1 min, rest 30 sec", 6, "weak-foot-outside-pull-inside-pull"],
    ],
    done: false,
  },
  {
    n: 4,
    files: [
      ["Plyo warm-up: Broad jumps", "Broad jumps", "warmup", "3 x 5", 4, "plyo-broad-jumps"],
      ["Push pull, fake roll, roll across", "Push pull, fake roll, roll across", "skill", "3 x 1 min, rest 30 sec", 6, "push-pull-fake-roll"],
      ["Pass, touch past, Cruyff turn", "Pass, touch past, Cruyff turn", "skill", "3 x 90 sec, rest 30 sec", 7, "pass-cruyff-turn"],
      ["L turn pullback chop", "L turn pullback chop", "skill", "3 x 1 min, rest 30 sec", 6, "l-turn-pullback-chop"],
    ],
    done: false,
  },
] as const;

export const FIXTURE_WEEK: AppWeek = {
  week: 7,
  range: "Nov 23 to Nov 29",
  focus: "This week goes after your weak foot.",
  sessions: sessions.map((s) => {
    const drills = s.files.map((f, i) =>
      drill(`00000000-0000-4000-8000-0000000${s.n}${i}000`, f[0], f[1], f[2], f[3], f[4], f[5], s.done)
    );
    const minutesTotal = drills.reduce((a, d) => a + d.minutes, 0);
    const headlines: Record<number, string> = { 1: "Weak foot and passing", 2: "Ball mastery and passing", 3: "Weak foot and first touch", 4: "1v1 moves and passing" };
    return {
      n: s.n,
      name: `Session ${s.n}`,
      extra: false,
      headline: headlines[s.n],
      image: drills[2].poster,
      minutesTotal,
      done: s.done ? drills.length : 0,
      total: drills.length,
      complete: s.done,
      drills,
    };
  }),
  current: 3,
  planCount: 4,
  sessionsLeft: 2,
  weekDone: false,
  oneMore: null,
  nextWeekLine: "Your coach is building week 8. It drops Monday.",
  dropLine: "Four sessions. This week goes after your weak foot.",
  lastWeekLine: "Last week you finished 3 sessions and trained 1h 4m.",
  ladder: [
    { key: "goal", label: "Goal", value: "Start for my club team" },
    { key: "week", label: "This week", value: "2 of 4" },
  ],
  totalMinutes: 262,
  onBreak: null,
  hasWall: true,
};

export const FIXTURE_YOU: AppYou = {
  card: { name: "Marcus B.", since: "Member since Oct 2026", tier: "Elite" },
  position: "Attacking midfield",
  week: 7,
  weekMinutesDone: 54,
  weekMinutesPlanned: 104,
  allTimeMinutes: 262,
  sessionsDone: 11,
  bars: [
    { week: 1, minutes: 38 },
    { week: 2, minutes: 52 },
    { week: 3, minutes: 30 },
    { week: 4, minutes: 64 },
    { week: 5, minutes: 0 },
    { week: 6, minutes: 24 },
    { week: 7, minutes: 54 },
  ],
  areas: [
    { area: "Weak foot", minutes: 96, thisWeek: 12 },
    { area: "Ball mastery", minutes: 64, thisWeek: 12 },
    { area: "Passing", minutes: 52, thisWeek: 16 },
    { area: "Plyo warm-ups", minutes: 30, thisWeek: 8 },
    { area: "1v1 moves", minutes: 20, thisWeek: 0 },
  ],
  medals: [
    { hours: 1, earned: true },
    { hours: 3, earned: true },
    { hours: 5, earned: false },
  ],
  next: { hours: 5, minutesAway: 38 },
  achievements: [
    // the badges' own titles and lines (lib/elite/achievement-rules.ts)
    { id: "a1", title: "10 Sessions", detail: "Ten full sessions in the bank" },
    { id: "a2", title: "Week Conquered", detail: "Every drill in a week, done" },
    { id: "a3", title: "First Session", detail: "Your first full session, done" },
  ],
};

export const FIXTURE_EXTRA: AppExtra = {
  shelves: [
    { key: "ball_mastery", label: "Ball Mastery", blurb: "Touches, cones, control. Any space." },
    { key: "wall_work", label: "Wall Work", blurb: "Passing and weak foot against a wall." },
    { key: "one_v_one", label: "1v1 Skills", blurb: "Moves, feints, beating a defender." },
  ],
  groups: [
    {
      key: "ball",
      label: "Ball mastery",
      drills: [
        { id: "x1", title: "2 touch ball mastery variation 2", minutes: 6, poster: m("/drills/posters/two-touch-ball-mastery-v2.jpg"), doneBefore: false },
        { id: "x2", title: "L turn, roll, touch", minutes: 6, poster: m("/drills/posters/l-turn-roll-touch.jpg"), doneBefore: true },
      ],
    },
    {
      key: "weak",
      label: "Weak foot",
      drills: [
        { id: "x3", title: "Weak foot pop and settle", minutes: 6, poster: m("/drills/posters/weak-foot-pop-and-settle.jpg"), doneBefore: false },
        { id: "x4", title: "Weak foot tap, pull, push", minutes: 5, poster: m("/drills/posters/weak-foot-tap-pull-push.jpg"), doneBefore: true },
      ],
    },
  ],
  warmUpMinutes: 4,
  finisherMinutes: 0,
  error: null,
};

// The drill bank: part of the real bank, its names, sets, words and clips
// as the coach wrote them, a few cut short (elite_drills, read Nov 30
// 2026). The example
// member trains with a wall in open space, so every drill fits them; the
// course drills and the warm-ups are not trained on their own, and say so.
function bankRow(
  id: string,
  area: string,
  title: string,
  file: string,
  minutes: number,
  reps: string,
  how: string,
  cues: string,
  level: AppBankDrill["level"],
  tags: string[],
  more: Partial<AppBankDrill> = {}
): AppBankDrill {
  return {
    id,
    title,
    area,
    minutes,
    reps,
    how,
    cues,
    harder: null,
    level,
    tags,
    poster: m(`/drills/posters/${file}.jpg`),
    video: m(`/drills/${file}.mp4`),
    fits: true,
    trainable: true,
    why: null,
    doneBefore: false,
    ...more,
  };
}

const COURSE_WHY = "This one belongs to a course. Work through it there, in Courses.";
const WARMUP_WHY = "Every session starts with a warm-up like this one.";
const FEW = ["Few yards"];

export const FIXTURE_DRILL_BANK: AppDrillBank = {
  groups: [
    {
      key: "ball_mastery",
      label: "Ball mastery",
      drills: [
        bankRow("b-bm1", "ball_mastery", "2 touch ball mastery variation 1", "two-touch-ball-mastery-v1", 5, "3 x 1 min, rest 30 sec", "Two cones a foot apart, ball between them. Two touches with the inside of one foot, then the other foot takes over, two touches back. Stay on your toes and keep the ball inside the cones the whole time.", "Light on your toes, soft touches, eyes up once the rhythm is there", 1, FEW, { doneBefore: true }),
        bankRow("b-bm2", "ball_mastery", "Figure-8 dribble", "figure-8-dribble", 9, "6 x 45 sec on, 45 sec off", "Two cones two yards apart. Tight figure-8 through them, close touches both feet.", "Ball glued to the foot, head up on the straights", 1, FEW),
        bankRow("b-bm3", "ball_mastery", "2 touch ball mastery variation 2", "two-touch-ball-mastery-v2", 5, "3 x 1 min, rest 30 sec", "Same two cones a foot apart, ball between them. Two touches then a step across the ball, switch feet and repeat the other way. Faster rhythm than variation 1.", "Quick feet, the ball never leaves the gate, head up", 2, FEW),
        bankRow("b-bm4", "ball_mastery", "L turn, roll, touch", "l-turn-roll-touch", 5, "3 x 1 min, rest 30 sec", "Ball at your feet, no cones. Pull the ball back and push it out to the side for the L turn, sole roll it across to the other foot, one touch to set it, then repeat the other way. Both feet, same speed.", "Sharp L, smooth roll, one clean touch to reset", 2, FEW, { doneBefore: true }),
        bankRow("b-bm5", "ball_mastery", "Push pull, fake roll, roll across", "push-pull-fake-roll", 5, "3 x 1 min, rest 30 sec", "Two cones two feet apart. Push pull at the first cone, sell the fake roll, then roll the ball across to the other cone and repeat the sequence the other way.", "Sell the fake with your whole body, stay low, no dead touches between moves", 3, FEW),
        bankRow("b-bm6", "ball_mastery", "One touch, catch", "juggling-one-touch-catch", 5, "3 x 10 reps, rest 30 sec", "Ball in your hands. Drop it, one touch, catch it at your chest. Repeat. Standing in one spot.", "Toe up, ankle locked, hit the middle of the ball. Catch at your chest without reaching.", 1, FEW, { trainable: false, why: COURSE_WHY }),
      ],
    },
    {
      key: "weak_foot",
      label: "Weak foot",
      drills: [
        bankRow("b-wf1", "weak_foot", "Weak foot tap, pull, push", "weak-foot-tap-pull-push", 5, "3 x 1 min, rest 30 sec", "Ball at your feet, weak foot only. Tap the ball with the inside, pull it back with the sole, push it forward with the laces, then straight into the next rep. Stay in one spot.", "Weak foot only, soft tap, firm push, same rhythm every rep", 1, FEW),
        bankRow("b-wf2", "weak_foot", "Weak foot pop and settle", "weak-foot-pop-and-settle", 5, "3 x 10 reps, rest 30 sec", "Ball at your feet. Pop it up with the weak foot, let it drop, and settle it dead on the ground with the same foot. Reset and go again.", "Clean pop, soft cushion, ball dead at your feet before the next one", 1, FEW),
        bankRow("b-wf3", "weak_foot", "Weak foot outside pull, inside pull", "weak-foot-outside-pull-inside-pull", 5, "3 x 1 min, rest 30 sec", "Ball at your feet, weak foot only. Pull the ball across with the outside of the foot, then pull it back the other way with the inside, sole to ball each time. Stay in one spot.", "Weak foot only, ball under control both directions, head up on the last 15", 2, FEW),
        bankRow("b-wf4", "weak_foot", "Weak foot pop and juggle", "weak-foot-pop-and-juggle", 5, "3 x 1 min, rest 30 sec", "Ball at your feet. Pop it up with the weak foot and keep it up, weak foot only, as many as you can. When it drops, reset and go again.", "Weak foot only, knee soft, ball below the waist, count your best run", 2, FEW, { doneBefore: true }),
        bankRow("b-wf5", "weak_foot", "Wall pass, touch, stepover", "wall-pass-touch-stepover", 6, "3 x 90 sec, rest 30 sec", "Cone a few feet in front of a wall. Pass into the wall, take a touch off the return, hit a stepover, then touch across to the other side of the cone and pass again.", "Firm pass, clean first touch, sell the stepover before the touch across", 2, ["Wall"]),
        bankRow("b-wf6", "weak_foot", "Wall pass, touch behind the leg", "wall-pass-behind-the-leg", 6, "3 x 90 sec, rest 30 sec", "Cone a few feet in front of a wall. Pass into the wall, then take the return touch behind your standing leg to the other side of the cone and pass again. Work both feet.", "Firm pass, disguise the touch, stay on your toes through the switch", 3, ["Wall"]),
      ],
    },
    {
      key: "one_v_one",
      label: "1v1 moves",
      drills: [
        bankRow("b-1v1", "one_v_one", "Neymar Feint", "neymar-feint", 9, "3 x 12 each side, rest 45 sec", "Open space or a single cone as the defender. Dribble forward, stop abruptly, and drop your shoulder in the opposite direction. Explode forward past the defender.", "Sell the fake, drop shoulder, explode out", 1, FEW),
        bankRow("b-1v2", "one_v_one", "Maradona", "maradona", 9, "3 x 12 each side, rest 45 sec", "One cone as the defender. Dribble in, stop the ball with one sole, spin 180 over it, drag it away with the other sole and accelerate out.", "Stay low through the spin, body between ball and defender, exit at speed", 2, FEW),
        bankRow("b-1v3", "one_v_one", "Elastico", "elastico", 9, "3 x 12 each side, rest 45 sec", "One cone as the defender. Push the outside of your foot into the ball, then snap it back inside in one fluid touch and go past.", "One motion, sell the outside push, snap inside late", 3, FEW),
      ],
    },
    {
      key: "passing",
      label: "Passing",
      drills: [
        bankRow("b-ps1", "passing", "Two touch passing", "two-touch-passing", 6, "3 x 90 sec, rest 30 sec", "One cone a few feet from a wall. Pass into the wall with the inside of your foot, take one touch across to the other side of the cone, and pass again with the other foot.", "Inside of the foot, firm and flat, touch across with purpose, never a dead touch", 1, ["Wall"], { doneBefore: true }),
        bankRow("b-ps2", "passing", "3 cone turning drill", "triangle-turning", 6, "3 x 90 sec, rest 30 sec", "Three cones in a triangle a few feet from a wall, one back cone and two front cones. Pass into the wall from in front of the back cone, take an inside touch around one of the front cones, lap around it and pass again.", "Sharp turn around the cone, ball tight through the lap, firm pass every time", 2, ["Wall"], { doneBefore: true }),
        bankRow("b-ps3", "passing", "Pass, touch past, Cruyff turn", "pass-cruyff-turn", 6, "3 x 90 sec, rest 30 sec", "Two cones 3 to 5 feet apart, a few feet from a wall. Pass through the gap into the wall, take the return touch past one cone with the inside of your foot, Cruyff turn back into the space, and pass again.", "Sell the Cruyff, turn tight behind the standing leg, firm pass out of the turn", 3, ["Wall"]),
      ],
    },
    {
      key: "scanning",
      label: "Scanning",
      drills: [
        bankRow("b-sc1", "scanning", "Freestyle dribbling with head up", "freestyle-dribbling-head-up", 8, "4 x 45 sec on, 30 sec off", "Ball at your feet in open space. Dribble freely, mixing touches and moves, and lift your eyes off the ball before every change of direction. Pick a spot ahead, look at it, then move.", "Eyes up before every turn, soft touches, say what you see out loud", 2, []),
        bankRow("b-sc2", "scanning", "Juggling and scanning", "juggling-and-scanning", 8, "4 x 45 sec on, 30 sec off", "Juggle the ball and shoulder-check both ways between touches without losing it. Start with one check every few touches, then every touch.", "Check both shoulders, keep the ball below the waist, head back to the ball before it drops", 2, FEW),
      ],
    },
    {
      key: "speed",
      label: "Speed",
      drills: [
        bankRow("b-sp1", "speed", "Kneel and drive", "speed-kneel-and-drive", 5, "4 each side, walk back between each", "Start on one knee at the cone, back knee down, front foot flat. Drive out of the kneel straight into a sprint. Both sides.", "Push the ground away with the front foot. Stay low for the first three steps. The arms drive the legs.", 1, [], { trainable: false, why: COURSE_WHY }),
        bankRow("b-sp2", "speed", "The cross", "speed-the-cross", 5, "4 rounds, full rest between each", "Five cones in a cross, one in the middle. Start on the middle cone. Sprint to the top cone and backpedal to the middle. Shuffle to each side cone and back. Backpedal to the bottom cone and sprint back.", "Face the same way the whole time. Low in every shuffle, feet never cross. Touch the middle cone every time.", 3, [], { trainable: false, why: COURSE_WHY }),
      ],
    },
    {
      key: "strength",
      label: "Strength",
      drills: [
        bankRow("b-st1", "strength", "Front plank", "strength-front-plank", 5, "3 x 30 sec", "Forearms and toes, straight line from head to heels. Hold.", "Squeeze glutes, don't let the hips sag", null, FEW),
        bankRow("b-st2", "strength", "V-ups", "strength-v-ups", 5, "3 x 10, rest 30 sec", "On your back, arms overhead, legs straight. Fold up so the hands and feet meet above the hips, lower back down with control.", "Legs straight, reach for the feet, control the way down", null, FEW),
        bankRow("b-st3", "strength", "Single leg bridge", "strength-single-leg-bridge", 5, "3 x 8 each side", "On your back, one foot planted, the other knee pulled toward the chest. Drive the hips up through the planted heel, then lower.", "Hips level, no twisting", null, FEW),
      ],
    },
    {
      key: "warm_ups",
      label: "Warm-ups",
      drills: [
        bankRow("b-wu1", "warm_ups", "Pogo jumps", "plyo-pogo-jumps", 4, "3 x 15", "Feet hip width, hands relaxed. Jump as high as you can using only a slight knee bend, the bounce comes from your ankles and calves. Land and leave the ground again instantly.", "Minimal knee bend, get tall, spring off the floor like it's hot", null, FEW, { trainable: false, why: WARMUP_WHY }),
        bankRow("b-wu2", "warm_ups", "Broad jumps", "plyo-broad-jumps", 4, "3 x 5", "Feet shoulder width. Sink into a squat, swing your arms back, then explode forward and jump as far as you can. Stick the landing in a squat, hold for one second, reset, and go again.", "Big arm swing, jump out not up, stick every landing quiet", null, FEW, { trainable: false, why: WARMUP_WHY }),
        bankRow("b-wu3", "warm_ups", "Lateral hops over object", "plyo-lateral-hops", 4, "3 x 20 seconds", "Put a ball, shoe, or cone on the floor. On both feet, hop side to side over it without stopping between reps. Stay on the balls of your feet.", "Quick off the floor, knees soft, eyes up not down", null, FEW, { trainable: false, why: WARMUP_WHY }),
      ],
    },
  ],
  bookends: { skill: "We add a warm-up first.", strength: "We add a warm-up first." },
};

// The Courses library: four of the real courses, cut short. The drills,
// their clips and stills are the real bank's and the words are the
// courses' own (supabase/migrations 041, 043, 044, 048 to 053, 057).
function courseDrill(id: string, title: string, file: string, more: Partial<AppCourseStep> = {}): AppCourseStep {
  return {
    id,
    kind: "drill",
    title,
    tag: null,
    cue: null,
    passMark: null,
    blocks: [],
    video: m(`/drills/${file}.mp4`),
    poster: m(`/drills/posters/${file}.jpg`),
    download: null,
    ...more,
  };
}

function coursePage(id: string, title: string, body: string): AppCourseStep {
  return { id, kind: "lesson", title, tag: null, cue: null, passMark: null, blocks: lessonBlocks(body), video: null, poster: null, download: null };
}

export const FIXTURE_COURSES: AppCourse[] = [
  {
    slug: "keep-it-up",
    name: "Keep It Up",
    subtitle: "The Juggling Ladder",
    kind: "drill",
    intro: [
      "Start at Level 1, even if you can already juggle.",
      "Pass the catch version, then work the keep it up version, then move up.",
      "A pass mark is in a row. A drop ends the attempt.",
      "Film the day you pass a level.",
    ],
    cover: m("/drills/posters/juggling-one-touch-catch.jpg"),
    levels: [
      {
        no: 1,
        label: "Level 1",
        name: "One touch",
        steps: [
          courseDrill("k11", "One touch, catch", "juggling-one-touch-catch", {
            tag: "beginner",
            cue: "Toe up, ankle locked, hit the middle of the ball.",
            passMark: "10 in a row",
          }),
          courseDrill("k12", "One touch, keep it up", "juggling-one-touch-keep-it-up", { tag: "advanced", cue: "Small touches, both feet." }),
        ],
      },
      {
        no: 2,
        label: "Level 2",
        name: "Two touches each foot",
        steps: [
          courseDrill("k21", "Two touches each foot, catch", "juggling-two-touches-each-foot-catch", {
            tag: "beginner",
            cue: "The first touch is small, the second one sends it to your chest for the catch.",
            passMark: "10 in a row",
          }),
          courseDrill("k22", "Two touches each foot, keep it up", "juggling-two-touches-each-foot-keep-it-up", {
            tag: "advanced",
            cue: "Small touches, stay on the balls of your feet.",
          }),
        ],
      },
    ],
  },
  {
    slug: "weak-foot",
    name: "Weak Foot",
    subtitle: "Both feet, no excuses.",
    kind: "drill",
    intro: [],
    cover: m("/drills/posters/weak-foot-tap-pull-push.jpg"),
    levels: [
      {
        no: 1,
        label: "Level 1",
        name: "Touches",
        steps: [
          courseDrill("w11", "Weak foot tap, pull, push", "weak-foot-tap-pull-push", { tag: "beginner" }),
          courseDrill("w12", "Weak foot outside pull, inside pull", "weak-foot-outside-pull-inside-pull", { tag: "advanced" }),
        ],
      },
      {
        no: 2,
        label: "Level 2",
        name: "Off the ground",
        steps: [
          courseDrill("w21", "Weak foot pop and settle", "weak-foot-pop-and-settle", { tag: "beginner" }),
          courseDrill("w22", "Weak foot pop and juggle", "weak-foot-pop-and-juggle", { tag: "advanced" }),
        ],
      },
    ],
  },
  {
    slug: "shooting",
    name: "Shooting from Distance & Finishing in the Box",
    subtitle: "Score with either foot.",
    kind: "drill",
    intro: ["Every drill is 3 sets of 5 on each foot.", "You need a goal and a few cones. Bring every ball you have.", "Pick your corner before you start, then hit it."],
    cover: m("/courses/shooting.jpg"),
    levels: [
      {
        no: 1,
        label: "Level 1",
        name: "One touch, then shoot",
        steps: [
          courseDrill("sh1", "Touch past the cones, right side", "shooting-touch-past-right-side", { cue: "Push it past the right side. Shoot with your right foot." }),
          courseDrill("sh2", "Touch past the cones, left side", "shooting-touch-past-left-side", { cue: "Push it past the left side. Shoot with your left foot." }),
        ],
      },
      {
        no: 2,
        label: "Level 2",
        name: "Out of the air",
        steps: [
          courseDrill("sh4", "Out of the air, shoot", "shooting-out-of-the-air", { cue: "Kill the ball first. Then push it toward the goal." }),
        ],
      },
      { no: 3, label: "Level 3", name: "Off the dribble", steps: [courseDrill("sh5", "Dribble through the cones, shoot", "shooting-dribble-through-and-shoot", { cue: "Small touches in the cones, one big touch out." })] },
      {
        no: 4,
        label: "Watch",
        name: "Tutorials",
        steps: [
          { ...courseDrill("sh3", "How to strike a volley", "tutorial-volley"), kind: "lesson", sound: true, blocks: lessonBlocks("THREE THINGS TO REMEMBER\nGet your chest over the ball.\nStrike it with your laces.\nWrap your hips around the ball, toward your target.\n\nPRACTICE IT\nHave a partner toss you the ball. 3 sets of 5 on each foot.") },
          { ...courseDrill("sh6", "How to score with your head", "tutorial-heading"), kind: "lesson", sound: true, blocks: lessonBlocks("HEAD IT ON GOAL\nHit it with your forehead. Keep your eyes on your target and use your arms to guide you.\n\nPRACTICE IT\nHave a partner toss you the ball. 3 sets of 5.") }],
      },
    ],
  },
  {
    slug: "speed",
    name: "Speed",
    subtitle: "Explosive first steps and quick feet.",
    kind: "drill",
    intro: ["Warm up first, every time.", "Work one level at a time. Full rest between reps; speed is never tired work.", "Land soft, leave fast."],
    cover: m("/drills/posters/plyo-pogo-jumps.jpg"),
    levels: [
      {
        no: 1,
        label: "Level 1",
        name: "Warm-up",
        steps: [
          courseDrill("s11", "Pogo jumps", "plyo-pogo-jumps"),
          courseDrill("s12", "Lateral hops over object", "plyo-lateral-hops"),
          courseDrill("s13", "Broad jumps", "plyo-broad-jumps"),
        ],
      },
      {
        no: 2,
        label: "Level 2",
        name: "Technique",
        steps: [
          courseDrill("s21", "Stop and go", "speed-stop-and-go"),
          courseDrill("s22", "50%, 100%, 25%", "speed-50-100-25"),
          courseDrill("s23", "Sprint around the cones", "speed-sprint-around-the-cones"),
        ],
      },
    ],
  },
  {
    slug: "general-nutrition-guide",
    name: "General Nutrition Guide",
    subtitle: "Fuel for a training day, a match day, and the hours between.",
    kind: "lesson",
    intro: [
      "A guide, not a plan. General food guidance for a young player, nothing more.",
      "No calorie counts, no supplements, no weight targets. Allergies, a medical condition or anything about weight is a conversation with your doctor, not a page in an app.",
      "Ask us anything here. We will tell you what we know and when to ask someone else.",
    ],
    cover: m("/courses/general-nutrition-guide.jpg"),
    levels: [
      {
        no: 1,
        label: "Part 1",
        name: "Start here",
        steps: [
          coursePage(
            "n11",
            "Three rules",
            "Everything in this guide comes back to three things.\n\nEAT ENOUGH\nA player who trains four times a week and plays on the weekend needs more food than a kid who does not. Hungry is normal. Eat.\n\nEAT ON TIME\nThe same food at the wrong time is a heavy stomach at kickoff or an empty tank at the hour mark. The pages here are mostly about when.\n\nDRINK BEFORE YOU ARE THIRSTY\nBy the time you feel thirsty you are already behind. Water through the day, a bottle at every session.\n\nRULES OF THUMB\n\nThis is general guidance for healthy young players. It is not medical advice. Allergies, a condition, or any question about weight go to your doctor first.\n\nNothing here needs a supplement, a powder or a special product. Food from the grocery store does the job."
          ),
          coursePage(
            "n12",
            "The plate",
            "The simplest picture of a good meal, and it works for breakfast, lunch and dinner.\n\nHALF THE PLATE\nFruit and vegetables. Any kind, any color, cooked or raw. More color, more good.\n\nA QUARTER\nCarbs. Rice, pasta, potatoes, bread, oats, tortillas. This is the fuel for the session; players who cut carbs run out of gas.\n\nA QUARTER\nProtein. Chicken, fish, eggs, beef, beans, yogurt, tofu. This is what repairs the legs after the work.\n\nRULES OF THUMB\n\nOn a training day or a match day, the carb quarter grows. That is the only change.\n\nPortions: roughly your own fist for carbs, your own palm for protein. Hands grow with the player, so the portion does too.\n\nWater with the meal. Milk is fine. Soda and energy drinks are not food."
          ),
        ],
      },
      {
        no: 2,
        label: "Part 2",
        name: "A training day",
        steps: [
          coursePage(
            "n21",
            "Before training",
            "Train on a full tank, never a full stomach.\n\nTWO TO THREE HOURS BEFORE\nA normal meal from the plate. Lunch before an after-school session; dinner early before an evening one.\n\nTHIRTY TO SIXTY MINUTES BEFORE\nSomething small and mostly carbs. A banana. Toast with peanut butter or jam. A granola bar. Pretzels. A small bowl of cereal.\n\nRULES OF THUMB\n\nIf practice is straight after school, the snack in the bag matters more than anything else on this page. Pack it in the morning.\n\nNothing new and nothing heavy close to a session. Fried food, a big burger or a milkshake an hour before is a stomach ache, not fuel.\n\nWater with the snack, and the bottle goes to the session full."
          ),
        ],
      },
    ],
  },
];

// The shelf, as the server would cut it from those courses.
export function fixtureShelf(): AppCourseList {
  // a kid account gets every course open (kid mode, 116)
  const locked = now().free && !now().kid;
  return {
    locked,
    courses: FIXTURE_COURSES.map((c) => ({ slug: c.slug, name: c.name, subtitle: c.subtitle, cover: c.cover, locked })),
  };
}

const COURSE_PATH = "/api/app/courses/";

function stateFor(kind: string): AppMemberState {
  switch (kind) {
    case "consent":
      return { kind: "consent" };
    case "onboarding":
      return { kind: "onboarding" };
    case "membership":
      return {
        kind: "membership",
        gate: {
          title: "One step left",
          body: "Your profile is saved. Your coach switches your membership on from their side, and then your first week shows up here. If you have been waiting more than a day, email your coach.",
          emailCoach: true,
        },
      };
    case "pro_checkout":
      return {
        kind: "pro_checkout",
        gate: { title: "Start Strive Elite", body: "Your account is ready. Start your membership to build your first week.", emailCoach: false, startPro: true },
      };
    default:
      return { kind: "ok" };
  }
}

// ---- The free app's example: Marcus and three friends -------------------
// Every picture is a still of one of our own drill clips, standing in for a
// profile photo or a training photo. Nobody here is a real person.
const ME_PHOTO = m("/drills/posters/juggling-one-touch-keep-it-up.jpg");
const FRIENDS = [
  { id: "f-diego", name: "Diego R.", first: "Diego", initials: "DR", photo: m("/drills/posters/weak-foot-pop-and-juggle.jpg"), minutes: 195, today: 75 },
  { id: "f-nico", name: "Nico A.", first: "Nico", initials: "NA", photo: m("/drills/posters/two-touch-ball-mastery-v1.jpg"), minutes: 150, today: 45 },
  { id: "f-jalen", name: "Jalen T.", first: "Jalen", initials: "JT", photo: m("/drills/posters/speed-kneel-and-drive.jpg"), minutes: 90, today: 0 },
] as const;
// A CLUBMATE WHO IS NOT A FRIEND (joining a club makes no friends, Nov 30
// 2026): Kai trains with Marcus at Renegados FC, so his posts are in the
// Clubs feed, and he is never found by the search for friends.
const KAI = { id: "f-kai", name: "Kai M.", first: "Kai", initials: "KM", photo: m("/drills/posters/plyo-broad-jumps.jpg") } as const;
// PASS THE BALL (src/Ball.tsx): "ballfrom" Diego passed Marcus the ball
// and Marcus has not trained; every other free state has trained and can
// pass (Diego passed it first); "ballpassed" passed it to Jalen, who passed
// it on to Kai. Andre and Luca are made up like the rest.
const BALL_FACES = {
  me: { id: "me", name: "Marcus B.", photo: ME_PHOTO },
  diego: { id: "f-diego", name: "Diego R.", photo: m("/drills/posters/weak-foot-pop-and-juggle.jpg") },
  nico: { id: "f-nico", name: "Nico A.", photo: m("/drills/posters/two-touch-ball-mastery-v1.jpg") },
  jalen: { id: "f-jalen", name: "Jalen T.", photo: m("/drills/posters/speed-kneel-and-drive.jpg") },
  kai: { id: "f-kai", name: "Kai M.", photo: m("/drills/posters/plyo-broad-jumps.jpg") },
  andre: { id: "f-andre", name: "Andre S.", photo: m("/drills/posters/maradona.jpg") },
  luca: { id: "f-luca", name: "Luca M.", photo: m("/drills/posters/elastico.jpg") },
} as const;
let ballPassedTo: string | null = null;
function fixtureBall() {
  const s = chosenState();
  const F = BALL_FACES;
  const chainOf = (ids: (keyof typeof F)[]) =>
    ids.map((k, i) => ({ ...F[k], you: k === "me", holder: i === ids.length - 1 }));
  if (s === "ballfrom") return { ok: true, from: F.diego, canPass: false, passedTo: null, friends: [], chain: 3, chainPeople: chainOf(["nico", "diego", "me"]) };
  if (s === "ballpassed")
    return { ok: true, from: F.diego, canPass: false, passedTo: F.jalen, friends: [], chain: 5, chainPeople: chainOf(["nico", "diego", "me", "jalen", "kai"]) };
  const friends = [F.andre, F.jalen, F.kai, F.luca];
  const to = friends.find((f) => f.id === ballPassedTo);
  if (to) return { ok: true, from: F.diego, canPass: false, passedTo: to, friends: [], chain: 4, chainPeople: [...chainOf(["nico", "diego", "me"]).map((p) => ({ ...p, holder: false })), { ...to, you: false, holder: true }] };
  return { ok: true, from: F.diego, canPass: true, passedTo: null, friends, chain: 3, chainPeople: chainOf(["nico", "diego", "me"]) };
}

// COMMENTS (105): two on Diego's post, one on Marcus's own once it is up,
// none on Nico's ("No comments yet. Be the first."). Written, deleted and
// reported comments last for the run.
type FixtureComment = { id: string; post: string; who: { id: string; name: string; initials: string; photo: string }; body: string; ago: string };
const ME_WHO = { id: "me", name: "Marcus B.", initials: "MB", photo: "" };
let fixtureComments: FixtureComment[] = [
  { id: "c-1", post: "p-diego", who: { id: "f-nico", name: "Nico A.", initials: "NA", photo: m("/drills/posters/two-touch-ball-mastery-v1.jpg") }, body: "Wall work before school is crazy. Respect.", ago: "35m" },
  { id: "c-2", post: "p-diego", who: { id: "f-jalen", name: "Jalen T.", initials: "JT", photo: m("/drills/posters/speed-kneel-and-drive.jpg") }, body: "Same wall tomorrow? @marcus.b you in?", ago: "20m" },
  { id: "c-3", post: "p-me", who: { id: "f-diego", name: "Diego R.", initials: "DR", photo: m("/drills/posters/weak-foot-pop-and-juggle.jpg") }, body: "Weak foot looking clean.", ago: "Just now" },
];
// the @usernames of the example (122): Marcus and his three friends
const FIXTURE_HANDLES: Record<string, string> = { "marcus.b": "me", "diego.r": "f-diego", "nico.a": "f-nico", "jalen.t": "f-jalen" };
function commentCount(post: string): number {
  return fixtureComments.filter((c) => c.post === post).length;
}
function fixtureCommentsFor(post: string) {
  const owner = post === "p-me" ? "me" : post === "p-diego" ? "f-diego" : post === "p-nico" ? "f-nico" : "other";
  const yourPost = owner === "me";
  const comments: CommentView[] = fixtureComments
    .filter((c) => c.post === post)
    .map((c) => {
      const mine = c.who.id === "me";
      return {
        id: c.id,
        authorId: c.who.id,
        name: c.who.name,
        initials: c.who.initials,
        photo: mine ? ME_PHOTO : c.who.photo,
        body: c.body,
        ago: c.ago,
        mine,
        canDelete: mine || yourPost,
        canReport: !mine,
        // @mentions (122): the handles the example server knows
        mentions: Object.fromEntries(mentionHandles(c.body).flatMap((h) => (FIXTURE_HANDLES[h] ? [[h, FIXTURE_HANDLES[h]] as const] : []))),
      };
    });
  return { ok: true, postId: post, postOwnerId: owner, yourPost, comments };
}

// FIND ANYONE (Dec 7 2026): two findable players Marcus is neither friends
// nor clubmates with. Search finds them, the public board ranks them, and
// their profile opens as the public card (no photos) with Add friend.
const STRANGERS = [
  { id: "s-luca", name: "Luca P.", first: "Luca", initials: "LP", username: "luca.p", photo: m("/drills/posters/speed-zigzag-sprint.jpg"), minutes: 340, all: 2210, level: "Elite", playingFor: "Loudoun 2009" },
  { id: "s-ayo", name: "Ayo K.", first: "Ayo", initials: "AK", username: "ayo.k10", photo: m("/drills/posters/wall-pass-touch-stepover.jpg"), minutes: 255, all: 1480, level: "Competitive", playingFor: null },
] as const;
// friend requests Marcus sent from search or a profile in this example
const requested = new Set<string>();
function relationIn(id: string): Relation {
  if (FRIENDS.some((f) => f.id === id)) return "friends";
  return requested.has(id) ? "requested" : "add";
}
// Marcus's clubs in his own order: Renegados FC first (fixtures-clubs.ts)
const FIRST_CLUB = "Renegados FC";

// SUGGESTED FOR YOU (111): example players only, the bank's stills as
// photos, each with the reason the server would give (lib/elite/suggestions.ts).
const SUGGESTED = [
  { id: "s-luca", name: "Luca P.", username: "luca.p", photo: m("/drills/posters/speed-zigzag-sprint.jpg"), reason: "contact" as const },
  { id: "s-theo", name: "Theo W.", username: "theo.w", photo: m("/drills/posters/la-croqueta.jpg"), reason: "contact" as const },
  { id: "s-ayo", name: "Ayo K.", username: "ayo.k10", photo: m("/drills/posters/wall-pass-touch-stepover.jpg"), reason: "mutual" as const, mutual: ["Diego", "Nico", "Jalen"] },
  { id: "s-malik", name: "Malik J.", username: "malik.j", photo: m("/drills/posters/elastico.jpg"), reason: "mutual" as const, mutual: ["Nico"] },
  { id: KAI.id, name: KAI.name, username: "kai.m", photo: KAI.photo, reason: "club" as const, club: "Renegados FC" },
  { id: "s-owen", name: "Owen R.", username: "owen.r", photo: m("/drills/posters/maradona.jpg"), reason: "club" as const, club: "Gainesville HS" },
  { id: "s-rafa", name: "Rafa L.", username: "rafa.l", photo: m("/drills/posters/mbappe-chop.jpg"), reason: "near" as const },
  { id: "s-sam", name: "Sam O.", username: "sam.o", photo: m("/drills/posters/speed-side-bounds.jpg"), reason: "top" as const },
];
const suggestionHidden = new Set<string>();
function suggestionCard(x: (typeof SUGGESTED)[number]): AppSuggestion {
  const first = x.name.split(" ")[0];
  const line =
    x.reason === "contact"
      ? REASON_CONTACT
      : x.reason === "mutual"
        ? mutualReason(x.mutual![0], x.mutual!.length - 1)
        : x.reason === "club"
          ? x.club!
          : x.reason === "near"
            ? REASON_NEAR
            : REASON_TOP;
  return { id: x.id, name: x.name, first, initials: initialsOf(x.name), username: x.username, photo: x.photo, line, reason: x.reason, relation: relationIn(x.id) };
}
// people you may know: everyone but the contacts (those come from the phone's
// own contacts, below), the hidden ones gone
function fixtureSuggestions(offset: number): AppSuggestions {
  const all = SUGGESTED.filter((x) => x.reason !== "contact" && !suggestionHidden.has(x.id)).map(suggestionCard);
  const page = all.slice(offset, offset + 20);
  return { available: true, items: page, next: offset + 20 < all.length ? offset + 20 : null };
}
function fixtureContactMatches(): AppSuggestionContacts {
  return { items: SUGGESTED.filter((x) => x.reason === "contact" && !suggestionHidden.has(x.id)).map(suggestionCard) };
}

// Search your friends: Marcus's three friends, and nobody else.
function fixtureFriends(): AppFriends {
  const l = now();
  if (l.alone) return { friends: [] };
  return {
    friends: FRIENDS.map((f) => ({ id: f.id, name: f.name, initials: f.initials, username: `${f.first.toLowerCase()}.${f.name.slice(-2, -1).toLowerCase()}`, photo: f.photo })),
  };
}
// FIND ANYONE: friends first, then the findable players (lib/elite/discovery.ts)
function fixtureSearch(raw: string): import("@shared/app-contract").AppSearch {
  const l = now();
  const people = [
    ...(l.alone ? [] : FRIENDS.map((f) => ({ id: f.id, name: f.name, initials: f.initials, username: `${f.first.toLowerCase()}.${f.name.slice(-2, -1).toLowerCase()}`, photo: f.photo as string | null, weekMinutes: f.minutes }))),
    { id: KAI.id, name: KAI.name, initials: KAI.initials, username: "kai.m", photo: KAI.photo as string | null, weekMinutes: 85 },
    ...STRANGERS.map((x) => ({ id: x.id, name: x.name, initials: x.initials, username: x.username as string | null, photo: x.photo as string | null, weekMinutes: x.minutes })),
  ];
  const q = raw.trim();
  if (q.replace(/^@/, "").length < SEARCH_MIN_CHARS) return { results: [], everyone: true };
  return {
    everyone: true,
    results: people
      .filter((p) => personMatches(p, q))
      .map((p) => ({ ...p, relation: relationIn(p.id) }))
      .sort((a, b) => Number(b.relation === "friends") - Number(a.relation === "friends") || a.name.localeCompare(b.name)),
  };
}
// THE PUBLIC BOARD: Marcus, his friends and the findable players this week
function fixturePublicBoard(): import("@shared/app-contract").AppPublicBoard {
  const l = now();
  const entries = [
    { id: "me", name: "Marcus B.", minutes: MY_WEEK_MINUTES + (l.posted ? POST_MINUTES : 0), photo: ME_PHOTO as string | null, starred: false },
    ...(l.alone ? [] : FRIENDS.map((f) => ({ id: f.id, name: f.name, minutes: f.minutes, photo: f.photo as string | null, starred: f.id === FRIENDS[0].id }))),
    { id: KAI.id, name: KAI.name, minutes: 85, photo: KAI.photo as string | null, starred: false },
    ...STRANGERS.map((x) => ({ id: x.id, name: x.name, minutes: x.minutes, photo: x.photo as string | null, starred: false })),
  ].map((e) => ({ ...e, discoverable: true, role: "player", freeApp: true }));
  return { available: true, board: publicBoard(entries, "me", []), hidden: false };
}
let discoverable = true;
// "Feature me on Strive's Instagram" (106): off until turned on
let featured = false;
const MY_WEEK_MINUTES = 120;
const POST_MINUTES = 45;
const TARGET = 240;

function fixtureFeed(): AppFreeFeed {
  const l = now();
  type Who = { id: string; name: string; first: string; initials: string; photo: string };
  const open = (id: string, f: Who, day: string, ago: string, minutes: number, file: string, caption: string | null, props: number): AppOpenCard => ({
    state: "open",
    id,
    ownerId: f.id,
    mine: false,
    name: f.name,
    first: f.first,
    initials: f.initials,
    kind: "training",
    minutes,
    caption,
    day,
    photoUrl: m(`/drills/posters/${file}.jpg`),
    ago,
    props,
    propped: false,
    // the friends who gave props: the other example friends, newest first
    propsBy: FRIENDS.filter((x) => x.id !== f.id)
      .slice(0, props)
      .map((x) => ({ id: x.id, first: x.first, name: x.name, photo: x.photo })),
    together: null,
    comments: commentCount(id),
    starred: false,
    photo: f.photo,
    // timed by the clock: the start photo sits in the corner of the finish photo
    timed: true,
    startPhotoUrl: m("/drills/posters/two-touch-ball-mastery-v1.jpg"),
    // the card it was made with (115): a friend's short name, and the first
    // friend's card carries a quote set in Classic gold at the bottom left
    cardName: f.name,
    ...(f.id === FRIENDS[0].id ? { corner: "bl" as const, quoteId: "mcgregor-see", quoteStyle: { x: 24, y: 150, size: 1.2, font: "classic" as const, color: "gold" as const } } : {}),
  });
  // the player's own post: in both feeds (it is for friends and clubs), its
  // time counted for his first club this week (tracker.ts clubTimeLine)
  const mine: AppOpenCard = {
    state: "open", id: "p-me", ownerId: "me", mine: true, name: "You", first: "You", initials: "MB", kind: "training", minutes: POST_MINUTES,
    caption: "Weak foot only.", day: "2026-11-24", photoUrl: m("/drills/posters/weak-foot-tap-pull-push.jpg"), ago: "Just now", props: 0, propped: false, together: null, comments: commentCount("p-me"), starred: false, photo: ME_PHOTO,
    timed: true, startPhotoUrl: m("/drills/posters/weak-foot-outside-pull-inside-pull.jpg"), audience: "all", cardName: "Marcus B.",
    ...(l.alone ? {} : { clubLine: `+${POST_MINUTES}m for ${FIRST_CLUB} this week` }),
  };
  const today: AppFeedCard[] = l.posted
    ? [
        mine,
        open("p-diego", FRIENDS[0], "2026-11-24", "42 min ago", 75, "wall-pass-touch-stepover", "Wall work before school.", 5),
        open("p-nico", FRIENDS[1], "2026-11-24", "2h ago", 45, "l-turn-roll-touch", null, 1),
      ]
    : [
        // friends' posts are open before you post (the lock is gone, Nov 30 2026)
        open("p-diego", FRIENDS[0], "2026-11-24", "42 min ago", 75, "wall-pass-touch-stepover", "Wall work before school.", 5),
        open("p-nico", FRIENDS[1], "2026-11-24", "2h ago", 45, "l-turn-roll-touch", null, 1),
      ];
  const faces: Face[] = [
    { id: "me", first: "You", initials: "MB", you: true, active: l.posted, starred: false, photo: ME_PHOTO },
    ...FRIENDS.map((f) => ({ id: f.id, first: f.first, initials: f.initials, you: false, active: f.today > 0, starred: false, photo: f.photo })),
  ];
  // no friends yet: the player's own post, and the invite to bring a teammate
  if (l.alone) {
    const mineOnly = today.filter((c) => c.state === "open" && c.mine);
    const weekMinutes = l.posted ? POST_MINUTES : 0;
    return {
      date: "Tuesday, Nov 24",
      unlocked: l.posted,
      faces: [faces[0]],
      friendCount: 0,
      friendsToday: 0,
      cards: mineOnly,
      // no club yet either: the Clubs feed says where clubs are
      clubCards: [],
      clubCount: 0,
      requests: [],
      week: { minutes: weekMinutes, target: TARGET, percent: Math.round((weekMinutes / TARGET) * 100) },
      invite: "https://thestriveapp.com/join?ref=EXAMPLE2",
      inviteText: INVITE_TEXT,
      firstDays: firstDays({ joinedAt: new Date(Date.now() - 86_400_000).toISOString(), posted: l.posted, friends: 0, clubs: 0, gaveProps: false }, Date.now()),
      squad: buildSquad({ trained: [], joined: [], passes: [], runningUntil: null }),
      // a new account nobody has brought in yet: "Got a code from a friend?"
      askCode: true,
    };
  }
  const minutes = MY_WEEK_MINUTES + (l.posted ? POST_MINUTES : 0);
  // THE SOCIAL BATCH (122): Jalen's clock is running, Nico's post is a
  // finish video, and Diego tagged Marcus on his training
  const batch = chosenState() === "socialbatch";
  const withBatch = (c: AppFeedCard): AppFeedCard =>
    !batch || c.state !== "open" ? c : c.id === "p-nico" ? { ...c, videoUrl: m("/drills/l-turn-roll-touch.mp4") } : c.id === "p-diego" ? { ...c, together: "with you" } : c;
  return {
    date: "Tuesday, Nov 24",
    unlocked: l.posted,
    ...(batch
      ? { trainingNow: [{ id: FRIENDS[2].id, first: FRIENDS[2].first, name: FRIENDS[2].name, initials: FRIENDS[2].initials, photo: FRIENDS[2].photo }], trainingNowLine: trainingNowLine([FRIENDS[2].first], "socialbatch") }
      : {}),
    faces,
    friendCount: FRIENDS.length,
    friendsToday: 2,
    cards: [
      ...today,
      open("p-jalen-y", FRIENDS[2], "2026-11-23", "Yesterday", 60, "speed-zigzag-sprint", "Sprints at the park.", 3),
      open("p-diego-y", FRIENDS[0], "2026-11-23", "Yesterday", 60, "juggling-thighs-high", null, 1),
    ].map(withBatch),
    // THE CLUBS FEED: clubmates' posts, each saying the club (Kai is not a
    // friend; Diego is both, and his post is for friends and clubs)
    clubCards: [
      ...(l.posted ? [{ ...mine, club: FIRST_CLUB }] : []),
      { ...open("p-kai", KAI, "2026-11-24", "18 min ago", 50, "speed-the-cross", "Cone work after school.", 2), club: FIRST_CLUB },
      { ...open("p-diego", FRIENDS[0], "2026-11-24", "42 min ago", 75, "wall-pass-touch-stepover", "Wall work before school.", 5), club: FIRST_CLUB },
      { ...open("p-kai-y", KAI, "2026-11-23", "Yesterday", 35, "plyo-lateral-hops", null, 0), club: FIRST_CLUB },
    ],
    clubCount: 3,
    requests: l.posted ? [] : [{ id: "r-kai", name: "Kai M.", initials: "KM" }],
    week: { minutes, target: TARGET, percent: Math.round((minutes / TARGET) * 100) },
    invite: "https://thestriveapp.com/join?ref=EXAMPLE2",
    inviteText: INVITE_TEXT,
    // the first-days list: posted and on a club, friends and props still open
    firstDays: firstDays({ joinedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(), posted: true, friends: 1, clubs: 1, gaveProps: false }, Date.now()),
    // bring your squad: one friend joined with a photo 17 hours ago, so the
    // 24 hours have 7 hours left; one joined and has not added a photo
    squad: (() => {
      const endsAt = new Date(Date.now() + 7 * 3_600_000 + 60_000).toISOString();
      return buildSquad({
        trained: [{ id: "t1", name: "Diego R." }],
        joined: [{ id: "t2", name: "Kai M." }],
        passes: [],
        runningUntil: null,
        endsAt,
        endsWords: fmtWhen(endsAt),
      });
    })(),
  };
}

const INVITE_TEXT = friendShareText({ code: "EXAMPLE2", link: "https://thestriveapp.com/join?ref=EXAMPLE2" });

function fixtureFreeWeek(): AppFreeWeek {
  const l = now();
  const minutes = MY_WEEK_MINUTES + (l.posted ? POST_MINUTES : 0);
  const days = ["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"];
  const letters = ["M", "T", "W", "T", "F", "S", "S"];
  const plan = [0, 1, 3, 5];
  return {
    today: "2026-11-24",
    label: "Nov 23 to Nov 29",
    minutes,
    gymMinutes: 30,
    target: TARGET,
    percent: Math.round((minutes / TARGET) * 100),
    planDays: plan,
    strip: days.map((day, index) => ({
      day,
      index,
      letter: letters[index],
      planned: plan.includes(index),
      trained: index === 0 || (index === 1 && l.posted),
      today: index === 1,
      minutes: index === 0 ? MY_WEEK_MINUTES : index === 1 && l.posted ? POST_MINUTES : 0,
    })),
    todayLine: l.posted ? { strong: "Trained today.", rest: "Next up: Thursday." } : { strong: "Today is a training day.", rest: "" },
    splitLine: "4 days a week.",
    gymLine: "Gym this week: 30m",
    entries: [
      ...(l.posted ? [{ id: "e-today", day: "2026-11-24", label: "Tue, Nov 24", minutes: POST_MINUTES, kind: "training" as const, photo: true }] : []),
      { id: "e-mon", day: "2026-11-23", label: "Mon, Nov 23", minutes: MY_WEEK_MINUTES, kind: "training" as const, photo: true },
      // said without the clock: on the week, marked, on no board
      { id: "e-gym", day: "2026-11-23", label: "Mon, Nov 23", minutes: 30, kind: "gym" as const, photo: false, timed: false },
    ],
    board: friendsBoard(
      [{ id: "me", name: "Marcus B.", minutes, photo: ME_PHOTO }, ...(l.alone ? [] : FRIENDS.map((f) => ({ id: f.id, name: f.name, minutes: f.minutes, photo: f.photo })))],
      "me"
    ),
    invite: "https://thestriveapp.com/join?ref=EXAMPLE2",
    inviteText: INVITE_TEXT,
    // came in by the door: nothing rated yet, so the card asks for the quiz
    upgrade: {
      ...(l.later || l.stage !== "ready" || l.alone ? { area: null, sessions: 0, quiz: true } : { area: "Weak foot", sessions: 4 }),
      ...(affiliateNow() ? { price: "$26.10 a month", affiliate: affiliateNow()! } : { price: "$29 a month", codeBox: true }),
      parent: { label: "Send to a parent", text: "Can you look at this for me? https://thestriveapp.com/pro/for/EXAMPLE" },
      // pick, load, start: a free player of 15, so the parent comes first;
      // "free_later" is an adult
      trial: { button: "Start my 3 days free", line: `Free for 3 days, then ${affiliateNow() ? "$26.10" : "$29"} a month. Cancel anytime.` },
      start: {
        title: "Let's build your week",
        button: "Start my 3 days free",
        line: `Free for 3 days, then ${affiliateNow() ? "$26.10" : "$29"} a month. Cancel anytime.`,
        terms: `Strive Elite is free for 3 days, then ${affiliateNow() ? "$26.10 a month with Coach Mike's code" : "$29 a month"}, charged every month until you cancel. By starting you agree to the Terms of Service and the Privacy Policy.`,
        parentFirst: !l.later,
        parentLink: "https://thestriveapp.com/pro/for/exampleexampleexampleexamp",
        free: true,
        video: { clip: "/pro/story/guest.mp4", still: "/pro/story/guest.jpg", sound: "Hear Tom" },
      },
      // the Sunday live call, teased: the guest, never a link
      live: chosenState() === "freelive" ? { ...liveCallTease(fixtureLiveRow()), now: liveNowTease("Coach Gary", `${MEDIA_BASE}/free-demo/av-gary.jpg`) } : liveCallTease(fixtureLiveRow()),
    },
    // the Monday moment ("recap": the free account on a Monday), said by the
    // same rule the server uses; every other example member has no card
    recap: chosenState() !== "recap" ? null : weekRecap({ week: "2026-11-23", lastWeek: 190, earlier: [120, 95, 150], gymLastWeek: 90, friends: [210, 75, 60, 40] }),
    // the week's card (Sunday noon and Monday), the Monday one here, said by
    // the same rule the server uses
    weekCard:
      chosenState() !== "recap"
        ? null
        : weekCard({
            moment: "monday",
            week: "2026-11-16",
            mine: 190,
            earlier: [120, 95, 150],
            gym: 90,
            friends: [{ name: "Diego R.", minutes: 210 }, { name: "Nico A.", minutes: 75 }, { name: "Jalen T.", minutes: 60 }],
          }),
  };
}

function fixtureFreeYou(): AppFreeYou {
  const minutes = MY_WEEK_MINUTES + (now().posted ? POST_MINUTES : 0);
  return {
    name: "Marcus B.",
    aura: { level: 3, label: auraLabel(3), progress: 0.4, next: "3h of training to Level 4" },
    weekMinutes: minutes,
    allMinutes: 420 + (now().posted ? POST_MINUTES : 0),
    gymLine: "Gym this week: 30m",
    starred: false,
    invite: "https://thestriveapp.com/join?ref=EXAMPLE2",
    inviteText: INVITE_TEXT,
    // THE MONTHLY RECAP (122): November, in the social batch's example only
    monthRecap:
      chosenState() !== "socialbatch"
        ? null
        : monthRecap({
            month: "2026-11",
            entries: [
              { day: "2026-11-02", minutes: 60, kind: "training", timed: true },
              { day: "2026-11-04", minutes: 45, kind: "training", timed: true },
              { day: "2026-11-09", minutes: 75, kind: "training", timed: true },
              { day: "2026-11-11", minutes: 90, kind: "training", timed: true },
              { day: "2026-11-13", minutes: 60, kind: "training", timed: true },
              { day: "2026-11-18", minutes: 45, kind: "training", timed: true },
              { day: "2026-11-23", minutes: 120, kind: "training", timed: true },
              { day: "2026-11-24", minutes: 45, kind: "training", timed: true },
              { day: "2026-11-26", minutes: 30, kind: "gym", timed: true },
            ],
            topFriend: { first: "Diego", minutes: 610 },
            crew: { name: "Renegados FC", place: 2 },
            seed: "socialbatch",
          }),
  };
}

// A player's profile in the example: Marcus himself ("me") or one of his
// three friends. The photos are the same stills the feed uses; the clubs
// are the example clubs (fixtures-clubs.ts).
const PROFILE_CLUBS = [
  { id: "c-renegados", name: "Renegados FC", mine: true },
  { id: "c-pickup", name: "Sunday Pickup", mine: true },
  { id: "c-gainesville", name: "Gainesville HS", mine: true },
];
const still = (file: string) => m(`/drills/posters/${file}.jpg`);
function fixtureProfile(id: string): AppProfile {
  const l = now();
  if (id === "me") {
    const y = fixtureFreeYou();
    return {
      id: "me",
      name: y.name,
      first: "Marcus",
      initials: "MB",
      photo: ME_PHOTO,
      username: "marcus.b",
      starred: false,
      you: true,
      friend: false,
      level: "Competitive",
      playingFor: "Example FC 2010",
      aura: y.aura,
      weekMinutes: y.weekMinutes,
      allMinutes: y.allMinutes,
      clubs: PROFILE_CLUBS,
      // PINNED POSTS (122): two pinned, in the social batch's example
      ...(chosenState() === "socialbatch" ? { pinned: ["e-sat", "e-mon"] } : {}),
      posts: [
        ...(l.posted ? [{ id: "e-today", day: "2026-11-24", at: "2026-11-24T22:42:00Z", minutes: POST_MINUTES, kind: "training" as const, photoUrl: still("two-touch-passing") }] : []),
        { id: "e-mon", day: "2026-11-23", at: "2026-11-23T21:15:00Z", minutes: MY_WEEK_MINUTES, kind: "training" as const, photoUrl: still("juggling-thighs-high") },
        { id: "e-sat", day: "2026-11-21", at: "2026-11-21T15:05:00Z", minutes: 45, kind: "training" as const, photoUrl: still("weak-foot-tap-pull-push") },
      ],
      propsPost: null,
    };
  }
  // a findable player Marcus is not friends with: the public card
  const stranger = STRANGERS.find((x) => x.id === id);
  if (stranger) {
    return {
      id: stranger.id,
      name: stranger.name,
      first: stranger.first,
      initials: stranger.initials,
      photo: stranger.photo,
      username: stranger.username,
      starred: false,
      you: false,
      friend: false,
      level: stranger.level,
      playingFor: stranger.playingFor,
      aura: { level: 6, label: auraLabel(6), progress: 0.4, next: null },
      weekMinutes: stranger.minutes,
      allMinutes: stranger.all,
      clubs: [{ id: "c-loudoun", name: "Loudoun Legends", mine: false }],
      posts: [],
      propsPost: null,
      view: "public",
      relation: relationIn(stranger.id),
    };
  }
  const f = FRIENDS.find((x) => x.id === id) ?? FRIENDS[0];
  const lead = f.id === FRIENDS[0].id;
  return {
    id: f.id,
    name: f.name,
    first: f.first,
    initials: f.initials,
    photo: f.photo,
    username: lead ? "diego.r9" : null,
    starred: lead,
    you: false,
    friend: true,
    level: "Competitive",
    playingFor: lead ? "Renegados FC 2010" : null,
    aura: { level: lead ? 5 : 3, label: auraLabel(lead ? 5 : 3), progress: lead ? 0.62 : 0.3, next: null },
    weekMinutes: f.minutes,
    allMinutes: lead ? 1730 : 610,
    clubs: lead ? PROFILE_CLUBS.slice(0, 2) : PROFILE_CLUBS.slice(0, 1),
    // today's photo is theirs to see only once Marcus has posted today
    posts: [
      ...(l.posted && f.today > 0 ? [{ id: `p-${f.first.toLowerCase()}`, day: "2026-11-24", at: "2026-11-24T21:30:00Z", minutes: f.today, kind: "training" as const, photoUrl: still("wall-pass-touch-stepover") }] : []),
      { id: `p-${f.first.toLowerCase()}-y`, day: "2026-11-23", at: "2026-11-23T23:10:00Z", minutes: 60, kind: "training" as const, photoUrl: still("juggling-thighs-high") },
      { id: `p-${f.first.toLowerCase()}-s`, day: "2026-11-21", at: "2026-11-21T14:20:00Z", minutes: 45, kind: "training" as const, photoUrl: still("speed-zigzag-sprint") },
      { id: `p-${f.first.toLowerCase()}-g`, day: "2026-11-20", at: "2026-11-20T11:45:00Z", minutes: 30, kind: "gym" as const, photoUrl: still("plyo-squat-jumps") },
      { id: `p-${f.first.toLowerCase()}-w`, day: "2026-11-19", at: "2026-11-19T21:00:00Z", minutes: 60, kind: "training" as const, photoUrl: still("l-turn-roll-touch") },
    ],
    propsPost: { id: `p-${f.first.toLowerCase()}-y`, propped: false },
    view: "full",
    relation: "friends",
    // TRAINED TOGETHER (122): Marcus tagged Diego on his Monday training
    ...(chosenState() === "socialbatch" && lead
      ? {
          tagged: [
            { id: "e-mon", ownerId: "me", ownerFirst: "Marcus", ownerName: "Marcus B.", day: "2026-11-23", at: "2026-11-23T21:15:00Z", minutes: MY_WEEK_MINUTES, kind: "training" as const, photoUrl: still("weak-foot-tap-pull-push"), withLine: "with Marcus", youTagged: false },
          ],
        }
      : {}),
  };
}
// One player Marcus blocked, until the block is taken back in Settings.
let unblocked = false;

const FIXTURE_PLAN: AppFreePlan = {
  recommended: TARGET,
  line: "We recommend 4 hours a week on your own, outside team training.",
  target: TARGET,
  days: [],
};

export function fixtureBootstrap(): AppBootstrap {
  const l = now();
  const state: AppMemberState = l.free ? { kind: "free", stage: l.stage } : l.train ? { kind: "ok", social: true } : stateFor(chosenState());
  const photo = l.owed.includes("photo") ? null : ME_PHOTO;
  return {
    viewer: { name: "Marcus Bryant", firstName: "Marcus", email: "marcus@example.com" },
    state,
    consent:
      state.kind === "consent"
        ? {
            version: "2026-11-18",
            points: [
              "We store your player's profile, training, clips and messages to run their program.",
              "Some of that information is handled by the service providers named in the Privacy Policy, including automated tools that help our coaches prepare training plans.",
              "We text you about your player's training. Message and data rates may apply. Reply STOP to any text to end them.",
            ],
            guardian: "I am this player's parent or legal guardian, or I am the player and I am 18 or older.",
            terms: "I agree to the Terms of Service and the Privacy Policy.",
          }
        : null,
    player: l.free
      ? null
      : {
          id: "p-example",
          tier: "pro",
          card: FIXTURE_YOU.card,
          position: "Attacking midfield",
          knownParentPhone: "",
        },
    // "ended": an earned month of Strive Elite ran out, so Week asks "Keep
    // Strive Elite?"; "social": an earned month running, so Train counts down
    free:
      l.free || l.train
        ? {
            name: "Marcus B.",
            gym: true,
            ...(l.ended ? { proEnded: true, keepPro: { price: "$29 a month" } } : {}),
            ...(l.train ? { countdown: countdownLine(12) } : {}),
          }
        : null,
    quizOwed: null,
    tabs: l.kid
      ? kidTabs()
      : l.free || l.train
        ? oneAppTabs(l.train)
        : [
            { key: "home", label: "Home" },
            { key: "week", label: "Week" },
            { key: "courses", label: "Courses" },
            { key: "you", label: "You" },
          ],
    // one note the example member has not read: Home's bell shows its dot
    unread: l.free || inboxRead ? 0 : 1,
    // ?state=setup: a member from before 081 who still owes both screens,
    // and a new free account until it has picked them. Everyone else has a
    // photo (a drill still standing in for one), so every card and every
    // face is drawn with it.
    // a kid account owes no photo and no @username
    profileSetup: l.kid ? null : {
      username: l.username,
      hasPhoto: photo !== null,
      photoUrl: photo,
      steps: [...l.owed],
      ideas: l.owed.includes("username") ? ["marcus.b", "marcusbryant", "marcus_b"] : [],
    },
    emailConfirm: l.emailDue ? { email: l.email ?? "marcus@example.com" } : null,
    kid: l.kid === true,
    // the organization side (club-offer.ts): a team's player, or a director
    org: chosenState() === "official" ? "player" : chosenState() === "officialcoach" ? "staff" : null,
  };
}

// A kid account's own Train, Week and You (kid mode, 116): Sam B., made by
// a parent. Example numbers only.
function fixtureKidHome(): AppKidHome {
  const minutes = 95 + (now().posted ? POST_MINUTES : 0);
  const days = ["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"];
  const letters = ["M", "T", "W", "T", "F", "S", "S"];
  const trained = [true, false, true, false, false, false, false];
  return {
    name: "Sam B.",
    label: "Nov 23 to Nov 29",
    minutes,
    target: TARGET,
    percent: Math.min(100, Math.round((minutes / TARGET) * 100)),
    strip: days.map((day, i) => ({ day, letter: letters[i], trained: trained[i], planned: false, today: i === 1, minutes: trained[i] ? (i === 0 ? 50 : 45) : 0 })),
    entries: [
      { id: "k1", day: days[0], label: "Monday", minutes: 50, photo: true },
      { id: "k2", day: days[2], label: "Wednesday", minutes: 45, photo: true },
    ],
    allMinutes: 380 + (now().posted ? POST_MINUTES : 0),
    posts: [
      { id: "k1", day: days[0], at: `${days[0]}T21:10:00Z`, minutes: 50, photoUrl: ME_PHOTO },
      { id: "k2", day: days[2], at: `${days[2]}T21:40:00Z`, minutes: 45, photoUrl: ME_PHOTO },
    ],
    pro: {
      title: "A week built for your player",
      body: "Strive Elite builds a new week every Monday around what your player needs. A parent can add it.",
      button: "See Strive Elite",
      price: "$29 a month",
    },
  };
}

// Email confirmation (093), answered from the example: 123456 is right.
// The run that joins free (fixtureJoin) is NOT asked for a code, as the live
// server asks nobody while no email sender is set up; the "confirm" state
// pictures the screen.
function fixtureEmail(path: string, body?: unknown): AppEmailAnswer {
  const l = now();
  const at = path.slice("/api/app/email/".length);
  const email = l.email ?? "marcus@example.com";
  if (at === "send") return { ok: true, email };
  if (at === "change") {
    const next = cleanEmail((body as { email?: unknown } | undefined)?.email);
    if (!next) return { ok: false, reason: "bad_email", error: CONFIRM_COPY.badEmail };
    l.email = next;
    return { ok: true, email: next };
  }
  const code = cleanCode((body as { code?: unknown } | undefined)?.code);
  if (!code) return { ok: false, reason: "bad_code", error: CONFIRM_COPY.badCode, email };
  if (code !== FIXTURE_EMAIL_CODE) return { ok: false, reason: "wrong", error: CONFIRM_COPY.wrong, email };
  l.emailDue = false;
  return { ok: true, email };
}

// The free app's calls, answered from the example and moved on by it.
function fixtureFree(path: string, method: string, body?: unknown): unknown {
  const l = now();
  const at = path.slice("/api/app/free/".length);
  // clubs, their sessions and games, and the two one-time sheets
  if (/^(clubs|plans|play-terms)(\/|$)/.test(at)) return fixtureClubs(at, method, body, { mePhoto: ME_PHOTO, posted: l.posted, race: chosenState() === "clubrace", crewInvite: chosenState() === "crewinvite", crew: chosenState() === "crewempty" ? "empty" : chosenState() === "crewoff" ? "off" : chosenState() === "nocrew" ? "none" : "full" });
  // clubs and teams (103): fixtures-official.ts
  if (/^official(\/|\?|$)/.test(at)) {
    const [where, query = ""] = at.split("?");
    if (where === "official/crest") return { ok: true };
    return fixtureOfficial(chosenState(), query, method, body);
  }
  // team drills (117): fixtures-team-drills.ts
  if (/^team-drills(\?|$)/.test(at)) {
    const query = at.split("?")[1] ?? "";
    return fixtureTeamDrills(chosenState(), query, method, body, FIXTURE_DRILL_BANK);
  }
  if (at === "open") return { open: true, zip: true, kids: true };
  if (at === "kid") return fixtureKidHome();
  if (at === "join") return { ok: true, signedIn: false };
  // COMMENTS (105)
  if (at.startsWith("comments?")) return fixtureCommentsFor(new URLSearchParams(at.slice("comments?".length)).get("post") ?? "");
  if (at === "comments" && method === "POST") {
    const b = (body ?? {}) as { post?: string; body?: string };
    const cleaned = cleanComment(b.body);
    if (!cleaned.ok) return { ok: false, error: cleaned.error };
    const id = `c-${Date.now()}`;
    fixtureComments = [...fixtureComments, { id, post: b.post ?? "", who: ME_WHO, body: cleaned.body, ago: "Just now" }];
    return { ok: true, id };
  }
  if (at === "comments/report") {
    const id = (body as { id?: string } | undefined)?.id;
    fixtureComments = fixtureComments.filter((c) => c.id !== id);
    return { ok: true };
  }
  if (at.startsWith("comments/") && method === "DELETE") {
    const id = decodeURIComponent(at.slice("comments/".length));
    fixtureComments = fixtureComments.filter((c) => c.id !== id);
    return { ok: true };
  }
  if (at === "intake") {
    // a player who came in by the door stays in the free app; the quiz is
    // simply answered now
    if (l.later) l.later = false;
    else l.stage = "offer";
    return { ok: true };
  }
  // THE DOOR: any code of the right shape is taken as a club's, and the
  // example account goes straight to the free app (the quiz waits)
  // SEARCH YOUR FRIENDS (app/search.tsx): Marcus's three friends, and
  // nobody else (Kai is a clubmate, not a friend, so he is never found)
  if (at === "friends") return fixtureFriends();
  // FIND ANYONE (Dec 7 2026): the search, the public board, the switch, and
  // Add from search or a profile
  if (at.startsWith("ball")) {
    if (method === "POST") {
      ballPassedTo = (body as { to?: string } | undefined)?.to ?? null;
      return { ok: true };
    }
    return fixtureBall();
  }
  if (at.startsWith("search?")) return fixtureSearch(new URLSearchParams(at.slice("search?".length)).get("q") ?? "");
  if (at === "board") return fixturePublicBoard();
  // SUGGESTED FOR YOU (111)
  if (at.startsWith("suggestions/contacts")) return fixtureContactMatches();
  if (at.startsWith("suggestions")) {
    if (method === "POST") {
      const id = (body as { hide?: string } | undefined)?.hide;
      if (id) suggestionHidden.add(id);
      return { ok: true, stored: true };
    }
    return fixtureSuggestions(Number(new URLSearchParams(at.split("?")[1] ?? "").get("offset") ?? "0"));
  }
  if (at === "zip") {
    const b = (body ?? {}) as { zip?: string; later?: boolean; never?: boolean; clear?: boolean };
    if (method === "POST") {
      if (b.zip !== undefined) {
        const zip = cleanZip(b.zip);
        if (!zip) return { ok: false, available: true, zip: l.zip ?? null, due: Boolean(l.zipDue), error: ZIP_BAD };
        if (zip === "00000") return { ok: false, available: true, zip: l.zip ?? null, due: Boolean(l.zipDue), error: ZIP_UNKNOWN };
        l.zip = zip;
      }
      if (b.later || b.never || b.clear || b.zip !== undefined) l.zipDue = false;
      if (b.clear) l.zip = null;
      return { ok: true, available: true, zip: l.zip ?? null, due: Boolean(l.zipDue), place: l.zip ? "Gainesville, VA" : null };
    }
    return { available: true, zip: l.zip ?? null, due: Boolean(l.zipDue), place: l.zip ? "Gainesville, VA" : null };
  }
  if (at === "discovery") {
    const change = (body ?? {}) as { on?: boolean; feature?: boolean };
    if (method === "POST" && typeof change.on === "boolean") discoverable = change.on;
    if (method === "POST" && typeof change.feature === "boolean") featured = change.feature;
    return { available: true, on: discoverable, featureAvailable: true, feature: featured };
  }
  if (at === "friend/request") {
    const id = (body as { id?: string } | undefined)?.id ?? "";
    const who = STRANGERS.find((x) => x.id === id) ?? SUGGESTED.find((x) => x.id === id) ?? (id === KAI.id ? KAI : null);
    if (!who) return { ok: false, error: "That player is not there any more." };
    requested.add(id);
    return { ok: true, relation: "requested", line: requestSentLine(who.name) };
  }
  // AN INVITE LINK, before anything is sent (app/friend/link.tsx): who it
  // is from. A club's link is the example club; anything else a teammate.
  if (at.startsWith("code?")) {
    const query = new URLSearchParams(at.slice("code?".length));
    const asked = inviteFromParams({ code: query.get("code"), kind: query.get("kind") });
    if (!asked) return { ok: false, error: INVITE_NOT_ONE } satisfies AppInvite;
    return asked.kind === "club"
      ? ({ ok: true, kind: "club", code: asked.code, id: "c-renegados", name: "Renegados FC", body: clubAskLine(false) } satisfies AppInvite)
      : ({ ok: true, kind: "friend", code: asked.code, first: "Kai", initials: "KM", body: friendRequestLine("Kai") } satisfies AppInvite);
  }
  if (at === "code") {
    const typed = doorCodeFrom((body as { code?: unknown } | null)?.code);
    if (!typed) return { ok: false, error: DOOR_NO_MATCH } satisfies AppDoorAnswer;
    // a player already in the free app opened an invite link: the request
    // is sent, and nothing about the account moves
    if (l.stage === "ready") {
      return typed.kind === "club"
        ? ({ ok: true, kind: "club", line: clubRequestSentLine("Renegados FC", false), skipped: false } satisfies AppDoorAnswer)
        : ({ ok: true, kind: "friend", line: requestSentLine("Kai M."), skipped: false } satisfies AppDoorAnswer);
    }
    l.stage = "ready";
    l.later = true;
    return { ok: true, kind: "club", line: clubRequestSentLine("Renegados FC", false), skipped: true } satisfies AppDoorAnswer;
  }
  if (at === "plan") {
    if (method === "GET") return l.stage === "ready" ? { ...FIXTURE_PLAN, days: [0, 1, 3, 5] } : FIXTURE_PLAN;
    l.stage = "ready";
    return { ok: true };
  }
  if (at === "upgrade") return { ok: false, error: "Payments are not switched on yet, so Strive Elite cannot be started today. Check back soon." };
  if (at === "upgrade/confirm") return { active: false };
  if (at === "feed") return fixtureFeed();
  // the training clock: the start is heard, the finish posts today's training
  if (at === "clock") return { ok: true };
  if (at === "clock/finish") {
    l.posted = true;
    return { ok: true, id: "e-today", minutes: POST_MINUTES };
  }
  if (at === "post" || (at === "log" && method === "POST")) {
    if (at === "post") l.posted = true;
    return { ok: true, id: "e-today" };
  }
  if (at === "week") return fixtureFreeWeek();
  // Share my week: the example build is handed the words and no picture,
  // so it makes no file and its share sheet carries the words alone
  if (at === "week/card") {
    return { image: "", text: shareText("week", "https://thestriveapp.com/join?ref=EXAMPLE2&src=share") } satisfies import("@shared/app-contract").AppWeekCard;
  }
  if (at === "you") return fixtureFreeYou();
  if (at.startsWith("profile/")) return method === "GET" ? { profile: fixtureProfile(decodeURIComponent(at.slice("profile/".length))) } : { ok: true };
  if (at === "blocked") {
    if (method === "GET") return { blocked: unblocked ? [] : [{ id: "f-blocked", name: "Andre S." }] };
    unblocked = true;
    return { ok: true };
  }
  if (at === "props") return { ok: true, propped: (body as { on?: unknown } | null)?.on !== false };
  // THE SOCIAL BATCH (122): pins, a tag taken off, sharing to a crew, a video's address
  if (at === "pins") return { ok: true, pinned: (body as { on?: unknown } | null)?.on === true };
  if (at === "tags") return { ok: true };
  if (at === "crew-share") {
    const crews = [
      { id: "c-renegados", name: "Renegados FC" },
      { id: "c-pickup", name: "Sunday Pickup" },
      { id: "c-gainesville", name: "Gainesville HS" },
    ];
    if (method === "GET") return { crews: l.alone ? [] : crews };
    const crew = crews.find((c) => c.id === (body as { crew?: string } | undefined)?.crew);
    return { ok: true, line: CREW_SHARE_WORDS.done(crew?.name ?? "your crew") };
  }
  if (at === "video") return { ok: false, error: VIDEO_WORDS.notReady };
  return { ok: true };
}

// What each call answers with in the example build.
// The example server's own count of what was ticked, so its answer to a
// saved drill adds up the way the real one does (the all-time minutes with
// that drill in or out), not a fixed figure.
const fixtureDone = new Map<string, boolean>();
// The Inbox of the example member: the words are the catalogue's own
// (lib/elite/notices.ts), so a picture of this screen is a picture of what
// a member is really sent. The first is new until the Inbox is opened.
let inboxRead = false;
const HOUR = 3_600_000;
function fixtureInbox(): AppInbox {
  const week = newWeekNotice({ first: "Marcus", week: FIXTURE_WEEK.week, firstWeek: false, focus: FIXTURE_WEEK.focus });
  const medal = earnedNotice({ title: "10 Sessions", detail: "Ten full sessions in the bank" });
  const first = earnedNotice({ title: "First Session", detail: "Your first full session, done" });
  const welcome = welcomeNotice();
  const at = (hoursAgo: number) => new Date(Date.now() - hoursAgo * HOUR).toISOString();
  return {
    notices: [
      { id: "n1", kind: week.kind, topic: week.topic, title: week.title, body: week.body, at: at(3), fresh: !inboxRead, path: week.path },
      { id: "n2", kind: medal.kind, topic: medal.topic, title: medal.title, body: medal.body, at: at(52), fresh: false, path: medal.path },
      { id: "n3", kind: first.kind, topic: first.topic, title: first.title, body: first.body, at: at(24 * 40), fresh: false, path: first.path },
      { id: "n4", kind: welcome.kind, topic: welcome.topic, title: welcome.title, body: welcome.body, at: at(24 * 44), fresh: false, path: welcome.path },
    ],
  };
}

// The notification choices of the example account, kept in memory: a
// member's ("Your week", and the reminder time) or a free account's
// ("Friends", "Clubs").
let noticeOff: NoticeTopic[] = [];
let reminderHour: number | null = null;
function fixtureNoticePrefs(): NoticePrefs {
  const free = now().free;
  return buildNoticePrefs({ member: !free, free, coachTime: false, off: noticeOff, reminderHour: free ? undefined : reminderHour });
}
function fixtureSavePrefs(body: unknown): unknown {
  const b = (body ?? {}) as { topic?: unknown; on?: unknown; reminder?: unknown };
  if (typeof b.topic === "string" && typeof b.on === "boolean") noticeOff = withTopic(noticeOff, b.topic as NoticeTopic, b.on);
  const choice = reminderChoice(b.reminder);
  if (choice) reminderHour = choice.hour;
  return { ok: true, prefs: fixtureNoticePrefs() };
}

function fixtureTotalAfter(body: unknown): number {
  const b = body as { id?: string; completed?: boolean } | undefined;
  if (b?.id && typeof b.completed === "boolean") fixtureDone.set(b.id, b.completed);
  let total = FIXTURE_WEEK.totalMinutes;
  for (const s of FIXTURE_WEEK.sessions)
    for (const d of s.drills) {
      const now = fixtureDone.get(d.id);
      if (now !== undefined && now !== d.completed) total += now ? d.minutes : -d.minutes;
    }
  return total;
}

// Your goals and answers: an example player's answers, kept for the run so
// a change shows on the list (app/answers). Names and answers are examples.
let exampleAnswers: FreeAnswers | null = null;
function fixtureAnswers(method: string, body?: unknown): MyAnswers | { ok: false; error: string } {
  const l = now();
  const kind = l.free ? ("free" as const) : ("member" as const);
  if (!exampleAnswers) {
    const a: FreeAnswers = {
      ...emptyAnswers(),
      gender: "boy",
      // the same example player the rest of the app shows
      position: "Attacking midfield",
      foot: "Right",
      level: "Competitive",
      club: "Renegados FC U15",
      goals: "Make the A team\nGet my weak foot to a 4",
      team: "3-4",
      space: "open",
      wall: true,
      goal: false,
      nearbyAnswered: true,
      parentName: "Dana Bryant",
      parentEmail: "",
      parentPhone: "(555) 010-0100",
      attrs: { first_touch: 3, close_control: 4, weak_foot: 2, dribbling: 4, short_passing: 4, long_passing: 3, shooting: 3, speed: 4, agility: 4, strength: 3, fitness: 4, scanning: 2, decisions: 3, movement: 4, defending: 3 },
    };
    if (kind === "member") a.age = 14;
    else {
      a.grade = "high_school";
      a.aim = "higher_team";
    }
    exampleAnswers = a;
  }
  if (method === "POST") {
    const b = (body ?? {}) as { step?: unknown; answers?: FreeAnswers };
    if (!isAnswerStep(kind, b.step) || !b.answers) return { ok: false, error: "That isn't one of your answers." };
    const next = withStep(exampleAnswers, b.answers, b.step);
    if (!stepSavable(kind, b.step, next)) return { ok: false, error: "Answer this one to save it." };
    exampleAnswers = next;
  }
  return { kind, quiz: false, answers: exampleAnswers, load: null, sections: answerSections(kind, exampleAnswers) };
}

// An affiliate's code on the example account, once typed in the box beside
// Join ("MIKE" is the example code; any other is not found, as the server).
let fixtureAffiliate: AppAffiliate | null = null;
const FIXTURE_AFFILIATE: AppAffiliate = {
  code: "MIKE",
  name: "Coach Mike",
  regular: "$29 a month",
  price: "$26.10 a month with Coach Mike's code",
  on: "Coach Mike's code is on. 10% off Strive Elite, every month you stay.",
  join: "Join for $26.10 a month",
};
function affiliateNow(): AppAffiliate | null {
  return fixtureAffiliate;
}
function fixtureAffiliateCode(body: unknown): unknown {
  const code = typeof (body as { code?: unknown } | undefined)?.code === "string" ? (body as { code: string }).code.trim().toUpperCase() : "";
  if (code !== FIXTURE_AFFILIATE.code) return { ok: false, error: "We couldn't find that code. Check the spelling and try again." };
  fixtureAffiliate = FIXTURE_AFFILIATE;
  return { ok: true, affiliate: FIXTURE_AFFILIATE };
}

// Invite from contacts: an example phone's contacts (made-up names), read
// only in the example build; a real phone reads its own and sends none.
export function fixtureContacts(): RawContact[] {
  return [
    { id: "c1", name: "Diego Ramos", phoneNumbers: [{ number: "(571) 555-0142", label: "mobile" }] },
    { id: "c2", name: "Kai Thompson", phoneNumbers: [{ number: "703-555-0188", label: "iPhone" }] },
    { id: "c3", name: "Nico Alvarez", phoneNumbers: [{ number: "+1 571 555 0107", label: "home" }] },
    { id: "c4", name: "Mom", phoneNumbers: [{ number: "571.555.0110", label: "mobile" }] },
    { id: "c5", name: "Jalen Reed", phoneNumbers: [{ number: "(202) 555-0163", label: "mobile" }] },
    { id: "c6", firstName: "Andre", lastName: "Silva", phoneNumbers: [{ number: "240-555-0129", label: "mobile" }] },
    { id: "c7", name: "Pizza place", phoneNumbers: [] },
  ];
}

// Manage Strive Elite: a card payment running, then cancelled, then kept
// again, held for the run so the screen shows each state.
let fixtureProState: ProManage["state"] = "on";
function fixtureProManage(method: string, body: unknown): unknown {
  const what = (body as { do?: string } | null)?.do;
  if (method === "POST" && what === "cancel") fixtureProState = "ending";
  if (method === "POST" && what === "resume") fixtureProState = "on";
  const manage: ProManage = { state: fixtureProState, date: "2027-01-03T17:00:00.000Z", price: "$29 a month" };
  return method === "POST" ? { ok: true, manage } : { manage };
}

// THE SUNDAY LIVE CALL (107): this Sunday at 7 PM with Coach Gary, as the
// server would send it. "livenow": the call started ten minutes ago, so the
// card shows Join on Zoom. The Zoom link here is a made-up example.
// Sunday Live in the app (109): "liveapp" the same call live in the app
// (the stream set up, Watch live, the screen with the question on the call
// now), "freelive" a free account while it is live, "livereplay" the day
// after, the recording with its jump points. The video is one of our own
// drill clips standing in for the stream.
function fixtureLiveRow(): LiveCallRow {
  const s = chosenState();
  const live = s === "livenow" || s === "liveapp" || s === "freelive";
  if (s === "livereplay") {
    const at = Date.now() - 26 * 60 * 60_000;
    return {
      id: "live-example",
      scheduled_at: new Date(at).toISOString(),
      zoom_url: "",
      guest_name: "Coach Gary",
      guest_line: "Armenia U19",
      guest_photo_url: "/free-demo/av-gary.jpg",
      replay_url: null,
      went_live_at: new Date(at + 60_000).toISOString(),
      ended_at: new Date(at + 65 * 60_000).toISOString(),
      replay_playback_id: "examplereplay",
      replay_published_at: new Date(at + 2 * 60 * 60_000).toISOString(),
    };
  }
  let day = nextSunday(nyDayOf(new Date()));
  if (!live && liveCallEnd({ scheduled_at: liveCallIso(day, LIVE_CALL_TIME) }) <= Date.now()) day = shiftDay(day, 7);
  return {
    id: "live-example",
    scheduled_at: live ? new Date(Date.now() - 10 * 60_000).toISOString() : liveCallIso(day, LIVE_CALL_TIME),
    zoom_url: "https://zoom.us/j/1234567890",
    guest_name: "Coach Gary",
    guest_line: "Armenia U19",
    guest_photo_url: "/free-demo/av-gary.jpg",
    replay_url: null,
    went_live_at: s === "liveapp" || s === "freelive" ? new Date(Date.now() - 9 * 60_000).toISOString() : null,
  };
}
const inAppLive = () => ["liveapp", "livereplay", "freelive"].includes(chosenState());

// Faces for the room and the askers: the example friends and made-up names.
const LIVE_FACES: LiveFace[] = [
  { id: FRIENDS[0].id, first: FRIENDS[0].first, initials: FRIENDS[0].initials, photo: FRIENDS[0].photo, friend: true },
  { id: FRIENDS[1].id, first: FRIENDS[1].first, initials: FRIENDS[1].initials, photo: FRIENDS[1].photo, friend: true },
  { id: KAI.id, first: KAI.first, initials: KAI.initials, photo: KAI.photo, friend: false },
  { id: FRIENDS[2].id, first: FRIENDS[2].first, initials: FRIENDS[2].initials, photo: FRIENDS[2].photo, friend: false },
  { id: "f-mateo", first: "Mateo", initials: "MR", photo: null, friend: false },
];

function fixtureLiveCard(): unknown {
  const row = fixtureLiveRow();
  const mode = inAppLive() ? sundayLiveMode(row) : "upcoming";
  return {
    live: {
      ...liveCallCard(row, Date.now(), MEDIA_BASE),
      questions: questionsRow(fixtureQuestionList().length, true),
      startsAt: row.scheduled_at,
      watch: inAppLive() ? watchLabel(mode) : null,
      askers: { faces: LIVE_FACES.slice(0, 3), line: askersLine(LIVE_FACES.slice(0, 3), 14, 16) },
      pastShows: fixturePastShows().length,
    },
  };
}

// PAST SHOWS (110): three published replays, as the server would send them.
// Guests and dates are examples.
function fixturePastShows(): PastShow[] {
  const s = chosenState();
  if (!["livereplay", "liveapp"].includes(s)) return [];
  const day = 7 * 864e5;
  const base = Date.now() - 26 * 60 * 60_000;
  const rows: LiveCallRow[] = [
    { ...fixtureLiveRow(), id: "live-example", scheduled_at: new Date(base).toISOString(), replay_playback_id: "examplereplay", replay_published_at: new Date(base).toISOString() },
    { id: "live-past-2", scheduled_at: new Date(base - day).toISOString(), zoom_url: "", guest_name: "Coach Yinka", guest_line: "", guest_photo_url: null, replay_url: "https://example.com/replay" },
    { id: "live-past-3", scheduled_at: new Date(base - 2 * day).toISOString(), zoom_url: "", guest_name: "Coach Gary", guest_line: "Fortuna Koln U19", guest_photo_url: "/free-demo/av-gary.jpg", replay_url: "https://example.com/replay" },
  ];
  return rows.map((r) => pastShow(r, MEDIA_BASE));
}

function fixtureLiveWatch(path = ""): unknown {
  // a past show from the library (110): played in replay mode
  if (/[?&]call=/.test(path)) return fixturePastWatch();
  const row = fixtureLiveRow();
  const mode = inAppLive() ? sundayLiveMode(row) : sundayLiveMode({ ...row, went_live_at: null });
  const list = fixtureQuestionList();
  const asked = list.map((x, i) => ({
    ...x,
    first: x.name.split(" ")[0],
    askedAt: mode === "replay" ? new Date(new Date(row.went_live_at ?? row.scheduled_at).getTime() + (6 + i * 9) * 60_000).toISOString() : x.asked ? new Date(Date.now() - 20_000).toISOString() : null,
  }));
  const onCall = mode === "live" ? onCallNow(asked) : null;
  const view: SundayLiveView = {
    callId: row.id,
    mode,
    title: guestWords(row),
    eyebrow: `${SUNDAY_LIVE_WORDS.name} · 7 PM ET`,
    line: modeLine(mode, row.scheduled_at),
    startsAt: row.scheduled_at,
    photo: `${MEDIA_BASE}/free-demo/av-gary.jpg`,
    playbackUrl: mode === "live" || mode === "replay" ? `${MEDIA_BASE}/drills/speed-the-cross.mp4` : null,
    replayLink: null,
    watching: mode === "live" ? { faces: LIVE_FACES, line: watchingLine(LIVE_FACES), count: LIVE_FACES.length } : null,
    onCall: onCall ? { ...onCall, label: SUNDAY_LIVE_WORDS.onCallNow } : null,
    jumps: mode === "replay" ? jumpPoints(asked, row.went_live_at) : [],
    fires: mode === "live" ? 120 + Math.floor(Date.now() / 5000) % 7 : 0,
  };
  return { ok: true, view };
}

function fixturePastWatch(): unknown {
  const row = fixtureLiveRow();
  const view: SundayLiveView = {
    callId: row.id,
    mode: "replay",
    title: guestWords(row),
    eyebrow: `${SUNDAY_LIVE_WORDS.name} · 7 PM ET`,
    line: modeLine("replay", row.scheduled_at),
    startsAt: row.scheduled_at,
    photo: `${MEDIA_BASE}/free-demo/av-gary.jpg`,
    playbackUrl: `${MEDIA_BASE}/drills/speed-the-cross.mp4`,
    replayLink: null,
    watching: null,
    onCall: null,
    jumps: [],
    fires: 0,
  };
  return { ok: true, view };
}

// QUESTIONS FOR THE LIVE CALL (108): three from other members, one of
// your own, as the server would send them. Asking, voting, deleting and
// reporting change this example list only. Names are made up.
type FixtureQuestion = LiveQuestionView & { at: number };
let fixtureQuestions: FixtureQuestion[] | null = null;
function fixtureQuestionList(): FixtureQuestion[] {
  if (!fixtureQuestions) {
    const q = (id: string, name: string, body: string, votes: number, at: number, mine = false): FixtureQuestion => ({
      id, name, body, votes, voted: false, mine, asked: false,
      canDelete: mine, canReport: !mine, canVote: !mine, at,
    });
    fixtureQuestions = [
      { ...q("lq-1", "Diego R.", "How did you get noticed by an academy at 16?", 6, 1), asked: chosenState() === "liveapp" || chosenState() === "livereplay", photo: FRIENDS[0].photo, initials: "DR" },
      q("lq-2", "Nico A.", "What did your week look like outside team training?", 4, 2),
      q("lq-3", "Marcus B.", "How do I keep my first touch sharp in the off season?", 1, 3, true),
      q("lq-4", "Jalen T.", "What do you eat on a game day?", 1, 4),
    ];
  }
  return fixtureQuestions;
}
function fixtureLiveQuestions(path: string, method: string, body: unknown): unknown {
  const list = fixtureQuestionList();
  const b = (body ?? {}) as { body?: string; id?: string; on?: boolean };
  if (method === "DELETE") {
    const id = decodeURIComponent(path.split("/").pop() ?? "");
    fixtureQuestions = list.filter((x) => x.id !== id);
    return { ok: true };
  }
  if (method === "POST" && path.endsWith("/vote")) {
    fixtureQuestions = list.map((x) => (x.id === b.id && x.canVote && x.voted !== (b.on !== false) ? { ...x, voted: b.on !== false, votes: x.votes + (b.on !== false ? 1 : -1) } : x));
    return { ok: true };
  }
  if (method === "POST" && path.endsWith("/report")) {
    fixtureQuestions = list.filter((x) => x.id !== b.id);
    return { ok: true };
  }
  const mine = list.filter((x) => x.mine).length;
  if (method === "POST") {
    const cleaned = cleanQuestion(b.body);
    if (!cleaned.ok) return { ok: false, error: cleaned.error };
    if (mine >= LIVE_QUESTIONS_PER_CALL) return { ok: false, error: LIVE_QUESTION_WORDS.maxed };
    fixtureQuestions = [...list, { id: `lq-new-${list.length + 1}`, name: "Marcus B.", body: cleaned.body, votes: 0, voted: false, mine: true, asked: false, canDelete: true, canReport: false, canVote: false, at: Date.now() }];
    return { ok: true, id: "lq-new" };
  }
  const row = fixtureLiveRow();
  const shown = sortQuestions(list.map((x) => ({ ...x, created_at: String(x.at).padStart(16, "0") })));
  return {
    ok: true,
    callId: row.id,
    title: questionsTitle(row.guest_name),
    open: true,
    line: LIVE_QUESTION_WORDS.intro,
    mine,
    left: leftWords(mine),
    questions: shown.map(({ at: _at, created_at: _c, ...x }) => x),
  };
}

export function fixtureResponse(path: string, method: string, body?: unknown): unknown {
  if (path.startsWith("/api/app/pro")) return fixtureProManage(method, body);
  if (path.startsWith("/api/app/affiliate")) return fixtureAffiliateCode(body);
  // "update": the server says this build is too old (the example build is
  // build 1), so the run can picture the update screen. Any other example
  // member: every build works.
  if (path.startsWith("/api/app/version")) {
    return chosenState() === "update"
      ? { minBuild: 2, link: "https://testflight.apple.com/join/example" }
      : { minBuild: 0, link: null };
  }
  // is it a real zip (app/api/app/zip): a few example towns; 00000 is not one
  if (path.startsWith("/api/app/zip")) {
    const zip = cleanZip(new URLSearchParams(path.split("?")[1] ?? "").get("zip"));
    const towns: Record<string, string> = { "20155": "Gainesville, VA", "20110": "Manassas, VA", "21228": "Catonsville, MD", "20001": "Washington, DC" };
    return zip ? { zip, place: zip === "00000" ? null : (towns[zip] ?? "Manassas, VA") } : { error: "bad_zip" };
  }
  if (path.startsWith("/api/app/free/")) return fixtureFree(path, method, body);
  if (path.startsWith("/api/app/email/")) return fixtureEmail(path, body);
  if (path.startsWith("/api/app/me")) return fixtureBootstrap();
  if (path.startsWith("/api/app/answers")) return fixtureAnswers(method, body);
  if (path.startsWith("/api/app/notices/prefs")) return method === "GET" ? { prefs: fixtureNoticePrefs() } : fixtureSavePrefs(body);
  if (path.startsWith("/api/app/notices")) {
    if (method === "GET") return fixtureInbox();
    inboxRead = true;
    return { ok: true };
  }
  if (path.startsWith("/api/app/week")) return { week: FIXTURE_WEEK };
  if (path.startsWith("/api/app/you")) return { you: FIXTURE_YOU };
  if (path.startsWith("/api/app/extra")) return method === "GET" ? FIXTURE_EXTRA : { ok: true, session: 5 };
  if (path.startsWith("/api/app/drills")) return FIXTURE_DRILL_BANK;
  if (path.startsWith("/api/app/drill")) return { ok: true, totalMinutes: fixtureTotalAfter(body) };
  if (path.startsWith("/api/app/first-week")) return { status: "live", line: null };
  if (path.startsWith("/api/app/profile/username")) return { ok: true, name: "marcus.b" };
  if (path.startsWith(COURSE_PATH)) {
    const course = FIXTURE_COURSES.find((c) => c.slug === decodeURIComponent(path.slice(COURSE_PATH.length)));
    // as the server: a course that is not on the shelf is not found
    if (!course) throw Object.assign(new Error("not_found"), { status: 404 });
    return { course };
  }
  if (path.startsWith("/api/app/courses")) return fixtureShelf();
  if (path.startsWith("/api/app/live/questions")) return fixtureLiveQuestions(path, method, body);
  if (path.startsWith("/api/app/live/watch")) return method === "GET" ? fixtureLiveWatch(path) : { ok: true };
  if (path.startsWith("/api/app/live/replays")) return { ok: true, replays: fixturePastShows() };
  if (path.startsWith("/api/app/live/react")) return { ok: true };
  if (path.startsWith("/api/app/live")) return fixtureLiveCard();
  return { ok: true };
}
