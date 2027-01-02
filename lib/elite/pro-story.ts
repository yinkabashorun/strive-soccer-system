// THE STRIVE ELITE SIGN-UP AS A STORY (Jan 2 2027, Coach Yinka: "get them
// invested enough and curious enough ... as quick with the absolute least
// friction ... almost putting them through a story plot, not coming across
// as selling"). One Saturday moment, three taps, the fix, then one name
// and one email before the card. The password is made after the free days
// have started. Every word lives here so a test holds the rules.
//
// It reads right to a parent (from an ad) and to a player (from the bio).
export type StorySpot = "weak_foot" | "first_touch" | "speed" | "one_v_one";

export const STORY_OPEN = { title: "It's Saturday. The ball's coming.", line: "What goes wrong?" };

export const STORY_SPOTS: readonly {
  id: StorySpot;
  tile: string; // the answer on the first screen
  // the quiz's own name for it (quiz.ts ATTRIBUTES), stored on the player
  weakness: string;
  next: { title: string; line: string; taps: readonly string[] };
  fix: { title: string; drill: string }; // the bank drill the clip is cut from
}[] = [
  {
    id: "weak_foot",
    tile: "It lands on the weak foot",
    weakness: "Weak foot",
    next: { title: "And the defender already knows.", line: "So what happens next?", taps: ["Turns back to the strong foot", "Plays the safe pass", "Loses the ball"] },
    fix: { title: "This is how the weak foot gets fixed.", drill: "Weak foot tap, pull, push" },
  },
  {
    id: "first_touch",
    tile: "The first touch gets away",
    weakness: "First touch",
    next: { title: "One touch too heavy.", line: "So what happens next?", taps: ["Chases it down", "Loses the ball", "Plays it safe the next time"] },
    fix: { title: "This is how the first touch gets fixed.", drill: "2 touch ball mastery variation 2" },
  },
  {
    id: "speed",
    tile: "Somebody gets there first",
    weakness: "Speed",
    next: { title: "Half a second late.", line: "So what happens next?", taps: ["Spends the game chasing", "Stops making the run", "Gets there and fouls"] },
    fix: { title: "This is how that half a second comes back.", drill: "Speed: Kneel and drive" },
  },
  {
    id: "one_v_one",
    tile: "The defender wins it",
    weakness: "Dribbling and 1v1",
    next: { title: "One on one. Nobody to pass to.", line: "So what happens next?", taps: ["Turns around and goes back", "Tries it and loses it", "Stops taking players on"] },
    fix: { title: "This is how defenders start backing off.", drill: "Mbappe Chop" },
  },
];
export function storySpot(v: unknown) {
  return STORY_SPOTS.find((s) => s.id === v) ?? null;
}
export const storyClip = (id: StorySpot) => `/pro/story/${id}.mp4`;
export const storyStill = (id: StorySpot) => `/pro/story/${id}.jpg`;

export const STORY_AGE = { title: "Next Saturday, it happens again.", line: "Unless something changes before then. How old is the player?" };
export const STORY_AGES: readonly { label: string; age: number }[] = [
  ...[7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].map((age) => ({ label: String(age), age })),
  { label: "18+", age: 18 },
];

export const STORY_FIX = {
  line: "At home. A ball and a few yards.",
  more: "Then every Monday, a new week built around the player.",
  button: "Let's fix it",
};

export const STORY_WHO = { title: "Who are we fixing it for?", line: "One name, one email. That's it." };

// What is agreed to, as one box (the server keeps both parts, as always).
export function storyAgreement(age: number): string {
  return age < 13
    ? "I'm the player's parent or legal guardian, and I agree to the"
    : "I'm the player or the player's parent, and I agree to the";
}
export function storyTerms(priceLine: string, days: number): string {
  return `Free for ${days} days, then ${priceLine}, charged every month until you cancel. iPhone only for now.`;
}

// The age a tap gives. Anything else is refused.
export function cleanStoryAge(v: unknown): number | null {
  return STORY_AGES.some((a) => a.age === v) ? (v as number) : null;
}

// ---- After the card ------------------------------------------------------
export const FIRST_PASSWORD = {
  title: "You're in. Pick a password.",
  line: "You'll use it with your email to open the app.",
  button: "Save and get the app",
  failed: "That didn't save. Try again.",
  lost: "No password yet? Tap Forgot your password in the app.",
};
// kept where only the server writes (app_metadata), true until one is made
export const NEEDS_PASSWORD = "needs_password";
