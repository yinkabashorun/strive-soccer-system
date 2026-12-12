// THE ONE UPGRADE PROMPT INSIDE THE FREE APP: the cover on the Train tab
// (Coach Yinka, Dec 1 2026: "on the app they should have the training tab
// but the training tab should be covered with strive pro"). It replaces
// the quiet card that sat on the Week tab (Nov 24 to Dec 1 2026). This
// file is the whole rule for what the cover says, so no screen can grow a
// second prompt.
//
//   - one place only: the Train tab, which every free player has
//     (lib/elite/one-app.ts). Nothing on Friends, Week, Clubs or You,
//     nothing after a post, no banner, no badge, no pop-up.
//   - never for a member: Strive Pro opens Train.
//   - it names the player's own weakest area once they have rated their
//     game; before that it speaks about their game, and its one button
//     opens the quiz first (the offer follows the quiz).
//   - the price is the one constant (lib/elite/pro.ts), sent by the server.
//   - nothing to dismiss: it is a tab the player chose to open.
import { areaWords } from "./free-intake";

export const UPGRADE_CARD_PLACES = ["train"] as const;
export type UpgradePlace = (typeof UPGRADE_CARD_PLACES)[number];

// the ask in the app's voice (the copy quiz, moment 4, Nov 28 2026: praise
// the work, then the reason; "what you need, not what's comfortable" is
// Coach Yinka's own line)
export const UPGRADE_CARD_LINE = "You put in the work. Make sure it's on what you need, not what's comfortable.";

export const TRAIN_COVER_EYEBROW = "Strive Pro";
// The line under Join (Dec 12 2026, Coach Yinka: "how do we not prompt them
// to cancel just like have it in settings but prompt them to buy"): what
// joining gets them today, never cancelling. Cancel lives in Settings,
// Manage Strive Pro. The field keeps its old name, older builds read it.
export const TRAIN_COVER_CANCEL = "Your first week is built the day you join.";
export const TRAIN_COVER_KEEP = "Your friends, your feed and your clubs stay exactly the same.";

// WHAT IS BEHIND THE LOCK, SHOWN, NOT DESCRIBED (Coach Yinka, Dec 1 2026:
// "it should show the value a bit better like have weekly sessions planned
// and access to our courses and drill bank ... choosing the best drill
// covers that look the most appealing ... they shouldn't have to click to
// see it, the page should just be showing what they are missing but with a
// locked screen and an option to join for the 29 a month"). The page lays
// out the three things Strive Pro opens, each under a lock: the week, the
// courses, the drill bank. No drill is named (the stills are a taste, the
// Nov 24 offer rule): each still carries only the area it trains.
export type TrainTile = { still: string; area: string };
// the drill stills that look best on a phone, his ask: sky, sun and the
// ball in the air (public/drills/posters, picked Dec 1 2026; any one swaps
// here)
export const TRAIN_DRILL_TILES: readonly TrainTile[] = [
  { still: "juggling-head-it-up", area: "First touch" },
  { still: "speed-sprint-around-the-cones", area: "Speed" },
  { still: "weak-foot-pop-and-settle", area: "Weak foot" },
  { still: "strength-mountain-climbers", area: "Strength" },
  { still: "speed-side-bounds", area: "Power" },
  { still: "l-turn-roll-touch", area: "Ball mastery" },
];
// the session the week card shows, behind the lock
export const TRAIN_WEEK_STILL = "speed-kneel-and-drive";

export type TrainSection = { label: string; title: string; line: string };
export type TrainCover = {
  eyebrow: string;
  title: string;
  line: string;
  // the one button: straight to the card checkout, the quiz comes after
  // paying, as for every Strive Pro member
  action: string;
  cancel: string;
  week: TrainSection & { sessions: number | null };
  courses: TrainSection;
  drills: TrainSection;
  keep: string;
};

export function trainCover(i: {
  place?: string;
  member: boolean;
  // the player's weakest area, once they have rated their game
  area: string | null | undefined;
  // the sessions a week their answers give (4 in season, 6 off), 0 unknown
  sessions?: number | null;
  // "$29 a month", from the server (lib/elite/pro.ts PRO_PRICE_LINE)
  price?: string | null;
}): TrainCover | null {
  if (i.member) return null;
  if (!(UPGRADE_CARD_PLACES as readonly string[]).includes(i.place ?? "train")) return null;
  const area = (i.area ?? "").trim();
  const price = (i.price ?? "").trim();
  const sessions = i.sessions && i.sessions > 0 ? i.sessions : null;
  return {
    eyebrow: TRAIN_COVER_EYEBROW,
    title: area ? `A week built around your ${areaWords(area)}.` : "A week built around your game.",
    line: UPGRADE_CARD_LINE,
    action: price ? `Join for ${price}` : "Join Strive Pro",
    cancel: TRAIN_COVER_CANCEL,
    week: {
      label: "Your week",
      title: "A new week every Monday",
      line: sessions
        ? `${sessions} sessions planned around what holds you back.`
        : "4 to 6 sessions planned around what holds you back.",
      sessions,
    },
    courses: { label: "Courses", title: "Every course, open", line: "Speed, strength, your weak foot and more." },
    drills: { label: "Drill bank", title: "Every drill, on video", line: "Drills you can do at home." },
    keep: TRAIN_COVER_KEEP,
  };
}
