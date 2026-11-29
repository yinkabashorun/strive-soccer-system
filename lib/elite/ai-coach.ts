// Strive Elite AI coaching engine.
//
// Turns a coach's plain-English session notes into a structured WEEKLY plan:
// four training sessions (each starting with a plyometric warm-up, added
// automatically), plus a parent update, player summary, progress updates,
// and next week's objectives. Uses Claude when ANTHROPIC_API_KEY is set;
// otherwise a deterministic fallback keeps it fully functional.

import Anthropic from "@anthropic-ai/sdk";
import { playerFocus, weekFocusLine } from "./text";
import { areaName } from "./time-trained";
import {
  PLYO_PILLAR,
  PROGRESS_METRICS,
  type Drill,
  type GeneratedPlan,
  type GeneratedSession,
  type Player,
} from "./types";
import { sessionsFor, sessionsWord } from "./training";
import {
  conformSessionsToBank,
  type TemplateContext,
  isStrengthTitle,
  offeredBank,
  skillBank,
  strengthRequired,
  type StrengthMode,
} from "./bank-conform";
import type { ProgramWeek } from "./program";
import { EmptyBankError, methodologyContext } from "./methodology";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-4-8";

export function isAnthropicConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

let _client: Anthropic | null = null;
function client() {
  if (!isAnthropicConfigured()) return null;
  if (!_client)
    _client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return _client;
}

