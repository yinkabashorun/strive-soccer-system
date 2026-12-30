import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  COACH_PITCH,
  OFFICIAL_LINK_LINE,
  OFFICIAL_LINK_STEPS,
  OFFICIAL_WORDS,
  ORG_COMPETITION_MIN_TEAMS,
  ORG_EARNS_LINE,
  TEAMS_PER_COACH,
  TEAM_MESSAGE_MAX,
  cleanAgeGroup,
  cleanTeamMessage,
  clubsSegment,
  competitionOn,
  crewIdsOf,
  messageForWeek,
  messageHeader,
  messagePreview,
  orgCodeFrom,
  orgCompetitionLine,
  orgDiscountCode,
  orgPartnerCode,
  orgRanking,
  orgShareText,
  placeLine,
  startTeamDecision,
  targetProgress,
  teamJoinDecision,
  teamJoinMode,
  teamMessageWeek,
  weekTimedMinutes,
} from "@/lib/elite/official-teams";
import { affiliateView, clubPerkLine } from "@/lib/elite/affiliate";
import { clubJoinDecision, CLUB_CAP } from "@/lib/elite/tracker";
import { teamMessageNotice, noticeProblems } from "@/lib/elite/notices";

// CLUBS AND TEAMS (103): the pure rules, every word, the money, the pinned
// message, and the server end to end against an in-memory database.

const root = join(__dirname, "..");
const read = (f: string) => readFileSync(join(root, f), "utf8");

describe("the shape", () => {
  it("every existing club stays a crew, and a team always has a club", () => {
    const sql = read("supabase/migrations/103_official_teams.sql");
    expect(sql).toMatch(/club_type text not null default 'crew'/);
    expect(sql).toMatch(/check \(club_type = 'crew' or org_id is not null\)/);
    expect(sql).toMatch(/code\s+text not null unique/);
    expect(sql).toMatch(/director_profile_id uuid/);
    // additive only: nothing is dropped
    expect(sql).not.toMatch(/\bdrop\s+(table|column|policy|constraint|trigger)/i);
    // row security and one staff read policy on every new table, no write policy
    for (const t of ["elite_orgs", "elite_team_messages", "elite_team_message_reports"]) {
      expect(sql).toContain(`alter table public.${t} enable row level security`);
      expect(sql).toContain(`on public.${t} for select using (public.elite_is_coach())`);
    }
    expect(sql).not.toMatch(/for (insert|update|delete|all)/i);
    // the guard: 3 crews, 1 team, 30 a club
    expect(sql).toMatch(/c\.club_type = 'crew'\) >= 3/);
    expect(sql).toMatch(/raise exception 'team_too_many'/);
    expect(sql).toMatch(/>= 30 then/);
  });

  it("any free account can make a team with a club code, up to the cap", () => {
    expect(startTeamDecision({ org: null, teamsCoached: 0 })).toBe("no_org");
    expect(startTeamDecision({ org: { archived: true }, teamsCoached: 0 })).toBe("org_ended");
    expect(startTeamDecision({ org: { archived: false }, teamsCoached: TEAMS_PER_COACH - 1 })).toBe("ok");
    expect(startTeamDecision({ org: { archived: false }, teamsCoached: TEAMS_PER_COACH })).toBe("too_many");
    expect(TEAMS_PER_COACH).toBe(6);
  });

  it("a verified club's team joins at once; any other team asks its coach", () => {
    expect(teamJoinMode({ verified: true })).toBe("instant");
    expect(teamJoinMode({ verified: false })).toBe("ask");
    expect(teamJoinMode(null)).toBe("ask");
  });

  it("one team and up to 3 crews", () => {
    expect(teamJoinDecision({ teamId: "t2", archived: false, memberCount: 3, myTeamIds: ["t1"], cap: CLUB_CAP })).toBe("on_a_team");
    expect(teamJoinDecision({ teamId: "t1", archived: false, memberCount: 3, myTeamIds: [], cap: CLUB_CAP })).toBe("ok");
    expect(teamJoinDecision({ teamId: "t1", archived: false, memberCount: 30, myTeamIds: [], cap: CLUB_CAP })).toBe("full");
    // a team never counts toward the 3 crews
    const mine = ["c1", "c2", "c3", "t1"];
    const crews = crewIdsOf(mine, new Set(["t1"]));
    expect(crews).toEqual(["c1", "c2", "c3"]);
    expect(clubJoinDecision({ clubId: "c4", archived: false, memberCount: 2, myClubIds: crews })).toBe("too_many");
    expect(clubJoinDecision({ clubId: "c4", archived: false, memberCount: 2, myClubIds: crewIdsOf(["c1", "c2", "t1"], new Set(["t1"])) })).toBe("ok");
  });

  it("codes: typed, or the whole coach link pasted", () => {
    expect(orgCodeFrom("cedar234")).toBe("CEDAR234");
    expect(orgCodeFrom("https://thestriveapp.com/team?org=CEDAR234")).toBe("CEDAR234");
    expect(orgCodeFrom("nope")).toBeNull();
    expect(cleanAgeGroup("  U14 ")).toBe("U14");
    expect(cleanAgeGroup("")).toBeNull();
    expect(cleanAgeGroup("x".repeat(21))).toBe(false);
  });
});

