// THE STRIVE ELITE SIGN-UP (Jan 2 2027, Coach Yinka: "a bunch of different
// things that they can choose from. And then at the end, just show like
// loading your week. And then take them to the sign-in ... Very simple.").
// Pick everything that needs work, the age, the week loading, then one name
// and one email before the card. The password is made after the free days
// have started. Every word lives here so a test holds the rules. It talks
// to the parent, who came from an ad and holds the card.
export type StorySpot = "weak_foot" | "first_touch" | "speed" | "one_v_one" | "shooting" | "strength";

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
  // the filmed drills the bank holds for it, counted Jan 2 2027 (active, with
  // a video). The bank grows, so it can be low, never high.
  // 0 = none filmed yet: no count is shown and no drills are said to be found.
  drills: number;
}[] = [
  { id: "weak_foot", tile: "Weak foot", said: "weak foot", weakness: "Weak foot", drills: 8 },
  { id: "first_touch", tile: "First touch", said: "first touch", weakness: "First touch", drills: 20 },
  { id: "speed", tile: "Speed", said: "speed", weakness: "Speed", drills: 14 },
  { id: "strength", tile: "Strength", said: "strength", weakness: "Strength", drills: 13 },
  { id: "shooting", tile: "Shooting", said: "shooting", weakness: "Shooting", drills: 4 },
  { id: "one_v_one", tile: "1v1s", said: "1v1s", weakness: "Dribbling and 1v1", drills: 8 },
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
// the same clip as a moving picture, for a phone that will not start a video
export const storyTileMoving = (id: StorySpot) => `/pro/story/${id}-tile.webp`;
export const storyStill = (id: StorySpot) => `/pro/story/${id}.jpg`;

export const STORY_AGE = { title: "How old is your player?", line: "So every drill fits." };
export const STORY_AGES: readonly { label: string; age: number }[] = [
  ...[7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].map((age) => ({ label: String(age), age })),
  { label: "18+", age: 18 },
];

// THE WEEK LOADING (Coach Yinka, Jan 2 2027: "make the load more realistic
// and engaging ... Subtle but powerful"). A real load never moves at one
// speed: each pick is found at its own pace and shows how many filmed drills
// the bank has for it, the number climbs in surges, hangs while they are put
// in order, then finishes. The website and the app read the same plan.
export const STORY_LOADING = { title: "Loading your week", last: "A new week every Monday after that" };
export type LoadStage = { line: string; to: number; ms: number; pick: number | null };
const PACE = [640, 400, 560, 320, 480, 360];
export function loadingPlan(spots: readonly { said: string; drills: number }[]): LoadStage[] {
  const n = Math.max(1, spots.length);
  const sum = PACE.slice(0, n).reduce((a, b) => a + b, 0);
  const fit = Math.min(1, 2200 / sum); // six picks never take longer than about two seconds
  let run = 0;
  const finds = spots.map((s, i) => {
    run += PACE[i % PACE.length];
    return { line: s.drills ? `Finding ${s.said} drills` : `Adding ${s.said}`, to: Math.round((run / sum) * 72), ms: Math.round(PACE[i % PACE.length] * fit), pick: i };
  });
  return [
    ...finds,
    { line: "Putting them in order, easier to harder", to: 89, ms: 1000, pick: null },
    { line: "Splitting them into sessions", to: 97, ms: 520, pick: null },
    { line: "Ready", to: 100, ms: 300, pick: null },
  ];
}
// how long "Ready" is left on screen before the next one opens
export const LOADING_HOLD = 650;
export const loadingTotal = (plan: readonly LoadStage[]) => plan.reduce((a, s) => a + s.ms, 0) + LOADING_HOLD;
// Where the load is after `ms`: the number, the line, how many picks are
// found, and the pick on screen behind it.
export function loadingAt(plan: readonly LoadStage[], ms: number): { pct: number; line: string; found: number; pick: number; over: boolean } {
  let from = 0;
  let start = 0;
  let found = 0;
  for (const s of plan) {
    if (ms < start + s.ms) {
      const t = (ms - start) / s.ms;
      return { pct: Math.round(from + (s.to - from) * (1 - (1 - t) ** 2.4)), line: s.line, found, pick: s.pick ?? 0, over: false };
    }
    if (s.pick !== null) found += 1;
    from = s.to;
    start += s.ms;
  }
  return { pct: 100, line: plan[plan.length - 1].line, found, pick: 0, over: ms >= start + LOADING_HOLD };
}

// THE SAME FLOW IN THE IPHONE APP (Jan 2 2027, mobile/app/offer.tsx): the
// account exists already, so the last screen is the card itself, or, for a
// player under 18, the parent who has one.
export const STORY_START = {
  ready: "Let's build your week",
  title: "What do you need to work on?",
  // under 18: what sending it does
  parent: "Your parent starts it. Your week opens right here.",
  redo: "Change what I picked",
};

// BEHIND THE LAST SCREEN IN THE APP (Coach Yinka, Jan 2 2027: "The background
// of the send to a parent needs to be this video"): the Sunday guest's own
// message. He ends on "See you Sunday at 7 PM", which is only true until
// that call is over (an hour after it starts), so the sound can be turned on
// until then and the video stays behind the buttons, silent, after it. The
// server sends it, so the next guest's video needs no new build.
export const GUEST_VIDEO = { clip: "/pro/story/guest.mp4", still: "/pro/story/guest.jpg", until: "2027-01-03T20:00:00-05:00", hear: "Hear Tom" };
export function guestVideoNow(nowMs: number): { clip: string; still: string; sound: string | null } {
  return { clip: GUEST_VIDEO.clip, still: GUEST_VIDEO.still, sound: nowMs < Date.parse(GUEST_VIDEO.until) ? GUEST_VIDEO.hear : null };
}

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