// The system prompt is built per call so it always carries the coach's
// CURRENT drill bank (the AI composes strictly from it).
//
// COST AS THE APP GROWS (Coach Yinka, Nov 29 2026: "structure the training
// so it doesnt become super expensive as the app scales"). Three rules keep
// a member's week cheap whatever the member count:
//   1. Everything that is the same for every player (the methodology, the
//      drill bank, the voice, the shape) is the SYSTEM prompt, and nothing
//      about one player is in it: the player, the notes and the hard rules
//      for that player are the user message. The system prompt is marked
//      for the prompt cache (planCacheSystem), so the Sunday build pays for
//      it in full once and then about a tenth for every other player built
//      within five minutes (the builder runs players one after another).
//      There are two copies at most: four sessions and six.
//   2. The model writes only what is the player's own: which bank drills,
//      the sets and minutes, and the week's words. A drill's setup and cues
//      come from the bank (bank-conform.ts fromBank), the coach's own words
//      that match the drill's video, so they are never paid for twice.
//   3. Every call logs what it cost in tokens, cached and not
//      ([strive-ai] usage), so the bill can be read from the logs.
const buildSystem = (bank: Drill[] | undefined, n: number) => `You are the head of player development for Strive Soccer FC, a
premium youth soccer program.

${methodologyContext(bank, { sessionsPerWeek: n })}

A coach gives you raw notes from a 1-on-1 session. You turn them into a
structured WEEKLY at-home plan the player follows on their own, plus a warm,
clear update for the parent. Every plan MUST follow the Strive methodology above.

The week is ${sessionsWord(n).toUpperCase()} sessions (the player trains ${sessionsWord(n)} times that week). Each
session is about 40 MINUTES of work. A plyometric warm-up (~10 minutes) is
added to every session automatically, so give EXACTLY 3 skill drills per
session and size their minutes so the warm-up plus your three drills totals
about 40 minutes (roughly 10 minutes each). Focused drills, done with
intent. Do NOT include a warm-up; only give the 3 skill drills, plus at most
ONE strengthening finisher as the session's last drill when the
STRENGTHENING FINISHERS rules in the methodology call for it.

Voice:
- Confident, direct, encouraging. Never corny. No emoji. No exclamation marks.
- Parent update: warm and specific, celebrates real progress, plain English.
- Player summary: motivating, second person ("you"), short.
- Drills: concrete and doable solo with a ball and a small open space
  (driveway, backyard, garage, park), with clear rep counts a young player
  can follow on their own. Never prescribe furniture or improvised household
  equipment. Every drill must sound like it came from a professional program.
- These are competitive players. Nothing that would look out of place at an
  academy session: no jogging to collect, no remedial pace, no busywork.
  Frame every drill in game terms (cones are defenders, gaps are passing
  lanes, sprints chase real balls) and make the rep demand match a serious
  player's level.

The seven development pillars you may rate are exactly:
Ball Mastery, Weak Foot, Passing, Scanning, Decision Making, Confidence, Speed.

Return ONLY valid JSON, no prose, matching this shape:
{
  "weekly_focus": "ONE short line written TO THE PLAYER, 10 words at most, in words a 13 year old would say, naming what this week goes after. Like 'This week goes after your weak foot.' or 'This week is first touch and quick feet.'",
  "sessions": [
    { "title": "Session 1: short label",
      "drills": [ { "title": "the bank title, character for character", "reps": "real sets and reps like '3 x 20 each foot' or '4 x 45 sec', NEVER a bare duration", "minutes": 10 } ] }
  ],
  "parent_update": "2-4 sentences the coach can copy and paste directly into a text message to the parent. First person, the coach's voice ('I saw', 'this week I have him working on'). Refer to the player by first name. No greeting, no sign-off, no app jargon. It must read like a coach texting a parent, not a system summary.",
  "player_summary": "2-3 sentences to the player, second person",
  "progress_updates": [ { "metric": "Scanning", "value": 72 } ],
  "next_week_objectives": [ "plain coach language, like 'get more comfortable finishing with the left foot' or 'keep the head up before the first touch', never a percentage, a measurement, or performance-metric jargon like 'X% accuracy at Y yards'. This is what YOU look at to plan next week, not a stat line." ]
}
Rules:
- EXACTLY ${n} sessions. EXACTLY 3 skill drills each (no warm-ups; added
  automatically), plus an optional strengthening finisher LAST, per the
  methodology. Each session ~40 minutes total including the ~10-min warm-up.
- minutes: an integer per drill (8-15), so the three drills sum to ~30 minutes.
- TIMING MUST ADD UP. minutes = work time + rest between sets + setup, and the
  reps string must fill that time. 4 x 45 sec of work with 45 sec rests is
  6 minutes, not 10. If a drill is 10 minutes, prescribe enough sets to fill
  it (e.g. "6 x 60 sec on, 40 sec off") and bake the rest into the reps
  string. Short-burst speed work needs long recoveries spelled out
  ("8 sprints, walk back for full recovery"). Never pair a 3-minute
  prescription with a 10-minute drill.
- Write ONLY title, reps and minutes for a drill. The drill's setup and
  cues come from the drill bank, in the coach's own words, to match its
  video: do not write them.
- weekly_focus is the first line the player reads when the week arrives,
  on their phone. One short sentence to them ("your"), 10 words at most.
  No colon, no list, no coach words ("pillars", "non-negotiable",
  "ruthless", "reset", "reps", "consistency"). Say the thing itself: their
  weak foot, their first touch, their 1v1 moves, their passing, their speed.
- progress_updates: only pillars the notes actually touched, value 0-100.
- next_week_objectives: 2-4 items, plain coach language only. NEVER a
  percentage, a distance, a measurement, or any performance-metric jargon
  ("90% one-touch accuracy at 3 yards" is banned - say "get more consistent
  with his first touch under pressure" instead). Nobody reading this wants
  a stat line, they want to know what you're working on next.
- parent_update and player_summary: never invent or assume ANYTHING about
  the player's life that isn't in the coach's notes or the player context
  given to you - no team situation, no starting spot, no tryouts, no
  teammates, no rivals, no competition, no assumed goal or motivation
  beyond what's actually listed. Stick to the training itself: what
  happened, what's next, how they're doing on the pillars. You don't know
  anything about their team.
- Write like a real coach texting his player: plain punctuation only. NEVER
  use an em dash (\u2014) anywhere. Use periods, commas, or colons instead.`;

// The system prompt as one text block marked for the prompt cache (5
// minute entry, the default). Prompt caching is generally available on the
// API; this SDK version types it only under beta, hence the cast.
export function planCacheSystem(text: string): Anthropic.TextBlockParam[] {
  return [{ type: "text", text, cache_control: { type: "ephemeral" } } as unknown as Anthropic.TextBlockParam];
}