describe("the club's competition", () => {
  it("starts at 2 teams", () => {
    expect(ORG_COMPETITION_MIN_TEAMS).toBe(2);
    expect(competitionOn(1)).toBe(false);
    expect(competitionOn(2)).toBe(true);
    expect(orgCompetitionLine(1)).toBe(OFFICIAL_WORDS.competitionWaiting);
    expect(orgCompetitionLine(2)).toBe(OFFICIAL_WORDS.competitionLine);
  });

  it("ranks by average timed training per player; typed time and gym never count", () => {
    const today = "2026-12-09"; // a Wednesday
    const ids = new Set(["a", "b"]);
    const logs = [
      { profile_id: "a", trained_on: "2026-12-07", minutes: 60, kind: "training", proof: "clock" as const },
      { profile_id: "a", trained_on: "2026-12-08", minutes: 90, kind: "training", proof: "typed" as const },
      { profile_id: "b", trained_on: "2026-12-08", minutes: 30, kind: "gym", proof: "clock" as const },
      { profile_id: "b", trained_on: "2026-12-06", minutes: 45, kind: "training", proof: "clock" as const }, // last week
      { profile_id: "b", trained_on: "2026-12-09", minutes: 40, kind: "training", proof: "session" as const },
    ];
    expect(weekTimedMinutes(logs, ids, today)).toBe(100);
    const rows = orgRanking(
      [
        { id: "t1", name: "08 Boys", players: 10, minutes: 600 },
        { id: "t2", name: "09 Boys", players: 4, minutes: 400 },
        { id: "t3", name: "New team", players: 0, minutes: 0 },
      ],
      "t1"
    );
    expect(rows.map((r) => [r.id, r.place, r.average])).toEqual([
      ["t2", 1, 100],
      ["t1", 2, 60],
      ["t3", 3, 0],
    ]);
    expect(rows[1].mine).toBe(true);
    expect(placeLine(3, 14)).toBe("You're 3rd of 14 on your team this week.");
  });
});

describe("the Clubs tab, without interrupting anyone", () => {
  it("no toggle for a player on no team, or before 103", () => {
    expect(clubsSegment({ available: false, onTeam: true, coaches: true, directs: true })).toEqual({ show: false, open: "crews" });
    expect(clubsSegment({ available: true, onTeam: false, coaches: false, directs: false })).toEqual({ show: false, open: "crews" });
  });
  it("opens on Official for a team player, a coach or a director; a remembered choice wins", () => {
    expect(clubsSegment({ available: true, onTeam: true, coaches: false, directs: false })).toEqual({ show: true, open: "official" });
    expect(clubsSegment({ available: true, onTeam: false, coaches: true, directs: false })).toEqual({ show: true, open: "official" });
    expect(clubsSegment({ available: true, onTeam: false, coaches: false, directs: true, stored: "crews" })).toEqual({ show: true, open: "crews" });
  });
  it("the Crews side is the old Clubs list, teams left out", () => {
    const src = read("lib/elite/club-app-server.ts");
    expect(src).toContain("(await myClubsFor(viewer, today)).filter((c) => !c.isTeam)");
  });
});

