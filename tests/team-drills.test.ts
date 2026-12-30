import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  TEAM_DRILLS_MAX,
  TEAM_DRILLS_WORDS,
  allDrillsLine,
  cleanDrillPick,
  doneLine,
  doneSeconds,
  finishLine,
  planTeamDrills,
  teamDrillsHeader,
  teamDrillsLogMinutes,
  teamDrillsWeek,
} from "@/lib/elite/team-drills";
import { teamDrillsLogId } from "@/lib/elite/team-drills-server";
import { KID_ROUTES } from "@/lib/elite/kid-mode";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

// COACH-ASSIGNED DRILLS FOR A TEAM (117, Dec 27 2026).
describe("team drills: the rules", () => {
  it("a coach picks up to 8 drills, each once, in order", () => {
    expect(TEAM_DRILLS_MAX).toBe(8);
    expect(cleanDrillPick([id(2), id(1), id(2)])).toEqual([id(2), id(1)]);
    expect(cleanDrillPick([])).toEqual([]);
    expect(cleanDrillPick(Array.from({ length: 9 }, (_, i) => id(i + 1)))).toBeNull();
    expect(cleanDrillPick(["not-an-id"])).toBeNull();
    expect(cleanDrillPick("x")).toBeNull();
  });

  it("the week is Monday to Sunday in New York", () => {
    expect(teamDrillsWeek("2026-12-27")).toBe("2026-12-21"); // a Sunday
    expect(teamDrillsWeek("2026-12-28")).toBe("2026-12-28"); // a Monday
  });

  it("saving a new list: takes drills off, keeps and reorders, adds; nothing is deleted", () => {
    const existing = [
      { id: "r1", drill_id: id(1), sort: 0, removed_at: null },
      { id: "r2", drill_id: id(2), sort: 1, removed_at: null },
      { id: "r3", drill_id: id(3), sort: 2, removed_at: "2026-12-22" },
    ];
    const plan = planTeamDrills(existing, [id(3), id(1), id(4)]);
    expect(plan.remove).toEqual(["r2"]);
    expect(plan.keep).toEqual([
      { id: "r3", sort: 0 }, // picked again: comes back with who finished it
      { id: "r1", sort: 1 },
    ]);
    expect(plan.add).toEqual([{ drill_id: id(4), sort: 2 }]);
  });

  it("a drill's time is capped like a session's", () => {
    expect(doneSeconds(300, 5)).toBe(300);
    expect(doneSeconds(99999, 5)).toBe(600); // twice the plan at most
    expect(doneSeconds(-1, 5)).toBeNull();
    expect(doneSeconds("x", 5)).toBeNull();
  });

  it("the week counts only when every drill is done, and only real time", () => {
    const drills = [
      { id: "a", minutes: 5 },
      { id: "b", minutes: 5 },
    ];
    expect(teamDrillsLogMinutes(drills, new Map([["a", 300]]))).toBeNull();
    expect(teamDrillsLogMinutes(drills, new Map([["a", 300], ["b", 240]]))).toBe(9);
    // tapped through in seconds: nothing goes on the week
    expect(teamDrillsLogMinutes(drills, new Map([["a", 3], ["b", 4]]))).toBeNull();
    expect(teamDrillsLogMinutes([], new Map())).toBeNull();
  });

  it("one entry per player, team and week, the same id every time", () => {
    const a = teamDrillsLogId("p1", "t1", "2026-12-21");
    expect(a).toBe(teamDrillsLogId("p1", "t1", "2026-12-21"));
    expect(a).not.toBe(teamDrillsLogId("p1", "t1", "2026-12-28"));
    expect(a).not.toBe(teamDrillsLogId("p2", "t1", "2026-12-21"));
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("the words name the coach and say where the player stands", () => {
    expect(teamDrillsHeader("Dana Reyes")).toBe("From Coach Dana");
    expect(teamDrillsHeader("")).toBe("From your coach");
    expect(doneLine(2, 5)).toBe("2 of 5 done");
    expect(doneLine(5, 5)).toBe("All done");
    expect(allDrillsLine(3, 12)).toBe("3 of 12 players did all the drills");
    expect(allDrillsLine(0, 0)).toBe("No players on the team yet.");
    expect(finishLine(21)).toBe("+21m on your week");
    for (const w of Object.values(TEAM_DRILLS_WORDS)) {
      const text = typeof w === "function" ? w(1, 2) : w;
      expect(text).not.toMatch(/\u2014|\bAI\b|\bthey\b|\bthem\b|\btheir\b/);
    }
  });
});

describe("team drills: who reaches them", () => {
  const server = read("lib/elite/team-drills-server.ts");
  const route = read("app/api/app/free/team-drills/route.ts");

  it("official teams only: every read and write goes through liveTeam (club_type 'team')", () => {
    expect(server).toMatch(/async function liveTeam[\s\S]*teamInfoOf/);
    for (const fn of ["teamDrillsForCoach", "setTeamDrills", "teamDrillsBank", "markTeamDrillDone"]) {
      const body = server.slice(server.indexOf(`export async function ${fn}`));
      expect(body.slice(0, 1800)).toContain("liveTeam(");
    }
  });

  it("only the team's coaches or its club director pick drills", () => {
    expect(server).toMatch(/export async function mayAssign[\s\S]*clubsCoachedBy[\s\S]*director_profile_id/);
    expect(server.match(/mayAssign\(admin, viewer\.profile\.id, team\)/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it("a Done is only for a player on that team", () => {
    expect(server).toMatch(/clubIdsOf\(admin, viewer\.profile\.id\)\)\.includes\(team\.id\)/);
  });

  it("fails closed before 117: an error never shows a card or counts a drill", () => {
    expect(server).toMatch(/missingTeamDrills/);
    expect(server).toMatch(/if \(!rows\) return null;/);
  });

  it("no notification is sent (volume is his word); only the existing passed-you notice of any timed entry", () => {
    expect(server).not.toMatch(/notifyProfile|notifyMembers|sendPush|sendSms/);
  });

  it("counts on the boards once, as a timed entry, never while a training clock runs", () => {
    expect(server).toMatch(/proof: "session"/);
    expect(server).toMatch(/minutes !== null && !clockRunning/);
    expect(server).toMatch(/elite_training_clocks/);
  });

  it("a kid account never reaches team drills", () => {
    expect(route).toMatch(/name: "free-team-drills"/);
    expect(KID_ROUTES.has("free-team-drills")).toBe(false);
  });

  it("migration 117 is additive, row security on, no write policy, nothing dropped", () => {
    const sql = read("supabase/migrations/117_team_drills.sql");
    expect(sql).not.toMatch(/\bdrop\b/i);
    expect(sql.match(/enable row level security/g)?.length).toBe(2);
    expect(sql).not.toMatch(/for (insert|update|delete|all)/i);
    expect(sql).toMatch(/unique \(team_id, week_monday, drill_id\)/);
    expect(sql).toMatch(/primary key \(team_drill_id, profile_id\)/);
  });
});

describe("team drills: the iPhone app", () => {
  it("the card sits at the top of Train, for a free player and for Strive Elite", () => {
    expect(read("mobile/src/TrainCover.tsx")).toMatch(/<TeamDrillsCard \/>/);
    expect(read("mobile/src/HomeScreen.tsx")).toMatch(/<TeamDrillsCard \/>/);
  });

  it("a Done is kept on the phone until the server has it, and carries a running clock", () => {
    const outbox = read("mobile/src/team-outbox.ts");
    expect(outbox).toMatch(/AsyncStorage/);
    expect(outbox).toMatch(/clock: next\.clock === true/);
    expect(read("mobile/src/account.ts")).toMatch(/clearTeamOutbox/);
    expect(read("mobile/app/club/drills.tsx")).toMatch(/doneTeamDrill\(drill\.id, seconds, clockOn\)/);
  });

  it("the screens exist under the club route (the free app's own)", () => {
    expect(existsSync(join(process.cwd(), "mobile/app/club/drills.tsx"))).toBe(true);
    expect(existsSync(join(process.cwd(), "mobile/app/club/team-drills/[id].tsx"))).toBe(true);
    expect(read("mobile/app/club/team/[id].tsx")).toMatch(/\/club\/team-drills\//);
  });
});
