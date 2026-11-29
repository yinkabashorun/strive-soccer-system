// The session's moments, as the walkthrough film has them
// (marketing/app-redesign/film/film.src.js, scenes 6 to 8): the count-in,
// a drill ticked Done, and the finish. The beats, the shapes and the words,
// in one pure place (no react-native here), so the screen, the set timer and
// the tests read the same numbers.
//
// The few functions the animations call on every frame carry the "worklet"
// directive, so Reanimated runs them on the UI thread; in a test they are
// plain functions.

const out3 = (x: number) => 1 - Math.pow(1 - x, 3);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

// ---- The count-in (film scene 6) ---------------------------------------

// Milliseconds from the moment the session opens. The photo grows out of
// the session's card to the whole screen (grow), the words rise in
// (words), the ring fades up just before the 3 (ring), then 3, 2, 1 a step
// apart; each number lives for `number` and the ring fills a third with it.
export const COUNT_BEATS = { grow: 600, words: 650, wordsFor: 450, ring: 1350, first: 1450, step: 860, number: 820 } as const;

// Where the photo starts: the shape of the session's card on Home (14 in
// from each side, 452 tall, corners 30), so it reads as the card growing.
export const CARD_FROM = { side: 14, top: 100, height: 452, radius: 30 } as const;

// The film dims the photo to 0.42 of its brightness: black laid over it at
// the rest.
export const COUNT_DIM = 0.58;

// "Session 2 of 4", counted in the week's plan the way Home counts it; an
// extra session is just that.
export function countInEyebrow(sessions: { n: number; extra: boolean }[], n: number): string {
  const plan = sessions.filter((s) => !s.extra);
  const i = plan.findIndex((s) => s.n === n);
  if (i === -1) return "Extra session";
  return `Session ${i + 1} of ${plan.length}`;
}

// "4 drills · about 22 minutes. Grab your ball." From the session's own
// numbers; a session with no minutes on it says only the drills.
export function countInLine(drills: number, minutes: number): string {
  const d = `${drills} ${drills === 1 ? "drill" : "drills"}`;
  const m = Math.round(minutes);
  return m > 0 ? `${d} · about ${m} ${m === 1 ? "minute" : "minutes"}. Grab your ball.` : `${d}. Grab your ball.`;
}

// How full the gold ring stands once a number has landed: a third with the
// 3, two thirds with the 2, closed with the 1 (the film fills it as the
// count goes down, so it closes as the session starts).
export function countInRing(state: "intro" | 3 | 2 | 1 | "go"): number {
  if (state === "intro") return 0;
  if (state === "go") return 1;
  return (4 - state) / 3;
}

// One number of the count: in over the first 35% of its life, out over the
// rest, from 1.35 of its size down to 0.9. k runs 0 to 1.
export function numberLook(k: number): { opacity: number; scale: number } {
  "worklet";
  const t = Math.max(0, Math.min(1, k));
  const opacity = t < 0.35 ? t / 0.35 : 1 - (t - 0.35) / 0.65;
  return { opacity, scale: 1.35 + (0.9 - 1.35) * (1 - Math.pow(1 - t, 3)) };
}

// ---- A drill ticked Done (film scene 7) --------------------------------

// The Done button shows its check for `check`, popping 3% over `pop`; then
// the drill slides out 40 points to the left, and the next one comes in 40
// points from the right a moment later.
export const DONE_BEATS = { check: 440, pop: 380, out: 220, inDelay: 160, in: 360, slide: 40 } as const;

export function popScale(k: number): number {
  "worklet";
  return 1 + 0.03 * Math.sin(Math.PI * Math.max(0, Math.min(1, k)));
}

// ---- The set timer (film scene 7, the sheet) ---------------------------

// The sheet rises over `up` and drops back over `down`; the number grows to
// `beat` of its size on each of the last three seconds; all sets done
// closes the ring over `close`.
export const TIMER_BEATS = { up: 500, down: 450, beat: 1.07, close: 600 } as const;

