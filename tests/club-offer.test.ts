import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  CLUB_COMMISSION_CENTS,
  CLUB_OFFER_WORDS,
  CLUB_PLAN_FACTS,
  CLUB_PRICE_CENTS,
  awardPlayersFrom,
  clubCouponId,
  clubCouponOff,
  mondayAwards,
  needsYou,
  nextPlan,
  orgDashboardOf,
  orgRoleOf,
  orgTabLabel,
  orgPageTitle,
  planFor,
  planHeaderLine,
  planOn,
  possessiveOf,
  teamLimit,
  type OrgTeamFacts,
} from "@/lib/elite/club-offer";
import { oneAppTabs } from "@/lib/elite/one-app";
import { coverMove } from "@/lib/elite/club-pass-server";
import { liveCallOn } from "@/lib/elite/tiers";

const team = (o: Partial<OrgTeamFacts>): OrgTeamFacts => ({
  id: "t1",
  name: "Cedar Run 09 Boys",
  coach: "Luis",
  players: 14,
  trained: 10,
  drillsSet: 4,
  drillsDone: 30,
  allDrills: 5,
  minutes: 900,
  ...o,
});

describe("the club price", () => {
  it("is $19 a month and the club earns $5", () => {
    expect(CLUB_PRICE_CENTS).toBe(1900);
    expect(CLUB_COMMISSION_CENTS).toBe(500);
  });
  it("one coupon takes the list price down to $19, never below 0", () => {
    expect(clubCouponOff(2900)).toBe(1000);
    expect(clubCouponId(2900)).toBe("strive-club-1000");
    expect(clubCouponOff(1500)).toBe(0);
  });
});

describe("the Club Pass plans", () => {
  it("are the four tiers at the stamped prices", () => {
    expect(CLUB_PLAN_FACTS.core).toMatchObject({ teams: 3, cents: 24900 });
    expect(CLUB_PLAN_FACTS.plus).toMatchObject({ teams: 8, cents: 49900 });
    expect(CLUB_PLAN_FACTS.pro).toMatchObject({ teams: 15, cents: 79900 });
    expect(CLUB_PLAN_FACTS.max).toMatchObject({ teams: null, cents: 119900 });
  });
  it("picks the smallest plan that fits and the next one up", () => {
    expect(planFor(1)).toBe("core");
    expect(planFor(4)).toBe("plus");
    expect(planFor(16)).toBe("max");
    expect(nextPlan("core")).toBe("plus");
    expect(nextPlan("max")).toBeNull();
  });
  it("is on only while Stripe says it runs", () => {
    expect(planOn({ plan: "core", plan_status: "active" })).toBe("core");
    expect(planOn({ plan: "core", plan_status: "past_due" })).toBe("core");
    expect(planOn({ plan: "core", plan_status: "canceled" })).toBeNull();
    expect(planOn({ plan: "nope", plan_status: "active" })).toBeNull();
    expect(planOn(null)).toBeNull();
  });
  it("limits teams by plan, with the line to move up; a free club has no limit", () => {
    expect(teamLimit(null, 50)).toEqual({ ok: true });
    expect(teamLimit("core", 2)).toEqual({ ok: true });
    const full = teamLimit("core", 3);
    expect(full.ok).toBe(false);
    if (!full.ok) expect(full.line).toBe("Your club is on Core, up to 3 teams. Move up to Plus for 8.");
    expect(teamLimit("max", 99)).toEqual({ ok: true });
  });
  it("the header names the plan", () => {
    expect(planHeaderLine(null, 2, true)).toBe("Free · Players pay $19");
    expect(planHeaderLine("core", 2, true)).toBe("Core · 2 of 3 teams");
  });
});

