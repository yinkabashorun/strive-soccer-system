// Numbers that count up, rows that rise and dots that pop, in front of the
// player (the walkthrough film, marketing/app-redesign/film/film.src.js).
// Pure: no React Native in here, tested in tests/logic.test.ts.
//
// The film counts every number from 0 when a screen opens, the friends
// board rises a row at a time, a row that passes a friend lights up gold,
// and on Home after a session the ring fills, the time counts and the done
// dot pops. The timings live here so the screens and the tests share them.

const clamp = (k: number) => (k <= 0 || Number.isNaN(k) ? 0 : k >= 1 ? 1 : k);

// The film's out-cubic: fast at the start, settling into the number.
export const easeOut3 = (k: number): number => 1 - Math.pow(1 - clamp(k), 3);

// The film's overshoot (film.src.js `back`): 0 to a touch past 1, then 1.
export const overshoot = (k: number): number => {
  const x = clamp(k);
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

// Where a count stands `elapsed` ms after it began, counting from `from` to
// `to` over `ms`, starting `delay` ms in. Whole minutes only.
export function countValue(from: number, to: number, elapsed: number, ms: number, delay = 0): number {
  if (!(ms > 0)) return Math.round(to);
  return Math.round(from + (to - from) * easeOut3((elapsed - delay) / ms));
}

export function countDone(elapsed: number, ms: number, delay = 0): boolean {
  return !(ms > 0) || elapsed - delay >= ms;
}

// ---- The friends board (film.src.js, the leaderboard, 65.0 s on) ------

export const BOARD_MOTION = {
  // each row rises, this long, one after another (Reanimated's FadeInDown
  // rises 25 points, the film's 22: its own value is kept, since a custom
  // start collapsed the rows in the web preview)
  riseMs: 450,
  stepMs: 100,
  // a row's time starts counting a beat after the row starts to rise
  countAfterMs: 100,
  countMs: 1200,
  // the gold wash on your own row when you pass a friend
  glowMs: 1200,
  glowAlpha: 0.18,
  // a long board never keeps the last rows waiting
  maxSteps: 8,
} as const;

// When row `i` starts to rise.
export function boardRowDelay(i: number): number {
  const step = Math.max(0, Math.min(BOARD_MOTION.maxSteps, Math.floor(i)));
  return step * BOARD_MOTION.stepMs;
}

// When row `i`'s time starts to count.
export function boardCountDelay(i: number): number {
  return boardRowDelay(i) + BOARD_MOTION.countAfterMs;
}

// The gold wash on your row, `elapsed` ms after you passed a friend: a
// sine that comes up and goes again (the film's rgba(200,168,88,.18 * g)).
export function passGlow(elapsed: number): number {
  const k = elapsed / BOARD_MOTION.glowMs;
  if (!(k > 0) || k >= 1) return 0;
  return BOARD_MOTION.glowAlpha * Math.sin(Math.PI * k);
}

// Your own place on the board went UP (a smaller number). Going down, or
// the first look at the board, is nothing.
export function placeRose(before: number | null | undefined, now: number | null | undefined): boolean {
  return typeof before === "number" && typeof now === "number" && now < before;
}

// ---- Home after a session (film.src.js homeState, 42.2 s on) ----------

export const HOME_MOTION = {
  ringMs: 900,
  countMs: 800,
  popMs: 520,
} as const;

// Which sessions are done, as one word ("1,3"), so a screen can hold it
// until the player is looking and compare it with what was on screen.
export function doneKey(sessions: readonly { n: number; complete: boolean; extra?: boolean }[]): string {
  return sessions
    .filter((s) => s.complete && !s.extra)
    .map((s) => s.n)
    .sort((a, b) => a - b)
    .join(",");
}

export function doneSet(key: string | null | undefined): number[] {
  if (!key) return [];
  return key
    .split(",")
    .map(Number)
    .filter((n) => Number.isFinite(n));
}

// The sessions that are done now and were not on screen as done before:
// the dots that pop. Nothing pops on the first look (no "before").
export function newlyDone(before: string | null | undefined, now: string | null | undefined): number[] {
  if (before === undefined || before === null) return [];
  const was = new Set(doneSet(before));
  return doneSet(now).filter((n) => !was.has(n));
}
