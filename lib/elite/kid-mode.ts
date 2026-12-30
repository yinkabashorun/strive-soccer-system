// KID MODE (Coach Yinka, Dec 27 2026: "we need to make training hyper
// accessible to kids under 13"; his pick: "Kid mode, parent signs up").
//
// A player under 13 gets a free account that a PARENT makes. The rules, in
// one place, shared by the server, the website and the iPhone app
// ("@shared/kid-mode"). Pure: no database, no network.
//
//   - WHO: the birthday says under 13 (tracker.ts oldEnough). The parent
//     types their own name, their email (the account's login) and a
//     password, and ticks one required box. The player's first name and
//     last initial are all that is kept for the player.
//   - WHAT A KID HAS: Train (the whole drill bank and every course, free,
//     and the training clock), Week (their own time and days) and You
//     (their own card, time and photos). Three tabs.
//   - WHAT A KID NEVER HAS: friends, friend requests, clubs, the feed,
//     props, comments, search, suggestions, invites, contacts, Pass the
//     ball, the zip code, the Sunday Live call, any leaderboard, Instagram.
//     Under COPPA a child under 13 cannot be among other players without a
//     parent's verifiable consent, so none of it exists for them.
//   - THEIR PHOTOS are for the account alone. The database keeps a kid
//     profile unfindable and private, and refuses every social row that
//     names one (migration 116).
//   - The weekly built plan stays Strive Elite, which the parent can add.
//
// Until migration 116 is applied nobody is a kid and anyone under 13 is
// still refused with the line they see today (UNDER_AGE_LINE).
import type { OneAppTab, OneAppTabKey } from "./one-app";

// ---- The tabs --------------------------------------------------------------

export const KID_TABS: readonly OneAppTab[] = [
  { key: "train", label: "Train" },
  { key: "week", label: "Week" },
  { key: "you", label: "You" },
];

export function kidTabs(): OneAppTab[] {
  return [...KID_TABS];
}

export function kidFirstTab(): OneAppTabKey {
  return "train";
}

// ---- The server routes a kid account may call ------------------------------
//
// DEFAULT DENY: a kid account reaches a route of the iPhone app's API only
// when the route is named here, or is an "account" route (sign-in state,
// the agreement, change password, delete the account). Every social route
// (friends, requests, feed, props, comments, clubs, Pass the ball, search,
// suggestions, profiles of others, boards, invites, zip) is left out, so a
// new social route is refused for a kid without anyone having to remember.
export const KID_ROUTES: ReadonlySet<string> = new Set([
  // the kid's own Train, Week and You
  "free-kid",
  // the training clock: start photo, finish photo, both private
  "free-clock",
  "free-clock-finish",
  "free-post",
  "free-log",
  // the drill bank and the courses, free
  "drills",
  "course",
  "courses",
  // the days they train (the week's set-up)
  "free-plan",
  // Strive Elite, which the parent adds: the quiz, the offer, the checkout
  "free-intake",
  "free-offer",
  "free-upgrade",
  "affiliate-code",
  "pro-manage",
  "pro-manage-change",
  // once Strive Elite is on: the built week and the session player
  "onboarding",
  "first-week",
  "week",
  "drill",
  "extra",
  "checkin",
  "you",
  "notices",
  "answers",
  // this phone's notifications (their own week only: a kid has no friend
  // or club notices to receive)
  "push-token",
  "notice-prefs",
]);

export function kidRouteAllowed(name: string, access: string): boolean {
  if (access === "account") return true;
  return KID_ROUTES.has(name);
}

// What the server says when a kid account calls a route it never has.
export const KID_REFUSED = "Kid accounts train alone. Friends, clubs and posts for others start at 13.";

// ---- Sign-up --------------------------------------------------------------

export const KID_PARENT_TITLE = "Get a parent";
export const KID_PARENT_LINE =
  "You're under 13, so a parent makes your account. Hand the phone to a parent for the next few screens.";
export const KID_PARENT_READY = "I'm the parent";

export const KID_NAME_TITLE = "Your player's name";
export const KID_NAME_LINE = "First name and the first letter of the last name. That's all we keep.";

export const KID_ACCOUNT_TITLE = "Your account";
export const KID_ACCOUNT_LINE = "Your email signs in. It's never shown to anyone.";

export const KID_AGREE_TITLE = "One last thing";
export const KID_AGREE_LINE = "Read these, then tick the box.";

