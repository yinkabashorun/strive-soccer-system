// The shapes the native iPhone app (mobile/) and the site's app API
// (app/api/app/*) agree on. Types only, and only from pure modules, so the
// phone can import this file without pulling in anything that runs on the
// server (tests/app-shared.test.ts walks every import to hold that).
import type { AppDrill, AppSession, AppWeek, AppYou } from "./app-payload";
import type { AppCourse, AppCourseCard, AppCourseLevel, AppCourseList, AppCourseStep, AppLessonBlock } from "./app-courses";
import type { LadderRung } from "./home";
import type { AreaMinutes } from "./time-trained";
import type { WeekCard, WeekRecap } from "./week-recap";
import type { FreeStage } from "./free-intake";
import type { QuizStepId } from "./quiz";
import type { BoardRow, Face, Kind, LockedCard, OpenCard, PropsGiver, StripDay, TodayLine } from "./tracker";
import type { ClubFace, ClubMemberRow, ClubWeek } from "./club-app";
import type { PlanCard } from "./club-teams";
import type { SuggestionReason } from "./suggestions";
import type { AppTeamBits } from "./official-teams";
import type { AppTeamDrillsCoach } from "./team-drills";
import type { MatchupView } from "./club-matchups";
import type { RaceView } from "./club-race";
import type { Squad } from "./squad-pass";
import type { InboxRow } from "./bell";
import type { NoticePrefs } from "./notice-prefs";
import type { FirstDays } from "./first-days";
import type { DoorAnswer } from "./free-door";
import type { Person } from "./people-search";
import type { Relation } from "./discovery";
import type { CoachPeriod, CoachRow, CoachTotals } from "./club-coaches";
import type { LiveCallCard, LiveCallTease, PastShow } from "./live-call";
import type { LiveQuestionsRow, LiveQuestionsView } from "./live-questions";
import type { LiveCardExtra, LiveNowTease, SundayLiveView } from "./sunday-live";
import type { ProfileView } from "./tracker";
import type { MonthRecap } from "./social-batch";

export type { AppDrill, AppSession, AppWeek, AppYou, LadderRung, AreaMinutes };
// The Courses library (lib/elite/app-courses.ts): the shelf, and one course.
export type { AppCourse, AppCourseCard, AppCourseLevel, AppCourseList, AppCourseStep, AppLessonBlock };

// lib/elite/gates.ts GateCopy, as the phone receives it.
export type AppGate = { title: string; body: string; emailCoach: boolean; startPro?: boolean };

// lib/elite/member-gate.ts MemberState, as the phone receives it.
// tests/app-shared.test.ts fails to compile if the two drift.
export type AppMemberState =
  | { kind: "coach" }
  | { kind: "free"; stage: FreeStage }
  | { kind: "no_profile"; gate: AppGate }
  | { kind: "consent" }
  | { kind: "pro_checkout"; gate: AppGate }
  | { kind: "onboarding" }
  | { kind: "membership"; gate: AppGate }
  // social: a member who also has the free app; Strive Elite adds the Train
  // tab to the free tabs (lib/elite/one-app.ts)
  | { kind: "ok"; social?: boolean };

export type AppBootstrap = {
  viewer: { name: string; firstName: string; email: string };
  state: AppMemberState;
  consent: { version: string; points: string[]; guardian: string; terms: string } | null;
  player: {
    id: string;
    tier: string;
    card: { name: string; since: string | null; tier: string };
    position: string | null;
    knownParentPhone: string;
  } | null;
  // From memberTabs (lib/elite/experience.ts): home, week, courses, coach, you.
  tabs: { key: string; label: string }[];
  unread: number;
  // The free app (069), as its tabs need it: a free account, and a Strive
  // Pro member who has one behind them (state ok + social). Null for
  // everyone else.
  free: null | {
    // "Marcus B.", the name friends see
    name: string;
    // logs gym work apart from training (high school and older)
    gym: boolean;
    // Strive Elite was on for this player and has ended: said once, calmly,
    // at the top of Week (lib/elite/one-app.ts)
    proEnded?: boolean;
    // the month that ended was an earned one: Week asks once, "Keep Strive
    // Pro?" at this price (Dec 1 2026). Absent for a cancelled card.
    keepPro?: { price: string };
    // an earned month of Strive Elite is running: "Free month of Strive Elite ·
    // 12 days left", the top line of Train (squad-pass.ts countdownLine)
    countdown?: string;
  };
  // A member whose quiz was answered while the account was free
  // (lib/elite/free-intake.ts): only the screens still owed are shown, in
  // order. Null for a member who takes the whole quiz.
  quizOwed: QuizStepId[] | null;
  // The required profile photo and @username (migration 081,
  // lib/elite/account-profile.ts). Null while 081 is not applied (or the
  // profile row could not be read): then nothing is asked and nothing is
  // refused, exactly as on the website.
  profileSetup: null | {
    username: string | null;
    hasPhoto: boolean;
    // our own address for the photo, fetched with the bearer token; the
    // same for as long as the photo is the same
    photoUrl: string | null;
    // the screens still owed, in order (username first, then the photo)
    steps: ("username" | "photo")[];
    // a few usernames to offer, when the username is still owed
    ideas: string[];
  };
  // A new account that has not typed the code from its email yet (093,
  // lib/elite/email-confirm.ts): the phone shows the confirm-email screen
  // before anything else. Null when nothing is owed, and always null while
  // no email sender is set up or 093 is not applied. Optional so an older
  // server's answer still reads as "nothing owed".
  emailConfirm?: null | { email: string };
  // KID MODE (116, lib/elite/kid-mode.ts): a player under 13 whose parent
  // made the account. Three tabs, Train, Week and You, and nothing social.
  // Optional so an older server's answer reads as "not a kid".
  kid?: boolean;
  // IN AN ORGANIZATION (club-offer.ts orgRoleOf, Dec 27 2026): "staff"
  // directs a club or coaches one of its teams (the fourth tab is
  // Organization), "player" is on a team (Team). Absent or null: the
  // organization side is hidden and the tab is Crews.
  org?: "staff" | "player" | null;
};