describe("the pinned message", () => {
  it("any text up to 280 letters, the word filter, an optional target", () => {
    expect(cleanTeamMessage("  Three sessions.  ")).toEqual({ ok: true, body: "Three sessions.", target: null });
    expect(cleanTeamMessage("x".repeat(TEAM_MESSAGE_MAX + 1))).toEqual({ ok: false, error: OFFICIAL_WORDS.messageLong });
    expect(cleanTeamMessage("")).toEqual({ ok: false, error: OFFICIAL_WORDS.messageEmpty });
    expect(cleanTeamMessage("you are a fucking idiot").ok).toBe(false);
    expect(cleanTeamMessage("Go", "600")).toEqual({ ok: true, body: "Go", target: 600 });
    expect(cleanTeamMessage("Go", "abc")).toEqual({ ok: false, error: OFFICIAL_WORDS.targetBad });
  });
  it("belongs to one week and resets on Monday", () => {
    expect(teamMessageWeek("2026-12-13")).toBe("2026-12-07"); // Sunday
    expect(teamMessageWeek("2026-12-14")).toBe("2026-12-14"); // Monday
    const row = { week_monday: "2026-12-07", removed_at: null };
    expect(messageForWeek(row, "2026-12-13")).toBe(row);
    expect(messageForWeek(row, "2026-12-14")).toBeNull();
    expect(messageForWeek({ ...row, removed_at: "x" }, "2026-12-08")).toBeNull();
  });
  it("names the coach, and shows the team's progress to a target", () => {
    expect(messageHeader("Mike Torres")).toBe("Coach Mike's message this week");
    expect(messageHeader("")).toBe("Your coach's message this week");
    expect(targetProgress(300, 600)).toEqual({ share: 0.5, line: "5h of 10h as a team" });
    expect(targetProgress(900, 600)?.share).toBe(1);
    expect(targetProgress(300, null)).toBeNull();
  });
  it("its one notification: the coach by first name, the start of the message, the Clubs switch", () => {
    const n = teamMessageNotice({ coachFirst: "Mike", teamId: "t", messageId: "m", preview: messagePreview("x ".repeat(200)) });
    expect(n.title).toBe("Coach Mike pinned a message");
    expect(n.topic).toBe("clubs");
    expect(n.push).toBe(true);
    expect(n.bell).toBe(false);
    expect(n.key).toBe("team_message:m");
    expect(n.body.length).toBeLessThanOrEqual(104);
    expect(noticeProblems(teamMessageNotice({ coachFirst: "Mike", teamId: "t", messageId: "m", preview: "Three sessions before Saturday." }))).toEqual([]);
  });
});

describe("the money: a member perk, never a code", () => {
  it("only a verified club with a partner code that is on", () => {
    expect(orgDiscountCode({ verified: true, affiliateCode: "LOUDOUNFC", affiliateActive: true })).toBe("LOUDOUNFC");
    expect(orgDiscountCode({ verified: false, affiliateCode: "LOUDOUNFC", affiliateActive: true })).toBeNull();
    expect(orgDiscountCode({ verified: true, affiliateCode: "LOUDOUNFC", affiliateActive: false })).toBeNull();
    expect(orgDiscountCode({ verified: true, affiliateCode: null, affiliateActive: true })).toBeNull();
    expect(orgPartnerCode("Loudoun FC")).toBe("LOUDOUNFC");
    expect(orgPartnerCode("Loudoun FC", 2)).toBe("LOUDOUNFC2");
    expect(orgPartnerCode("FC")).toBeNull();
  });
  it("a player and a parent never read code, commission, cut or $7.25 for a club's perk", () => {
    const v = affiliateView({ code: "LOUDOUNFC", name: "Loudoun FC" }, "Loudoun FC");
    const said = [v.price, v.on, v.join, v.regular, v.name, v.code].join(" ");
    expect(said).not.toMatch(/code|commission|cut|\$7\.25|earn|paid to/i);
    // THE CLUB PRICE (Dec 27 2026): $19 a month, not 10% off
    expect(v.price).toBe("$19 a month for Loudoun FC players");
    expect(v.month).toBe("$19 a month");
    expect(v.on).toBe(clubPerkLine("Loudoun FC"));
    expect(v.on).toBe("Loudoun FC players get Strive Elite for $19 a month.");
    expect(v.join).toBe("Join for $19 a month");
    expect(v.perk).toBe(true);
  });
  it("an individual affiliate's words are unchanged", () => {
    const v = affiliateView({ code: "MIKE", name: "Coach Mike" });
    expect(v.price).toBe("$26.10 a month with Coach Mike's code");
    expect(v.on).toBe("Coach Mike's code is on. 10% off Strive Elite, every month you stay.");
    expect(v.code).toBe("MIKE");
    expect(v.perk).toBeUndefined();
  });
  it("only the director and staff read what a club earns", () => {
    expect(ORG_EARNS_LINE).toContain("$5 every month");
    for (const f of ["mobile/src/OfficialClubs.tsx", "mobile/app/club/[id]/index.tsx", "mobile/src/TrainCover.tsx", "mobile/src/CodeBox.tsx", "app/parents/page.tsx"]) {
      expect(read(f), f).not.toMatch(/ORG_EARNS_LINE|earnsLine|\$7\.25/);
    }
  });
});

