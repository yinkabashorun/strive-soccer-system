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

// what Strive Pro gives, each line true in the app today ("drills you can
// do at home" is his selling line, Nov 28 2026)
export const TRAIN_COVER_POINTS = [
  "A new week every Monday, built around what holds you back.",
  "Drills you can do at home, every one on video.",
  "Courses for speed, strength and your weak foot.",
  "Your friends, your feed and your clubs stay exactly the same.",
] as const;

export const TRAIN_COVER_EYEBROW = "Strive Pro";
export const TRAIN_COVER_QUIZ_LINE = "A few taps about your game first. Then you see what your first week goes after.";

// opens: where the cover's one button goes. "quiz" for a player with no
// answers yet (the offer follows the quiz), "offer" for everyone else.
export type TrainCover = {
  eyebrow: string;
  title: string;
  line: string;
  points: readonly string[];
  price: string | null;
  action: string;
  note: string | null;
  opens: "offer" | "quiz";
};

export function trainCover(i: {
  place?: string;
  member: boolean;
  // the player's weakest area, once they have rated their game
  area: string | null | undefined;
  // the player has not rated their game yet
  quiz?: boolean;
  // "$29 a month", from the server (lib/elite/pro.ts PRO_PRICE_LINE)
  price?: string | null;
}): TrainCover | null {
  if (i.member) return null;
  if (!(UPGRADE_CARD_PLACES as readonly string[]).includes(i.place ?? "train")) return null;
  const area = (i.area ?? "").trim();
  const quiz = i.quiz === true || !area;
  const price = (i.price ?? "").trim();
  return {
    eyebrow: TRAIN_COVER_EYEBROW,
    title: quiz ? "A week built around your game." : `A week built around your ${areaWords(area)}.`,
    line: UPGRADE_CARD_LINE,
    points: TRAIN_COVER_POINTS,
    price: price ? `${price}. Cancel anytime.` : null,
    action: "See what you get",
    note: quiz ? TRAIN_COVER_QUIZ_LINE : null,
    opens: quiz ? "quiz" : "offer",
  };
}