// What sending, checking and changing the code answer (email-confirm.ts).
export type { ConfirmAnswer as AppEmailAnswer } from "./email-confirm";

// The Inbox (lib/elite/bell.ts inboxRows): the member's notes, each once,
// newest first, with where each opens.
export type AppNotice = InboxRow;
export type AppInbox = { notices: AppNotice[] };
// The notification choices (lib/elite/notice-prefs.ts).
export type AppNoticePrefs = { prefs: NoticePrefs };
export type AppNoticePrefsSaved = { ok: true; prefs: NoticePrefs } | { ok: false; error: string };

export type AppPickRow = { id: string; title: string; minutes: number; poster: string | null; doneBefore: boolean };

// The drill bank (lib/elite/drill-bank.ts): every filmed drill, grouped by
// area in the players' own words, warm-ups last. `fits`: the player's setup
// allows it (a wall, a goal, the room). `trainable`: "Train this drill"
// builds a session of it (the same rule as picking extra work); when not,
// `why` says so in one line.
export type AppBankDrill = {
  id: string;
  title: string;
  area: string;
  minutes: number;
  reps: string;
  how: string;
  cues: string;
  harder: string | null;
  level: 1 | 2 | 3 | null;
  tags: string[];
  poster: string | null;
  video: string | null;
  fits: boolean;
  trainable: boolean;
  why: string | null;
  doneBefore: boolean;
};
export type AppBankGroup = { key: string; label: string; drills: AppBankDrill[] };
export type AppDrillBank = {
  groups: AppBankGroup[];
  // what we add around a drill trained on its own, said under the button
  bookends: { skill: string; strength: string };
};
export type AppExtra = {
  shelves: { key: string; label: string; blurb: string }[];
  groups: { key: string; label: string; drills: AppPickRow[] }[];
  warmUpMinutes: number;
  finisherMinutes: number;
  error: string | null;
};

export type AppFirstWeek = {
  status: "live" | "monday" | "waiting" | "off";
  line: { title: string; body: string } | null;
};

