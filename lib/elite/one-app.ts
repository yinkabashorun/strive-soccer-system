// ONE APP for a free player and a Strive Elite member (Coach Yinka, Nov 24
// 2026: "pro should just add tabs", after "why would they lose friends
// when they upgrade"; Nov 26: every member, on any membership, however they
// joined, see getsFreeApp below).
//
// The whole rule, in one place, shared with the phone ("@shared/one-app"):
//   - Everyone has the same five tabs: Friends, Train, Week, Clubs, You
//     (Friends first since Dec 1 2026).
//   - A free player's Train is COVERED BY STRIVE ELITE (Coach Yinka, Dec 1
//     2026: "on the app they should have the training tab but the training
//     tab should be covered with strive pro"): the tab is there, and
//     opening it shows what Strive Elite is and the way in. It is the free
//     app's one upgrade prompt.
//   - Strive Elite OPENS Train. It takes nothing away and moves nothing
//     else: the same Friends, the same Week, the same Clubs, the same You.
//   - When Strive Elite ends, Train is covered again and everything stays.
// Pure. tests/one-app.test.ts holds it: the bar is the same five tabs for
// a free player and a Pro member, never one fewer.
import { isPro } from "./tiers";
import { FREE_MIN_AGE } from "./tracker";
import { orgTabLabel, type OrgRole } from "./club-offer";

export type OneAppTabKey = "train" | "friends" | "week" | "clubs" | "you";
export type OneAppTab = { key: OneAppTabKey; label: string };

export const FREE_APP_TABS: readonly OneAppTab[] = [
  { key: "friends", label: "Friends" },
  { key: "week", label: "Week" },
  { key: "clubs", label: "Crews" },
  { key: "you", label: "You" },
];

export const TRAIN_TAB: OneAppTab = { key: "train", label: "Train" };

// The same bar for everyone. `pro` (Strive Elite is on) decides what is
// inside Train, never whether it is there.
// `org` (club-offer.ts, Dec 27 2026): the fourth tab is Crews for
// everyone, Team for a team's player, Organization for a director or a
// coach. Never "Clubs".
export function oneAppTabs(_pro?: boolean, org?: OrgRole): OneAppTab[] {
  // FRIENDS FIRST, TRAIN SECOND (Coach Yinka, Dec 1 2026: "put friends
  // first tab, then training second")
  const [friends, ...rest] = FREE_APP_TABS;
  return [friends, TRAIN_TAB, ...rest].map((t) => (t.key === "clubs" ? { ...t, label: orgTabLabel(org ?? null) } : t));
}

// Is a free player's Train covered by Strive Elite?
export function trainCovered(pro: boolean): boolean {
  return !pro;
}

// The tab the app opens on: a Pro member opens to train (their week, and
// where the app lands after paying and after the first week is built), a
// free player to their friends. The ORDER of the bar is Friends first,
// Train second for everyone (oneAppTabs).
export function firstTab(pro: boolean): OneAppTabKey {
  return pro ? "train" : "friends";
}

// Who keeps the free app: an account with a free app behind it that has no
// member row; or whose member row is a Strive Elite one, whether that
// membership is on (they have Train too) or not (they are a free player);
// or a member on any other membership while it is switched on (everybody
// has the whole app, getsFreeApp below). A coaching membership that is
// not on waits on the coach as it always did.
export function keepsFreeApp(i: {
  hasTracker: boolean;
  hasPlayer: boolean;
  tier: string | null | undefined;
  status?: string | null | undefined;
}): boolean {
  if (!i.hasTracker) return false;
  if (!i.hasPlayer || isPro(i.tier)) return true;
  return membershipOn(i.status);
}

function membershipOn(status: string | null | undefined): boolean {
  return status === "active" || status === "trialing";
}

// EVERY MEMBER HAS THE WHOLE APP (Coach Yinka, Nov 26 2026: "do
// not forget the heart of the app is the free strava for soccer / social
// media version ... even improved experience if a player is on pro ...
// make it so incredibly seamless"). A player who bought Strive Elite
// straight away (on the website, never through Join free) had no free
// account behind them, so their app was Train alone: no friends, no
// clubs, no board. They now get the free app's side made for them the
// first time the app or the site reads who they are
// (lib/elite/pro-social-server.ts), with nothing to tap: the same five
// tabs as a free player who upgraded.
//
// Who: ANY membership (Coach Yinka the same day, asked whether coaching
// families get it too: "yes everybody should get it"), switched on, the
// quiz done, and 13 or older by the age they gave (the free app is 13 and
// older by its Terms; a younger member, whose parent made the account,
// keeps Train and Courses and is never put among friends). An age that
// is not known is not 13.
// Nothing of theirs is shown to anyone by this: friends are by accepted
// request, a post is their own tap, and the photo and @username are asked
// first as for everyone.
export function getsFreeApp(i: {
  tier: string | null | undefined;
  status: string | null | undefined;
  onboarded: boolean;
  age: number | null | undefined;
}): boolean {
  if (!membershipOn(i.status)) return false;
  if (!i.onboarded) return false;
  return typeof i.age === "number" && Number.isFinite(i.age) && i.age >= FREE_MIN_AGE;
}

// Strive Elite was on for this free player and is not any more: a card
// membership that was cancelled, or an earned month that ran out. A player
// who tapped Start and never paid was never on, and is told nothing.
export function proEnded(i: { tier: string | null | undefined; status: string | null | undefined; hadEarnedMonth: boolean }): boolean {
  if (!isPro(i.tier)) return false;
  if (i.status === "active" || i.status === "trialing") return false; // it is on
  return i.status === "canceled" || i.hadEarnedMonth;
}

// Said once, calmly, at the top of Week, and put away with one tap. It
// sells nothing: the one upgrade card on Week is the only prompt.
export const PRO_ENDED_LINE = "Your Strive Elite ended. Your training, your friends and your clubs are all still here.";
export const PRO_ENDED_DISMISS = "Got it";

// AN EARNED MONTH RAN OUT (Coach Yinka Dec 1 2026: "a system for reverting
// them back to free and asking them if theyd like to continue"). The hourly
// job puts the account back on free and sends one push; Week asks the same
// once, here, and "Not now" puts it away for good. A cancelled card keeps
// the one calm line above.
export const KEEP_PRO_TITLE = "Your free month of Strive Elite ended";
export function keepProBody(price: string): string {
  return `Your friends, your clubs and your posts are all still here. Keep your weeks built around you for ${price}?`;
}
export const KEEP_PRO_BUTTON = "Keep Strive Elite";
export const KEEP_PRO_NOT_NOW = "Not now";
export const KEEP_PRO_SAFARI = "Finish in Safari, then come back here. Strive Elite turns on by itself.";

// The finish screen's one quiet row for a member with friends in the app.
export const POST_SESSION_ROW = "Post it to your friends";
export const POST_SESSION_DETAIL = "Add a photo. Your time is already on your week.";
export const POST_SESSION_NOT_READY = "This session has not saved yet. Give it a moment and try again.";