describe("an account in an organization never reads the word club (Coach Yinka, Dec 27 2026)", () => {
  const CLUB = /\bclubs?\b/i;
  const read = (p: string) => readFileSync(p, "utf8");
  // what a person reads on a screen: string literals and JSX text, not code
  const shown = (src: string) => {
    const out: string[] = [];
    const code = src.split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*|\{\/\*|import )/.test(l)).join("\n");
    for (const m of code.matchAll(/"((?:\\.|[^"\\])*)"|`((?:\\.|[^`\\])*)`/g)) out.push((m[1] ?? m[2] ?? "").replace(/\$\{[^}]*\}/g, " "));
    for (const m of code.matchAll(/>([^<>{}]+)</g)) out.push(m[1]);
    return out.filter((t) => /\s/.test(t.trim()) || /^[A-Z]/.test(t.trim())).filter((t) => !/^[/@]|\/club|club_|clubId|\.tsx?$/.test(t.trim()));
  };
  it("the Team and Organization screens", () => {
    for (const f of ["mobile/src/OrgTab.tsx", "mobile/src/OfficialClubs.tsx", "mobile/app/club/org/[id].tsx", "mobile/app/club/team-start.tsx", "mobile/app/club/org-start.tsx", "mobile/app/club/team-drills/[id].tsx"]) {
      const bad = shown(read(f)).filter((t) => CLUB.test(t));
      expect(bad, f).toEqual([]);
    }
  });
  it("every word they are sent", async () => {
    const { OFFICIAL_WORDS, ORG_EARNS_LINE, OFFICIAL_LINK_LINE, OFFICIAL_LINK_STEPS, orgCompetitionLine, orgWeekTitle } = await import("../lib/elite/official-teams");
    const words = Object.values(OFFICIAL_WORDS).filter((v) => typeof v === "string") as string[];
    const all = [
      ...words.filter((w) => w !== OFFICIAL_WORDS.crews && !/crew/i.test(w)),
      ORG_EARNS_LINE, OFFICIAL_LINK_LINE, ...OFFICIAL_LINK_STEPS,
      orgCompetitionLine(1, "Cedar Run FC"), orgCompetitionLine(3, "Cedar Run FC"), orgCompetitionLine(3), orgWeekTitle("Cedar Run FC"), orgWeekTitle(),
    ];
    // the tab's own words and the director's view, sent as data
    const W = CLUB_OFFER_WORDS;
    all.push(W.giveEveryone, W.managePlan, W.plan, W.playersTrained, W.hoursTrained, W.drillsSet, W.needsYou, W.teams, W.addTeam, W.addTeamLine, W.orgCode, W.shareCode, W.awards, W.awardsLine, W.money, W.clubPriceLine("$19 a month", "Cedar Run FC"), W.notVerified("Cedar Run FC"), W.yourCrews, W.noTeams);
    const d = orgDashboardOf({ name: "Cedar Run FC", director: true, plan: null, verified: true, renewsAt: null, teams: [team({}), team({ id: "t2", coach: null })], awards: [], families: 0, earnedCents: 0, upgradeUrl: "x" });
    all.push(d.planLine, ...d.needs.map((n) => n.line), d.money!.line, d.money!.detail!, planHeaderLine(null, 1, false), ...(["core", "plus", "pro", "max"] as const).map((p) => planHeaderLine(p, 2, true)));
    for (const w of all) expect(w, w).not.toMatch(CLUB);
  });
  it("the competition and the verified mark use the organization's name", async () => {
    const { orgCompetitionLine, orgWeekTitle, OFFICIAL_WORDS } = await import("../lib/elite/official-teams");
    expect(orgWeekTitle("Cedar Run FC")).toBe("Cedar Run FC this week");
    expect(orgCompetitionLine(3, "Cedar Run FC")).toBe("Every team in Cedar Run FC races on training. Most time per player each week wins.");
    expect(OFFICIAL_WORDS.verified).toBe("Verified");
    expect(CLUB_OFFER_WORDS.clubPriceLine("$19 a month", "Cedar Run FC")).toContain("Cedar Run FC earns $5");
  });
  it("a player on a team never gets Start a team", () => {
    expect(read("mobile/src/OfficialClubs.tsx")).toMatch(/o\.canStartTeam && !o\.directing\.length && !o\.team \?/);
  });
  it("the director's button fits one line", () => {
    expect(CLUB_OFFER_WORDS.giveEveryone.length).toBeLessThanOrEqual(24);
  });
});

