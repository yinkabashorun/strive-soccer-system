// THE STRIVE ELITE SIGN-UP AS A STORY (Jan 2 2027, Coach Yinka: "get them
// invested enough and curious enough ... as quick with the absolute least
// friction ... almost putting them through a story plot, not coming across
// as selling"). One Saturday moment, three taps, the fix, then one name
// and one email before the card. The password is made after the free days
// have started. Every word lives here so a test holds the rules.
//
// It talks to the parent, who came from an ad and holds the card.
export type StorySpot = "weak_foot" | "first_touch" | "speed" | "one_v_one";

export const STORY_OPEN = { title: "Tie game. The ball's coming to your player.", line: "What are you hoping doesn't happen?" };

export const STORY_SPOTS: readonly {
  id: StorySpot;
  tile: string; // the answer on the first screen
  // the quiz's own name for it (quiz.ts ATTRIBUTES), stored on the player
  weakness: string;
  next: { title: string; line: string; taps: readonly string[] };
  // "around": what the first week is built around, said on the last screen
  fix: { title: string; drill: string; around: string }; // drill = what the clip shows, for us
}[] = [
  {
    id: "weak_foot",
    tile: "It's on the weak foot",
    weakness: "Weak foot",
    next: { title: "You already know how this ends.", line: "What does your player do?", taps: ["Turns back to the strong foot", "Gets rid of it fast", "Loses it"] },
    fix: { title: "Same ball. Now either foot works.", drill: "Weak foot outside pull, inside pull", around: "the weak foot" },
  },
  {
    id: "first_touch",
    tile: "The touch gets away",
    weakness: "First touch",
    next: { title: "One bad touch and the chance is gone.", line: "What does your player do next?", taps: ["Chases it down", "Plays it safe from then on", "Stops asking for the ball"] },
    fix: { title: "Same ball. Now it sticks.", drill: "Coach Gary at the corner flag", around: "the first touch" },
  },
  {
    id: "speed",
    tile: "Beaten to the ball",
    weakness: "Speed",
    next: { title: "So close. Half a step late.", line: "What does the rest of the game look like?", taps: ["Chasing, all game", "Fouling to catch up", "Not making the run anymore"] },
    fix: { title: "Same ball. Now your player's already gone.", drill: "Speed: Zigzag sprint", around: "speed" },
  },
  {
    id: "one_v_one",
    tile: "The defender takes it",
    weakness: "Dribbling and 1v1",
    next: { title: "One defender to beat. That's it.", line: "What does your player do the next time?", taps: ["Turns around and passes back", "Tries it and loses it again", "Stops taking players on"] },
    fix: { title: "Same defender. Now the defender's backing up.", drill: "Coach Gary through the cones", around: "beating defenders" },
  },
];
export function storySpot(v: unknown) {
  return STORY_SPOTS.find((s) => s.id === v) ?? null;
}
export const storyClip = (id: StorySpot) => `/pro/story/${id}.mp4`;
// the same drill, small and short, for the boxes on the first screen
export const storyTileStill = (id: StorySpot) => `/pro/story/${id}-tile.jpg`;
export const storyTile = (id: StorySpot) => `/pro/story/${id}-tile.mp4`;
export const storyStill = (id: StorySpot) => `/pro/story/${id}.jpg`;

export const STORY_AGE = {
  title: "Your player doesn't need to try harder.",
  line: "Team practice is for the whole team. This one thing needs its own work. How old is your player?",
};
export const STORY_AGES: readonly { label: string; age: number }[] = [
  ...[7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].map((age) => ({ label: String(age), age })),
  { label: "18+", age: 18 },
];

export const STORY_FIX = {
  line: "At home, with a ball and a few yards. Every drill on video, and a new week every Monday.",
  button: "Start fixing it",
};

export const STORY_WHO = {
  title: "Who are we training?",
  line: (around: string) => `We'll build the first week around ${around}.`,
};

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
