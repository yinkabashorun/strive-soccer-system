// THE STRIVE ELITE SIGN-UP (Jan 2 2027, Coach Yinka: "a bunch of different
// things that they can choose from. And then at the end, just show like
// loading your week. And then take them to the sign-in ... Very simple.").
// Pick everything that needs work, the age, the week loading, then one name
// and one email before the card. The password is made after the free days
// have started. Every word lives here so a test holds the rules. It talks
// to the parent, who came from an ad and holds the card.
export type StorySpot = "weak_foot" | "first_touch" | "speed" | "one_v_one" | "passing" | "strength";

export const STORY_PICK = {
  title: "What does your player need to work on?",
  line: "Tap everything. We'll build the week around it.",
  none: "Tap at least one",
  button: "Build the week",
};

export const STORY_SPOTS: readonly {
  id: StorySpot;
  tile: string; // the word on the box
  said: string; // the same thing inside a sentence
  // the quiz's own name for it (quiz.ts ATTRIBUTES), stored on the player
  weakness: string;
}[] = [
  { id: "weak_foot", tile: "Weak foot", said: "weak foot", weakness: "Weak foot" },
  { id: "first_touch", tile: "First touch", said: "first touch", weakness: "First touch" },
  { id: "speed", tile: "Speed", said: "speed", weakness: "Speed" },
  { id: "one_v_one", tile: "1v1s", said: "1v1s", weakness: "Dribbling and 1v1" },
  { id: "passing", tile: "Passing", said: "passing", weakness: "Short passing" },
  { id: "strength", tile: "Strength", said: "strength", weakness: "Strength" },
];
// The picks as the boxes know them, in the order they were tapped; anything
// else is dropped, and nothing counts twice.
export function storySpots(v: unknown) {
  const ids = Array.isArray(v) ? [...new Set(v)] : [];
  return ids.flatMap((id) => STORY_SPOTS.filter((s) => s.id === id));
}
export const storyClip = (id: StorySpot) => `/pro/story/${id}.mp4`;
// the same drill, small and short, for the boxes on the first screen
export const storyTileStill = (id: StorySpot) => `/pro/story/${id}-tile.jpg`;
export const storyTile = (id: StorySpot) => `/pro/story/${id}-tile.mp4`;
export const storyStill = (id: StorySpot) => `/pro/story/${id}.jpg`;

export const STORY_AGE = { title: "How old is your player?", line: "So every drill fits." };
export const STORY_AGES: readonly { label: string; age: number }[] = [
  ...[7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].map((age) => ({ label: String(age), age })),
  { label: "18+", age: 18 },
];

// The week loading: each pick ticks on, then this line, then the sign-up.
export const STORY_LOADING = { title: "Loading your week", last: "A new week every Monday after that" };
// How long each line takes to tick, so six picks wait no longer than about
// three and a half seconds.
export const loadingBeat = (lines: number) => Math.min(650, Math.round(2800 / Math.max(1, lines)));

export const STORY_WHO = {
  title: "Who is this week for?",
  line: (spots: readonly { said: string }[]) => {
    const w = spots.map((s) => s.said);
    if (w.length > 3) return `Built around ${w.slice(0, 3).join(", ")} and ${w.length - 3} more.`;
    return `Built around ${w.length > 1 ? `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}` : w[0] ?? "your player"}.`;
  },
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
