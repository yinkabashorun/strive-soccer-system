import { beforeEach, describe, expect, it, vi } from "vitest";
import { JOIN_TRIES_PER_ADDRESS, resetRateLimits } from "@/lib/rate-limit";

// The native iPhone app's JSON API (app/api/app/*). What is held here:
//   - nobody gets in without a well-formed bearer token that Supabase
//     verifies (the body is never trusted for who is calling)
//   - the demo tour is never an app session
//   - every route enforces the same member gate as the website, at the
//     access level the route declares
//   - bodies are checked before any shared action runs
//   - callers are rate limited
// The database and the shared actions are stood in for.

const TOKEN = "aaa.bbb.ccc";
type Viewer = {
  profile: { id: string; role: string; full_name: string; email: string; avatar_color: string };
  role: string;
  playerId: string | null;
  demo: boolean;
  setup: { available: boolean; username: string | null; hasPhoto: boolean; photoKey: string | null };
};
const s = {
  viewer: null as Viewer | null,
  player: null as Record<string, unknown> | null,
  consentDue: false,
  tracker: null as unknown,
  intake: null as unknown,
  carried: null as unknown,
  signupOpen: true,
  seenTokens: [] as (string | null)[],
  calls: [] as { fn: string; args: unknown[] }[],
  homeworkRow: { id: "", completed: true } as { id: string; completed: boolean } | null,
  // what the website's own tick action answers, and whether the database read fails
  toggle: { ok: true } as { ok: true } | { ok: false; again: boolean },
  readFails: false,
  courses: [] as Record<string, unknown>[],
  // clubs: is the club one of the caller's, and are the two one-time sheets accepted
  // whether a notification choice is stored
  prefsSave: true,
  clubFound: true,
  organizerOk: true,
  playerOk: true,
  // games between clubs in the app (lib/elite/club-games.ts): off as shipped
  games: false,
  // what kind of plan the app's plan route is told it is acting on
  planKind: "training" as string | null,
  // Share my week: has the player trained this week (there is a card to make)
  weekTrained: true,
  // the training clock: what storing a finished clock answers
  clockSaved: { ok: true, id: "c1", minutes: 45, fresh: true } as Record<string, unknown>,
  // the club photo: what storing one answers (club-photo-server.ts saveClubImageAs)
  photoSaved: "ok" as string,
};

function player(over: Record<string, unknown> = {}) {
  return {
    id: "p1",
    full_name: "Marcus Bryant",
    tier: "pro",
    subscription_status: "active",
    onboarded_at: "2026-11-01T00:00:00Z",
    week1_monday: "2026-11-02",
    current_week: 1,
    has_wall: true,
    goals: ["Make the A team"],
    joined_at: "2026-11-01T00:00:00Z",
    position: "Winger",
    parent_phone: "",
    ...over,
  };
}
function viewer(over: Partial<Viewer> = {}): Viewer {
  return {
    profile: { id: "u1", role: "player", full_name: "Marcus Bryant", email: "m@example.com", avatar_color: "#000" },
    role: "player",
    playerId: "p1",
    demo: false,
    setup: { available: true, username: "marcus.b", hasPhoto: true, photoKey: "k" },
    ...over,
  };
}
// Share my week: what the server's own loader hands the route (the real
// loader and its rules are held in tests/week-card.test.ts).
const WEEK_CARD = {
  card: {
    name: "Marcus B.",
    week: "Nov 23 to Nov 29",
    time: "2h 40m",
    of: null,
    share: 1,
    days: ["M", "T", "W", "T", "F", "S", "S"].map((letter, i) => ({ letter, trained: i < 2 })),
    gym: null,
  },
  text: "My week of training on Strive. Train with me: https://thestriveapp.com/join?ref=ABCDEFGH&src=share",
};
function call(fn: string) {
  return async (...args: unknown[]) => {
    s.calls.push({ fn, args });
    if (fn === "toggleHomework") return s.toggle;
    if (fn === "completeOnboarding") return { ok: true };
    if (fn === "buildMyFirstWeek") return { status: "waiting" };
    if (fn === "submitCheckin") return { ok: true };
    if (fn === "addExtraSession" || fn === "addPickedExtraSession") return { ok: true, session: 5 };
    if (fn === "getExtraPicker") return { ok: true, groups: [], warmUpMinutes: 5, finisherMinutes: 0, example: false };
    if (fn === "deleteOwnAccount") return { error: null };
    if (fn === "changeMyPassword") return { error: null, done: true };
    if (fn === "recordConsent") return true;
    if (fn === "loadWeek") return { week: 1 };
    if (fn === "loadYou") return { allTimeMinutes: 0 };
    if (fn === "loadInbox") return { notices: [] };
    if (fn === "loadNoticePrefs") return { topics: [], reminder: null };
    if (fn === "saveNoticeTopic" || fn === "saveReminderChoice") {
      return s.prefsSave ? { ok: true, prefs: { topics: [], reminder: null } } : { ok: false, error: "That could not be saved. Try again in a minute." };
    }
    if (fn === "loadBootstrap") return { state: args[1] };
    if (fn === "startProFromFree") return { ok: true, url: "https://checkout.stripe.com/c/pay/cs_test_1" };
    if (fn === "confirmUpgrade") return { active: false };
    if (fn === "toggleProps") return { ok: true, propped: true };
    if (fn === "logTraining") return { ok: true, id: "l1" };
    if (fn === "freeWeekCardFor") return s.weekTrained ? WEEK_CARD : null;
    if (fn === "appClubsFor") return { clubs: [], canStart: true };
    if (fn === "appClubPageFor" || fn === "appClubNearFor") return s.clubFound ? { id: args[1] } : null;
    if (fn === "appProfileFor") return s.clubFound ? { id: args[1] } : null;
    if (fn === "appBlockedFor") return { blocked: [] };
    if (fn === "searchPlayersFor") return { results: [], everyone: true };
    if (fn === "publicBoardFor") return { available: true, board: [], hidden: false };
    if (fn === "discoveryFor" || fn === "setDiscoveryFor") return { available: true, on: true };
    if (fn === "requestFriendFromApp") return args[1] === "bad" ? { ok: false, error: "That player is not there any more." } : { ok: true, relation: "requested", line: "Request sent." };
    if (fn === "startClubInApp") return s.organizerOk ? { ok: true, id: "c1", code: "ABCD2345" } : { ok: false, error: "needs_organizer_ok", needs: "organizer" };
    if (fn === "askToJoinByCode") return { ok: true, line: "Request sent. You are in Renegados FC once the captain lets you in." };
    if (fn === "newClubLink") return { ok: true, code: "NEWC2345" };
    if (fn === "planKindFor") return s.planKind;
    if (fn === "enterDoorCode") {
      const typed = (args[0] as { raw: unknown }).raw;
      return typed === "ABCD2345"
        ? { ok: true, kind: "club", line: "Request sent. You are in Renegados FC once the captain lets you in.", skipped: true }
        : { ok: false, error: "That code did not match a teammate or a club. Check it and try again." };
    }
    if (fn === "planTraining" || fn === "planGame") return s.organizerOk ? { ok: true, id: "plan1" } : { ok: false, error: "needs_organizer_ok" };
    if (fn === "setImIn") return s.playerOk ? { ok: true } : { ok: false, error: "needs_player_ok" };
    if (fn === "enterScore") return { ok: false, error: "Only a captain of either crew enters the score, once the game has started." };
    return { ok: true };
  };
}

// The Courses library as getCourses returns it: a drill course, a lesson
// course, a link course with pages of its own, one with none, and one
// that is switched off.
function library(): Record<string, unknown>[] {
  const step = (over: Record<string, unknown>) => ({
    id: "s",
    course_id: "c",
    level_no: 1,
    level_name: null,
    tag: null,
    drill_id: null,
    drill: null,
    title: null,
    body: null,
    video_url: null,
    download_url: null,
    cue: null,
    pass_mark: null,
    sort: 10,
    ...over,
  });
  const drill = (id: string, title: string, file: string | null, active = true) => ({ id, title, video_url: file, active });
  return [
    {
      id: "c1",
      slug: "keep-it-up",
      name: "Keep It Up",
      subtitle: "The juggling ladder.",
      intro: "Pass the catch version first.\nThen move up.",
      kind: "drill",
      external_url: null,
      cover_url: null,
      active: true,
      sort: 10,
      steps: [
        step({ id: "k1", level_name: "One touch", tag: "beginner", drill_id: "d1", drill: drill("d1", "Juggling: one touch, catch", "/drills/juggling-one-touch-catch.mp4"), cue: "Lock the ankle.", pass_mark: "10 in a row" }),
        step({ id: "k2", level_no: 2, level_name: "Two touches each foot", tag: "advanced", drill_id: "d2", drill: drill("d2", "Juggling: two touches each foot, keep it up", "https://files.example.com/clip.mp4") }),
        // not filmed, and switched off in the bank: never sent
        step({ id: "k3", level_no: 2, drill_id: "d3", drill: drill("d3", "Juggling: unfilmed", null) }),
        step({ id: "k4", level_no: 2, drill_id: "d4", drill: drill("d4", "Juggling: off", "/drills/juggling-head-it-up.mp4", false) }),
      ],
    },
    {
      id: "c2",
      slug: "college-recruiting",
      name: "College Recruiting",
      subtitle: "The college route, part by part.",
      intro: null,
      kind: "lesson",
      external_url: null,
      cover_url: "/courses/college-recruiting.jpg",
      active: true,
      sort: 20,
      steps: [
        step({ id: "l1", level_name: "The CV", title: "The one-page CV", body: "One page.\n\nTEMPLATE\n[Full name]\n[Graduation year]\n\nRULES OF THUMB\n\nFacts only.", download_url: "/downloads/cv.pdf" }),
      ],
    },
    {
      id: "c3",
      slug: "dribbling-transformation",
      name: "Dribbling Transformation",
      subtitle: "Most dangerous dribbler on the team.",
      intro: "The password is on this page.",
      kind: "link",
      external_url: "https://course.example.com/",
      cover_url: null,
      active: true,
      sort: 15,
      steps: [step({ id: "t1", level_name: "Start here", title: "Welcome", body: "Train five days a week." })],
    },
    { id: "c4", slug: "outside-only", name: "Outside Only", subtitle: null, intro: "pw", kind: "link", external_url: "https://course.example.com/x", cover_url: null, active: true, sort: 30, steps: [] },
    {
      id: "c5",
      slug: "not-yet",
      name: "Not Yet",
      subtitle: null,
      intro: null,
      kind: "lesson",
      external_url: null,
      cover_url: null,
      active: false,
      sort: 40,
      steps: [step({ id: "n1", title: "Soon", body: "Soon." })],
    },
  ];
}