// Where the timer's ring stands and where it runs to, worked out when a
// step starts, pauses or resumes: from the share of the step still left,
// down to empty over exactly the seconds left. Paused, it holds. A step the
// coach did not time (counted reps, between sets) shows it empty; all sets
// done shows it closed.
export function timerRingTarget(
  phase: "ready" | "work" | "rest" | "between" | "done",
  total: number | null,
  left: number | null,
  paused: boolean
): { from: number; to: number; ms: number } {
  if (phase === "done") return { from: 1, to: 1, ms: 0 };
  if (!total || total <= 0 || left === null) return { from: 0, to: 0, ms: 0 };
  const f = clamp01(left / total);
  if (paused) return { from: f, to: f, ms: 0 };
  return { from: f, to: 0, ms: Math.max(0, Math.round(left * 1000)) };
}

// ---- The finish (film scene 8) -----------------------------------------

// Milliseconds from the moment the finish opens. The ring closes over
// `ring`; as it closes it pulses to 1.05 and the flecks burst; the title
// and the numbers rise, the medal row overshoots in, then the button.
export const FINISH_BEATS = {
  ring: 1100,
  pulse: 1100,
  pulseFor: 500,
  burst: 1100,
  burstFor: 1200,
  title: 1300,
  stats: 1460,
  medal: 1700,
  medalFor: 600,
  cta: 2000,
} as const;

export function pulseScale(k: number): number {
  "worklet";
  return 1 + 0.05 * Math.sin(Math.PI * Math.max(0, Math.min(1, k)));
}

// The eight metal flecks of the film's finish, in its own sizes: they fly
// out of the ring's centre to three lengths (150, 178 and 206 points),
// spinning, in for the first quarter and fading after.
export const BURST_FLECKS = [
  { w: 6, h: 14, round: false },
  { w: 5, h: 12, round: false },
  { w: 4, h: 10, round: false },
  { w: 6, h: 6, round: true },
  { w: 5, h: 5, round: true },
  { w: 4, h: 11, round: false },
  { w: 5, h: 12, round: false },
  { w: 6, h: 6, round: true },
] as const;

export function fleckAt(i: number, k: number): { x: number; y: number; opacity: number; rotate: number } {
  "worklet";
  const t = Math.max(0, Math.min(1, k));
  const angle = (i / 8) * Math.PI * 2 + 0.3;
  const far = (150 + (i % 3) * 28) * (1 - Math.pow(1 - t, 3));
  const opacity = t <= 0 ? 0 : t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75;
  return { x: Math.cos(angle) * far, y: Math.sin(angle) * far, opacity, rotate: i * 50 * t };
}

// The minutes counting up while the ring closes.
export function finishCount(total: number, k: number): number {
  return Math.round(Math.max(0, total) * out3(clamp01(k)));
}

// A soft tick under the count as it climbs: never closer than this, so a
// big number does not buzz.
export const TICK_EVERY_MS = 70;

// "38 minutes", "1 hour", "2 hours 5 minutes": the whole words.
export function durationWords(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const r = m % 60;
  const hours = h ? `${h} ${h === 1 ? "hour" : "hours"}` : "";
  const mins = r || !h ? `${r} ${r === 1 ? "minute" : "minutes"}` : "";
  return [hours, mins].filter(Boolean).join(" ");
}

const WORDS = ["", "One", "Two", "Three", "Four", "Five"];
// Sessions like this one, at most this many, are worth saying.
export const SESSIONS_WORTH_SAYING = 5;

// Under the next medal: how far it is, and, when this session's own minutes
// make it a short way, how many more sessions like this one get there. It
// is worked out from nothing but those two numbers, so it is always true of
// a session like the one just finished.
export function medalAwayLine(minutesAway: number, sessionMinutes: number): string {
  const away = `${durationWords(minutesAway)} away.`;
  if (!(sessionMinutes >= 1) || !(minutesAway >= 1)) return away;
  const n = Math.ceil(minutesAway / sessionMinutes);
  if (n > SESSIONS_WORTH_SAYING) return away;
  return n === 1 ? `${away} One more session like this one gets you there.` : `${away} ${WORDS[n]} more sessions like this one get you there.`;
}