// ---- Every word: short, plain, the house rules --------------------------------

describe("the words", () => {
  const words: string[] = [
    ...Object.values(OFFICIAL_WORDS).flatMap((w) => (typeof w === "function" ? [w("Cedar Run 08 Boys")] : [w])),
    // COACH_PITCH is Coach Yinka's own words, kept as he said them (17 words)
    OFFICIAL_LINK_LINE,
    ...OFFICIAL_LINK_STEPS,
    ORG_EARNS_LINE,
    orgShareText({ name: "Cedar Run FC", code: "CEDAR234", appUrl: "https://thestriveapp.com" }),
  ];
  it("every sentence is 16 words or fewer", () => {
    for (const w of words) {
      for (const s of w.replace(/https?:\S+/g, "").split(/(?<=[.?])\s+/)) {
        expect(s.trim().split(/\s+/).filter(Boolean).length, s).toBeLessThanOrEqual(16);
      }
    }
  });
  // Dec 27 2026 (Coach Yinka): an account in an organization never reads
  // "club"; the organization's name or "organization" (was the reverse)
  it("no long dash, no exclamation mark, no they/them/their, no 'club', no AI", () => {
    expect(COACH_PITCH).not.toMatch(/\u2014|!/);
    for (const w of words) {
      expect(w, w).not.toMatch(/—|–|!/);
      expect(w, w).not.toMatch(/\b(they|them|their)\b/i);
      expect(w, w).not.toMatch(/\bclubs?\b|\bAI\b/i);
    }
  });
});

// ---- The server, end to end ---------------------------------------------------------

type Row = Record<string, unknown>;
let db: Record<string, Row[]> = {};
let missing103 = false;
const KEYS: Record<string, string[]> = {
  elite_tracker_clubs: ["id"],
  elite_tracker_club_members: ["club_id", "profile_id"],
  elite_tracker_club_requests: ["club_id", "profile_id"],
  elite_tracker_club_bans: ["club_id", "profile_id"],
  elite_club_coaches: ["club_id", "profile_id"],
  elite_orgs: ["id"],
  elite_affiliates: ["code"],
  elite_profiles: ["id"],
  elite_team_messages: ["team_id", "week_monday"],
  elite_team_message_reports: ["message_id", "reporter_id"],
};
const NEW_103 = new Set(["elite_orgs", "elite_team_messages", "elite_team_message_reports"]);
let nextId = 1;
const pushes: { to: string; title: string }[] = [];