// Every path the phone calls, in one place.
export const APP_API = {
  me: "/api/app/me",
  week: "/api/app/week",
  you: "/api/app/you",
  drill: "/api/app/drill",
  extra: "/api/app/extra",
  // the drill bank (named apart from `drill`, the one route a tick goes to)
  bank: "/api/app/drills",
  // your goals and every quiz answer, one changed at a time (lib/elite/my-answers.ts)
  answers: "/api/app/answers",
  checkin: "/api/app/checkin",
  onboarding: "/api/app/onboarding",
  firstWeek: "/api/app/first-week",
  consent: "/api/app/consent",
  pushToken: "/api/app/push-token",
  accountDelete: "/api/app/account/delete",
  accountPassword: "/api/app/account/password",
  // Manage Strive Elite: where the card payment stands, cancel it, or take the cancel back (pro-manage.ts)
  proManage: "/api/app/pro",
  username: "/api/app/profile/username",
  photo: "/api/app/profile/photo",
  courses: "/api/app/courses",
  // the Sunday live call (107, lib/elite/live-call.ts): members only
  live: "/api/app/live",
  // questions for the live call (108, lib/elite/live-questions.ts): GET the
  // list, POST { body } to ask; /vote, /report, and /<id> to delete your own
  liveQuestions: "/api/app/live/questions",
  liveQuestionVote: "/api/app/live/questions/vote",
  liveQuestionReport: "/api/app/live/questions/report",
  // Sunday Live in the app (109, lib/elite/sunday-live.ts): GET the screen,
  // POST "still watching"; POST { n } the fire taps
  liveWatch: "/api/app/live/watch",
  liveReact: "/api/app/live/react",
  // past shows (110, lib/elite/live-call.ts): published replays, newest first
  liveReplays: "/api/app/live/replays",
  notices: "/api/app/notices",
  noticePrefs: "/api/app/notices/prefs",
  // email confirmation (093)
  emailSend: "/api/app/email/send",
  emailConfirm: "/api/app/email/confirm",
  emailChange: "/api/app/email/change",
  // the free app
  freeOpen: "/api/app/free/open",
  freeJoin: "/api/app/free/join",
  // kid mode (116): a kid account's own Train, Week and You in one read
  freeKid: "/api/app/free/kid",
  freeIntake: "/api/app/free/intake",
  // the door (free-door.ts): a teammate's or a club's code, typed once
  freeCode: "/api/app/free/code",
  freeOffer: "/api/app/free/offer",
  freePlan: "/api/app/free/plan",
  freeUpgrade: "/api/app/free/upgrade",
  freePass: "/api/app/free/pass",
  freeUpgradeConfirm: "/api/app/free/upgrade/confirm",
  // the box beside Join: an affiliate's code onto this account (099)
  affiliateCode: "/api/app/affiliate",
  freeFeed: "/api/app/free/feed",
  freePost: "/api/app/free/post",
  freeLog: "/api/app/free/log",
  // the training clock (training-clock.ts): the start, heard by the server, and the finish with both photos
  freeClock: "/api/app/free/clock",
  freeClockFinish: "/api/app/free/clock/finish",
  freeProps: "/api/app/free/props",
  freeReport: "/api/app/free/report",
  freeComments: "/api/app/free/comments",
  freeCommentReport: "/api/app/free/comments/report",
  freeBlock: "/api/app/free/block",
  freeFriend: "/api/app/free/friend",
  // retired Nov 30 2026: new friends come in by link only (friend-add.ts)
  freeFriendAsk: "/api/app/free/friend/ask",
  freeWeek: "/api/app/free/week",
  freeWeekCard: "/api/app/free/week/card",
  freeYou: "/api/app/free/you",
  freeProfile: "/api/app/free/profile",
  freeBlocked: "/api/app/free/blocked",
  // the caller's accepted friends (people-search.ts): the search before two
  // letters are typed, and an older build's whole search
  freeFriends: "/api/app/free/friends",
  // FIND ANYONE (Dec 7 2026, discovery.ts): every findable player by name
  // or @username, ?q=
  freeSearch: "/api/app/free/search",
  // a friend request to one player found in search or on a profile
  freeFriendRequest: "/api/app/free/friend/request",
  freeInvited: "/api/app/free/invited",
  // PASS THE BALL (Dec 27 2026, ball.ts): GET today's ball, POST { to } a pass
  freeBall: "/api/app/free/ball",
  // the public board: "Top players this week"
  freeBoard: "/api/app/free/board",
  // the switch: Show me in search and on the leaderboard (101)
  freeDiscovery: "/api/app/free/discovery",
  // SUGGESTED FOR YOU (111, suggestions.ts): GET ?offset=, a page of the
  // ranked list; POST { hide } the x
  freeSuggestions: "/api/app/free/suggestions",
  // contacts already on the app: POST { hashes } (scrambled on the phone,
  // nothing kept)
  freeSuggestionContacts: "/api/app/free/suggestions/contacts",
  // the zip code (111): GET where it stands, POST { zip } | { later } | { never } | { clear }
  freeZip: "/api/app/free/zip",
  zipLookup: "/api/app/zip",
  // clubs, in the free app
  freeClubs: "/api/app/free/clubs",
  // the Top 10 clubs this week, worldwide and in the viewer's state (114)
  freeClubsTop: "/api/app/free/clubs/top",
  freeClubJoin: "/api/app/free/clubs/join",
  freePlans: "/api/app/free/plans",
  freePlayTerms: "/api/app/free/play-terms",
  // clubs and teams (103): GET the Official side, POST what was tapped
  freeOfficial: "/api/app/free/official",
  // the club's crest, set by its director (?org=ID)
  freeOfficialCrest: "/api/app/free/official/crest",
  freeTeamDrills: "/api/app/free/team-drills",
  // THE SOCIAL BATCH (122, social-batch.ts): pin a post, take yourself off
  // a tagged post, share a post to a crew, and the address a video goes to
  freePins: "/api/app/free/pins",
  freeTags: "/api/app/free/tags",
  freeCrewShare: "/api/app/free/crew-share",
  freeVideo: "/api/app/free/video",
} as const;

// The coach's own screen for one team.
// Team drills (117): the coach's week of one team, and the bank to pick from.
export function appTeamDrillsCoachPath(id: string, bank = false): string {
  return `${APP_API.freeTeamDrills}?team=${encodeURIComponent(id)}${bank ? "&bank=1" : ""}`;
}
export function appTeamManagePath(id: string): string {
  return `${APP_API.freeOfficial}?team=${encodeURIComponent(id)}`;
}
export function appOrgCrestPath(id: string): string {
  return `${APP_API.freeOfficialCrest}?org=${encodeURIComponent(id)}`;
}

// One player's profile: GET it ("me" is the caller's own), POST something
// the caller does about that player (take them off, report their photo or
// their Playing for line).
export function appProfilePath(id: string): string {
  return `${APP_API.freeProfile}/${encodeURIComponent(id)}`;
}

// QUESTIONS FOR THE LIVE CALL (108): one of your own to delete.
export function appLiveQuestionPath(id: string): string {
  return `${APP_API.liveQuestions}/${encodeURIComponent(id)}`;
}

// PAST SHOWS (110): the screen for one past show.
export function appLiveWatchPath(callId?: string | null): string {
  return callId ? `${APP_API.liveWatch}?call=${encodeURIComponent(callId)}` : APP_API.liveWatch;
}

// COMMENTS (105): a post's comments, and one comment to delete.
export function appCommentsPath(postId: string): string {
  return `${APP_API.freeComments}?post=${encodeURIComponent(postId)}`;
}
export function appCommentPath(commentId: string): string {
  return `${APP_API.freeComments}/${encodeURIComponent(commentId)}`;
}