// "in 1200 (cache write 0, cache read 9800) out 1450": what one call cost.
export function usageLine(usage: unknown): string {
  const u = (usage ?? {}) as Record<string, number | null | undefined>;
  const n = (k: string) => (typeof u[k] === "number" ? (u[k] as number) : 0);
  return `in ${n("input_tokens")} (cache write ${n("cache_creation_input_tokens")}, cache read ${n("cache_read_input_tokens")}) out ${n("output_tokens")}`;
}

function extractJSON<T>(raw: string): T | null {
  // Tolerates markdown fences (including an unclosed one from a truncated
  // response) and prose around the JSON; falls back to first-{ .. last-}.
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)(?:```|$)/);
  // Belt-and-suspenders: the prompt bans em dashes, but scrub any that slip
  // through so they never reach a player's screen.
  const body = (fenced ? fenced[1] : raw)
    .replace(/\s*—\s*/g, " - ")
    .trim();
  try {
    return JSON.parse(body) as T;
  } catch {
    const start = body.indexOf("{");
    const end = body.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(body.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

// The plan's own minutes for a drill, kept within reason. With none given
// there is NO made-up figure: the drill keeps the minutes its bank row
// carries (bank-conform.ts keepTailoring, then the publish gate).
function clampMin(v: unknown): number | undefined {
  if (v === null || v === undefined || v === "") return undefined;
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return undefined;
  return Math.max(5, Math.min(15, n));
}

// The coach's recorded plyo warm-ups (bank pillar "Plyo"), mapped to the
// homework drill shape. Empty when the bank has none - then a session has
// no warm-up row rather than an unfilmed one.
function plyosFrom(bank?: Drill[]) {
  return (bank ?? [])
    .filter((d) => d.pillar === PLYO_PILLAR)
    .map((d) => ({
      title: d.title,
      exercise: d.how,
      reps: d.reps,
      minutes: d.minutes,
      notes: d.cues || undefined,
    }));
}

// Normalizes to EXACTLY the player's session count (four In-Season, six
// Off-Season) and prepends the plyometric warm-up to each one - the
// plyo-first rule holds no matter what the AI returned.
function buildSessions(
  raw: GeneratedSession[] | undefined,
  focus: string,
  plyos: ReturnType<typeof plyosFrom> | undefined,
  count: number
): GeneratedSession[] {
  const src = Array.isArray(raw) ? raw : [];
  const out: GeneratedSession[] = [];
  // With more recorded warm-ups than sessions, start the rotation at a
  // different point each week so all of them get used over time.
  const spin =
    plyos && plyos.length > count
      ? Math.floor(Math.random() * plyos.length)
      : 0;
  for (let i = 0; i < count; i++) {
    const s = src[i];
    // Three focused skill drills per session (a ~40-minute session with
    // the auto-added ~10-min warm-up).
    // Up to three skill drills, plus at most one strengthening finisher
    // (kept apart so it can never eat a skill slot and always goes last).
    const listed = (s?.drills ?? []).filter((d) => d && d.title);
    const finisher = listed.find((d) => isStrengthTitle(String(d.title)));
    let skills = listed
      .filter((d) => !isStrengthTitle(String(d.title)))
      .slice(0, 3)
      .concat(finisher ? [finisher] : [])
      .map((d) => {
        const rawReps = String(d.reps ?? "").trim();
        // The minutes chip already shows duration; a reps value that is
        // just "10 min" adds nothing, so drop it (the chip hides when empty).
        const reps = /^\d+\s*min(ute)?s?$/i.test(rawReps) ? "" : rawReps;
        return {
          title: String(d.title),
          exercise: String(d.exercise ?? ""),
          reps,
          minutes: clampMin(d.minutes),
          notes: d.notes ? String(d.notes) : undefined,
        };
      });
    // Thin or empty sessions are filled from the FILMED bank by
    // conformSessionsToBank (bank-conform.ts) - never by invented padding
    // drills ("Apply under pressure", "Focus block"), which used to be
    // written here and reached real players with no video.
    out.push({
      title: s?.title?.trim() || `Session ${i + 1}`,
      // Recorded bank plyos are single exercises (~4 min each), so a session
      // opens with TWO back to back for a real ~8-minute warm-up block when
      // the bank has enough, one when it has one, none when it has none.
      // There is no built-in warm-up list anymore.
      drills: [
        ...(plyos && plyos.length >= 2
          ? [
              { ...plyos[(spin + 2 * i) % plyos.length] },
              { ...plyos[(spin + 2 * i + 1) % plyos.length] },
            ]
          : plyos && plyos.length === 1
            ? [{ ...plyos[0] }]
            : []),
        ...skills,
      ],
    });
  }
  return out;
}

// Guarantees a value reads as a complete, standalone sentence - a trailing
// period, question mark, or exclamation point. weekly_focus is written into
// SMS/email templates that continue the sentence after it (real bug, Sept
// 30 2026: "This week is built around Lock in the first touch and force
// the right foot to earn its keep.." - the AI's own sentence already ended
// in a period, then the template appended a second one, and the fragment
// read as a run-on with no clean break). Ending punctuation alone doesn't
// fix a template that assumes a lowercase noun phrase, but it's the one
// guarantee sanitize() can make for every consumer at once - the templates
// themselves were fixed separately to build around a complete sentence
// instead of continuing it.
function sanitize(
  plan: Partial<GeneratedPlan>,
  player?: Player,
  bank?: Drill[],
  strength: StrengthMode = "optional",
  tpl?: TemplateContext,
  program?: ProgramWeek | null
): GeneratedPlan {
  const validMetrics = new Set(PROGRESS_METRICS as readonly string[]);
  // One short line the player reads (text.ts playerFocus): whatever wrote
  // it, it is one sentence, with no list, at most FOCUS_MAX characters.
  const weekly_focus = playerFocus(plan.weekly_focus ?? "");
  // Build, then CONFORM: after this line every drill in the plan is a bank
  // drill by exact title, or has been replaced by one, and every session
  // is filled to three skill drills from the bank.
  const n = sessionsFor(player?.training_load);
  const sessions = conformSessionsToBank(
    buildSessions(plan.sessions, weekly_focus, plyosFrom(bank), n),
    bank,
    player,
    weekly_focus,
    strength,
    tpl,
    program
  );
  return {
    weekly_focus,
    sessions,
    parent_update:
      plan.parent_update?.trim() ||
      `${player?.full_name ?? "Your player"} put in strong work this session and has a clear ${sessionsWord(n)}-session plan for the week ahead.`,
    player_summary:
      plan.player_summary?.trim() ||
      `Great session. Hit all ${sessionsWord(n)} sessions this week, start each one with your plyometrics, and you'll feel the difference.`,
    progress_updates: (plan.progress_updates ?? [])
      .filter((p) => p && validMetrics.has(p.metric))
      .map((p) => ({
        metric: p.metric,
        value: Math.max(0, Math.min(100, Math.round(Number(p.value) || 0))),
      })),
    next_week_objectives: (plan.next_week_objectives ?? [])
      .filter(Boolean)
      .slice(0, 4),
  };
}