class Query {
  private filters: ((r: Row) => boolean)[] = [];
  private op: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private payload: Row = {};
  private cols = "";
  private head = false;
  private returning = false;
  private ignoreDup = false;
  constructor(private table: string) {}
  select(cols = "*", opts?: { head?: boolean }) {
    if (this.op === "select") this.cols = cols;
    else this.returning = true;
    this.head = Boolean(opts?.head);
    return this;
  }
  insert(row: Row) { this.op = "insert"; this.payload = row; return this; }
  update(row: Row) { this.op = "update"; this.payload = row; return this; }
  delete() { this.op = "delete"; return this; }
  upsert(row: Row, opts?: { ignoreDuplicates?: boolean }) { this.op = "upsert"; this.payload = row; this.ignoreDup = Boolean(opts?.ignoreDuplicates); return this; }
  eq(c: string, v: unknown) { this.filters.push((r) => r[c] === v); return this; }
  neq(c: string, v: unknown) { this.filters.push((r) => r[c] !== v); return this; }
  is(c: string, v: unknown) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
  in(c: string, vs: unknown[]) { this.filters.push((r) => vs.includes(r[c])); return this; }
  gte(c: string, v: string) { this.filters.push((r) => String(r[c]) >= v); return this; }
  lte(c: string, v: string) { this.filters.push((r) => String(r[c]) <= v); return this; }
  order() { return this; }
  limit() { return this; }
  range() { return this; }
  single() { return this.run().then((r) => ({ data: (r.data as Row[] | null)?.[0] ?? null, error: r.error })); }
  maybeSingle() { return this.single(); }
  then<T>(ok: (v: { data: unknown; error: unknown; count?: number }) => T, bad?: (e: unknown) => T) { return this.run().then(ok, bad); }
  private async run(): Promise<{ data: unknown; error: unknown; count?: number }> {
    if (missing103 && (NEW_103.has(this.table) || /club_type|org_id|age_group/.test(this.cols) || "club_type" in this.payload)) {
      return { data: null, error: { code: "42703", message: "column club_type does not exist" } };
    }
    const rows = (db[this.table] ??= []);
    const key = KEYS[this.table] ?? ["id"];
    const same = (a: Row, b: Row) => key.every((k) => a[k] === b[k]);
    if (this.op === "insert" || this.op === "upsert") {
      const row = { ...this.payload };
      if (this.table === "elite_tracker_clubs" || this.table === "elite_orgs" || this.table === "elite_team_messages") row.id ??= `id-${nextId++}`;
      // 103's guard, played here as the trigger does it
      if (this.table === "elite_tracker_club_members") {
        const club = db.elite_tracker_clubs?.find((c) => c.id === row.club_id);
        const mine = (db.elite_tracker_club_members ?? []).filter((m) => m.profile_id === row.profile_id);
        const types = mine.map((m) => db.elite_tracker_clubs?.find((c) => c.id === m.club_id)?.club_type ?? "crew");
        if (club?.club_type === "team" && types.includes("team")) return { data: null, error: { message: "team_too_many" } };
      }
      const at = rows.find((r) => same(r, row));
      if (at) {
        if (this.op === "upsert" && !this.ignoreDup) {
          Object.assign(at, row, { id: at.id });
          return { data: [at], error: null };
        }
        return this.ignoreDup ? { data: [], error: null } : { data: null, error: { code: "23505" } };
      }
      rows.push(row);
      return { data: [row], error: null };
    }
    const hit = rows.filter((r) => this.filters.every((f) => f(r)));
    if (this.op === "delete") {
      db[this.table] = rows.filter((r) => !hit.includes(r));
      return { data: null, error: null };
    }
    if (this.op === "update") {
      for (const r of hit) {
        if (this.table === "elite_profiles" && r.affiliate_code != null && "affiliate_code" in this.payload && this.payload.affiliate_code !== r.affiliate_code) {
          return { data: null, error: { message: "affiliate code is locked" } };
        }
      }
      hit.forEach((r) => Object.assign(r, this.payload));
      return { data: this.returning ? hit : null, error: null };
    }
    return { data: this.head ? null : hit, error: null, count: hit.length };
  }
}
const fake = { from: (t: string) => new Query(t), storage: { from: () => ({ upload: async () => ({ error: null }), remove: async () => ({}), createSignedUrls: async () => ({ data: [] }) }) } };
vi.mock("@/lib/elite/supabase/server", () => ({ createServiceClient: () => fake, createClient: () => fake }));
vi.mock("next/headers", () => ({ cookies: () => ({ get: () => undefined }), headers: () => new Map() }));
vi.mock("@/lib/elite/notify", () => ({
  notifyProfile: async (to: string, n: { title: string }) => {
    pushes.push({ to, title: n.title });
    return { bell: "none", pushed: 1, held: null };
  },
  notifyPlayer: async () => ({ bell: "none", pushed: 0, held: null }),
}));
vi.mock("@/lib/elite/firstpromoter", () => ({ trackSignup: async () => undefined, addPromoter: async () => ({ done: "added" }) }));
vi.mock("@/lib/elite/coach-alerts", () => ({ textCoaches: async () => 0 }));

const viewer = (id: string) => ({ profile: { id, full_name: `${id} Smith`, role: "player" }, role: "player", demo: false }) as never;
const TODAY = "2026-12-09";