vi.mock("@/lib/elite/session", async () => {
  const { bearerToken } = await import("@/lib/elite/supabase/bearer");
  return {
    getViewer: async () => {
      s.seenTokens.push(bearerToken());
      return s.viewer;
    },
  };
});
vi.mock("@/lib/elite/data", () => ({
  getPlayer: async () => s.player,
  // as the real getters: active courses for the shelf, any course by its slug
  getCourses: async () => (s.calls.push({ fn: "getCourses", args: [] }), s.courses.filter((c) => c.active)),
  getCourse: async (slug: string) => (s.calls.push({ fn: "getCourse", args: [slug] }), s.courses.find((c) => c.slug === slug) ?? null),
  getHomework: async () => [
    { id: "h1", week: 1, completed: true, duration_min: 20, title: "x", exercise: "", reps: "", video_url: null, notes: null, completed_at: null, sort: 0, player_id: "p1" },
  ],
}));
vi.mock("@/lib/elite/legal-server", () => ({
  consentDue: async () => s.consentDue,
  recordConsent: call("recordConsent"),
}));
vi.mock("@/lib/elite/tracker-server", () => ({
  getTracker: async () => s.tracker,
  getTargetTable: async () => [],
  isFreeSignupOpen: async () => s.signupOpen,
}));
// the quiz a free account takes: its rules are real, its reads and writes stood in for
vi.mock("@/lib/elite/free-intake-server", async (actual) => ({
  ...(await actual<typeof import("@/lib/elite/free-intake-server")>()),
  readIntake: async () => s.intake ?? { available: false, answers: null, checkout: null },
  intakeColumnsReady: async () => true,
  saveFreeIntake: call("saveFreeIntake"),
  saveFreePlan: call("saveFreePlan"),
}));
vi.mock("@/lib/elite/free-app-server", () => ({
  offerFor: call("offerFor"),
  planFor: call("planFor"),
  freeFeedFor: call("freeFeedFor"),
  freeWeekFor: call("freeWeekFor"),
  freeWeekCardFor: call("freeWeekCardFor"),
  freeYouFor: call("freeYouFor"),
  appProfileFor: call("appProfileFor"),
  appBlockedFor: call("appBlockedFor"),
  appFriendsFor: call("appFriendsFor"),
}));
// find anyone and the public board (Dec 7 2026): the rules are held in
// tests/discovery.test.ts; here each route's own checks
vi.mock("@/lib/elite/suggestions-server", () => ({
  suggestionsFor: call("suggestionsFor"),
  contactSuggestionsFor: call("contactSuggestionsFor"),
  hideSuggestionFor: call("hideSuggestionFor"),
  zipFor: call("zipFor"),
  setZipFor: call("setZipFor"),
  startZipForNewAccount: async () => undefined,
  // 111 not applied in these tests: sign-up does not ask the zip
  zipColumnsReady: async () => false,
}));
// kid mode (116) not applied in these tests: under 13 is refused as before
vi.mock("@/lib/elite/kid-server", () => ({
  kidModeReady: async () => false,
  kidHomeFor: call("kidHomeFor"),
}));
vi.mock("@/lib/elite/discovery-server", () => ({
  searchPlayersFor: call("searchPlayersFor"),
  publicBoardFor: call("publicBoardFor"),
  discoveryFor: call("discoveryFor"),
  setDiscoveryFor: call("setDiscoveryFor"),
  requestFriendFromApp: call("requestFriendFromApp"),
}));
vi.mock("@/lib/elite/free-upgrade-server", () => ({
  startProFromFree: call("startProFromFree"),
  confirmUpgrade: call("confirmUpgrade"),
  memberAnswersFor: async () => s.carried,
}));
vi.mock("@/lib/elite/tracker-actions", () => ({
  logTraining: call("logTraining"),
  deleteLog: call("deleteLog"),
  toggleProps: call("toggleProps"),
  reportPost: call("reportPost"),
  blockPlayer: call("blockPlayer"),
  unblockPlayer: call("unblockPlayer"),
  removeFriend: call("removeFriend"),
  reportLine: call("reportLine"),
  answerFriendRequest: call("answerFriendRequest"),
  // clubs, for a member and for the captain
  leaveClub: call("leaveClub"),
  reportClub: call("reportClub"),
  renameMyClub: call("renameMyClub"),
  removeClubMember: call("removeClubMember"),
  newClubLink: call("newClubLink"),
  endMyClub: call("endMyClub"),
  answerClubRequest: call("answerClubRequest"),
}));
// the club photo (094): its rules and its storage are held in
// tests/club-photo.test.ts; here the route's own checks
vi.mock("@/lib/elite/club-photo-actions", () => ({
  reportClubPhoto: call("reportClubPhoto"),
  removeMyClubPhoto: call("removeMyClubPhoto"),
}));
vi.mock("@/lib/elite/club-photo-server", () => ({
  saveClubImageAs: async (...args: unknown[]) => (s.calls.push({ fn: "saveClubImageAs", args }), s.photoSaved),
}));
vi.mock("@/lib/elite/club-race-server", () => ({
  topClubsFor: async (...args: unknown[]) => (s.calls.push({ fn: "topClubsFor", args }), { available: false, state: null, worldwide: [], local: null }),
}));
vi.mock("@/lib/elite/club-app-server", () => ({
  appClubsFor: call("appClubsFor"),
  appClubPageFor: call("appClubPageFor"),
  appClubNearFor: call("appClubNearFor"),
  startClubInApp: call("startClubInApp"),
  askToJoinByCode: call("askToJoinByCode"),
  planKindFor: call("planKindFor"),
  setClubCountyFromApp: call("setClubCountyFromApp"),
}));
// the switch for games between clubs: stood in for, so both directions are held
vi.mock("@/lib/elite/club-games", async (actual) => ({
  ...(await actual<typeof import("@/lib/elite/club-games")>()),
  clubGamesInApp: () => s.games,
}));
// the door: its lookups and writes are stood in for (its rules: tests/free-door.test.ts)
vi.mock("@/lib/elite/free-door-server", () => ({ enterDoorCode: call("enterDoorCode") }));
// who an invite link is from: its lookups are stood in for (its rules: tests/add-friend.test.ts)
vi.mock("@/lib/elite/friend-add-server", () => ({
  inviteFor: async (...args: unknown[]) => {
    s.calls.push({ fn: "inviteFor", args });
    return { ok: true, kind: "friend", code: (args[1] as { code: string }).code, first: "Kai", initials: "KM", body: "When Kai accepts, you see each other's training and the photos you post." };
  },
}));
vi.mock("@/lib/elite/club-teams-actions", () => ({
  acceptPlayTerms: call("acceptPlayTerms"),
  planTraining: call("planTraining"),
  planGame: call("planGame"),
  answerGame: call("answerGame"),
  cancelPlan: call("cancelPlan"),
  setImIn: call("setImIn"),
  enterScore: call("enterScore"),
  answerScore: call("answerScore"),
  reportPlan: call("reportPlan"),
}));
// a route that refreshes the website's pages does so inside Next; here it is a no-op
vi.mock("next/cache", async (actual) => ({ ...(await actual<typeof import("next/cache")>()), revalidatePath: () => undefined }));
// the training clock: its rules are real (training-clock.ts), its writes stood in for
vi.mock("@/lib/elite/training-clock-server", () => ({
  hearClockStart: async (...args: unknown[]) => (s.calls.push({ fn: "hearClockStart", args }), true),
  forgetClock: async (...args: unknown[]) => void s.calls.push({ fn: "forgetClock", args }),
  saveClockPost: async (...args: unknown[]) => (s.calls.push({ fn: "saveClockPost", args }), s.clockSaved),
  nyDayOf: () => "2026-11-25",
}));
vi.mock("@/lib/elite/free-notices-server", () => ({
  noticeFriendPost: async (...args: unknown[]) => (s.calls.push({ fn: "noticeFriendPost", args }), 1),
  noticeFriendPassed: async (...args: unknown[]) => (s.calls.push({ fn: "noticeFriendPassed", args }), ["u7"]),
  noticeTrainingNow: async (...args: unknown[]) => (s.calls.push({ fn: "noticeTrainingNow", args }), []),
}));
vi.mock("@/lib/elite/squad-pass-server", () => ({
  countTeammate: async (...args: unknown[]) => void s.calls.push({ fn: "countTeammate", args }),
}));
vi.mock("@/app/api/elite/auth/join/route", () => ({
  POST: async () => (s.calls.push({ fn: "join", args: [] }), new Response(JSON.stringify({ ok: true, signedIn: true }), { status: 200 })),
}));
vi.mock("@/app/api/elite/tracker/post/route", () => ({
  POST: async () => (s.calls.push({ fn: "storePost", args: [] }), new Response(JSON.stringify({ ok: true, id: "l1" }), { status: 200 })),
}));
vi.mock("@/lib/elite/player-actions", () => ({
  markAllNotificationsRead: call("markAllNotificationsRead"),
  toggleHomework: call("toggleHomework"),
  submitCheckin: call("submitCheckin"),
  completeOnboarding: call("completeOnboarding"),
}));
vi.mock("@/lib/elite/extra-actions", () => ({
  addExtraSession: call("addExtraSession"),
  addPickedExtraSession: call("addPickedExtraSession"),
  getExtraPicker: call("getExtraPicker"),
}));
vi.mock("@/lib/elite/bank-conform", () => ({
  EXTRA_SHELVES: {
    ball_mastery: { label: "Ball Mastery", blurb: "" },
    wall_work: { label: "Wall Work", blurb: "" },
    one_v_one: { label: "1v1 Skills", blurb: "" },
  },
}));
vi.mock("@/lib/elite/first-week-actions", () => ({ buildMyFirstWeek: call("buildMyFirstWeek") }));
vi.mock("@/lib/elite/account-delete", () => ({ deleteOwnAccount: call("deleteOwnAccount") }));
vi.mock("@/lib/elite/account-actions", () => ({ changeMyPassword: call("changeMyPassword") }));
vi.mock("@/lib/elite/app-data", () => ({
  loadWeek: call("loadWeek"),
  loadYou: call("loadYou"),
  loadBootstrap: call("loadBootstrap"),
  loadInbox: call("loadInbox"),
}));
// the notification choices: the savers answer for themselves (their own
// rules are held in tests/notices.test.ts)
vi.mock("@/lib/elite/notice-prefs-server", () => ({
  loadNoticePrefs: call("loadNoticePrefs"),
  saveNoticeTopic: call("saveNoticeTopic"),
  saveReminderChoice: call("saveReminderChoice"),
}));
vi.mock("@/app/api/elite/push/native/route", () => ({
  POST: async () => {
    s.calls.push({ fn: "savePushToken", args: [] });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  },
  DELETE: async () => {
    s.calls.push({ fn: "removePushToken", args: [] });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  },
}));
vi.mock("@/lib/elite/email-confirm-server", () => ({
  sendCode: call("sendCode"),
  confirmCode: call("confirmCode"),
  changeEmail: call("changeEmail"),
}));
vi.mock("@/lib/elite/profile-actions", () => ({
  checkUsername: async (n: string) => (s.calls.push({ fn: "checkUsername", args: [n] }), { ok: true, name: n }),
  saveUsername: async (n: string) => (s.calls.push({ fn: "saveUsername", args: [n] }), { ok: true, name: n }),
  myUsernameIdeas: async () => ["marcus.b"],
}));
vi.mock("@/app/api/elite/profile/photo/route", () => ({
  GET: async () => (s.calls.push({ fn: "readPhoto", args: [] }), new Response("jpeg", { status: 200 })),
  POST: async () => (s.calls.push({ fn: "storePhoto", args: [] }), new Response(JSON.stringify({ ok: true }), { status: 200 })),
}));
vi.mock("@/lib/elite/supabase/server", () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => (s.readFails ? { data: null, error: { code: "57014" } } : { data: s.homeworkRow, error: null }),
          }),
        }),
      }),
    }),
  }),
}));

let ip = 0;
function req(method: string, opts: { auth?: string | null; body?: unknown } = {}) {
  const headers: Record<string, string> = { "x-forwarded-for": `10.0.${Math.floor(ip / 250)}.${ip++ % 250}` };
  if (opts.auth !== null) headers.authorization = opts.auth ?? `Bearer ${TOKEN}`;
  return new Request("https://thestriveapp.com/api/app/x", {
    method,
    headers,
    body: opts.body === undefined || method === "GET" ? undefined : JSON.stringify(opts.body),
  });
}

const ROUTES = {
  me: () => import("@/app/api/app/me/route"),
  week: () => import("@/app/api/app/week/route"),
  you: () => import("@/app/api/app/you/route"),
  drill: () => import("@/app/api/app/drill/route"),
  extra: () => import("@/app/api/app/extra/route"),
  checkin: () => import("@/app/api/app/checkin/route"),
  onboarding: () => import("@/app/api/app/onboarding/route"),
  answers: () => import("@/app/api/app/answers/route"),
  firstWeek: () => import("@/app/api/app/first-week/route"),
  consent: () => import("@/app/api/app/consent/route"),
  pushToken: () => import("@/app/api/app/push-token/route"),
  accountDelete: () => import("@/app/api/app/account/delete/route"),
  accountPassword: () => import("@/app/api/app/account/password/route"),
  proManage: () => import("@/app/api/app/pro/route"),
  username: () => import("@/app/api/app/profile/username/route"),
  photo: () => import("@/app/api/app/profile/photo/route"),
  freeIntake: () => import("@/app/api/app/free/intake/route"),
  freeCode: () => import("@/app/api/app/free/code/route"),
  freeOffer: () => import("@/app/api/app/free/offer/route"),
  freePlan: () => import("@/app/api/app/free/plan/route"),
  freeUpgrade: () => import("@/app/api/app/free/upgrade/route"),
  freeUpgradeConfirm: () => import("@/app/api/app/free/upgrade/confirm/route"),
  freeFeed: () => import("@/app/api/app/free/feed/route"),
  freePost: () => import("@/app/api/app/free/post/route"),
  freeLog: () => import("@/app/api/app/free/log/route"),
  freeClock: () => import("@/app/api/app/free/clock/route"),
  freeClockFinish: () => import("@/app/api/app/free/clock/finish/route"),
  freeProps: () => import("@/app/api/app/free/props/route"),
  freeReport: () => import("@/app/api/app/free/report/route"),
  // comments on posts (105)
  freeComments: () => import("@/app/api/app/free/comments/route"),
  freeComment: () => import("@/app/api/app/free/comments/[id]/route"),
  freeCommentReport: () => import("@/app/api/app/free/comments/report/route"),
  freeBlock: () => import("@/app/api/app/free/block/route"),
  freeFriend: () => import("@/app/api/app/free/friend/route"),
  freeFriendAsk: () => import("@/app/api/app/free/friend/ask/route"),
  freeWeek: () => import("@/app/api/app/free/week/route"),
  freeWeekCard: () => import("@/app/api/app/free/week/card/route"),
  freeYou: () => import("@/app/api/app/free/you/route"),
  freeProfile: () => import("@/app/api/app/free/profile/[id]/route"),
  freeBlocked: () => import("@/app/api/app/free/blocked/route"),
  freeFriends: () => import("@/app/api/app/free/friends/route"),
  freeSearch: () => import("@/app/api/app/free/search/route"),
  freeBoard: () => import("@/app/api/app/free/board/route"),
  freeDiscovery: () => import("@/app/api/app/free/discovery/route"),
  freeFriendRequest: () => import("@/app/api/app/free/friend/request/route"),
  courses: () => import("@/app/api/app/courses/route"),
  course: () => import("@/app/api/app/courses/[slug]/route"),
  notices: () => import("@/app/api/app/notices/route"),
  noticePrefs: () => import("@/app/api/app/notices/prefs/route"),
  // clubs, in the free app
  freeClubs: () => import("@/app/api/app/free/clubs/route"),
  freeClubsTop: () => import("@/app/api/app/free/clubs/top/route"),
  freeClubJoin: () => import("@/app/api/app/free/clubs/join/route"),
  freeClub: () => import("@/app/api/app/free/clubs/[id]/route"),
  freeClubNear: () => import("@/app/api/app/free/clubs/[id]/near/route"),
  freeClubPhoto: () => import("@/app/api/app/free/clubs/[id]/photo/route"),
  freeClubPlans: () => import("@/app/api/app/free/plans/route"),
  freeClubPlan: () => import("@/app/api/app/free/plans/[id]/route"),
  freePlayTerms: () => import("@/app/api/app/free/play-terms/route"),
  // email confirmation (093)
  emailSend: () => import("@/app/api/app/email/send/route"),
  emailConfirm: () => import("@/app/api/app/email/confirm/route"),
  emailChange: () => import("@/app/api/app/email/change/route"),
};
// The two routes nobody is signed in for yet.
const PUBLIC = {
  freeOpen: () => import("@/app/api/app/free/open/route"),
  freeJoin: () => import("@/app/api/app/free/join/route"),
};