function titleCase(s: string): string {
  const t = s.trim().replace(/[.:;]+$/, "");
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}

// Deterministic fallback when the AI can't run. HARD RULE: nothing the
// coach typed may appear in any player-visible field — the notes are used
// ONLY to pick which pillars to train. Drills come verbatim from the
// coach's drill bank (or the built-in library when no bank is passed), so
// the week is generic but always real.
function fallbackPlan(
  notes: string,
  player?: Player,
  bank?: Drill[],
  strength: StrengthMode = "optional",
  tpl?: TemplateContext,
  program?: ProgramWeek | null
): GeneratedPlan {
  const haystack = `${notes}\n${(player?.weaknesses ?? []).join("\n")}`.toLowerCase();
  const PILLAR_HINTS: [RegExp, (typeof PROGRESS_METRICS)[number]][] = [
    [/touch|control|mastery|dribbl/, "Ball Mastery"],
    [/scan|head up|shoulder|awareness/, "Scanning"],
    [/weak foot|left foot|right foot|both feet/, "Weak Foot"],
    [/pass/, "Passing"],
    [/decision|choice|pressure|composure/, "Decision Making"],
    [/confiden|brave|fear|1v1|take.?on/, "Confidence"],
    [/speed|quick|fast|explos|strong|stab|agil/, "Speed"],
  ];
  // One pillar per session, three bank drills each (cycling if short).
  // Wall drills only go to players who told us they have a wall.
  // Filmed bank only. No bank, no plan - same rule as the AI path.
  // Course drills (040) are never skill drills: the slot after the warm-up
  // places the offered ones in conformSessionsToBank, not the pillar days.
  if (!bank || skillBank(bank).length === 0) throw new EmptyBankError();
  const bankFor = (pillar: string) =>
    skillBank(bank)
      .filter((d) => d.pillar === pillar)
      .map((d) => ({ title: d.title, how: d.how, reps: d.reps, minutes: d.minutes, cues: d.cues || undefined, needsWall: d.needs_wall, needsGoal: Boolean(d.needs_goal) }));
  // Wall and goal rules (019 / 042): the same two gates bank-conform applies.
  const canDo = (d: { needsWall: boolean; needsGoal: boolean }) =>
    (!d.needsWall || player?.has_wall === true) && (!d.needsGoal || player?.has_goal === true);
  // A pillar is only schedulable when the bank actually has drills the
  // player can do (wall and goal rules included).
  const usable = (pillar: string) => bankFor(pillar).some(canDo);

  const n = sessionsFor(player?.training_load);
  const picked: (typeof PROGRESS_METRICS)[number][] = [];
  for (const [re, pillar] of PILLAR_HINTS) {
    // Passing is wall-only: a player with no wall trains it in coached
    // sessions, so the pillar never becomes an at-home day for them.
    if (pillar === "Passing" && player?.has_wall !== true) continue;
    if (!usable(pillar)) continue;
    if (re.test(haystack) && !picked.includes(pillar)) picked.push(pillar);
  }
  for (const fill of [
    "Ball Mastery",
    "Scanning",
    "Decision Making",
    "Confidence",
    "Weak Foot",
    "Speed",
  ] as const) {
    if (picked.length >= n) break;
    if (!picked.includes(fill) && usable(fill)) picked.push(fill);
  }
  const pillars = picked.slice(0, n);
  // A thin bank can leave fewer usable pillars than sessions: repeat real
  // pillar days rather than padding the week with filler.
  for (let i = 0; pillars.length > 0 && pillars.length < n; i++) {
    pillars.push(pillars[i % picked.length]);
  }
  const sessions: GeneratedSession[] = pillars.map((pillar) => {
    const usableLib = bankFor(pillar).filter(canDo);
    // Wall-day rule: a session is all-wall or wall-free, never a mix - the
    // trip to the wall has to pay for a full session. Use whichever pure
    // side of the pillar has more drills.
    const wallLib = usableLib.filter((d) => d.needsWall);
    const dryLib = usableLib.filter((d) => !d.needsWall);
    const library =
      wallLib.length > dryLib.length ? wallLib : dryLib.length ? dryLib : usableLib;
    const drills = Array.from({ length: Math.min(3, library.length) }, (_, d) => {
      const src = library[d];
      return { title: src.title, exercise: src.how, reps: src.reps, minutes: src.minutes, notes: src.cues };
    });
    return { title: `${pillar} day`, drills };
  });

  const names = pillars.map((p) => p.toLowerCase());
  // A program week names its focus (065); the sessions are rebuilt around
  // it by conformSessionsToBank either way.
  // The line the player reads, in their words for each area (text.ts).
  const focus = program ? weekFocusLine([program.focusName]) : weekFocusLine(pillars.map((p) => areaName(p)));

  return sanitize(
    {
      weekly_focus: focus,
      sessions,
      parent_update: `I've built ${player?.full_name?.split(" ")[0] ?? "your player"}'s full training week: ${sessionsWord(n)} at-home sessions built on ${names.join(", ")}, each opening with a plyometric warm-up. It's all in the app, and I'll be watching what gets completed.`,
      player_summary:
        `${sessionsWord(n)[0].toUpperCase()}${sessionsWord(n).slice(1)} sessions this week. Start each one with your plyometrics and attack every rep.`,
      progress_updates: [],
      next_week_objectives: [
        `Complete all ${sessionsWord(n)} sessions`,
        `Sharpen ${names[0]}`,
        "Start every session with the plyo warm-up",
      ],
    },
    player,
    bank,
    strength,
    tpl,
    program
  );
}