describe("the tab: hidden unless in an organization, never Clubs", () => {
  it("the role comes from what the server knows", () => {
    expect(orgRoleOf({ directs: 0, coaches: 0, onTeam: false })).toBeNull();
    expect(orgRoleOf({ directs: 0, coaches: 0, onTeam: true })).toBe("player");
    expect(orgRoleOf({ directs: 1, coaches: 0, onTeam: true })).toBe("staff");
    expect(orgRoleOf({ directs: 0, coaches: 1, onTeam: false })).toBe("staff");
  });
  it("the fourth tab is Crews, Team or Organization", () => {
    expect(orgTabLabel(null)).toBe("Crews");
    expect(orgTabLabel("player")).toBe("Team");
    expect(orgTabLabel("staff")).toBe("Teams");
    // "Organization" does not fit five tabs; the page title is the name
    expect(orgPageTitle("staff", ["Cedar Run FC", "Cedar Run FC"])).toBe("Cedar Run FC");
    expect(orgPageTitle("staff", ["A", "B"])).toBe("Teams");
    expect(orgPageTitle("player", ["Cedar Run FC"])).toBe("Team");
    for (const role of [null, "player", "staff"] as const) {
      const labels = oneAppTabs(false, role).map((t) => t.label);
      expect(labels).not.toContain("Clubs");
      expect(labels[0]).toBe("Friends");
      expect(labels[1]).toBe("Train");
    }
  });
});

describe("the director's view", () => {
  const teams = [team({}), team({ id: "t2", name: "Cedar Run 10 Girls", coach: null }), team({ id: "t3", name: "Cedar Run 11 Boys", drillsSet: 0 })];
  it("Needs you is three rows at most and never names a player", () => {
    const rows = needsYou({ teams, limit: teamLimit("core", 3) });
    expect(rows.length).toBeLessThanOrEqual(3);
    expect(rows[0].action).toBe("plan");
    expect(rows.map((r) => r.line).join(" ")).not.toMatch(/didn't train|hasn't trained/);
    expect(rows.some((r) => r.line === "Cedar Run 10 Girls has no coach yet. Send the coach link.")).toBe(true);
  });
  it("a possessive reads right", () => {
    expect(possessiveOf("Cedar Run 09 Boys")).toBe("Cedar Run 09 Boys'");
    expect(possessiveOf("Loudoun FC")).toBe("Loudoun FC's");
  });
  const base = { verified: true, renewsAt: null, teams, awards: [], families: 8, earnedCents: 4000, upgradeUrl: "https://thestriveapp.com/clubs?org=o1" };
  it("only the director gets the button, the plan row and the money", () => {
    const d = orgDashboardOf({ ...base, director: true, plan: null });
    expect(d.button?.label).toBe(CLUB_OFFER_WORDS.giveEveryone);
    expect(d.money?.line).toBe("$40 this month from 8 families");
    const c = orgDashboardOf({ ...base, director: false, plan: "core" });
    expect(c.button).toBeNull();
    expect(c.money).toBeNull();
    expect(c.upgradeUrl).toBeNull();
    expect(c.needs.some((n) => n.action === "plan")).toBe(false);
  });
  it("a paid club's director manages the plan", () => {
    expect(orgDashboardOf({ ...base, director: true, plan: "plus" }).button?.action).toBe("manage");
  });
});

describe("the Monday awards", () => {
  it("ties share, nobody with nothing wins, drills only when drills were set", () => {
    const players = [
      { id: "a", name: "Diego R.", minutes: 120, days: 3, allDrills: true },
      { id: "b", name: "Nico A.", minutes: 90, days: 3, allDrills: false },
      { id: "c", name: "Kai T.", minutes: 0, days: 0, allDrills: false },
    ];
    const awards = mondayAwards(players, true);
    expect(awards.find((a) => a.kind === "mvp")?.winners.map((w) => w.id)).toEqual(["a"]);
    expect(awards.find((a) => a.kind === "days")?.winners.map((w) => w.id)).toEqual(["a", "b"]);
    expect(mondayAwards(players, false).some((a) => a.kind === "drills")).toBe(false);
    expect(mondayAwards(players.map((p) => ({ ...p, minutes: 0, days: 0, allDrills: false })), true)).toEqual([]);
  });
  it("count timed training only, inside last week", () => {
    const [p] = awardPlayersFrom({
      members: ["a"],
      names: new Map([["a", "Diego R."]]),
      monday: "2026-12-21",
      sunday: "2026-12-27",
      drillCount: 0,
      doneBy: new Map(),
      logs: [
        { profile_id: "a", trained_on: "2026-12-22", minutes: 40, kind: "training", proof: "clock" },
        { profile_id: "a", trained_on: "2026-12-23", minutes: 60, kind: "training", proof: "typed" },
        { profile_id: "a", trained_on: "2026-12-23", minutes: 30, kind: "gym", proof: "clock" },
        { profile_id: "a", trained_on: "2026-12-28", minutes: 50, kind: "training", proof: "clock" },
      ],
    });
    expect(p.minutes).toBe(40);
    expect(p.days).toBe(1);
  });
});