type Access = "account" | "player" | "member" | "person" | "free" | "free_only" | "free_app";

// Every handler, its method and the access level it must declare.
const TABLE: { route: keyof typeof ROUTES; method: "GET" | "POST" | "DELETE"; access: Access }[] = [
  { route: "me", method: "GET", access: "account" },
  { route: "week", method: "GET", access: "member" },
  { route: "you", method: "GET", access: "member" },
  { route: "drill", method: "POST", access: "member" },
  { route: "extra", method: "GET", access: "member" },
  { route: "extra", method: "POST", access: "member" },
  { route: "checkin", method: "POST", access: "member" },
  { route: "onboarding", method: "POST", access: "player" },
  // your goals and answers: a member or a free account, each their own
  { route: "answers", method: "GET", access: "person" },
  { route: "answers", method: "POST", access: "person" },
  { route: "firstWeek", method: "POST", access: "player" },
  { route: "consent", method: "POST", access: "account" },
  { route: "pushToken", method: "POST", access: "person" },
  { route: "pushToken", method: "DELETE", access: "person" },
  { route: "accountDelete", method: "POST", access: "account" },
  { route: "accountPassword", method: "POST", access: "account" },
  // Manage Strive Elite: any player, even one whose membership is paused, so a cancel is never behind anything
  { route: "proManage", method: "GET", access: "player" },
  { route: "proManage", method: "POST", access: "player" },
  { route: "username", method: "GET", access: "person" },
  { route: "username", method: "POST", access: "person" },
  { route: "photo", method: "GET", access: "person" },
  { route: "photo", method: "POST", access: "person" },
  // the free app
  { route: "freeIntake", method: "POST", access: "free_only" },
  // the door: a new free account, before the quiz
  { route: "freeCode", method: "POST", access: "free" },
  { route: "freeOffer", method: "GET", access: "free_only" },
  { route: "freePlan", method: "GET", access: "free" },
  { route: "freePlan", method: "POST", access: "free" },
  { route: "freeUpgrade", method: "POST", access: "free_only" },
  { route: "freeUpgradeConfirm", method: "POST", access: "account" },
  { route: "freeFeed", method: "GET", access: "free_app" },
  { route: "freePost", method: "POST", access: "free_app" },
  { route: "freeLog", method: "POST", access: "free_app" },
  { route: "freeLog", method: "DELETE", access: "free_app" },
  // the training clock
  { route: "freeClock", method: "POST", access: "free_app" },
  { route: "freeClock", method: "DELETE", access: "free_app" },
  { route: "freeClockFinish", method: "POST", access: "free_app" },
  { route: "freeProps", method: "POST", access: "free_app" },
  { route: "freeReport", method: "POST", access: "free_app" },
  { route: "freeComments", method: "GET", access: "free_app" },
  { route: "freeComments", method: "POST", access: "free_app" },
  { route: "freeComment", method: "DELETE", access: "free_app" },
  { route: "freeCommentReport", method: "POST", access: "free_app" },
  { route: "freeBlock", method: "POST", access: "free_app" },
  { route: "freeFriend", method: "POST", access: "free_app" },
  // adding a friend in person: by exact @username, and who an invite link is from
  { route: "freeFriendAsk", method: "POST", access: "free_app" },
  { route: "freeCode", method: "GET", access: "free_app" },
  { route: "freeWeek", method: "GET", access: "free_app" },
  { route: "freeWeekCard", method: "GET", access: "free_app" },
  { route: "freeYou", method: "GET", access: "free_app" },
  { route: "freeProfile", method: "GET", access: "free_app" },
  { route: "freeProfile", method: "POST", access: "free_app" },
  { route: "freeBlocked", method: "GET", access: "free_app" },
  { route: "freeFriends", method: "GET", access: "free_app" },
  // find anyone and the public board (Dec 7 2026)
  { route: "freeSearch", method: "GET", access: "free_app" },
  { route: "freeBoard", method: "GET", access: "free_app" },
  { route: "freeDiscovery", method: "GET", access: "free_app" },
  { route: "freeDiscovery", method: "POST", access: "free_app" },
  { route: "freeFriendRequest", method: "POST", access: "free_app" },
  { route: "freeBlocked", method: "POST", access: "free_app" },
  { route: "courses", method: "GET", access: "account" },
  { route: "course", method: "GET", access: "member" },
  // the Inbox is a member's; the notification choices are anyone's own
  { route: "notices", method: "GET", access: "member" },
  { route: "notices", method: "POST", access: "member" },
  { route: "noticePrefs", method: "GET", access: "person" },
  { route: "noticePrefs", method: "POST", access: "person" },
  // clubs: only ever an account in the free app
  { route: "freeClubs", method: "GET", access: "free_app" },
  { route: "freeClubs", method: "POST", access: "free_app" },
  { route: "freeClubsTop", method: "GET", access: "free_app" },
  { route: "freeClubJoin", method: "POST", access: "free_app" },
  { route: "freeClub", method: "GET", access: "free_app" },
  { route: "freeClub", method: "POST", access: "free_app" },
  { route: "freeClubNear", method: "GET", access: "free_app" },
  // the club photo: the captain sets it or takes it off
  { route: "freeClubPhoto", method: "POST", access: "free_app" },
  { route: "freeClubPhoto", method: "DELETE", access: "free_app" },
  { route: "freeClubPlans", method: "POST", access: "free_app" },
  { route: "freeClubPlan", method: "POST", access: "free_app" },
  { route: "freePlayTerms", method: "POST", access: "free_app" },
  { route: "emailSend", method: "POST", access: "account" },
  { route: "emailConfirm", method: "POST", access: "account" },
  { route: "emailChange", method: "POST", access: "account" },
];
const FOR_FREE = new Set<Access>(["free", "free_only", "free_app"]);

// A free account in the free app: its week is set, its quiz is stored.
const ANSWERS = {
  gender: "boy",
  grade: "high_school",
  position: "Winger",
  foot: "Right",
  level: "Competitive",
  club: "",
  attrs: {
    first_touch: 3, close_control: 4, weak_foot: 1, dribbling: 4, short_passing: 3, long_passing: 3, shooting: 4,
    speed: 4, agility: 4, strength: 3, fitness: 4, scanning: 3, decisions: 3, movement: 4, defending: 3,
  },
  aim: "higher_team",
  team: "3-4",
  space: "open",
  wall: true,
  goal: false,
  nearbyAnswered: true,
};
function freeAccount(over: Record<string, unknown> = {}) {
  s.viewer = viewer({ playerId: null });
  s.player = null;
  s.tracker = { profile_id: "u1", grade: "high_school", season: "in_season", target_minutes: 240, plan_days: [0, 2], quiz_done_at: "2026-11-24T00:00:00Z", referral_code: "ABCDEFGH", ...over };
  s.intake = { available: true, answers: ANSWERS, checkout: null };
}

async function handler(route: keyof typeof ROUTES, method: string) {
  const mod = (await ROUTES[route]()) as unknown as Record<string, (r: Request, ctx?: unknown) => Promise<Response>>;
  return mod[method];
}

beforeEach(() => {
  // each case is one caller from the start: the limiter counts a signed-in
  // caller as themselves (lib/rate-limit.ts), and every case here signs in
  // as the same one
  resetRateLimits();
  s.prefsSave = true;
  s.viewer = viewer();
  s.player = player();
  s.consentDue = false;
  s.tracker = null;
  s.intake = null;
  s.carried = null;
  s.signupOpen = true;
  s.seenTokens = [];
  s.calls = [];
  s.homeworkRow = { id: "11111111-1111-4111-8111-111111111111", completed: true };
  s.toggle = { ok: true };
  s.readFails = false;
  s.courses = library();
  s.clubFound = true;
  s.organizerOk = true;
  s.playerOk = true;
  s.games = false;
  s.planKind = "training";
  s.weekTrained = true;
  s.photoSaved = "ok";
});

describe("the bearer token", () => {
  it("parses only a Bearer JWT", async () => {
    const { parseBearer } = await import("@/lib/elite/supabase/bearer");
    expect(parseBearer(`Bearer ${TOKEN}`)).toBe(TOKEN);
    expect(parseBearer(`bearer ${TOKEN}`)).toBe(TOKEN);
    expect(parseBearer(TOKEN)).toBeNull();
    expect(parseBearer("Bearer not-a-jwt")).toBeNull();
    expect(parseBearer("Basic dXNlcjpwYXNz")).toBeNull();
    expect(parseBearer(`Bearer ${"a".repeat(3000)}.${"b".repeat(1100)}.c`)).toBeNull();
    expect(parseBearer(null)).toBeNull();
  });

  it("is seen by getViewer only inside the request", async () => {
    const { runWithBearer, bearerToken } = await import("@/lib/elite/supabase/bearer");
    expect(bearerToken()).toBeNull();
    await runWithBearer(TOKEN, async () => {
      await Promise.resolve();
      expect(bearerToken()).toBe(TOKEN);
    });
    expect(bearerToken()).toBeNull();
  });
});

describe("every route", () => {
  for (const row of TABLE) {
    const label = `${row.method} ${row.route}`;

    it(`${label}: refuses a request with no token or a malformed one`, async () => {
      const h = await handler(row.route, row.method);
      expect((await h(req(row.method, { auth: null }))).status).toBe(401);
      expect((await h(req(row.method, { auth: "Bearer nope" }))).status).toBe(401);
      expect(s.calls).toEqual([]);
    });

    it(`${label}: refuses a token Supabase does not verify, and the demo tour`, async () => {
      const h = await handler(row.route, row.method);
      s.viewer = null;
      expect((await h(req(row.method))).status).toBe(401);
      s.viewer = viewer({ demo: true });
      expect((await h(req(row.method))).status).toBe(401);
      expect(s.calls).toEqual([]);
    });

    it(`${label}: resolves the viewer from the header, never anything else`, async () => {
      const h = await handler(row.route, row.method);
      await h(req(row.method, { body: {} }));
      expect(s.seenTokens).toEqual([TOKEN]);
    });

    it(`${label}: keeps a coach out unless the route is for any account`, async () => {
      const h = await handler(row.route, row.method);
      s.viewer = viewer({ role: "coach", playerId: null });
      const res = await h(req(row.method, { body: {} }));
      if (row.access === "account") expect(res.status).not.toBe(403);
      else {
        expect(res.status).toBe(403);
        expect((await res.json()).state.kind).toBe("coach");
      }
    });

    it(`${label}: while the agreement is due, only account routes answer`, async () => {
      const h = await handler(row.route, row.method);
      s.consentDue = true;
      const res = await h(req(row.method, { body: {} }));
      if (row.access === "account") expect(res.status).not.toBe(403);
      else {
        expect(res.status).toBe(403);
        expect((await res.json()).state.kind).toBe("consent");
      }
    });

    it(`${label}: a membership not switched on reaches only account and player routes`, async () => {
      const h = await handler(row.route, row.method);
      s.player = player({ tier: "elite", subscription_status: "none" });
      const res = await h(req(row.method, { body: {} }));
      if (row.access === "member" || FOR_FREE.has(row.access)) {
        expect(res.status).toBe(403);
        expect((await res.json()).state.kind).toBe("membership");
      } else expect(res.status).not.toBe(403);
    });

    it(`${label}: a free account reaches its own routes and no member route`, async () => {
      const h = await handler(row.route, row.method);
      freeAccount();
      const res = await h(req(row.method, { body: {} }));
      if (row.access === "player" || row.access === "member") {
        expect(res.status).toBe(403);
        expect((await res.json()).state).toEqual({ kind: "free", stage: "ready" });
        expect(s.calls).toEqual([]);
      } else expect(res.status).not.toBe(403);
    });

    it(`${label}: the free app itself opens once the photo and username are in, with no week to set`, async () => {
      const h = await handler(row.route, row.method);
      // no quiz and no week set (Dec 1 2026): the free app opens all the same
      freeAccount({ quiz_done_at: null, plan_days: [] });
      let res = await h(req(row.method, { body: {} }));
      if (row.access === "free_app") expect(res.status).not.toBe(403);
      // the photo or the username is still owed
      freeAccount();
      s.viewer = { ...s.viewer!, setup: { available: true, username: null, hasPhoto: false, photoKey: null } };
      res = await h(req(row.method, { body: {} }));
      expect(res.status === 403).toBe(row.access === "free_app" || row.access === "player" || row.access === "member");
      // the quiz cannot be stored yet (082 not applied): the free app is the website's
      freeAccount();
      s.intake = { available: false, answers: null, checkout: null };
      res = await h(req(row.method, { body: {} }));
      expect(res.status === 403).toBe(FOR_FREE.has(row.access) || row.access === "player" || row.access === "member");
    });
  }
});