// The one required box. Ticked by the parent, never by default.
export const KID_PARENT_STATEMENT =
  "I am this player's parent or legal guardian and I agree to the Terms and Privacy Policy for my player.";

// What a kid account is, in plain lines, above the box.
export const KID_AGREEMENT_POINTS: string[] = [
  "Kid mode is for players under 13. You make the account and you sign in with your email.",
  "We keep your player's first name and last initial, the month and year your player was born, the training your player logs and the photos your player takes in the app.",
  "Your player is never shown to other players. No friends, no clubs, no feed, no comments, no weekly boards. Your player's photos are seen by this account alone and by our coaches.",
  "You can delete the account anytime in Settings. Everything is deleted with it.",
];

export const KID_CREATE = "Create the account";
export const KID_TICK_BOX = "Tick the box to agree for your player.";

export type KidJoinStep = "kid" | "parent" | "agree";
export type KidJoinProblem = { step: KidJoinStep; message: string };

export type KidJoinInput = {
  kidFirst?: unknown;
  kidInitial?: unknown;
  parentName?: unknown;
  email?: unknown;
  password?: unknown;
};

export type KidJoinFields = {
  kidFirst: string;
  kidInitial: string;
  parentName: string;
  email: string;
  password: string;
};

function text(v: unknown): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
}

// The player's last initial: one letter, kept upper case.
export function cleanInitial(v: unknown): string {
  const s = text(v).replace(/[^A-Za-z]/g, "");
  return s ? s[0].toUpperCase() : "";
}

export function kidJoinProblem(input: KidJoinInput, only?: KidJoinStep): KidJoinProblem | null {
  const check = (step: KidJoinStep) => !only || only === step;
  if (check("kid")) {
    const first = text(input.kidFirst);
    if (!first) return { step: "kid", message: "Enter your player's first name." };
    if (first.length > 40) return { step: "kid", message: "A first name can be 40 letters at most." };
    if (!cleanInitial(input.kidInitial)) return { step: "kid", message: "Enter the first letter of your player's last name." };
  }
  if (check("parent")) {
    const parent = text(input.parentName);
    if (parent.length < 2 || parent.length > 80) return { step: "parent", message: "Enter your full name, the parent or guardian." };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(input.email).toLowerCase()))
      return { step: "parent", message: "That email doesn't look right. Check it and try again." };
    const password = typeof input.password === "string" ? input.password : "";
    if (password.length < 8) return { step: "parent", message: "The password needs at least 8 characters." };
  }
  return null;
}

export function cleanKidJoin(input: KidJoinInput): KidJoinFields | null {
  if (kidJoinProblem(input)) return null;
  return {
    kidFirst: text(input.kidFirst),
    kidInitial: cleanInitial(input.kidInitial),
    parentName: text(input.parentName),
    email: text(input.email).toLowerCase(),
    password: input.password as string,
  };
}

// The only name kept for the player: "Sam B."
export function kidDisplayName(f: Pick<KidJoinFields, "kidFirst" | "kidInitial">): string {
  return `${f.kidFirst} ${f.kidInitial}.`;
}

// ---- Inside the app ------------------------------------------------------------

export const KID_TRAIN_TITLE = "Let's train";
export const KID_TRAIN_LINE = "Every drill and every course is yours. Start the clock, then go get better.";
export const KID_START = "Start training";
export const KID_DRILLS = "Drill bank";
export const KID_DRILLS_LINE = "Every drill, on video.";
export const KID_COURSES = "Courses";

export const KID_WEEK_EMPTY = "Nothing logged this week yet. Start the clock on Train.";
export const KID_YOU_PHOTOS = "Your training photos";
export const KID_YOU_PRIVATE = "Only you see these.";

// The one quiet card on Week: the weekly plan is Strive Elite, which a parent
// adds. Never a pop-up, never on Train.
export const KID_PRO_TITLE = "A week built for your player";
export const KID_PRO_BODY = "Strive Elite builds a new week every Monday around what your player needs. A parent can add it.";
export const KID_PRO_BUTTON = "See Strive Elite";

// The website, for a kid account: training is in the iPhone app.
export const KID_WEB_TITLE = "Train in the app";
export const KID_WEB_LINE = "Kid mode lives in the Strive Soccer iPhone app: the clock, every drill and every course. Sign in there with the parent's email.";

// The post screen, for a kid account: nothing goes to a feed.
export const KID_SAVE_POST = "Save my training";
export const KID_POST_RULE = "Photos of your training only. Only you see your photos.";
