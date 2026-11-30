// What the phone's drill bank shows (mobile/app/drills), pure and shared
// with the site so tests/drill-bank.test.ts holds it: the words for a
// drill's level, and the list after the search, the area and "Only drills
// I can do". Imports types only, so the phone can share it.

import type { AppBankDrill, AppBankGroup } from "./app-contract";

// The key of the strength area (PICK_GROUPS): a strength drill trained on
// its own gets no finisher added after it.
export const STRENGTH_AREA = "strength";

export const LEVEL_WORDS: Record<1 | 2 | 3, string> = { 1: "Easier", 2: "Standard", 3: "Harder" };

export function levelWord(level: AppBankDrill["level"]): string | null {
  return level ? LEVEL_WORDS[level] : null;
}

// The small words on a row: the level first, then what the drill needs.
export function rowTags(d: Pick<AppBankDrill, "level" | "tags">): string[] {
  const word = levelWord(d.level);
  return word ? [word, ...d.tags] : [...d.tags];
}

// The one line under a drill's name in the list: how long, the level, what
// it needs, and whether it has been done before.
export function rowLine(d: Pick<AppBankDrill, "minutes" | "level" | "tags" | "doneBefore">): string {
  return [`${d.minutes} min`, ...rowTags(d), ...(d.doneBefore ? ["Done before"] : [])].join(" · ");
}

// "All" plus every area that has a drill, in the bank's order.
export const ALL_AREAS = "all";
export function areaChips(groups: AppBankGroup[]): { key: string; label: string }[] {
  return [{ key: ALL_AREAS, label: "All" }, ...groups.filter((g) => g.drills.length > 0).map((g) => ({ key: g.key, label: g.label }))];
}

function words(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, " ")
    .split(" ")
    .filter(Boolean);
}

// A drill matches when every word typed starts a word of its name or its
// area ("weak", "cruyff", "pass" all find what a player expects).
export function matchesSearch(d: Pick<AppBankDrill, "title">, areaLabel: string, query: string): boolean {
  const asked = words(query);
  if (asked.length === 0) return true;
  const own = [...words(d.title), ...words(areaLabel)];
  return asked.every((q) => own.some((w) => w.startsWith(q)));
}

export type BankFilter = { query: string; area: string; onlyFits: boolean };

export function filterBank(groups: AppBankGroup[], f: BankFilter): AppBankGroup[] {
  return groups
    .filter((g) => f.area === ALL_AREAS || g.key === f.area)
    .map((g) => ({
      ...g,
      drills: g.drills.filter((d) => (!f.onlyFits || d.fits) && matchesSearch(d, g.label, f.query)),
    }))
    .filter((g) => g.drills.length > 0);
}

// The count beside an area's name.
export function countLine(n: number): string {
  return n === 1 ? "1 drill" : `${n} drills`;
}

// What the list says when the search and the switch leave nothing.
export function emptyLine(f: BankFilter, hiddenByFit: number): string {
  if (f.onlyFits && hiddenByFit > 0) return "Nothing here fits your setup. Turn off Only drills I can do to see them all.";
  return f.query.trim() ? "No drill by that name. Try another word." : "No drills here yet.";
}

export function findDrill(groups: AppBankGroup[], id: string): { drill: AppBankDrill; areaLabel: string } | null {
  for (const g of groups) {
    const drill = g.drills.find((d) => d.id === id);
    if (drill) return { drill, areaLabel: g.label };
  }
  return null;
}
