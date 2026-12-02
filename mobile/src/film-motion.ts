// The walkthrough film's moments, as plain numbers and words (no React
// Native in here, so mobile/tests/logic.test.ts can hold them):
// marketing/app-redesign/film/film.src.js is where each one was drawn.
//
// The few functions marked "worklet" also run on the animation thread.

// The film's overshoot ("back" in film.src.js): past 1 a little, then home.
// The same curve as Reanimated's Easing.out(Easing.back(c1)).
export function backOut(x: number, c1 = 1.4): number {
  "worklet";
  const t = Math.max(0, Math.min(1, x));
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

// ---- The drop: "Your week is here." -----------------------------------

// The cards rise one after another: 40 points up from 96%, a little past
// home, 130 ms apart, 620 ms each (film.src.js, "4. the drop").
export const DROP_CARD = { first: 450, gap: 130, rise: 620, lift: 40, from: 0.96 } as const;

export function dropCardDelay(i: number): number {
  return DROP_CARD.first + Math.max(0, i) * DROP_CARD.gap;
}

// When a card is home (its overshoot has peaked and settled): the moment
// a light tick lands with it.
export function dropCardLands(i: number): number {
  return dropCardDelay(i) + Math.round(DROP_CARD.rise * 0.55);
}

// Where a card stands `k` (0 to 1) of the way through its rise.
export function dropRise(k: number): { opacity: number; translateY: number; scale: number } {
  "worklet";
  const b = backOut(k);
  return {
    opacity: Math.max(0, Math.min(1, k * 2)),
    translateY: (1 - b) * DROP_CARD.lift,
    scale: DROP_CARD.from + (1 - DROP_CARD.from) * b,
  };
}

// The week's line with its focus in gold: "Four sessions. This week goes
// after <gold>your weak foot.</gold>" The gold is the player's own words
// for what the week works on: "after your ..." or "around your ..." (the
// house focus line, lib/elite/text.ts weekFocusLine) to the end of the
// line. Anything else is drawn plain, nothing guessed.
export function dropLineParts(line: string): { plain: string; gold: string } {
  const s = (line ?? "").trim();
  const m = /^([\s\S]*?\b(?:after|around) )(your [^.!?]+[.!?]?)$/.exec(s);
  if (!m) return { plain: s, gold: "" };
  return { plain: m[1], gold: m[2] };
}

// ---- The quiz's picture question -------------------------------------

// The photo tiles, two across: the film's 176 by 222 (1.26 tall for wide),
// sized to the phone and held between 170 and 240 tall. One row of two
// (the space question has two answers) has the room for taller tiles, 1.5
// tall for wide, up to 280.
export const TILE_RATIO = 1.26;
export function photoTileSize(screenWidth: number, gutter = 24, gap = 10, count = 4): { width: number; height: number } {
  const width = Math.max(120, Math.floor((screenWidth - gutter * 2 - gap) / 2));
  const oneRow = count <= 2;
  const height = Math.round(Math.max(170, Math.min(oneRow ? 280 : 240, width * (oneRow ? 1.5 : TILE_RATIO))));
  return { width, height };
}

// Once one tile is picked the others step back: dimmed to 0.28 and a touch
// smaller, so the choice reads at a glance (film.src.js, "2. quiz").
export const TILE_DIM = { opacity: 0.28, scale: 0.97 } as const;
export function tileLook(on: boolean, anyOn: boolean): { opacity: number; scale: number } {
  return anyOn && !on ? { opacity: TILE_DIM.opacity, scale: TILE_DIM.scale } : { opacity: 1, scale: 1 };
}

// How long the picked tile is shown before the next question: long enough
// to see the tick spring in and the others step back. A plain choice moves
// on after 180 ms, as before.
export const PICK_WAIT = { plain: 180, photo: 380 } as const;

// The progress bar in segments, one per question: done, the one on screen,
// and the ones to come.
export type Segment = "done" | "now" | "next";
export function segments(index: number, total: number): Segment[] {
  const n = Math.max(1, Math.floor(total));
  return Array.from({ length: n }, (_, i) => (i < index ? "done" : i === index ? "now" : "next"));
}

// ---- The You tab: the light carried from the card to the medals --------

// The member card's band of light starts 350 ms after the tab opens and
// crosses in 1100 (src/MemberCard.tsx). As it leaves the card, it crosses
// each earned hours medal in turn, 140 ms apart.
export const MEDAL_SHINE = { after: 1250, gap: 140, cross: 520 } as const;
export function medalShineAt(order: number): number {
  return MEDAL_SHINE.after + Math.max(0, order) * MEDAL_SHINE.gap;
}

// ---- A friend's profile ----------------------------------------------

// The beats, in ms from the screen opening (film.src.js, "a starred
// player, on his own profile"): the ring closes over the reward time, the
// numbers count up over a second, the level pill pops in as the ring
// closes, the star arrives after it, pulses once more and glows.
export const PROFILE_BEATS = {
  ring: 1100,
  countFrom: 100,
  countFor: 1000,
  pill: 1000,
  star: 1370,
  starArrive: 450,
  pulse: 300,
  glowFrom: 1550,
  glowFor: 1450,
} as const;

// The pill on the ring: the level their training has earned.
export function levelPill(level: number): string {
  return `LVL ${Math.max(1, Math.floor(level))}`;
}

// The small gold words over the latest photo: "TRAINING · TODAY". The day
// is the post's own (YYYY-MM-DD), against today in the same form: Today,
// Yesterday, the weekday inside the week, else the date.
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function dayWord(day: string, today: string): string {
  const d = Date.parse(`${day}T00:00:00Z`);
  const t = Date.parse(`${today}T00:00:00Z`);
  if (Number.isNaN(d) || Number.isNaN(t)) return "";
  const ago = Math.round((t - d) / 86_400_000);
  if (ago <= 0) return "Today";
  if (ago === 1) return "Yesterday";
  const at = new Date(d);
  if (ago < 7) return DAYS[at.getUTCDay()];
  return `${MONTHS[at.getUTCMonth()]} ${at.getUTCDate()}`;
}

export function postStamp(kind: "training" | "gym", day: string, today: string, at?: string): string {
  const what = kind === "gym" ? "Gym" : "Training";
  const when = dayWord(day, today);
  const clock = postClock(at);
  return [what, when, clock].filter(Boolean).join(" · ");
}

// The time of day a photo was posted, New York time like the rest of the
// app's days: "6:42 PM". Nothing when the time is unknown (an older build
// of the server sends none), never a made-up time.
export function postClock(at?: string): string {
  if (!at) return "";
  const t = Date.parse(at);
  if (Number.isNaN(t)) return "";
  const s = new Date(t).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
  return s.replace(/\s+/g, " ").trim();
}

// The date and time on a photo in a profile's grid: "Today, 6:42 PM",
// "Mon, 6:42 PM", "Nov 24, 6:42 PM" (Nov 30 2026: "on the profile add
// dates and times to the training photos").
export function postWhen(day: string, today: string, at?: string): string {
  return [dayWord(day, today), postClock(at)].filter(Boolean).join(", ");
}

// The full date under a photo opened full screen: "Mon, Nov 24 at 6:42 PM".
export function postFullWhen(day: string, at?: string): string {
  const d = Date.parse(`${day}T00:00:00Z`);
  if (Number.isNaN(d)) return "";
  const on = new Date(d);
  const date = `${DAYS[on.getUTCDay()]}, ${MONTHS[on.getUTCMonth()]} ${on.getUTCDate()}`;
  const clock = postClock(at);
  return clock ? `${date} at ${clock}` : date;
}