function seed(verified: boolean) {
  db = {
    elite_profiles: [
      { id: "dir", full_name: "Dana Reyes", email: "dana@club.test", affiliate_code: null },
      { id: "coach", full_name: "Mike Torres", email: "mike@club.test", affiliate_code: null },
      { id: "p1", full_name: "Diego Ruiz", email: "diego@x.test", affiliate_code: null },
      { id: "p2", full_name: "Nico Alvarez", email: "nico@x.test", affiliate_code: "OTHER" },
      { id: "p3", full_name: "Kai Moore", email: "kai@x.test", affiliate_code: null },
    ],
    elite_subscriptions: [{ id: "s", profile_id: "p3", plan: "pro" }],
    elite_affiliates: [
      { code: "CEDARRUNFC", name: "Cedar Run FC", kind: "coach", email: "dana@club.test", profile_id: "dir", active: true },
      { code: "OTHER", name: "Coach Other", kind: "coach", email: null, profile_id: null, active: true },
    ],
    elite_orgs: [{ id: "org", name: "Cedar Run FC", code: "CEDAR234", director_profile_id: "dir", crest_path: null, verified_at: verified ? "2026-12-01" : null, affiliate_code: verified ? "CEDARRUNFC" : null, archived_at: null }],
    elite_tracker_clubs: [
      { id: "crew1", name: "Pickup", join_code: "PICKUP22", kind: "player", captain_id: "p1", club_type: "crew", org_id: null, archived_at: null },
    ],
  };
}