// One club: GET its page, POST something a member or its captain does.
export function appClubPath(id: string): string {
  return `${APP_API.freeClubs}/${encodeURIComponent(id)}`;
}
// The club's own images: POST the file (the captain sets or changes it),
// DELETE takes it off. The logo (094) by default, the backdrop (100) with
// slot "backdrop".
export function appClubPhotoPath(id: string, slot: "logo" | "backdrop" = "logo"): string {
  return `${appClubPath(id)}/photo${slot === "backdrop" ? "?slot=backdrop" : ""}`;
}
// Clubs near you, for the club's captain.
// A club's coach view (102), for its coaches and Strive staff.
export function appClubCoachPath(id: string, period: "week" | "four" = "week"): string {
  return `${appClubPath(id)}/coach${period === "four" ? "?period=four" : ""}`;
}

// CREW INVITES (120): the inviter's list and send; the invited friend's view and answer.
export function appCrewInvitePath(id: string): string {
  return `${appClubPath(id)}/invite`;
}
export function appCrewInvitedPath(id: string): string {
  return `${appClubPath(id)}/invited`;
}

// THE CREW HOME AND THE CREW CHAT (121): GET the home (all=1: the whole
// chat), POST what a member does in it.
export function appCrewHomePath(id: string, all = false): string {
  return `${appClubPath(id)}/home${all ? "?all=1" : ""}`;
}

export function appClubNearPath(id: string): string {
  return `${appClubPath(id)}/near`;
}
// One session or game: POST what a player or a captain does with it.
export function appPlanPath(id: string): string {
  return `${APP_API.freePlans}/${encodeURIComponent(id)}`;
}

// One course, by its slug: GET /api/app/courses/<slug>.
export function appCoursePath(slug: string): string {
  return `${APP_API.courses}/${encodeURIComponent(slug)}`;
}


// ---- The free app (lib/elite/free-app-server.ts) -------------------------

// What the door answers (lib/elite/free-door.ts).
export type AppDoorAnswer = DoorAnswer;

// Is free sign-up open right now (the coaches' switch at /coach/free)?
// zip: the sign-up asks the zip code (111 applied)
// kids: a player under 13 is sent to a parent to finish (116). Absent or
// false: anyone under 13 is refused, as before.
export type AppJoinOpen = { open: boolean; zip?: boolean; kids?: boolean };

// A kid account's own screens (lib/elite/kid-server.ts): this week, the
// days, all time and the training photos, seen by this account alone.
export type AppKidHome = {
  name: string;
  label: string;
  minutes: number;
  target: number;
  percent: number;
  strip: { day: string; letter: string; trained: boolean; planned: boolean; today: boolean; minutes: number }[];
  entries: { id: string; day: string; label: string; minutes: number; photo: boolean }[];
  allMinutes: number;
  posts: { id: string; day: string; at: string; minutes: number; photoUrl: string }[];
  // the one quiet card on Week: Strive Elite, which a parent adds
  pro: { title: string; body: string; button: string; price: string } | null;
};

// The offer after the quiz. Every word and the price come from the server
// (lib/elite/offer.ts), so the phone never writes either by hand.
export type AppOffer = {
  // the card they would carry: their name and the membership's name
  card: { name: string; tier: string };
  headline: string;
  drillsLabel: string;
  // Stills only: the drills' names are never sent with the offer.
  drills: { poster: string }[];
  drillLocked: string;
  gets: string[];
  price: string;
  start: string;
  later: string;
  terms: string;
  // Send to a parent (parent-link.ts): the button's words and the text it
  // shares, with the player's own link to the page their parent pays from
  parent?: { label: string; text: string };
  // the account's affiliate code (lib/elite/affiliate.ts), when it has one:
  // `price` above is already the price with it; this names the code and
  // carries the full price to strike through. Older builds ignore it.
  affiliate?: AppAffiliate;
  // no code yet and never paid: the box beside Start ("Have a code?")
  codeBox?: boolean;
};

// An affiliate's code on the account, as the screens show it.
export type AppAffiliate = { code: string; name: string; regular: string; price: string; on: string; join: string };
// The box beside Join: POST { code } -> the code on the account, or why not.
export type AppAffiliateAttach = { ok: true; affiliate: AppAffiliate } | { ok: false; error: string };

// needsQuiz: the 3 free days come after the quiz (Dec 12 2026), and this
// account has not answered it; the app opens it. trial: the checkout gives
// the 3 free days.
export type AppUpgradeStart = { ok: true; url: string; trial?: boolean } | { ok: false; error: string; needsQuiz?: boolean };

// The week's set-up: the recommended target and the days.
export type AppFreePlan = {
  recommended: number;
  line: string;
  target: number | null;
  days: number[];
};

export type AppOpenCard = Omit<OpenCard, "photoPath" | "createdAt" | "startPhotoPath"> & {
  photoUrl: string;
  startPhotoUrl?: string | null; // the photo that started the clock (training-clock.ts)
  ago: string;
  props: number;
  propped: boolean;
  // the viewer's own friends who gave props, newest first, two at most
  propsBy?: PropsGiver[];
  together?: string | null;
  // how many comments this viewer sees on it (105); absent from a server
  // before it
  comments?: number;
  // the player's own post, when its time counted for their club this week
  // (tracker.ts clubTimeLine): "+45m for Renegados FC this week"
  clubLine?: string | null;
  // THE SOCIAL BATCH (122, social-batch.ts): the finish video (15 seconds at
  // most, a short signed address) when the post is a video post; the post's
  // still stays photoUrl. Absent from a server before it.
  videoUrl?: string | null;
};
export type AppFeedCard = AppOpenCard | LockedCard;