describe("an email still to confirm (093)", () => {
  for (const row of TABLE) {
    it(`${row.method} ${row.route}: only account routes answer until the code is typed`, async () => {
      const h = await handler(row.route, row.method);
      s.viewer = { ...viewer(), emailDue: true } as Viewer;
      const res = await h(req(row.method, { body: {} }));
      if (row.access === "account") expect(res.status).not.toBe(403);
      else {
        expect(res.status).toBe(403);
        expect(s.calls).toEqual([]);
      }
    });
  }

  it("the three email routes hand the server only the caller's own account and what was typed", async () => {
    await (await handler("emailSend", "POST"))(req("POST", { body: { profileId: "someone-else" } }));
    await (await handler("emailConfirm", "POST"))(req("POST", { body: { code: "123456", profileId: "someone-else" } }));
    await (await handler("emailChange", "POST"))(req("POST", { body: { email: "new@example.com" } }));
    expect(s.calls).toEqual([
      { fn: "sendCode", args: ["u1"] },
      { fn: "confirmCode", args: ["u1", "123456"] },
      { fn: "changeEmail", args: ["u1", "new@example.com"] },
    ]);
  });

  it("a code that is not text reaches the server as nothing", async () => {
    await (await handler("emailConfirm", "POST"))(req("POST", { body: { code: 123456 } }));
    expect(s.calls).toEqual([{ fn: "confirmCode", args: ["u1", null] }]);
  });
});

describe("nobody is signed in yet", () => {
  it("says whether free sign-up is open, from the coaches' own switch", async () => {
    const { GET } = await PUBLIC.freeOpen();
    const ask = () => GET(new Request("https://thestriveapp.com/api/app/free/open", { headers: { "x-forwarded-for": `11.0.0.${ip++ % 250}` } }));
    // kids: kid mode (116) is not on in these tests (kidModeReady mocked false)
    expect(await (await ask()).json()).toEqual({ open: true, zip: false, kids: false });
    s.signupOpen = false;
    const closed = await ask();
    expect(await closed.json()).toEqual({ open: false, zip: false, kids: false });
    expect(closed.headers.get("cache-control")).toContain("no-store");
    expect(s.seenTokens).toEqual([]); // no viewer is resolved
  });

  it("joining free is the website's own route, and is rate limited", async () => {
    const { POST } = await PUBLIC.freeJoin();
    const join = () =>
      POST(new Request("https://thestriveapp.com/api/app/free/join", { method: "POST", headers: { "x-forwarded-for": "12.12.12.12" }, body: "{}" }));
    const codes: number[] = [];
    // a whole tournament joins from one Wi-Fi: the limit is the event's
    // size, not a household's (lib/rate-limit.ts, tests/launch-day-limits)
    for (let i = 0; i < JOIN_TRIES_PER_ADDRESS + 2; i++) codes.push((await join()).status);
    expect(codes.slice(0, JOIN_TRIES_PER_ADDRESS).every((c) => c === 200)).toBe(true);
    expect(codes.slice(JOIN_TRIES_PER_ADDRESS)).toEqual([429, 429]);
    expect(s.calls.filter((c) => c.fn === "join")).toHaveLength(JOIN_TRIES_PER_ADDRESS);
    const src = (await import("node:fs")).readFileSync("app/api/app/free/join/route.ts", "utf8");
    expect(src).toContain('import { POST as join } from "@/app/api/elite/auth/join/route"');
  });
});

describe("a free account stays free until a membership is on", () => {
  it("a Strive Elite row that is not switched on does not take the free app away", async () => {
    const { memberState, livesInFreeApp, mayBeFree } = await import("@/lib/elite/member-gate");
    const base = { role: "player" as const, playerId: "p1", isFree: true, freeStage: "ready" as const, consentDue: false };
    // tapped Start, has not paid: still free
    expect(memberState({ ...base, player: player({ subscription_status: "none", onboarded_at: null }) })).toEqual({ kind: "free", stage: "ready" });
    // Strive Elite ended: back in the free app
    expect(memberState({ ...base, player: player({ subscription_status: "canceled" }) }).kind).toBe("free");
    // paid: a member, at the quiz (only what is still owed is asked)
    expect(memberState({ ...base, player: player({ subscription_status: "active", onboarded_at: null }) }).kind).toBe("onboarding");
    expect(memberState({ ...base, player: player() }).kind).toBe("ok");
    // with no free account behind it, a Strive Elite row that has not paid is the checkout, as before
    expect(memberState({ ...base, isFree: false, player: player({ subscription_status: "none" }) }).kind).toBe("pro_checkout");
    // an Elite family is never read as a free account
    expect(mayBeFree(player({ tier: "elite", subscription_status: "none" }))).toBe(false);
    expect(mayBeFree(player({ subscription_status: "active" }))).toBe(false);
    expect(mayBeFree(player({ subscription_status: "none" }))).toBe(true);
    expect(livesInFreeApp({ hasTracker: false, hasPlayer: false, player: null })).toBe(false);
    expect(livesInFreeApp({ hasTracker: true, hasPlayer: false, player: null })).toBe(true);
    expect(livesInFreeApp({ hasTracker: true, hasPlayer: true, player: player() })).toBe(false);
  });

  it("the app API reads it the same way", async () => {
    freeAccount();
    s.viewer = viewer(); // the member row exists now
    s.player = player({ subscription_status: "none", onboarded_at: null });
    const feed = await (await handler("freeFeed", "GET"))(req("GET"));
    expect(feed.status).toBe(200);
    const week = await (await handler("week", "GET"))(req("GET"));
    expect(week.status).toBe(403);
    expect((await week.json()).state.kind).toBe("free");
    // once paid, the member routes open AND the free routes stay open:
    // Strive Elite adds to the free app, it never takes it away (one-app.ts)
    s.player = player({ subscription_status: "active" });
    expect((await (await handler("freeFeed", "GET"))(req("GET"))).status).toBe(200);
    expect((await (await handler("week", "GET"))(req("GET"))).status).toBe(200);
  });

  it("the website's member shell and its free shell use the same rule", async () => {
    const { readFileSync } = await import("node:fs");
    const layout = readFileSync("app/(player)/layout.tsx", "utf8");
    // the free account is read for every Strive Elite row, and made for a
    // member who has none (lib/elite/one-app.ts getsFreeApp)
    expect(layout).toContain("!viewer.demo && mayHaveFreeApp(player)");
    expect(layout).toContain("(await getTracker(viewer.profile.id)) ?? (consent ? null : await ensureFreeApp(viewer.profile.id, player))");
    expect(layout).toContain('if (state.kind === "free" && freeAccount) redirect(freeLanding(quizDone(freeAccount)));');
    expect(readFileSync("lib/elite/tracker-server.ts", "utf8")).toContain("livesInFreeApp({ hasTracker: true, hasPlayer: true, player })");
  });
});

describe("the gate, one rule with the website", () => {
  it("runs in the web member shell's order", async () => {
    const { memberState } = await import("@/lib/elite/member-gate");
    const base = { role: "player" as const, playerId: "p1", isFree: false, consentDue: false, player: player() };
    expect(memberState({ ...base, role: "coach" }).kind).toBe("coach");
    expect(memberState({ ...base, playerId: null, isFree: true }).kind).toBe("free");
    expect(memberState({ ...base, playerId: null }).kind).toBe("no_profile");
    // the agreement comes before everything else for a member
    expect(memberState({ ...base, consentDue: true, player: player({ onboarded_at: null, subscription_status: "none" }) }).kind).toBe("consent");
    // Pro pays before the quiz
    expect(memberState({ ...base, player: player({ onboarded_at: null, subscription_status: "none" }) }).kind).toBe("pro_checkout");
    // an Elite family takes the quiz before the coach switches them on
    expect(memberState({ ...base, player: player({ tier: "elite", onboarded_at: null, subscription_status: "none" }) }).kind).toBe("onboarding");
    expect(memberState({ ...base, player: player({ tier: "elite", subscription_status: "paused" }) }).kind).toBe("membership");
    // before 012 (no column) nobody is trapped in the quiz
    expect(memberState({ ...base, player: player({ onboarded_at: undefined }) }).kind).toBe("ok");
    expect(memberState(base).kind).toBe("ok");
  });

  it("is the rule the web member shell uses", async () => {
    const { readFileSync } = await import("node:fs");
    const layout = readFileSync("app/(player)/layout.tsx", "utf8");
    expect(layout).toContain("memberState(");
    expect(layout).not.toContain("gateFor(");
  });
});