export async function generatePlanFromNotes(
  notes: string,
  player?: Player,
  memory?: string,
  bank?: Drill[], // the coach's drill bank; composition is restricted to it
  tpl?: TemplateContext, // (035) few-yards templates + usage; set only for a tight-space player
  program?: ProgramWeek | null // (065) the 3-month program's week, when the player has one
): Promise<{
  plan: GeneratedPlan;
  source: "ai" | "fallback";
  reason?: string; // human-readable cause shown to the coach
  reasonKind?: "no_key" | "parse" | "api_error"; // drives the banner's advice
}> {
  // Course drills (040): an opt-in drill is on this player's menu only if
  // the coach offered it to them. Filtered here, once, so the prompt, the
  // fallback and sanitize() all compose from the same bank.
  bank = bank ? offeredBank(bank, player, program) : bank;
  // Strengthening finisher rule for this week: required in every session
  // when the notes or the player's memory (coach note, call notes,
  // check-in) say injury / rehab / core / hip / strength; else the AI's
  // call. Enforced on the output by conformSessionsToBank either way.
  const strength: StrengthMode =
    program?.strength || strengthRequired(`${notes}\n${memory ?? ""}\n${player?.coach_memory ?? ""}`)
      ? "required"
      : "optional";
  const c = client();
  if (!c)
    return {
      plan: fallbackPlan(notes, player, bank, strength, tpl, program),
      source: "fallback",
      reason: "no_key",
      reasonKind: "no_key",
    };

  try {
    // What this player can actually train with. Unknown (pre-019 intake)
    // is treated as having neither, so drills always make sense.
    const n = sessionsFor(player?.training_load);
    const env = player
      ? `TRAINING ENVIRONMENT (hard constraint): ${
          player.space === "tight"
            ? "TIGHT SPACE: a ball and a few yards, nothing else. ONLY drills marked [small space] in the bank. No wall, no long cone layouts. "
            : ""
        }${
          player.has_wall
            ? "HAS a wall to pass against (garage door, brick wall, or fence). Rebound and wall-passing drills are allowed."
            : "NO wall available. NEVER prescribe rebound, wall-pass, or wall-return drills of any kind. Passing cannot be trained properly solo without a wall, so do NOT build passing-focused drills or sessions for this player. Train other pillars; their passing work happens in coached sessions."
        } ${
          player.has_goal
            ? "HAS a goal to shoot at. Finishing drills at a real goal are allowed."
            : "NO goal available. Never prescribe shooting at a goal or net; strikes go at a target like a cone, a shoe, or a fence line."
        }`
      : "";
    const context = player
      ? `Player: ${player.full_name}, age ${player.age}, ${player.position}, level ${player.level}. Current goals: ${player.goals.join("; ") || "n/a"}. Known weaknesses: ${player.weaknesses.join("; ") || "n/a"}.\n${env}`
      : "";
    const memoryBlock = memory?.trim() ? `\n\n${memory.trim()}` : "";
    // Few-yards players (035): the sessions are the coach's templates and
    // will replace whatever is generated; the AI's job is the focus, the
    // parent text and the player summary around them.
    const templateBlock =
      player?.space === "tight" && tpl && tpl.templates.length
        ? `\n\nFEW-YARDS SESSIONS (hard rule): this player's sessions are the coach's hand-built few-yards templates and will be used as written: ${tpl.templates
            .filter((t) => t.active)
            .map((t) => `"${t.title}" (${t.drills.map((d) => d.title).join(", ")})`)
            .join("; ")}. Write the weekly focus, parent update and player summary around these drills. Still output the sessions field in the schema shape.`
        : "";
    const strengthBlock =
      strength === "required"
        ? "\n\nSTRENGTHENING THIS WEEK (hard rule): the notes or the coach's memory mention an injury, rehab, core, hip or strength work, so END EVERY SESSION with exactly one strengthening finisher from the bank's finisher list, and keep the skill drills and player summary consistent with whatever the injury rules out."
        : "";
    // Program week (065): the focus is fixed by the coach's 3-month plan.
    // The system places the focus drills; the plan's words follow it.
    const programBlock = program
      ? `\n\nPROGRAM FOCUS THIS WEEK (hard rule): this player is on a 3-month program and this week's focus is ${program.focusName} (month ${program.block}, ${program.weekInHalf === 1 ? "first" : "second"} week of this focus). In every session two of the three skill drills are ${program.focusName} drills, placed by the system from the bank; write ONE skill drill per session from a DIFFERENT area to keep the rest of the game moving, rotating the area across the sessions. Write the weekly focus, parent update and player summary around ${program.focusName}.${program.weekInHalf === 2 ? " It is the second week on this focus, so say the work steps up." : ""}`
      : "";
    const userMsg = `${context}${memoryBlock}${templateBlock}${strengthBlock}${programBlock}\n\nCoach's raw session notes:\n"""\n${notes}\n"""\n\nUsing everything you know about this player above, generate the ${sessionsWord(n)}-session weekly plan JSON now. Plan around their history, follow-through, trends, and the coach's note.`;

    // One attempt at a given output cap, with enough logging that a parse
    // failure is diagnosable from Vercel logs instead of guessed at.
    const attempt = async (maxTokens: number) => {
      const res = await c.messages.create({
        model: MODEL,
        max_tokens: maxTokens,
        system: planCacheSystem(buildSystem(bank, n)),
        messages: [{ role: "user", content: userMsg }],
      });
      console.log(`[strive-ai] usage ${usageLine(res.usage)}`);
      const text = res.content
        .map((b) => (b.type === "text" ? b.text : ""))
        .join("")
        .trim();
      console.log(
        `[strive-ai] model=${res.model} stop_reason=${res.stop_reason} max_tokens=${maxTokens} output_chars=${text.length}`
      );
      console.log(`[strive-ai] head: ${text.slice(0, 500)}`);
      console.log(`[strive-ai] tail: ${text.slice(-500)}`);
      return { stop: res.stop_reason, text };
    };

    let { stop, text } = await attempt(4096);
    let parsed = extractJSON<Partial<GeneratedPlan>>(text);
    if (!parsed || stop === "max_tokens") {
      // Truncated or malformed: one retry with double the room.
      console.log("[strive-ai] retrying: parse failed or hit max_tokens");
      ({ stop, text } = await attempt(8192));
      parsed = extractJSON<Partial<GeneratedPlan>>(text);
    }
    if (!parsed)
      return {
        plan: fallbackPlan(notes, player, bank, strength, tpl, program),
        source: "fallback",
        reason:
          stop === "max_tokens"
            ? "The plan came back longer than the output limit twice and got cut off. Trim the notes a little and generate again."
            : "The AI responded but the plan could not be read. Generate again; if it repeats, check the Vercel logs for [strive-ai] lines.",
        reasonKind: "parse",
      };
    return { plan: sanitize(parsed, player, bank, strength, tpl, program), source: "ai" };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message.slice(0, 200) : "unknown error";
    console.log(`[strive-ai] api error: ${msg}`);
    return {
      plan: fallbackPlan(notes, player, bank, strength, tpl, program),
      source: "fallback",
      reason: msg,
      reasonKind: "api_error",
    };
  }
}