// TRAINING NOW (122): a friend with a running clock, at the top of Friends.
export type AppTrainingNow = { id: string; first: string; name: string; initials: string; photo: string | null };

// Search your friends: the caller's accepted friends, and nobody else
// (lib/elite/people-search.ts).
export type AppFriends = { friends: Person[] };

export type AppFreeFeed = {
  date: string;
  unlocked: boolean;
  faces: Face[];
  friendCount: number;
  friendsToday: number;
  cards: AppFeedCard[];
  // THE CLUBS FEED (Nov 30 2026): clubmates' posts that are for clubs, each
  // naming the club, and the player's own when it is for clubs. Absent from
  // a server before it; the phone then shows no Clubs feed.
  clubCards?: AppFeedCard[];
  clubCount?: number; // the clubs the player is in
  requests: { id: string; name: string; initials: string }[];
  week: { minutes: number; target: number; percent: number };
  invite: string;
  // what "Send my link" shares: the code to type in the app, and the link
  // (free-door.ts friendShareText). A link alone opens the website.
  inviteText?: string;
  // Bring your squad: five friends who train earn a month (squad-pass.ts)
  squad?: Squad;
  // "Got a code from a friend?" on Friends: a new account in its first
  // days that nobody has brought in yet (free-door.ts referralOpen)
  askCode?: boolean;
  // The first-days list (first-days.ts), or null once it is done or over
  firstDays?: FirstDays | null;
  // TRAINING NOW (122): friends with a running clock, and the one line over
  // the faces ("Kai is training now"). Absent from a server before it.
  trainingNow?: AppTrainingNow[];
  trainingNowLine?: string | null;
};

export type AppFreeWeek = {
  today: string;
  label: string;
  minutes: number;
  gymMinutes: number;
  target: number;
  percent: number;
  planDays: number[];
  strip: StripDay[];
  todayLine: TodayLine | null;
  splitLine: string | null;
  gymLine: string | null;
  // timed false: the player typed how long, so it counts on their own week only
  entries: { id: string; day: string; label: string; minutes: number; kind: Kind; photo: boolean; timed?: boolean }[];
  board: BoardRow[];
  invite: string;
  inviteText?: string;
  // What the cover on the Train tab is built from (lib/elite/upgrade-card.ts,
  // the free app's one upgrade prompt, Dec 1 2026): the weakest area the
  // drill bank trains, the sessions a week the player's own answers give,
  // and Strive Elite's price from its one constant.
  // quiz: this player has not rated their game yet, so the cover opens the
  // quiz first and the offer after it.
  // price: with an affiliate's code on the account it is already the price
  // with it ("$44.10 a month"), so every build shows what the player pays;
  // affiliate names the code, codeBox asks for one (lib/elite/affiliate.ts)
  upgrade: {
    // the Sunday live call, teased on the locked Train tab: the guest and
    // when, never a link (lib/elite/live-call.ts liveCallTease). Older
    // builds ignore it.
    // now: while a call is live in the app (109, sunday-live.ts): "LIVE
    // NOW · Coach Gary" (no viewer count) and a photo to blur. Never
    // the stream.
    live?: LiveCallTease & { now?: LiveNowTease };
    area: string | null;
    sessions: number;
    quiz?: boolean;
    price?: string;
    parent?: { label: string; text: string };
    affiliate?: AppAffiliate;
    codeBox?: boolean;
    // the 3 free days (lib/elite/pro.ts TRIAL_DAYS), for an account that
    // can still have them: the button and the line under it
    trial?: { button: string; line: string };
    // PICK, LOAD, START (Jan 2 2027, app/offer.tsx, build 33): the last
    // screen's words. parentFirst: under 18, so the parent, who has the
    // card, comes first. parentLink: the player's own link, which the phone
    // adds the picks to (parent-link.ts parentLinkWith).
    start?: { title: string; button: string; line: string; terms: string; parentFirst: boolean; parentLink: string | null; free: boolean; video?: { clip: string; still: string; sound: string | null } };
  };
  // The Monday moment (lib/elite/week-recap.ts): last week in a few lines,
  // shown once a week at the top of Week. Absent or null: no card (a week
  // with nothing in it is never mentioned). Older builds ignore it.
  recap?: WeekRecap | null;
  // THE WEEK'S CARD (lib/elite/week-recap.ts weekCard), Sunday from noon
  // New York and Monday, for builds after 11. Additive: builds 10 and 11
  // never read it, and `recap` above is sent to them as before. A build
  // that reads it shows it and not `recap`; present and null: no card.
  weekCard?: WeekCard | null;
};

// Share my week (lib/elite/week-card.ts): the player's own week as a
// story-size picture, 1080 x 1920, sent as a PNG data URI, and the words
// that go with it on the share sheet (they end with the player's own join
// link). The picture is drawn on the server; the phone only hands it on.
export type AppWeekCard = { image: string; text: string };