describe("bodies are checked first", () => {
  it("drill: needs a uuid and a boolean, and the row must be the member's own", async () => {
    const h = await handler("drill", "POST");
    expect((await h(req("POST", { body: { id: "x", completed: true } }))).status).toBe(400);
    expect((await h(req("POST", { body: { id: s.homeworkRow!.id } }))).status).toBe(400);
    expect(s.calls).toEqual([]);
    const ok = await h(req("POST", { body: { id: s.homeworkRow!.id, completed: true } }));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true, completed: true, totalMinutes: 20 });
    // not the member's row: nothing is written, and asking again will not help
    s.calls = [];
    s.homeworkRow = null;
    expect((await h(req("POST", { body: { id: "11111111-1111-4111-8111-111111111111", completed: true } }))).status).toBe(404);
    expect(s.calls).toEqual([]);
  });

  // The phone keeps a tick and sends it until it is answered
  // (mobile/src/outbox.ts). The status tells it which of two things a
  // failure was: 503 "ask again" or 4xx "asking again will not change it".
  it("drill: says whether a tick that did not save is worth sending again", async () => {
    const h = await handler("drill", "POST");
    const body = { id: s.homeworkRow!.id, completed: true };
    s.toggle = { ok: false, again: true }; // the database was busy
    expect((await h(req("POST", { body }))).status).toBe(503);
    s.toggle = { ok: false, again: false }; // a guard in the database said no
    expect((await h(req("POST", { body }))).status).toBe(409);
    s.toggle = { ok: true };
    s.homeworkRow = { id: body.id, completed: false }; // written, but the row reads otherwise
    expect((await h(req("POST", { body }))).status).toBe(409);
    s.readFails = true; // the row could not be read at all
    expect((await h(req("POST", { body }))).status).toBe(503);
  });

  it("drill: the same tick twice gets the same answer", async () => {
    const h = await handler("drill", "POST");
    const body = { id: s.homeworkRow!.id, completed: true };
    const a = await (await h(req("POST", { body }))).json();
    const b = await (await h(req("POST", { body }))).json();
    expect(b).toEqual(a);
  });

  it("extra: a shelf it knows, or a list of picks", async () => {
    const h = await handler("extra", "POST");
    expect((await h(req("POST", { body: { shelf: "anything" } }))).status).toBe(400);
    expect((await h(req("POST", { body: {} }))).status).toBe(400);
    expect((await h(req("POST", { body: { shelf: "ball_mastery" } }))).status).toBe(200);
    expect((await h(req("POST", { body: { drillIds: ["a"] } }))).status).toBe(200);
    expect(s.calls.map((c) => c.fn)).toEqual(["addExtraSession", "addPickedExtraSession"]);
  });

  it("extra: Wall Work is offered only to a player with a wall", async () => {
    const h = await handler("extra", "GET");
    s.player = player({ has_wall: false });
    const body = await (await h(req("GET"))).json();
    expect(body.shelves.map((x: { key: string }) => x.key)).toEqual(["ball_mastery", "one_v_one"]);
  });

  it("checkin: something about the week, ratings 1 to 5 only", async () => {
    const h = await handler("checkin", "POST");
    expect((await h(req("POST", { body: { rating: 9 } }))).status).toBe(400);
    expect((await h(req("POST", { body: { rating: 4, went_well: "x".repeat(5000) } }))).status).toBe(200);
    const input = s.calls[0].args[0] as { rating: number; went_well: string };
    expect(input.rating).toBe(4);
    expect(input.went_well.length).toBe(1000);
  });

  it("onboarding: only while the quiz is due, and every question answered", async () => {
    const h = await handler("onboarding", "POST");
    expect((await h(req("POST", { body: { answers: {} } }))).status).toBe(409); // already onboarded
    s.player = player({ tier: "elite", subscription_status: "none", onboarded_at: null });
    const res = await h(req("POST", { body: { answers: { gender: "boy" } } }));
    expect(res.status).toBe(400);
    expect((await res.json()).step).toBe(1);
    expect(s.calls).toEqual([]);
  });

  it("consent: both boxes and a name, recorded as in_app", async () => {
    const h = await handler("consent", "POST");
    s.consentDue = true;
    expect((await h(req("POST", { body: { guardian: true, terms: false, guardianName: "Tatsiana K" } }))).status).toBe(400);
    expect((await h(req("POST", { body: { guardian: true, terms: true, guardianName: "" } }))).status).toBe(400);
    const ok = await h(req("POST", { body: { guardian: true, terms: true, guardianName: "  Tatsiana   K " } }));
    expect(ok.status).toBe(200);
    expect(s.calls[0].args[0]).toMatchObject({ profileId: "u1", source: "in_app", guardianName: "Tatsiana K" });
  });

  it("username: a check or a save, through the website's own actions", async () => {
    const h = await handler("username", "POST");
    expect((await h(req("POST", { body: {} }))).status).toBe(400);
    await h(req("POST", { body: { username: "Marcus.B", check: true } }));
    await h(req("POST", { body: { username: "marcus.b" } }));
    expect(s.calls.map((c) => c.fn)).toEqual(["checkUsername", "saveUsername"]);
    const ideas = await (await (await handler("username", "GET"))(req("GET"))).json();
    expect(ideas).toEqual({ ideas: ["marcus.b"] });
  });

  it("photo: the website's own route serves and stores it", async () => {
    expect((await (await handler("photo", "GET"))(req("GET"))).status).toBe(200);
    expect((await (await handler("photo", "POST"))(req("POST", { body: {} }))).status).toBe(200);
    expect(s.calls.map((c) => c.fn)).toEqual(["readPhoto", "storePhoto"]);
  });

  it("password and delete pass the shared action's own answer through", async () => {
    const del = await handler("accountDelete", "POST");
    expect((await del(req("POST", { body: { password: "secret123" } }))).status).toBe(200);
    expect(s.calls[0]).toEqual({ fn: "deleteOwnAccount", args: ["secret123"] });
    const pw = await handler("accountPassword", "POST");
    await pw(req("POST", { body: { current: "a", next: "bbbbbbbb" } }));
    const form = s.calls[1].args[1] as FormData;
    expect(form.get("current")).toBe("a");
    expect(form.get("next")).toBe("bbbbbbbb");
  });
});

