// The drill bank for paying members (Coach Yinka, Nov 30 2026: "the drill
// bank ... adds a lot of value for the players who are paying ... nice and
// organized in the most helpful practical way").
//
// Every active, filmed drill in the bank, for a member to browse, watch,
// read and train. Pure, so what the phone shows is held by
// tests/drill-bank.test.ts; the route (app/api/app/drills) only reads.
//
//   - grouped by area, in the players' own words (PICK_GROUPS, the same
//     areas Extra Work uses), with the warm-ups last
//   - course drills are in it: a member has every course
//   - inside an area: easier first (level 1, 2, 3, then drills with no
//     level), then the bank's own order
//   - fits: the player's setup allows it (wall, goal, the room), the
//     course-offer rule left out, so a course drill is shown as one they
//     can do wherever they train
//   - trainable: "Train this drill" builds a session of it. That is the
//     very rule picking extra work uses (isPickable), so the server that
//     builds the session never refuses what the screen offered. When it is
//     not trainable, why says so in one plain line.

import { drillPoster } from "./drill-poster";
import { stripLabel } from "./courses";
import { drillFitsPlayer, isOffered, isSkillPillar, type PlayerEnv } from "./bank-conform";
import { isPickable, pickBookendsLine, PICK_GROUPS } from "./extra-pick";
import { PLYO_PILLAR, STRENGTH_PILLAR, type Drill } from "./types";
import type { AppBankDrill, AppBankGroup, AppDrillBank } from "./app-contract";
import { STRENGTH_AREA } from "./drill-bank-view";

export const WARM_UPS = { key: "warm_ups", label: "Warm-ups", pillar: PLYO_PILLAR } as const;

// Every area, in the order shown. Warm-ups go last: they open every
// session already, so they are the drills a player looks up least.
export const BANK_AREAS: { key: string; label: string; pillar: string }[] = [...PICK_GROUPS, WARM_UPS];

// The one line under a drill that cannot be trained on its own. Each is
// true of the drill and this player, nothing else.
export const BANK_WHY = {
  warmUp: "Every session starts with a warm-up like this one.",
  wall: "You need a wall for this one.",
  goal: "You need a goal for this one.",
  room: "This one needs more room than a few yards.",
  course: "This one belongs to a course. Work through it there, in Courses.",
} as const;

function cleanLevel(level: number | null | undefined): 1 | 2 | 3 | null {
  return level === 1 || level === 2 || level === 3 ? level : null;
}

// The small words beside a drill, from what it needs.
export function bankTags(d: Drill): string[] {
  const tags: string[] = [];
  if (d.small_space) tags.push("Few yards");
  if (d.needs_wall) tags.push("Wall");
  if (d.needs_goal) tags.push("Goal");
  return tags;
}

// Setup only: a wall, a goal, the room. Whether a coach offered a course
// drill to this player is not part of it.
export function bankFits(d: Drill, env: PlayerEnv | null | undefined): boolean {
  return drillFitsPlayer({ ...d, opt_in: false }, env);
}

export function bankWhy(d: Drill, env: PlayerEnv | null | undefined): string | null {
  if (isPickable(d, env)) return null;
  if (d.pillar === PLYO_PILLAR) return BANK_WHY.warmUp;
  if (d.needs_wall && env?.has_wall !== true) return BANK_WHY.wall;
  if (d.needs_goal && env?.has_goal !== true) return BANK_WHY.goal;
  if (env?.space === "tight" && isSkillPillar(d.pillar) && !d.small_space) return BANK_WHY.room;
  if (d.opt_in && !isOffered(d, env)) return BANK_WHY.course;
  return null;
}

function inBank(d: Drill): boolean {
  return d.active !== false && Boolean(d.video_url) && BANK_AREAS.some((a) => a.pillar === d.pillar);
}

// Easier first, then the bank's own order; a drill with no level after.
export function byLevel(a: Drill, b: Drill): number {
  const la = cleanLevel(a.level) ?? 9;
  const lb = cleanLevel(b.level) ?? 9;
  return la - lb || a.sort - b.sort || a.title.localeCompare(b.title);
}

export function bankDrill(
  d: Drill,
  areaKey: string,
  env: PlayerEnv | null | undefined,
  doneDrillIds: ReadonlySet<string>,
  media: (src: string | null) => string | null = (s) => s
): AppBankDrill {
  const trainable = isPickable(d, env);
  return {
    id: d.id,
    title: stripLabel(d.title),
    area: areaKey,
    minutes: d.minutes,
    reps: (d.reps ?? "").trim(),
    how: (d.how ?? "").trim(),
    cues: (d.cues ?? "").trim(),
    harder: d.harder?.trim() ? d.harder.trim() : null,
    level: cleanLevel(d.level),
    tags: bankTags(d),
    poster: media(drillPoster(d.video_url)),
    video: media(d.video_url || null),
    fits: bankFits(d, env),
    trainable,
    why: trainable ? null : bankWhy(d, env),
    doneBefore: doneDrillIds.has(d.id),
  };
}

export function drillBankGroups(
  bank: Drill[],
  env: PlayerEnv | null | undefined,
  doneDrillIds: ReadonlySet<string> = new Set(),
  media?: (src: string | null) => string | null
): AppBankGroup[] {
  const filmed = bank.filter(inBank);
  return BANK_AREAS.map((a) => ({
    key: a.key,
    label: a.label,
    drills: filmed
      .filter((d) => d.pillar === a.pillar)
      .sort(byLevel)
      .map((d) => bankDrill(d, a.key, env, doneDrillIds, media)),
  })).filter((g) => g.drills.length > 0);
}

// What a drill trained on its own is built into (the same session the
// picker builds): the warm-up first, and when the player's plan calls for
// strength and a finisher fits them (finisherAdded, worked out by the
// route with the picker's own rule), a finisher last unless the drill is
// a strength drill itself.
export function drillBankPayload(opts: {
  bank: Drill[];
  env: PlayerEnv | null | undefined;
  doneDrillIds?: ReadonlySet<string>;
  finisherAdded: boolean;
  media?: (src: string | null) => string | null;
}): AppDrillBank {
  const warmUp = opts.bank.some((d) => d.pillar === PLYO_PILLAR && d.active !== false && Boolean(d.video_url));
  return {
    groups: drillBankGroups(opts.bank, opts.env, opts.doneDrillIds, opts.media),
    bookends: {
      skill: pickBookendsLine({ warmUp, finisherAdded: opts.finisherAdded }),
      strength: pickBookendsLine({ warmUp, finisherAdded: false }),
    },
  };
}

export function isStrengthArea(areaKey: string): boolean {
  return areaKey === STRENGTH_AREA && PICK_GROUPS.some((g) => g.key === areaKey && g.pillar === STRENGTH_PILLAR);
}
