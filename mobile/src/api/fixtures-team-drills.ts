import type { AppDrillBank } from "@shared/app-contract";
import {
  TEAM_DRILLS_MAX,
  TEAM_DRILLS_WORDS,
  allDrillsLine,
  doneLine,
  teamDrillsHeader,
  type AppTeamDrill,
  type AppTeamDrills,
  type AppTeamDrillsCoach,
} from "@shared/team-drills";

// TEAM DRILLS (117) in the example build. Coach Dana Reyes (made up) picked
// four drills from the bank for Cedar Run 08 Boys (made up).
//   ?state=official       Marcus plays for the team: "From Coach Dana" on Train
//   ?state=officialcoach  Marcus coaches it: the coach's week and the picker
//   any other state       no team drills: no card on Train
// Nothing is sent anywhere; Done and Save are kept in memory.
const TEAM_ID = "c-cedar-08";
const START = ["b-wf1", "b-bm4", "b-ps2", "b-st1"];
const live = { picked: [...START], done: new Set<string>() };

const PLAYERS = [
  { id: "k-1", name: "Diego R.", done: 4 },
  { id: "k-2", name: "Nico A.", done: 4 },
  { id: "k-3", name: "Jalen T.", done: 2 },
  { id: "k-4", name: "Theo W.", done: 1 },
  { id: "k-5", name: "Sam O.", done: 0 },
];

function bankDrills(bank: AppDrillBank) {
  return new Map(bank.groups.flatMap((g) => g.drills).map((d) => [d.id, d]));
}

function drills(bank: AppDrillBank): AppTeamDrill[] {
  const byId = bankDrills(bank);
  return live.picked.flatMap((id) => {
    const d = byId.get(id);
    if (!d) return [];
    const rowId = `td-${id}`;
    return [{ id: rowId, drillId: d.id, title: d.title, minutes: d.minutes, reps: d.reps, how: d.how, cues: d.cues, poster: d.poster, video: d.video, done: live.done.has(rowId) }];
  });
}

export function fixtureTeamDrills(state: string, query: string, method: string, body: unknown, bank: AppDrillBank): unknown {
  const b = (body ?? {}) as Record<string, unknown>;
  if (method === "GET" && !/(^|&)team=/.test(query)) {
    if (state !== "official") return { drills: null };
    const list = drills(bank);
    const doneCount = list.filter((d) => d.done).length;
    const card: AppTeamDrills = { teamId: TEAM_ID, teamName: "Cedar Run 08 Boys", header: teamDrillsHeader("Dana Reyes"), line: doneLine(doneCount, list.length), doneCount, drills: list };
    return { drills: list.length ? card : null };
  }
  if (method === "GET" && /(^|&)bank=1/.test(query)) return { bank };
  if (method === "GET") {
    const list = drills(bank);
    const total = list.length;
    const rows = PLAYERS.map((p) => {
      const done = Math.min(p.done, total);
      return { id: p.id, name: p.name, photo: null, done, total, all: total > 0 && done >= total, line: total ? `${done} of ${total}` : "" };
    });
    const allCount = rows.filter((r) => r.all).length;
    const coach: AppTeamDrillsCoach = {
      teamId: TEAM_ID,
      teamName: "Cedar Run 08 Boys",
      week: "2026-12-21",
      line: total ? allDrillsLine(allCount, rows.length) : TEAM_DRILLS_WORDS.coachNone,
      allCount,
      players: rows.length,
      drills: list.map(({ done: _d, ...d }, i) => ({ ...d, finished: rows.filter((r) => r.done > i).length })),
      rows,
    };
    return { coach };
  }
  if (b.do === "done") {
    if (typeof b.id === "string") live.done.add(b.id);
    const list = drills(bank);
    const doneCount = list.filter((d) => d.done).length;
    return { ok: true, added: doneCount === list.length ? 21 : null, clockRunning: false, doneCount, total: list.length };
  }
  if (b.do === "set") {
    const ids = Array.isArray(b.drillIds) ? b.drillIds.filter((x): x is string => typeof x === "string") : [];
    if (ids.length > TEAM_DRILLS_MAX) return { ok: false, error: TEAM_DRILLS_WORDS.tooMany };
    live.picked = ids;
    return { ok: true, line: ids.length ? TEAM_DRILLS_WORDS.saved : TEAM_DRILLS_WORDS.noneYet };
  }
  return { ok: true };
}