describe("the Inbox and the notification choices", () => {
  it("the Inbox is read for the member the token names, with the website's own bell rule", async () => {
    const res = await (await handler("notices", "GET"))(req("GET"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ notices: [] });
    expect(s.calls).toEqual([{ fn: "loadInbox", args: [s.player] }]);
  });

  it("opening the Inbox marks everything read through the website's own action, and takes nothing from the body", async () => {
    const res = await (await handler("notices", "POST"))(req("POST", { body: { player_id: "someone-else", ids: ["x"] } }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(s.calls).toEqual([{ fn: "markAllNotificationsRead", args: [] }]);
  });

  it("the choices are read for the caller, a member or a free account", async () => {
    const get = await handler("noticePrefs", "GET");
    expect(await (await get(req("GET"))).json()).toEqual({ prefs: { topics: [], reminder: null } });
    expect(s.calls[0]).toEqual({ fn: "loadNoticePrefs", args: [s.viewer] });
    freeAccount();
    s.calls = [];
    expect((await get(req("GET"))).status).toBe(200);
    expect(s.calls[0].fn).toBe("loadNoticePrefs");
  });

  it("one change a request: a switch, or the reminder time, never both and never neither", async () => {
    const post = await handler("noticePrefs", "POST");
    const send = async (body: unknown) => (await post(req("POST", { body }))).status;
    expect(await send({})).toBe(400);
    expect(await send({ topic: "week", on: false, reminder: "evening" })).toBe(400);
    expect(await send({ topic: 3, on: false })).toBe(400);
    expect(await send({ reminder: 16 })).toBe(400);
    expect(s.calls).toEqual([]);
    expect(await send({ topic: "week", on: false })).toBe(200);
    expect(s.calls[0]).toEqual({ fn: "saveNoticeTopic", args: [s.viewer, "week", false] });
    expect(await send({ reminder: "after_school" })).toBe(200);
    expect(s.calls[1]).toEqual({ fn: "saveReminderChoice", args: [s.viewer, "after_school"] });
  });

  it("a choice that cannot be stored says so, with a line the screen can show", async () => {
    s.prefsSave = false;
    const res = await (await handler("noticePrefs", "POST"))(req("POST", { body: { topic: "week", on: false } }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: "That could not be saved. Try again in a minute." });
  });
});

describe("the free app's bodies are checked first", () => {
  it("intake: the answers go to the one saver, which answers for itself", async () => {
    freeAccount({ quiz_done_at: null, plan_days: [] });
    const h = await handler("freeIntake", "POST");
    expect((await h(req("POST", { body: { answers: ANSWERS } }))).status).toBe(200);
    expect(s.calls[0].fn).toBe("saveFreeIntake");
    expect(s.calls[0].args.slice(0, 2)).toEqual(["u1", ANSWERS]); // the account comes from the token
  });

  // THE DOOR (Nov 26 2026): a new free account types a teammate's or a
  // club's code. The route hands over what was typed and who is asking
  // (from the token), and answers what the one server function answers.
  it("the door: the typed code and the account go to the one function, which answers for itself", async () => {
    freeAccount({ quiz_done_at: null, plan_days: [], target_minutes: null, season: null });
    s.intake = { available: true, answers: null, checkout: null, later: false };
    const h = await handler("freeCode", "POST");
    const res = await h(req("POST", { body: { code: "ABCD2345", profileId: "someone-else", skipped: true } }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, kind: "club", line: "Request sent. You are in Renegados FC once the captain lets you in.", skipped: true });
    const sent = s.calls[0].args[0] as { viewer: { profile: { id: string } }; tracker: { profile_id: string }; intake: unknown; raw: unknown };
    expect(s.calls[0].fn).toBe("enterDoorCode");
    expect(sent.raw).toBe("ABCD2345");
    expect(sent.viewer.profile.id).toBe("u1");
    expect(sent.tracker.profile_id).toBe("u1");
    expect(sent.intake).toEqual(s.intake);
    expect(Object.keys(sent).sort()).toEqual(["intake", "raw", "tracker", "viewer"]);
  });

  it("the door: a code that matched nobody is a 400 with a line the screen can show", async () => {
    freeAccount({ quiz_done_at: null, plan_days: [] });
    s.intake = { available: true, answers: null, checkout: null, later: false };
    const h = await handler("freeCode", "POST");
    for (const body of [{ code: "ZZZZ9999" }, { code: 12 }, {}, null]) {
      const res = await h(req("POST", { body }));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ ok: false, error: "That code did not match a teammate or a club. Check it and try again." });
    }
  });

  it("the door: the photo and the @username come first, so a request carries them", async () => {
    freeAccount({ quiz_done_at: null, plan_days: [] });
    s.viewer = { ...s.viewer!, setup: { available: true, username: null, hasPhoto: false, photoKey: null } };
    const res = await (await handler("freeCode", "POST"))(req("POST", { body: { code: "ABCD2345" } }));
    expect(res.status).toBe(409);
    expect(s.calls.filter((c) => c.fn === "enterDoorCode")).toEqual([]);
  });

  // ADD A FRIEND BY A TYPED @USERNAME is retired (Coach Yinka, Nov 30
  // 2026: "you can only find new people by link"). The old route answers
  // every call with one plain line and looks nobody up.
  it("the typed @username route refuses every call and looks nobody up", async () => {
    freeAccount();
    const h = await handler("freeFriendAsk", "POST");
    for (const body of [{ username: "kai.m" }, {}, { username: "" }, null]) {
      const res = await h(req("POST", { body }));
      expect(res.status).toBe(410);
      expect(await res.json()).toEqual({ ok: false, error: "Add a friend with your link. Send it, or show your QR code, from the Friends tab." });
    }
    expect(s.calls).toEqual([]);
  });

  // FIND ANYONE (Dec 7 2026): the search, the board, the switch, and Add
  it("search: the caller from the token, the text from ?q, nothing else", async () => {
    freeAccount();
    const h = await handler("freeSearch", "GET");
    const res = await h(new Request("https://thestriveapp.com/api/app/free/search?q=di&viewer=someone", { headers: { authorization: `Bearer ${TOKEN}`, "x-forwarded-for": "10.8.8.1" } }));
    expect(res.status).toBe(200);
    expect(s.calls[0].fn).toBe("searchPlayersFor");
    expect((s.calls[0].args[0] as { profile: { id: string } }).profile.id).toBe("u1");
    expect(s.calls[0].args[1]).toBe("di");
  });

  it("the public board and the switch are the caller's own; a switch that is not a yes or no is refused", async () => {
    freeAccount();
    expect((await (await handler("freeBoard", "GET"))(req("GET"))).status).toBe(200);
    expect(s.calls[0].fn).toBe("publicBoardFor");
    const post = await handler("freeDiscovery", "POST");
    for (const body of [{}, { on: "yes" }, null]) expect((await post(req("POST", { body }))).status).toBe(400);
    expect(s.calls.filter((c) => c.fn === "setDiscoveryFor")).toEqual([]);
    const ok = await post(req("POST", { body: { on: false } }));
    expect(ok.status).toBe(200);
    const set = s.calls.find((c) => c.fn === "setDiscoveryFor")!;
    expect((set.args[0] as { profile: { id: string } }).profile.id).toBe("u1");
    expect(set.args[1]).toEqual({ on: false, private: undefined });
    // the Private account switch (104, Dec 10 2026)
    s.calls.length = 0;
    expect((await post(req("POST", { body: { private: true } }))).status).toBe(200);
    expect(s.calls.find((c) => c.fn === "setDiscoveryFor")!.args[1]).toEqual({ on: undefined, private: true });
    expect((await post(req("POST", { body: { private: "yes" } }))).status).toBe(400);
  });

  it("Add from search or a profile: the request is the caller's, and a refusal is a 400 with its line", async () => {
    freeAccount();
    const h = await handler("freeFriendRequest", "POST");
    const res = await h(req("POST", { body: { id: "bad" } }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: "That player is not there any more." });
    const ok = await h(req("POST", { body: { id: "11111111-1111-1111-1111-111111111111" } }));
    expect(ok.status).toBe(200);
    const sent = s.calls.filter((c) => c.fn === "requestFriendFromApp");
    expect((sent[1].args[0] as { profile: { id: string } }).profile.id).toBe("u1");
  });

  // SEARCH YOUR FRIENDS (Nov 30 2026): the caller's accepted friends only
  it("search your friends: the caller's own friends, from the token", async () => {
    freeAccount();
    const h = await handler("freeFriends", "GET");
    const res = await h(req("GET"));
    expect(res.status).toBe(200);
    expect(s.calls[0].fn).toBe("appFriendsFor");
    expect((s.calls[0].args[0] as { profile: { id: string } }).profile.id).toBe("u1");
  });

  it("an invite link: who it is from is read for a well-formed code only, and sends nothing", async () => {
    freeAccount();
    const h = await handler("freeCode", "GET");
    const at = (query: string) =>
      h(new Request(`https://thestriveapp.com/api/app/free/code${query}`, { headers: { authorization: `Bearer ${TOKEN}`, "x-forwarded-for": "10.9.9.9" } }));
    const res = await at("?code=abcd2345&kind=friend");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, kind: "friend", code: "ABCD2345", first: "Kai", initials: "KM" });
    expect(s.calls[0].fn).toBe("inviteFor");
    expect((s.calls[0].args[0] as { profile_id: string }).profile_id).toBe("u1");
    expect(s.calls[0].args[1]).toEqual({ code: "ABCD2345", kind: "friend" });
    // a kind it does not know is no kind; a code that is not one is refused before any lookup
    await at("?code=ABCD2345&kind=admin");
    expect(s.calls[1].args[1]).toEqual({ code: "ABCD2345", kind: null });
    for (const bad of ["", "?code=", "?code=ABCD234", "?kind=friend", "?code=..%2F..%2Fx"]) {
      const no = await at(bad);
      expect(no.status, bad).toBe(400);
      expect(await no.json()).toEqual({ ok: false, error: "That link is not an invite. Ask your teammate to send the link again." });
    }
    expect(s.calls.map((c) => c.fn)).toEqual(["inviteFor", "inviteFor"]);
  });

  it("the offer needs the quiz", async () => {
    freeAccount();
    const h = await handler("freeOffer", "GET");
    expect((await h(req("GET"))).status).toBe(200);
    s.intake = { available: true, answers: null, checkout: null };
    expect((await h(req("GET"))).status).toBe(409);
  });

  it("starting a membership takes nothing from the request", async () => {
    freeAccount();
    const h = await handler("freeUpgrade", "POST");
    const res = await h(req("POST", { body: { profileId: "someone-else", price: 1 } }));
    expect(await res.json()).toEqual({ ok: true, url: "https://checkout.stripe.com/c/pay/cs_test_1" });
    expect((s.calls[0].args[0] as { profile: { id: string } }).profile.id).toBe("u1");
    // the viewer, the phone's user agent, whether this build opens the quiz
    // before the 3 free days (Dec 12 2026, builds 29 to 32), and what the
    // player picked to work on (build 33), only ever our own six; nothing else
    expect(s.calls[0].args).toHaveLength(3);
    expect(s.calls[0].args[2]).toEqual({ quizFirst: false, spots: [] });
    await h(req("POST", { body: { quizFirst: true } }));
    expect(s.calls[1].args[2]).toEqual({ quizFirst: true, spots: [] });
    await h(req("POST", { body: { spots: ["speed", "drop table", "speed", "weak_foot"] } }));
    expect((s.calls[2].args[2] as { spots: { weakness: string }[] }).spots.map((x) => x.weakness)).toEqual(["Speed", "Weak foot"]);
  });

  it("log, props, report, block and friend need well-formed ids and choices", async () => {
    freeAccount();
    const id = "11111111-1111-4111-8111-111111111111";
    const post = async (route: keyof typeof ROUTES, body: unknown, method = "POST") => (await (await handler(route, method))(req(method, { body }))).status;
    expect(await post("freeLog", { minutes: "30", kind: "training" })).toBe(400);
    expect(await post("freeLog", { minutes: 30, kind: "training" })).toBe(200);
    expect(await post("freeLog", { id: "x" }, "DELETE")).toBe(400);
    expect(await post("freeLog", { id }, "DELETE")).toBe(200);
    expect(await post("freeProps", { id: "nope" })).toBe(400);
    expect(await post("freeProps", { id })).toBe(200);
    expect(await post("freeReport", { id, reason: "because" })).toBe(400);
    expect(await post("freeReport", { id, reason: "bullying" })).toBe(200);
    expect(await post("freeBlock", { id: 7 })).toBe(400);
    expect(await post("freeBlock", { id })).toBe(200);
    expect(await post("freeFriend", { id, accept: "yes" })).toBe(400);
    expect(await post("freeFriend", { id, accept: true })).toBe(200);
    expect(s.calls.map((c) => c.fn)).toEqual(["logTraining", "deleteLog", "toggleProps", "reportPost", "blockPlayer", "answerFriendRequest"]);
  });

  it("Share my week: the player's own card comes back as a picture with its words, and takes nothing from the request", async () => {
    freeAccount();
    const h = await handler("freeWeekCard", "GET");
    const res = await h(req("GET"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const out = (await res.json()) as { image: string; text: string };
    // a 1080 x 1920 PNG, as a data URI the phone's image tool reads
    expect(out.image.startsWith("data:image/png;base64,")).toBe(true);
    const png = Buffer.from(out.image.slice("data:image/png;base64,".length), "base64");
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1920]);
    expect(out.text).toBe(WEEK_CARD.text);
    // whose card it is comes from the token: the viewer and their own free account
    expect(s.calls.map((c) => c.fn)).toEqual(["freeWeekCardFor"]);
    expect((s.calls[0].args[0] as { profile: { id: string } }).profile.id).toBe("u1");
    expect((s.calls[0].args[1] as { profile_id: string }).profile_id).toBe("u1");
    // before any training this week there is no card to make
    s.weekTrained = false;
    const none = await h(req("GET"));
    expect(none.status).toBe(409);
    expect(await none.json()).toEqual({ error: "nothing_yet" });
  });

  // THE TRAINING CLOCK (Nov 25 2026): the start is a few numbers and no
  // photo; the finish is both photos and the phone's own times. A length is
  // never sent, and whose clock it is always comes from the token.
  it("the clock's start takes two numbers and nothing else", async () => {
    freeAccount();
    const post = async (body: unknown, method = "POST") => (await (await handler("freeClock", method))(req(method, { body }))).status;
    expect(await post({ started: "1700000000000", ago: 0 })).toBe(400);
    expect(await post({ started: 1_700_000_000_000 })).toBe(400);
    expect(await post({ started: 1_700_000_000_000, ago: -1 })).toBe(400);
    expect(await post({ started: 1_700_000_000_000, ago: 4 * 3600 })).toBe(400); // longer ago than any clock runs
    expect(await post({ started: 1_700_000_000_000, ago: 3, profileId: "someone-else" })).toBe(200);
    expect(await post(undefined, "DELETE")).toBe(200);
    expect(s.calls).toEqual([
      { fn: "hearClockStart", args: ["u1", 1_700_000_000_000, 3] },
      { fn: "noticeTrainingNow", args: [{ starterId: "u1", today: expect.any(String) }] },
      { fn: "forgetClock", args: ["u1"] },
    ]);
  });

  it("the clock's finish is two real photos and the phone's times: never a length", async () => {
    freeAccount();
    const { filesForm } = await import("@/lib/elite/upload-body");
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const jpeg = new Uint8Array(readFileSync(join(__dirname, "fixtures", "photo-exif.jpg")));
    const h = await handler("freeClockFinish", "POST");
    const send = async (fields: Record<string, string>, files: { field: string; bytes: Uint8Array }[]) => {
      const form = filesForm(fields, files.map((f) => ({ ...f, fileName: `${f.field}.jpg`, type: "image/jpeg" })));
      const r = req("POST");
      return h(new Request(r.url, { method: "POST", headers: { ...Object.fromEntries(r.headers), "content-type": form.contentType }, body: form.body as unknown as BodyInit }));
    };
    const times = { started: "1700000000000", ended: "1700002700000", sent: "1700002705000" };
    const both = [{ field: "start", bytes: jpeg }, { field: "finish", bytes: jpeg }];

    // a time that is not a number, a missing photo, a file that is not a photo
    expect((await send({ ...times, started: "soon", kind: "training" }, both)).status).toBe(400);
    expect((await send({ ...times, kind: "training" }, [both[0]])).status).toBe(400);
    expect((await send({ ...times, kind: "training" }, [both[0], { field: "finish", bytes: new Uint8Array([1, 2, 3]) }])).status).toBe(400);
    expect(s.calls).toEqual([]);

    // stored: the account from the token, the times as sent, both photos
    // cleaned (where and when they were taken removed), and no length anywhere
    const ok = await send({ ...times, kind: "training", caption: "  Weak foot only.  ", minutes: "150", profileId: "someone-else" }, both);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true, id: "c1", minutes: 45 });
    const saved = s.calls[0].args[0] as Record<string, unknown>;
    expect(s.calls[0].fn).toBe("saveClockPost");
    expect(Object.keys(saved).sort()).toEqual(["audience", "caption", "corner", "finishPhoto", "kind", "lead", "less", "look", "profileId", "startPhoto", "times", "weekTarget"]);
    // who sees it (096): absent (an older build) is Friends and clubs
    expect(saved.audience).toBe("all");
    expect(saved.less).toBe(0);
    expect(saved).toMatchObject({ profileId: "u1", kind: "training", caption: "Weak foot only.", weekTarget: 240, times: { started: 1_700_000_000_000, ended: 1_700_002_700_000, sent: 1_700_002_705_000 } });
    expect(Buffer.from(saved.startPhoto as Uint8Array).includes(Buffer.from("Exif"))).toBe(false);
    // friends hear of it and a teammate counts: once, for the write that made the entry
    // a friend this training passed hears that, and is left out of "just posted"
    expect(s.calls.slice(1).map((c) => c.fn)).toEqual(["noticeFriendPassed", "noticeFriendPost", "countTeammate"]);
    expect(s.calls[1].args).toEqual([{ posterId: "u1", entryId: "c1", today: "2026-11-25" }]);
    expect(s.calls[2].args).toEqual(["u1", "2026-11-25", ["u7"], { kind: "training", minutes: 45, timed: true, audience: "all" }]);

    // "finished before I took this photo": time comes off in whole steps, or not at all
    s.calls.length = 0;
    expect((await send({ ...times, kind: "training", less: "15" }, both)).status).toBe(200);
    expect((s.calls[0].args[0] as { less: number }).less).toBe(15);
    for (const bad of ["7", "-5", "150", "lots"]) expect((await send({ ...times, kind: "training", less: bad }, both)).status, bad).toBe(400);
    // who sees it: one of the three, or refused
    s.calls.length = 0;
    expect((await send({ ...times, kind: "training", audience: "clubs" }, both)).status).toBe(200);
    expect((s.calls[0].args[0] as { audience: string }).audience).toBe("clubs");
    expect((await send({ ...times, kind: "training", audience: "everyone" }, both)).status).toBe(400);

    // the same finish sent again (a retry on weak signal) says nothing twice
    s.calls.length = 0;
    s.clockSaved = { ok: true, id: "c1", minutes: 45, fresh: false };
    expect((await send({ ...times, kind: "training" }, both)).status).toBe(200);
    expect(s.calls.map((c) => c.fn)).toEqual(["saveClockPost"]);

    // a refusal names its reason, so the phone knows whether sending again can help
    for (const [reason, status] of [["short", 400], ["expired", 400], ["overlap", 409], ["day_cap", 400], ["error", 502]] as const) {
      s.clockSaved = { ok: false, reason };
      const res = await send({ ...times, kind: "training" }, both);
      expect(res.status, reason).toBe(status);
      const body = (await res.json()) as { ok: boolean; error: string; reason?: string };
      expect(body.ok).toBe(false);
      expect(body.error).toMatch(/\s/); // a sentence for the player, never a code
      expect(body.reason).toBe(reason === "error" ? undefined : reason);
    }
    s.clockSaved = { ok: true, id: "c1", minutes: 45, fresh: true };

    // gym is for high school and older, here as everywhere
    freeAccount({ grade: "middle_school" });
    expect((await send({ ...times, kind: "gym" }, both)).status).toBe(403);
  });

  it("a post is stored by the website's own route", async () => {
    freeAccount();
    expect((await (await handler("freePost", "POST"))(req("POST", { body: {} }))).status).toBe(200);
    expect(s.calls.map((c) => c.fn)).toEqual(["storePost"]);
  });

  it("a coaching member who took the quiz as a free account is asked only what is still owed", async () => {
    const h = await handler("onboarding", "POST");
    s.player = player({ tier: "elite", subscription_status: "active", onboarded_at: null });
    const { cleanFreeAnswers, memberAnswersFrom } = await import("@/lib/elite/free-intake");
    s.carried = memberAnswersFrom(cleanFreeAnswers(ANSWERS), 15);
    // the parent screen is the one a free account was never shown
    const short = await h(req("POST", { body: { answers: {} } }));
    expect(short.status).toBe(400);
    const ok = await h(req("POST", { body: { answers: { parentName: "Dana Bryant", level: "Elite", attrs: { weak_foot: 5 } } } }));
    expect(ok.status).toBe(200);
    const input = s.calls[0].args[0] as { parent_name: string; level: string; age: number; weaknesses: string[]; goals: string[] };
    expect(input.parent_name).toBe("Dana Bryant");
    // nothing already answered can be rewritten from the phone
    expect(input.level).toBe("Competitive");
    expect(input.weaknesses[0]).toBe("Weak foot");
    expect(input.age).toBe(15);
    expect(input.goals).toEqual(["Make a higher team"]);
  });

  it("STRIVE ELITE keeps the quiz it answered before the 3 free days, and has no parent screen (Dec 12 2026)", async () => {
    const h = await handler("onboarding", "POST");
    s.player = player({ tier: "pro", subscription_status: "active", onboarded_at: null });
    // joined at the price with no answers: the whole quiz, from the first screen
    s.carried = null;
    const none = await h(req("POST", { body: { answers: {} } }));
    expect(none.status).toBe(400);
    expect((await none.json()).step).toBe(0);
    expect(s.calls).toEqual([]);
    // answered as a free account before the trial: nothing is owed, no parent
    const { cleanFreeAnswers, memberAnswersFrom } = await import("@/lib/elite/free-intake");
    s.carried = memberAnswersFrom(cleanFreeAnswers(ANSWERS), 15);
    const short = await h(req("POST", { body: { answers: {} } }));
    expect(short.status).toBe(200);
    expect(s.calls.map((c) => c.fn)).toEqual(["completeOnboarding"]);
  });
});