export type AppFreeYou = {
  name: string;
  aura: { level: number; label: string; progress: number; next: string | null };
  weekMinutes: number;
  allMinutes: number;
  gymLine: string | null;
  starred: boolean;
  invite: string;
  inviteText?: string;
  // THE MONTHLY RECAP (122, social-batch.ts monthRecap): last month, on the
  // 1st to the 7th. Absent or null: no card.
  monthRecap?: MonthRecap | null;
};

// A player's profile in the free app (lib/elite/tracker.ts Profile): only
// the player, their friends and the coaches are ever sent one. The same
// card the You tab shows, their clubs, and the training photos the caller
// may see. No bio, no follower count, no age or grade.
export type AppProfile = {
  id: string;
  name: string; // "Diego R."
  first: string;
  initials: string;
  photo: string | null;
  username: string | null;
  starred: boolean;
  you: boolean;
  friend: boolean;
  // the level they play at, in its own words, and their own Playing for line
  level: string | null;
  playingFor: string | null;
  // next is said only to the player themselves
  aura: { level: number; label: string; progress: number; next: string | null };
  weekMinutes: number;
  allMinutes: number;
  // mine: the caller is in that club too, so its page opens for them
  clubs: { id: string; name: string; mine: boolean }[];
  // at: when it was posted, so the photo can say its date and time
  // comments: how many this viewer sees on the post (105); absent from a
  // server before it
  // videoUrl (122): the post is a video post
  posts: { id: string; day: string; at?: string; minutes: number; kind: Kind; photoUrl: string; comments?: number; videoUrl?: string | null }[];
  // PINNED POSTS (122): the ids of up to 3 of their posts shown first, in
  // pin order; only ids that are also in `posts`
  pinned?: string[];
  // TRAINED TOGETHER (122): posts other players made that this player is
  // tagged on, "with Marcus" (social-batch-server.ts taggedPostsFor)
  tagged?: AppTaggedPost[];
  // their latest post the caller may give props on
  propsPost: { id: string; propped: boolean } | null;
  // FIND ANYONE (Dec 7 2026): "public" is a findable player the caller is
  // not friends or clubmates with: the card and clubs, never a photo grid.
  // "open" (Dec 10 2026): the same player with open posts: the card, the
  // clubs and their posts for Everyone. Absent from a server before it:
  // read as "full".
  view?: ProfileView;
  // the button on the profile: Add friend, Requested, Friends ("you" on
  // your own, "none" for a coach)
  relation?: Relation;
  // "Asked on Sunday Live" (109): one of their questions was asked on a
  // live call. One quiet mark, not one per call. Absent before it.
  askedOnLive?: boolean;
};

export type AppTaggedPost = {
  id: string;
  ownerId: string;
  ownerFirst: string;
  ownerName: string;
  day: string;
  at: string;
  minutes: number;
  kind: Kind;
  photoUrl: string;
  videoUrl?: string | null;
  withLine: string;
  youTagged: boolean;
};

// THE SOCIAL BATCH's small answers (122)
export type AppPinAnswer = { ok: true; pinned: boolean } | { ok: false; error: string };
export type AppCrewChoices = { crews: { id: string; name: string }[] };
export type AppCrewShareAnswer = { ok: true; line: string } | { ok: false; error: string };
export type AppVideoUpload = { ok: true; path: string; url: string } | { ok: false; error: string };

// FIND ANYONE (lib/elite/discovery.ts): one player found by name or
// @username. weekMinutes is their timed training this week, the board's sum.
// everyone false: 101 is not applied, and only friends were searched.
export type AppSearchResult = Person & { weekMinutes: number; relation: Relation };
export type AppSearch = { results: AppSearchResult[]; everyone: boolean };

// The public board, "Top players this week". available false: not offered
// (101 not applied). hidden: the caller trained this week but switched
// discovery off, so the caller is not on it.
export type AppPublicBoard = { available: boolean; board: BoardRow[]; hidden: boolean };

// The switch in Settings. available false: not shown.
// privateAvailable / private (104, Dec 10 2026): the "Private account"
// switch; absent from a server before it.
export type AppDiscovery = { available: boolean; on: boolean; privateAvailable?: boolean; private?: boolean; featureAvailable?: boolean; feature?: boolean };

// SUGGESTED FOR YOU (111, lib/elite/suggestions.ts). `line` is the gold
// reason ("Friends with Diego and 2 more", a club's name, "Near you"); never a
// zip, a town or a distance.
export type AppSuggestion = Person & { first: string; line: string; reason: SuggestionReason; relation: Relation };
// available false: discovery (101) is not on, nothing is suggested.
// next: the offset of the next page, or null at the end.
// day: the day the ranking was made on; a phone sends it back with later pages
export type AppSuggestions = { available: boolean; items: AppSuggestion[]; next: number | null; day?: string };
export type AppSuggestionContacts = { items: AppSuggestion[] };
// The zip code. available false: 111 is not applied, nothing is asked.
// place: the saved zip's town, "Gainesville, VA" (older builds ignore it).
export type AppZip = { available: boolean; zip: string | null; due: boolean; place?: string | null };
// GET zipLookup?zip=20155 (no sign-in): is it a real zip, and where. place null: not a real zip.
export type AppZipLookup = { zip: string; place: string | null };
export type AppZipAnswer = AppZip & { ok: boolean; error?: string };