describe("the server, end to end", () => {
  beforeEach(() => {
    missing103 = false;
    pushes.length = 0;
    nextId = 1;
  });

  it("a coach needs a club code; the team is made, and its maker coaches it and is not a player", async () => {
    seed(true);
    const s = await import("@/lib/elite/official-teams-server");
    expect((await s.startTeam(viewer("coach"), { code: "NOPE2345", name: "08 Boys", age: "U18" })).ok).toBe(false);
    const made = await s.startTeam(viewer("coach"), { code: "CEDAR234", name: "Cedar Run 08 Boys", age: "U18" });
    expect(made.ok).toBe(true);
    const team = db.elite_tracker_clubs.find((c) => c.id === made.id)!;
    expect(team).toMatchObject({ club_type: "team", org_id: "org", age_group: "U18", captain_id: null });
    expect(db.elite_club_coaches).toEqual([expect.objectContaining({ club_id: made.id, profile_id: "coach" })]);
    expect((db.elite_tracker_club_members ?? []).some((m) => m.profile_id === "coach")).toBe(false);
  });

  it("verified club: the player joins at once and gets the member perk, once, never over another code, never after paying", async () => {
    seed(true);
    const s = await import("@/lib/elite/official-teams-server");
    const t = await import("@/lib/elite/tracker-server");
    const made = await s.startTeam(viewer("coach"), { code: "CEDAR234", name: "Cedar Run 08 Boys", age: "" });
    const club = (await t.clubById(fake as never, made.id!))!;
    expect(await t.requestClub("p1", club)).toBe("ok");
    expect(db.elite_profiles.find((p) => p.id === "p1")!.affiliate_code).toBe("CEDARRUNFC");
    // already had a code: kept, never overwritten
    expect(await t.requestClub("p2", club)).toBe("ok");
    expect(db.elite_profiles.find((p) => p.id === "p2")!.affiliate_code).toBe("OTHER");
    // already paid for Strive Elite: no code
    expect(await t.requestClub("p3", club)).toBe("ok");
    expect(db.elite_profiles.find((p) => p.id === "p3")!.affiliate_code).toBeNull();
    // the director's own account never takes the club's code
    expect((await s.applyOrgPerk(fake as never, "dir", db.elite_orgs[0] as never))).toBe(false);
  });

  it("unverified club: the player asks, the coach lets in, and there is no perk", async () => {
    seed(false);
    const s = await import("@/lib/elite/official-teams-server");
    const t = await import("@/lib/elite/tracker-server");
    const made = await s.startTeam(viewer("coach"), { code: "CEDAR234", name: "Cedar Run 08 Boys", age: "" });
    const club = (await t.clubById(fake as never, made.id!))!;
    expect(await t.requestClub("p1", club)).toBe("requested");
    expect((db.elite_tracker_club_members ?? []).length).toBe(0);
    // only the team's coach can answer
    expect((await s.answerTeamRequest(viewer("p3"), made.id!, "p1", true)).ok).toBe(false);
    expect((await s.answerTeamRequest(viewer("coach"), made.id!, "p1", true)).ok).toBe(true);
    expect(db.elite_tracker_club_members).toEqual([expect.objectContaining({ club_id: made.id, profile_id: "p1" })]);
    expect(db.elite_profiles.find((p) => p.id === "p1")!.affiliate_code).toBeNull();
  });

  it("one team a player", async () => {
    seed(true);
    const s = await import("@/lib/elite/official-teams-server");
    const t = await import("@/lib/elite/tracker-server");
    const a = await s.startTeam(viewer("coach"), { code: "CEDAR234", name: "08 Boys", age: "" });
    const b = await s.startTeam(viewer("coach"), { code: "CEDAR234", name: "09 Boys", age: "" });
    expect(await t.requestClub("p1", (await t.clubById(fake as never, a.id!))!)).toBe("ok");
    expect(await t.requestClub("p1", (await t.clubById(fake as never, b.id!))!)).toBe("on_a_team");
  });

  it("the pinned message: one notification the first time a week, none for a change, never to the coach", async () => {
    seed(true);
    const s = await import("@/lib/elite/official-teams-server");
    const t = await import("@/lib/elite/tracker-server");
    const made = await s.startTeam(viewer("coach"), { code: "CEDAR234", name: "08 Boys", age: "" });
    await t.requestClub("p1", (await t.clubById(fake as never, made.id!))!);
    expect((await s.postTeamMessage(viewer("p1"), made.id!, "Hi", null, TODAY)).ok).toBe(false);
    const first = await s.postTeamMessage(viewer("coach"), made.id!, "Three sessions before Saturday.", 600, TODAY);
    expect(first).toMatchObject({ ok: true, first: true });
    expect(pushes).toEqual([{ to: "p1", title: "Coach Mike pinned a message" }]);
    const again = await s.postTeamMessage(viewer("coach"), made.id!, "Four sessions before Saturday.", null, TODAY);
    expect(again).toMatchObject({ ok: true, first: false });
    expect(pushes.length).toBe(1);
    expect(db.elite_team_messages.length).toBe(1);
    // next week is a new message, and a new notification
    await s.postTeamMessage(viewer("coach"), made.id!, "New week.", null, "2026-12-14");
    expect(pushes.length).toBe(2);
  });

  it("fails closed before 103: nothing offered, nothing made, every club a crew", async () => {
    seed(true);
    missing103 = true;
    const s = await import("@/lib/elite/official-teams-server");
    const db103 = await import("@/lib/elite/official-teams-db");
    expect((await db103.teamInfoOf(fake as never, ["crew1"])).available).toBe(false);
    expect((await s.appOfficialFor(viewer("p1"), TODAY)).available).toBe(false);
    expect(await s.createOrg(viewer("dir"), "Loudoun FC")).toEqual({ ok: false, error: OFFICIAL_WORDS.notReady });
    expect((await s.startTeam(viewer("coach"), { code: "CEDAR234", name: "08 Boys", age: "" })).ok).toBe(false);
  });
});

describe("the sheet before joining says what really happens (Dec 8 2026)", () => {
  it("a verified club's team is joined at once; any other team asks its coach; a crew asks its captain", async () => {
    const { clubAskWords, clubEntryOf } = await import("@/lib/elite/official-teams");
    const instant = clubAskWords("team_instant", "Cedar Run 11 Boys");
    expect(instant.question).toBe("Join Cedar Run 11 Boys?");
    expect(instant.button).toBe("Join Cedar Run 11 Boys");
    expect(instant.line).not.toMatch(/let(s)? you in/);
    expect(instant.sent).toBe("You're on Cedar Run 11 Boys.");
    const ask = clubAskWords("team_coach", "Cedar Run 11 Boys");
    expect(ask.line).toMatch(/^Your coach lets you in\./);
    expect(ask.sent).toBe("Request sent. You're on Cedar Run 11 Boys once your coach lets you in.");
    expect(clubAskWords(clubEntryOf(false), "Renegados FC").line).toMatch(/^The crew's captain lets you in\./);
    expect(clubAskWords(clubEntryOf(true), "Renegados FC").line).toMatch(/^The coaches let you in\./);
    for (const w of [instant, ask]) for (const line of Object.values(w)) expect(line).not.toMatch(/—|\bthey\b|\bthem\b/);
  });
});