describe("clubs: bodies are checked first, and every write is the website's own action", () => {
  const CLUB = "22222222-2222-4222-8222-222222222222";
  const OTHER = "33333333-3333-4333-8333-333333333333";
  const PLAYER = "44444444-4444-4444-8444-444444444444";
  const PLAN = "55555555-5555-4555-8555-555555555555";
  const go = async (route: keyof typeof ROUTES, method: string, body: unknown, id?: string) =>
    (await handler(route, method))(req(method, { body }), id === undefined ? undefined : { params: { id } });
  const fns = () => s.calls.map((c) => c.fn);

  it("the tab: my clubs, read for the caller the token names", async () => {
    freeAccount();
    const res = await go("freeClubs", "GET", undefined);
    expect(await res.json()).toEqual({ clubs: [], canStart: true });
    expect((s.calls[0].args[0] as { profile: { id: string } }).profile.id).toBe("u1");
  });

  it("the top clubs: read for the caller the token names; nothing before 114", async () => {
    freeAccount();
    const res = await go("freeClubsTop", "GET", undefined);
    expect(await res.json()).toEqual({ available: false, state: null, worldwide: [], local: null });
    expect(s.calls.find((c) => c.fn === "topClubsFor")?.args[0]).toBe("u1");
  });

  it("starting a club: a real name, no county, the organizer sheet first", async () => {
    freeAccount();
    expect((await go("freeClubs", "POST", { name: "" })).status).toBe(400);
    expect((await go("freeClubs", "POST", { name: "www.join-us.com" })).status).toBe(400);
    expect(s.calls).toEqual([]);
    // the sheet has not been accepted: a step to take, not an error
    s.organizerOk = false;
    const needs = await go("freeClubs", "POST", { name: "Renegados FC" });
    expect(needs.status).toBe(200);
    expect(await needs.json()).toEqual({ ok: false, needs: "organizer" });
    s.organizerOk = true;
    const ok = await go("freeClubs", "POST", { name: "  Renegados   FC ", county: "va-prince-william", captain: "someone-else" });
    expect(await ok.json()).toEqual({ ok: true, id: "c1", code: "ABCD2345" });
    const last = s.calls[s.calls.length - 1];
    // a county an older build still sends is not stored (Dec 1 2026)
    expect(last.args.slice(1)).toEqual(["Renegados FC"]);
    expect((last.args[0] as { profile: { id: string } }).profile.id).toBe("u1");
  });

  it("joining by code: the code alone or a whole pasted link, nothing else", async () => {
    freeAccount();
    expect((await go("freeClubJoin", "POST", { code: "nope" })).status).toBe(400);
    expect((await go("freeClubJoin", "POST", {})).status).toBe(400);
    expect(s.calls).toEqual([]);
    const typed = await go("freeClubJoin", "POST", { code: "abcd2345" });
    expect((await typed.json()).line).toContain("once the captain lets you in");
    await go("freeClubJoin", "POST", { code: "https://thestriveapp.com/join?club=ABCD2345" });
    expect(s.calls.map((c) => c.args[1])).toEqual(["ABCD2345", "ABCD2345"]);
  });

  it("a club's page and its clubs near you: a well-formed id, and 404 for a club that is not the caller's", async () => {
    freeAccount();
    for (const route of ["freeClub", "freeClubNear"] as const) {
      expect((await go(route, "GET", undefined, "../week")).status).toBe(404);
      expect((await go(route, "GET", undefined)).status).toBe(404);
    }
    expect(s.calls).toEqual([]); // an id that is not one never reaches a read
    expect(await (await go("freeClub", "GET", undefined, CLUB)).json()).toEqual({ club: { id: CLUB } });
    // clubs near you exist to send a game: while games between clubs are out
    // of the app it is not found for anyone, and nothing is read
    s.calls.length = 0;
    const off = await go("freeClubNear", "GET", undefined, CLUB);
    expect(off.status).toBe(404);
    expect(s.calls).toEqual([]);
    s.games = true;
    expect(await (await go("freeClubNear", "GET", undefined, CLUB)).json()).toEqual({ near: { id: CLUB } });
    s.clubFound = false;
    for (const route of ["freeClub", "freeClubNear"] as const) {
      const res = await go(route, "GET", undefined, CLUB);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "not_found" });
    }
  });

  it("a player's profile: a well-formed id or me, a 404 for anyone the caller may not see, and each action is the website's own", async () => {
    freeAccount();
    expect((await go("freeProfile", "GET", undefined, "../week")).status).toBe(404);
    expect((await go("freeProfile", "GET", undefined)).status).toBe(404);
    expect(s.calls).toEqual([]); // an id that is not one never reaches a read
    expect(await (await go("freeProfile", "GET", undefined, CLUB)).json()).toEqual({ profile: { id: CLUB } });
    expect(await (await go("freeProfile", "GET", undefined, "me")).json()).toEqual({ profile: { id: "me" } });
    s.clubFound = false; // not a friend, or a block either way: the reader answers nothing
    const hidden = await go("freeProfile", "GET", undefined, CLUB);
    expect(hidden.status).toBe(404);
    expect(await hidden.json()).toEqual({ error: "not_found" });

    s.calls.length = 0;
    const post = async (body: unknown, id: string | undefined = CLUB) => (await go("freeProfile", "POST", body, id)).status;
    expect(await post({ do: "remove" }, "me")).toBe(400); // nobody acts on "me"
    expect(await post({ do: "remove" }, "nope")).toBe(400);
    expect(await post({ do: "delete-them" })).toBe(400);
    expect(s.calls).toEqual([]);
    expect(await post({ do: "remove" })).toBe(200);
    expect(await post({ do: "report_photo" })).toBe(200);
    expect(await post({ do: "report_line" })).toBe(200);
    expect(s.calls.map((c) => [c.fn, ...c.args])).toEqual([
      ["removeFriend", CLUB],
      ["reportLine", CLUB, "photo"],
      ["reportLine", CLUB, "line"],
    ]);
  });

  // THE CLUB PHOTO (094). The crew comes from the address, the caller from
  // the token, the file is a small whole JPEG, and whether the caller is
  // this club's captain is the server function's own check.
  it("the club photo: a well-formed club, a small whole JPEG, stored for the caller the token names", async () => {
    freeAccount();
    const jpeg = (width = 640, height = 480) =>
      Uint8Array.from([
        0xff, 0xd8,
        // Exif: where and when it was taken. It must not reach storage.
        0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
        0xff, 0xc0, 0x00, 0x0b, 0x08, height >> 8, height & 255, width >> 8, width & 255, 0x01, 0x01, 0x11, 0x00,
        0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x12, 0x34, 0x56,
        0xff, 0xd9,
      ]);
    const send = async (file: Uint8Array | null, id: string | null = CLUB) => {
      const form = new FormData();
      if (file) form.append("photo", new Blob([file as unknown as BlobPart], { type: "image/jpeg" }), "club.jpg");
      // a path in the form is never read
      form.append("path", "clubs/someone-else/photo.jpg");
      const r = new Request("https://thestriveapp.com/api/app/x", { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "x-forwarded-for": "10.9.9.9" }, body: form });
      return (await handler("freeClubPhoto", "POST"))(r, id === null ? undefined : { params: { id } });
    };
    expect((await send(jpeg(), "../week")).status).toBe(400);
    expect((await send(jpeg(), null)).status).toBe(400);
    expect((await send(null)).status).toBe(400); // no file
    expect((await send(Uint8Array.from([1, 2, 3, 4, 5, 6]))).status).toBe(400); // not a JPEG
    expect((await send(jpeg(20, 20))).status).toBe(400); // too small to be a photo
    expect((await send(new Uint8Array(700_000).fill(7))).status).toBe(413); // over the profile photo's limit
    expect(s.calls).toEqual([]);

    const ok = await send(jpeg());
    expect(await ok.json()).toEqual({ ok: true });
    expect(s.calls.map((c) => c.fn)).toEqual(["saveClubImageAs"]);
    const [who, club, stored, slot] = s.calls[0].args as [string, string, Uint8Array, string];
    expect([who, club, slot]).toEqual(["u1", CLUB, "logo"]);
    // where and when it was taken is gone before it is stored
    expect(Buffer.from(stored).includes(Buffer.from("Exif"))).toBe(false);
    expect(stored[0]).toBe(0xff);
    expect(stored[1]).toBe(0xd8);

    // what the server function answers is passed on in plain words
    resetRateLimits(); // each part of this case is its own few minutes
    const answers: [string, number][] = [["not_captain", 403], ["no_club", 404], ["unavailable", 409], ["bad", 400], ["error", 502]];
    for (const [answer, status] of answers) {
      s.photoSaved = answer;
      const res = await send(jpeg());
      expect(res.status, answer).toBe(status);
      const body = await res.json();
      expect(body.ok).toBe(false);
      expect(body.error).toMatch(/\s/); // a sentence for the player, never a code
    }
    resetRateLimits();
    expect((await (await send(jpeg())).json()).error).toBe("The crew logo wasn't saved. Check your connection and try again.");
    s.photoSaved = "not_captain";
    expect((await (await send(jpeg())).json()).error).toBe("Only the crew's captain can change the crew's logo and backdrop.");

    // taking it off: the website's own action, with the club from the address
    s.calls.length = 0;
    expect((await go("freeClubPhoto", "DELETE", { club: OTHER }, "nope")).status).toBe(400);
    expect(s.calls).toEqual([]);
    expect(await (await go("freeClubPhoto", "DELETE", { club: OTHER }, CLUB)).json()).toEqual({ ok: true });
    expect(s.calls.map((c) => [c.fn, ...c.args])).toEqual([["removeMyClubPhoto", CLUB, "logo"]]);
  });

  it("the blocked list, and taking a block back", async () => {
    freeAccount();
    expect(await (await go("freeBlocked", "GET", undefined)).json()).toEqual({ blocked: [] });
    s.calls.length = 0;
    expect((await go("freeBlocked", "POST", { id: "nope" })).status).toBe(400);
    expect((await go("freeBlocked", "POST", {})).status).toBe(400);
    expect(s.calls).toEqual([]);
    expect((await go("freeBlocked", "POST", { id: CLUB })).status).toBe(200);
    expect(s.calls.map((c) => [c.fn, ...c.args])).toEqual([["unblockPlayer", CLUB]]);
  });

  it("what a member or the captain does to a club goes through the website's action for it", async () => {
    freeAccount();
    const post = async (body: unknown, id: string | undefined = CLUB) => (await go("freeClub", "POST", body, id)).status;
    expect(await post({ do: "leave" }, "nope")).toBe(400);
    expect(await post({ do: "delete-everything" })).toBe(400);
    expect(await post({})).toBe(400);
    expect(await post({ do: "rename" })).toBe(400);
    expect(await post({ do: "remove", member: "the captain" })).toBe(400);
    expect(await post({ do: "county", county: 7, open: true })).toBe(400);
    expect(await post({ do: "county", county: "va-loudoun", open: "yes" })).toBe(400);
    expect(await post({ do: "request", player: PLAYER, accept: "yes" })).toBe(400);
    expect(await post({ do: "request", player: "x", accept: true })).toBe(400);
    expect(s.calls).toEqual([]);

    expect(await post({ do: "leave" })).toBe(200);
    expect(await post({ do: "report" })).toBe(200);
    expect(await post({ do: "rename", name: "Renegados" })).toBe(200);
    expect(await post({ do: "remove", member: PLAYER })).toBe(200);
    expect(await (await go("freeClub", "POST", { do: "link" }, CLUB)).json()).toEqual({ ok: true, code: "NEWC2345" });
    expect(await post({ do: "county", county: "va-loudoun", open: true })).toBe(200);
    expect(await post({ do: "county", county: null, open: false })).toBe(200);
    expect(await post({ do: "end" })).toBe(200);
    expect(await post({ do: "request", player: PLAYER, accept: true })).toBe(200);
    // the club photo is reported through its own action (club-photo-actions.ts)
    expect(await post({ do: "report_photo" })).toBe(200);
    // the county goes through the app's own saver, which leaves "Open to
    // games" as the website set it while games are out of the app
    expect(fns()).toEqual(["leaveClub", "reportClub", "renameMyClub", "removeClubMember", "newClubLink", "setClubCountyFromApp", "setClubCountyFromApp", "endMyClub", "answerClubRequest", "reportClubPhoto"]);
    // every action is handed the club from the address, never one from the body
    for (const c of s.calls) expect(c.args[0]).toBe(CLUB);
    expect(s.calls[3].args).toEqual([CLUB, PLAYER]);
    expect(s.calls[5].args).toEqual([CLUB, "va-loudoun", true]);
    expect(s.calls[8].args).toEqual([CLUB, PLAYER, true]);
  });

  it("planning: a club, a kind, an opponent for a game; the plan itself is checked by the website's action", async () => {
    freeAccount();
    const input = { day: "2026-12-05", time: "18:00", minutes: 60, place: "Braemar Park, Bristow", title: "Finishing night" };
    expect((await go("freeClubPlans", "POST", { ...input, kind: "training" })).status).toBe(400);
    expect((await go("freeClubPlans", "POST", { ...input, club: CLUB, kind: "party" })).status).toBe(400);
    expect((await go("freeClubPlans", "POST", { ...input, club: CLUB, kind: "game" })).status).toBe(400);
    expect((await go("freeClubPlans", "POST", { ...input, club: CLUB, kind: "game", opponent: "them" })).status).toBe(400);
    expect(s.calls).toEqual([]);
    expect(await (await go("freeClubPlans", "POST", { ...input, club: CLUB, kind: "training" })).json()).toEqual({ ok: true, id: "plan1" });
    // GAMES BETWEEN CLUBS ARE NOT IN THE APP: a game is refused in words
    // before the website's action is ever reached
    const noGame = await go("freeClubPlans", "POST", { ...input, club: CLUB, kind: "game", opponent: OTHER });
    expect(noGame.status).toBe(400);
    expect((await noGame.json()).error).toBe("Games between clubs are not in the app.");
    expect(fns()).toEqual(["planTraining"]);
    // the switch on: a game goes through exactly as it did
    s.games = true;
    expect(await (await go("freeClubPlans", "POST", { ...input, club: CLUB, kind: "game", opponent: OTHER })).json()).toEqual({ ok: true, id: "plan1" });
    expect(s.calls.map((c) => [c.fn, ...c.args.slice(0, -1)])).toEqual([
      ["planTraining", CLUB],
      ["planGame", CLUB, OTHER],
    ]);
    expect(s.calls[0].args[1]).toEqual(input);
    // a captain who has not accepted the organizer sheet is told so, as a step
    s.organizerOk = false;
    const needs = await go("freeClubPlans", "POST", { ...input, club: CLUB, kind: "training" });
    expect(needs.status).toBe(200);
    expect(await needs.json()).toEqual({ ok: false, needs: "organizer" });
  });

  it("a session or a game: I'm in, the captains' answers, the score, a report", async () => {
    freeAccount();
    const post = async (body: unknown, id: string | undefined = PLAN) => go("freeClubPlan", "POST", body, id);
    expect((await post({ do: "in" }, "nope")).status).toBe(400);
    expect((await post({ do: "win" })).status).toBe(400);
    expect((await post({ do: "score", club: "3", opponent: 1 })).status).toBe(400);
    expect((await post({ do: "report", reason: "because" })).status).toBe(400);
    expect(s.calls).toEqual([]);

    // GAMES BETWEEN CLUBS ARE NOT IN THE APP. A crew's own training session:
    // I'm in, out, calling it off and a report work; what only a game has is
    // refused. A game made on the website: nothing at all can be done to it.
    const tried = (list: string[]) => Promise.all(list.map(async (what) => [what, (await post(what === "score" ? { do: what, club: 3, opponent: 1 } : what === "report" ? { do: what, reason: "place" } : { do: what })).status] as const));
    expect(await tried(["accept", "pass", "score", "confirm", "dispute"])).toEqual([["accept", 400], ["pass", 400], ["score", 400], ["confirm", 400], ["dispute", 400]]);
    expect(fns().filter((f) => f !== "planKindFor")).toEqual([]);
    s.planKind = "game";
    expect((await tried(["in", "out", "cancel", "report", "accept", "score"])).map(([, status]) => status)).toEqual([400, 400, 400, 400, 400, 400]);
    expect(fns().filter((f) => f !== "planKindFor")).toEqual([]);
    expect((await (await post({ do: "in" })).json()).error).toBe("Games between clubs are not in the app.");
    s.planKind = null; // a plan that is not there
    expect((await post({ do: "in" })).status).toBe(400);
    s.planKind = "training";
    s.calls.length = 0;
    for (const what of ["in", "out", "cancel"]) expect((await post({ do: what })).status, what).toBe(200);
    expect(fns().filter((f) => f !== "planKindFor")).toEqual(["setImIn", "setImIn", "cancelPlan"]);

    // the switch on: every action reaches the website's own, as it did,
    // and the plan's kind is never asked for
    s.games = true;
    s.calls.length = 0;
    for (const what of ["in", "out", "accept", "pass", "cancel", "confirm", "dispute"]) expect((await post({ do: what })).status, what).toBe(200);
    expect((await post({ do: "report", reason: "place" })).status).toBe(200);
    expect(s.calls.map((c) => [c.fn, ...c.args])).toEqual([
      ["setImIn", PLAN, true],
      ["setImIn", PLAN, false],
      ["answerGame", PLAN, true],
      ["answerGame", PLAN, false],
      ["cancelPlan", PLAN],
      ["answerScore", PLAN, true],
      ["answerScore", PLAN, false],
      ["reportPlan", PLAN, "place"],
    ]);
    // the action's own refusal is passed on as it words it
    const refused = await post({ do: "score", club: 3, opponent: 1 });
    expect(refused.status).toBe(400);
    expect((await refused.json()).error).toContain("once the game has started");
    // a first "I'm in" before the player sheet: a step, not an error
    s.playerOk = false;
    const needs = await post({ do: "in" });
    expect(needs.status).toBe(200);
    expect(await needs.json()).toEqual({ ok: false, needs: "player" });
  });

  it("the two one-time sheets are recorded by the website's own action", async () => {
    freeAccount();
    expect((await go("freePlayTerms", "POST", { kind: "coach" })).status).toBe(400);
    expect((await go("freePlayTerms", "POST", {})).status).toBe(400);
    expect((await go("freePlayTerms", "POST", { kind: "organizer" })).status).toBe(200);
    expect((await go("freePlayTerms", "POST", { kind: "player" })).status).toBe(200);
    expect(s.calls.map((c) => [c.fn, ...c.args])).toEqual([
      ["acceptPlayTerms", "organizer"],
      ["acceptPlayTerms", "player"],
    ]);
  });

  it("starting a club is rate limited hard", async () => {
    freeAccount();
    const h = await handler("freeClubs", "POST");
    const start = () =>
      h(new Request("https://x/api", { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "x-forwarded-for": "13.13.13.13" }, body: JSON.stringify({ name: "Renegados FC" }) }));
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) codes.push((await start()).status);
    expect(codes.slice(10)).toEqual([429, 429]);
  });
});