export type AppFriendRequestAnswer = { ok: true; relation: Relation; line: string } | { ok: false; error: string };
export type AppInvitedAnswer = { ok: true; line: string } | { ok: false; error: string };

export type AppBlocked = { blocked: { id: string; name: string }[] };

export type AppUsernameAnswer = { ok: true; name: string } | { ok: false; name: string; error: string; taken?: boolean };


// ---- Clubs in the free app (lib/elite/club-app-server.ts) -----------------

export type { ClubFace, ClubMemberRow, ClubWeek, MatchupView, PlanCard };

// The weekly matchup on a club's card: the score, not only who plays.
export type AppClubRace = { other: string; mine: number; theirs: number; mineTime: string; theirsTime: string; line: string };

// A club on the Clubs tab: alive at a glance.
export type AppClubCard = {
  id: string;
  // a new message in this crew's chat since the member last opened it (121)
  unread?: boolean;
  name: string;
  captain: boolean; // the viewer captains it
  ended: boolean;
  members: number;
  // the club's training this week, as said ("14h")
  weekTime: string;
  // the same week in minutes, so the card can count up to it; a server
  // from before it sends none, and the card shows weekTime as it is
  weekMinutes?: number;
  // a club a coach made (the 5v5 teams, Strive's own): its crest wears the
  // gold ring on the tab, the way the coaches' club does in the film
  byCoach?: boolean;
  // was this week's newest training photo behind the card; always null
  // since Dec 5 2026 (the backdrop is black, or clubBackdrop). Kept for the
  // builds that still read it.
  photo: string | null;
  // the club's logo (094), set by its captain, sent only to the club's
  // members as a short signed link, drawn round in the crest. Not sent when
  // the club has none.
  clubPhoto?: string;
  // the club's backdrop (100), the same; behind the card. Not sent when the
  // club has none (then the card is black).
  clubBackdrop?: string;
  // the members who trained today, you first; nobody else is listed
  today: ClubFace[];
  // "Club training · Tue, Nov 24, 6:00 PM", or null
  next: string | null;
  // "This week: Renegados FC vs Sunday Pickup.", or null (083)
  matchup: string | null;
  // this week's matchup as a live score, while one is on: each club's
  // time per player and who is ahead (club-app.ts cardRace). A server
  // from before it sends none, and the card keeps the plain line.
  race?: AppClubRace;
  // the club won last week's matchup: a gold "Strive champs of the week"
  // mark for the week after it (club-matchups.ts MatchupView.champs)
  champs?: boolean;
  // THE WEEKLY CLUB RACE (114, club-race.ts): the 5 clubs in this week's
  // race, the club's league and its club aura. Not sent before 114; a
  // build from before it keeps the matchup line above (the server fills
  // `race` and `matchup` from the race for it).
  clubRace?: RaceView;
  league?: number;
  aura?: number; // club aura, a whole level (the average of its players')
  // for its captain: answers waiting on them (players asking to join, a
  // game request, a score to enter or confirm)
  waiting: number;
};

// A club the viewer coaches (102): not one of their own clubs, so it has
// no week, no faces and no matchup; a tap opens the coach view. Not sent
// at all until 102 is applied, nor to an account that coaches no club.
export type AppCoachingCard = { id: string; name: string; members: number; byCoach?: boolean; clubPhoto?: string };

export type AppClubs = {
  clubs: AppClubCard[];
  // a new message in one of these crews since the member last opened its
  // chat (121): the dot on the Crews tab, never a count. Not sent before 121.
  crewUnread?: boolean;
  canStart: boolean;
  coaching?: AppCoachingCard[];
  // crews a friend added this player to (120); not sent when there are none
  invites?: AppWaitingInvite[];
};

// CREW INVITES (120, lib/elite/crew-invite.ts)
export type AppWaitingInvite = { clubId: string; crew: string; from: string; photo: string | null; initials: string };
export type AppCrewInviteList = { ok: true; available: boolean; crew: { id: string; name: string } | null; friends: import("./crew-invite").InviteFriendRow[] };
export type AppCrewInviteView = {
  ok: true;
  available: boolean;
  crew: { id: string; name: string; photo: string | null; players: number; stat: string; faces: { id: string; initials: string; photo: string | null }[] };
  from: { first: string; initials: string; photo: string | null } | null;
  state: import("./crew-invite").InviteJoin;
  line: string;
};
export type AppCrewInviteAnswer = { ok: boolean; joined?: boolean; line?: string; error?: string; state?: "invited" };

// THE COACH VIEW (lib/elite/club-coaches.ts): every member of one club with
// their timed training in the period and the last day they trained. Never
// a training photo, a post, a note or props.
export type AppClubCoachView = {
  id: string;
  name: string;
  period: CoachPeriod;
  line: string; // "Training on their own, timed in the app. Practice is not counted."
  totals: CoachTotals;
  rows: CoachRow[];
  // a team (117) with drills picked this week: who finished them
  teamDrills?: AppTeamDrillsCoach;
};
export type { CoachPeriod, CoachRow, CoachTotals };
export type { AppTeamDrill, AppTeamDrills, AppTeamDrillsCoach } from "./team-drills";

// A training photo on the club page. A locked one (a teammate's post from
// today, before the viewer has posted a photo today) carries whose it is
// and how long, and no photo of the post at all.
export type { RaceView, RaceRow, TopClubRow, TopClubsBoards } from "./club-race";