describe("coverage and the Sunday call", () => {
  it("covers a player on a paid team, uncovers one who left, keeps a coaching member", () => {
    expect(coverMove(null, true, "o1", { card: false })).toBe("cover");
    expect(coverMove({ tier: "elite", subscription_status: "active", lifetime_access: true, club_covered_org: null }, true, "o1", { card: false })).toBe("keep");
    expect(coverMove({ tier: "pro", subscription_status: "none", lifetime_access: false, club_covered_org: "o1" }, false, "o1", { card: false })).toBe("uncover");
    expect(coverMove({ tier: "pro", subscription_status: "active", lifetime_access: false, club_covered_org: null }, false, "o1", { card: true })).toBe("keep");
  });
  it("a club-covered player never gets Sunday Live", () => {
    expect(liveCallOn({ tier: "pro", club_covered_org: "o1" })).toBe(false);
    expect(liveCallOn({ tier: "pro", club_covered_org: null })).toBe(true);
  });
});

describe("source guards", () => {
  const read = (p: string) => readFileSync(p, "utf8");
  it("the webhook routes the Club Pass; making a team checks the plan's limit", () => {
    expect(read("app/api/elite/stripe/webhook/route.ts")).toMatch(/CLUB_PASS_PLAN/);
    expect(read("lib/elite/official-teams-server.ts")).toMatch(/teamLimit\(planOn\(/);
  });
  it("the club words carry no em dash and never say Clubs", () => {
    const words = JSON.stringify(CLUB_OFFER_WORDS);
    expect(words).not.toMatch(/\u2014/);
    expect(read("mobile/src/OrgTab.tsx")).not.toMatch(/\u2014/);
    expect(read("mobile/src/OrgTab.tsx")).not.toMatch(/["'>]\s*Clubs\b/);
  });
  it("migration 118 only adds", () => {
    const sql = read("supabase/migrations/118_club_pass.sql");
    expect(sql).not.toMatch(/\bdrop\s+(table|column)\b/i);
  });
});

describe("the switch at the top of the Team tab (Dec 27 2026)", () => {
  it("reads Team · Crews for a player and Teams · Crews for staff, never club", async () => {
    const { orgTabs } = await import("../lib/elite/official-teams");
    expect(orgTabs("player").map((t) => t.label)).toEqual(["Team", "Crews"]);
    expect(orgTabs("staff").map((t) => t.label)).toEqual(["Teams", "Crews"]);
  });
  it("the Team tab shows one side at a time, and the switch only in an organization", async () => {
    const fs = await import("node:fs");
    const src = fs.readFileSync("mobile/app/(free)/clubs.tsx", "utf8");
    expect(src).toMatch(/role \? <TeamTabs/);
    expect(src).toMatch(/showTeam = !!role && side === "official"/);
    expect(src).toMatch(/showCrews = !role \|\| side === "crews"/);
  });
});

describe("start your organization, from Crews (Dec 27 2026)", () => {
  it("one quiet line at the bottom of Crews, only for an account in no organization", () => {
    const src = readFileSync("mobile/app/(free)/clubs.tsx", "utf8");
    expect(src).toMatch(/\{!role \? \(\s*<Press onPress=\{\(\) => router\.push\("\/club\/org-start"/);
    expect(src).toContain("Run a soccer club?");
  });
});