describe("the Courses library", () => {
  const course = async (slug: string) => (await handler("course", "GET"))(req("GET"), { params: { slug } });

  it("a member gets the shelf the website shows, open, in its order", async () => {
    const body = await (await (await handler("courses", "GET"))(req("GET"))).json();
    expect(body.locked).toBe(false);
    // a link course is its own pages inside the app; one with none is left out; an off course is not there
    expect(body.courses.map((c: { slug: string }) => c.slug)).toEqual(["keep-it-up", "dribbling-transformation", "college-recruiting"]);
    expect(body.courses.every((c: { locked: boolean }) => c.locked === false)).toBe(true);
    // the cover: the coach's picture, else the still of the first filmed drill, as a whole address
    expect(body.courses[0].cover).toBe("https://thestriveapp.com/drills/posters/juggling-one-touch-catch.jpg");
    expect(body.courses[2].cover).toBe("https://thestriveapp.com/courses/college-recruiting.jpg");
    expect(body.courses[1].cover).toBeNull();
  });

  it("an account that is not a member gets the shelf locked: name, line and picture, never a step", async () => {
    const locked = async () => {
      const res = await (await handler("courses", "GET"))(req("GET"));
      expect(res.status).toBe(200);
      return res.json();
    };
    const check = (body: { locked: boolean; courses: Record<string, unknown>[] }) => {
      expect(body.locked).toBe(true);
      expect(body.courses.length).toBe(3);
      for (const c of body.courses) {
        expect(Object.keys(c).sort()).toEqual(["cover", "locked", "name", "slug", "subtitle"]);
        expect(c.locked).toBe(true);
      }
      expect(JSON.stringify(body)).not.toMatch(/Lock the ankle|Facts only|password|Train five days|video|steps|levels/);
    };
    // a free account: no player record, a free training log
    s.viewer = viewer({ playerId: null });
    s.tracker = { id: "t1" };
    check(await locked());
    // and anyone else the gate keeps out of the member app
    s.viewer = viewer();
    s.player = player({ tier: "elite", subscription_status: "paused" });
    check(await locked());
    s.viewer = viewer({ role: "coach", playerId: null });
    check(await locked());
  });

  it("a single course is refused to an account that is not a member, before it is read", async () => {
    s.viewer = viewer({ playerId: null });
    s.tracker = { id: "t1" };
    const res = await course("keep-it-up");
    expect(res.status).toBe(403);
    expect((await res.json()).state.kind).toBe("free");
    expect(s.calls).toEqual([]);
  });

  it("a member gets a course as the website shows it", async () => {
    const res = await course("keep-it-up");
    expect(res.status).toBe(200);
    const { course: c } = await res.json();
    expect(c).toMatchObject({ slug: "keep-it-up", name: "Keep It Up", kind: "drill", intro: ["Pass the catch version first.", "Then move up."] });
    expect(c.levels.map((l: { label: string; name: string }) => [l.label, l.name])).toEqual([
      ["Level 1", "One touch"],
      ["Level 2", "Two touches each foot"],
    ]);
    // the drill's own name, its clip and still as whole addresses, the cue, the pass mark
    expect(c.levels[0].steps).toEqual([
      {
        id: "k1",
        kind: "drill",
        title: "One touch, catch",
        tag: "beginner",
        cue: "Lock the ankle.",
        passMark: "10 in a row",
        blocks: [],
        video: "https://thestriveapp.com/drills/juggling-one-touch-catch.mp4",
        poster: "https://thestriveapp.com/drills/posters/juggling-one-touch-catch.jpg",
        download: null,
      },
    ]);
    // an unfilmed drill and one switched off in the bank are never sent; a clip hosted elsewhere has no still
    expect(c.levels[1].steps.map((x: { id: string }) => x.id)).toEqual(["k2"]);
    expect(c.levels[1].steps[0]).toMatchObject({ video: "https://files.example.com/clip.mp4", poster: null, tag: "advanced" });
  });

  it("a lesson course comes as pages, its words unchanged", async () => {
    const { course: c } = await (await course("college-recruiting")).json();
    expect(c.kind).toBe("lesson");
    expect(c.levels[0]).toMatchObject({ label: "Part 1", name: "The CV" });
    const page = c.levels[0].steps[0];
    expect(page).toMatchObject({ kind: "lesson", title: "The one-page CV", video: null, download: "https://thestriveapp.com/downloads/cv.pdf" });
    expect(page.blocks).toEqual([
      { heading: null, text: "One page." },
      { heading: "TEMPLATE", text: "[Full name]\n[Graduation year]" },
      { heading: "RULES OF THUMB", text: "" },
      { heading: null, text: "Facts only." },
    ]);
  });

  it("a link course is its own pages, without its address or its password", async () => {
    const res = await course("dribbling-transformation");
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).not.toMatch(/example\.com|password/);
    const c = JSON.parse(text).course;
    expect(c).toMatchObject({ kind: "lesson", intro: [] });
    expect(c.levels[0].steps[0].title).toBe("Welcome");
  });

  it("answers 404 for a course that is not on the shelf", async () => {
    for (const slug of ["nope", "not-yet", "outside-only", "../week", "Keep-It-Up", ""]) {
      const res = await course(slug);
      expect(res.status, slug).toBe(404);
      expect(await res.json()).toEqual({ error: "not_found" });
    }
    // a slug that is not one never reaches the database
    expect(s.calls.map((c) => c.args[0])).toEqual(["nope", "not-yet", "outside-only"]);
  });
});

describe("throttling and failures", () => {
  it("rate limits a caller", async () => {
    const h = await handler("accountDelete", "POST");
    const r = () =>
      h(new Request("https://x/api", { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "x-forwarded-for": "9.9.9.9" }, body: "{}" }));
    const codes: number[] = [];
    for (let i = 0; i < 7; i++) codes.push((await r()).status);
    expect(codes.slice(0, 5).every((c) => c !== 429)).toBe(true);
    expect(codes.slice(5)).toEqual([429, 429]);
  });

  it("never hands the phone a web redirect", async () => {
    const { appRoute } = await import("@/lib/elite/app-api");
    const h = appRoute({ name: "t-redirect", access: "account" }, async () => {
      throw Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/login;307;" });
    });
    expect((await h(req("POST"))).status).toBe(409);
    const boom = appRoute({ name: "t-boom", access: "account" }, async () => {
      throw new Error("db down");
    });
    const res = await boom(req("POST"));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "server" });
  });

  it("answers are never cached", async () => {
    const h = await handler("me", "GET");
    const res = await h(req("GET"));
    expect(res.headers.get("cache-control")).toContain("no-store");
  });
});