export type AppClubTile =
  | { state: "open"; id: string; first: string; mine: boolean; time: string; photoUrl: string }
  | { state: "locked"; id: string; first: string; initials: string; photo: string | null; time: string };

export type AppClubRequest = { id: string; name: string; initials: string };
export type AppGameAsk = { id: string; from: string; fromId: string; when: string; minutes: number; place: string };

export type AppClubPage = {
  id: string;
  name: string;
  // today in New York, so the phone lists the days a plan can be set for
  // from the server's day, never its own clock
  today: string;
  captain: boolean;
  ended: boolean;
  byCoach: boolean; // a club a coach made: it has no captain
  county: string | null;
  countyName: string | null;
  open: boolean; // open to games
  record: string; // games: "4-1", or "New"
  recordLine: string; // "Games won: 4. Games lost: 1. Draws: 0."
  membersCount: number;
  week: ClubWeek;
  // the weekly matchup; null until 083 is applied (then nothing is drawn).
  // Once 114 is applied it is the race seen as a matchup (this club and the
  // club one place in front), for the builds that only draw this card.
  matchup: MatchupView | null;
  // THE WEEKLY CLUB RACE (114): the race board. Not sent before 114.
  clubRace?: RaceView | null;
  // the club's aura (the average of its players' aura levels, a whole
  // level); not sent before 114
  aura?: number | null;
  members: ClubMemberRow[];
  next: PlanCard[]; // coming up, the soonest first
  results: PlanCard[]; // games that have started: their result, or waiting on one
  accepted: { organizer: boolean; player: boolean };
  photos: AppClubTile[];
  // The club's own photo (lib/elite/club-photo.ts, 094): a group photo its
  // captain set, sent only to the club's members as a short signed link.
  //   a link      the club has one, and it leads the page
  //   null        the club has none (or the viewer reported the one it has)
  //   not sent    the server cannot keep one yet: the phone shows no
  //               "Club photo" row and nothing to report
  clubPhoto?: string | null;
  // The club's backdrop (100), the same three ways: a link (it is behind the
  // top of the page), null (black), not sent (the server cannot keep one
  // yet: the captain is not offered one).
  clubBackdrop?: string | null;
  // what the share sheet sends (the link and the code); null once ended
  share: { text: string; link: string; code: string } | null;
  // The club's coaches (102), told to its members: "Coach Mike sees this
  // club's training time." Not sent when the club has none, or before 102.
  coachesLine?: string;
  // the viewer coaches this club too: the page offers the coach view
  coaching?: boolean;
  // A team of a club (103): its club (name, crest, verified mark) and this
  // week's pinned message from its coach. Not sent for a crew, or before 103.
  team?: AppTeamBits;
  // the captain's side; null for everyone else
  manage: null | { requests: AppClubRequest[]; games: AppGameAsk[] };
};

// CLUBS AND TEAMS (103, lib/elite/official-teams.ts): the Official side of
// the Clubs tab, the coach's team screen and the director's club screen.
export type {
  AppClubBoard,
  AppCoachTeam,
  AppDirectedOrg,
  AppOfficial,
  AppOfficialAnswer,
  AppTeamBits,
  AppTeamCard,
  AppTeamManage,
  OfficialCompetition,
  OfficialMessage,
  OfficialOrgFace,
  OfficialShare,
} from "./official-teams";

// Clubs near you, for a captain: a club's crest, name, record and player
// count, never a player. `refusal` says why a game cannot be sent now.
export type AppNearClub = { id: string; name: string; record: string; members: number; refusal: string | null; played: boolean };
export type AppClubNear = {
  club: { id: string; name: string; county: string | null; countyName: string | null; open: boolean };
  // set when the club already has as many game requests waiting as it may
  fullLine: string | null;
  rows: AppNearClub[];
};

// What a POST to a club, a plan or the play terms answers.
export type AppClubAnswer = { ok: boolean; error?: string; needs?: "organizer" | "player"; id?: string; code?: string; line?: string };

// COMMENTS ON POSTS (105): GET /api/app/free/comments?post=<id>.
export type AppComments = { ok: true } & import("./comments").CommentsView;

// THE SUNDAY LIVE CALL (107): GET APP_API.live -> { live }. Null for a
// membership without the call, and when no call is set.
// The card carries the questions row while asking is open (108): null when
// closed, when the membership cannot ask, or from a server before 108.
// Past shows (110): `pastShows`, how many published replays there are.
export type AppLive = { live: (LiveCallCard & { questions?: LiveQuestionsRow | null; pastShows?: number } & Partial<LiveCardExtra>) | null };

// PAST SHOWS (110): GET APP_API.liveReplays -> { ok, replays }, newest
// first, published only. Open one with appLiveWatchPath(id).
export type AppLiveReplays = { ok: true; replays: PastShow[] };

// SUNDAY LIVE IN THE APP (109): GET APP_API.liveWatch -> { ok, view }.
export type AppLiveWatch = { ok: true; view: SundayLiveView };

// QUESTIONS FOR THE LIVE CALL (108): GET APP_API.liveQuestions.
export type AppLiveQuestions = { ok: true } & LiveQuestionsView;

// Pass the ball (ball.ts).
export type AppBall = { ok: true } & import("./ball").BallView;
