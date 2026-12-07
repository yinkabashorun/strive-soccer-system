import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  CLUB_COACHES_MAX,
  COACH_ADD_REFUSED,
  COACH_PERIODS,
  COACH_VIEW_LINE,
  NO_TIMED_TRAINING,
  cleanPeriod,
  coachAddDecision,
  coachLastLine,
  coachRows,
  coachesLine,
  mayReadCoachView,
  parseCoachHandle,
  periodRange,
  type CoachLog,
} from "@/lib/elite/club-coaches";

// CLUB COACHES AND THE COACH VIEW (Coach Yinka, Dec 7 2026: "build the coach
// view"). A partner club's coach sees which of the club's players train on
// their own and how much: timed training only, never photos or posts.

const root = path.resolve(__dirname, "..");
const code = (p: string) => readFileSync(path.join(root, p), "utf8");

// ---- An in-memory database for the server half ------------------------------

type Row = Record<string, unknown>;
const db: { tables: Record<string, Row[]>; missing: Set<string> } = { tables: {}, missing: new Set() };

class Query implements PromiseLike<{ data: unknown; error: unknown }> {
  private filters: ((r: Row) => boolean)[] = [];
  private orderBy: { col: string; asc: boolean }[] = [];
  private lim: number | null = null;
  private from0 = 0;
  private to0: number | null = null;
  private single = false;
  private op: "select" | "insert" | "delete" = "select";
  private payload: Row | null = null;
  constructor(private table: string) {}
  select() {
    return this;
  }
  insert(row: Row) {
    this.op = "insert";
    this.payload = row;
    return this;
  }
  delete() {
    this.op = "delete";
    return this;
  }
  eq(c: string, v: unknown) {
    this.filters.push((r) => r[c] === v);
    return this;
  }
  neq(c: string, v: unknown) {
    this.filters.push((r) => r[c] !== v);
    return this;
  }
  in(c: string, vs: unknown[]) {
    this.filters.push((r) => vs.includes(r[c]));
    return this;
  }
  gte(c: string, v: string) {
    this.filters.push((r) => String(r[c]) >= v);
    return this;
  }
  lte(c: string, v: string) {
    this.filters.push((r) => String(r[c]) <= v);
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orderBy.push({ col, asc: opts?.ascending !== false });
    return this;
  }
  limit(n: number) {
    this.lim = n;
    return this;
  }
  range(a: number, b: number) {
    this.from0 = a;
    this.to0 = b;
    return this;
  }
  maybeSingle() {
    this.single = true;
    return this;
  }
  then<A, B>(ok?: ((v: { data: unknown; error: unknown }) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve(this.run()).then(ok, bad);
  }
  private run(): { data: unknown; error: unknown } {
    if (db.missing.has(this.table)) return { data: null, error: { code: "42P01", message: `relation "public.${this.table}" does not exist` } };
    const all = (db.tables[this.table] ??= []);
    if (this.op === "insert") {
      all.push({ ...this.payload, created_at: new Date().toISOString() });
      return { data: null, error: null };
    }
    let rows = all.filter((r) => this.filters.every((f) => f(r)));
    if (this.op === "delete") {
      db.tables[this.table] = all.filter((r) => !rows.includes(r));
      return { data: null, error: null };
    }
    for (const o of [...this.orderBy].reverse()) rows = [...rows].sort((x, y) => (String(x[o.col]) < String(y[o.col]) ? -1 : String(x[o.col]) > String(y[o.col]) ? 1 : 0) * (o.asc ? 1 : -1));
    if (this.to0 !== null) rows = rows.slice(this.from0, this.to0 + 1);
    if (this.lim !== null) rows = rows.slice(0, this.lim);
    if (this.single) return { data: rows[0] ?? null, error: null };
    return { data: rows, error: null };
  }
}
const admin = { from: (t: string) => new Query(t) };

vi.mock("@/lib/elite/supabase/server", () => ({ createServiceClient: () => admin, createClient: () => admin }));
vi.mock("@/lib/elite/tracker-server", () => ({
  clubById: async (_a: unknown, id: string) => (db.tables.elite_tracker_clubs ?? []).find((c) => c.id === id) ?? null,
  membersOf: async (_a: unknown, id: string) => (db.tables.elite_tracker_club_members ?? []).filter((m) => m.club_id === id),
  fullNamesOf: async (_a: unknown, ids: string[]) =>
    new Map((db.tables.elite_profiles ?? []).filter((p) => ids.includes(p.id as string)).map((p) => [p.id as string, p.full_name as string])),
  avatarsOf: async (_a: unknown, ids: string[]) => new Map(ids.map((id) => [id, `https://signed/avatars/${id}.jpg`])),
  blocksWith: async (_a: unknown, me: string, ids: string[]) =>
    (db.tables.elite_tracker_blocks ?? []).filter((b) => (b.blocker === me && ids.includes(b.blocked as string)) || (b.blocked === me && ids.includes(b.blocker as string))),
}));
vi.mock("@/lib/elite/account-profile-server", () => ({
  accountByUsername: async (_a: unknown, name: string) => {
    const p = (db.tables.elite_profiles ?? []).find((x) => x.username === name);
    return p ? { id: p.id as string, full_name: p.full_name as string } : null;
  },
}));
vi.mock("@/lib/elite/club-photo-server", () => ({ clubPhotosForCoach: async () => new Map() }));

const server = () => import("@/lib/elite/club-coaches-server");

type V = { profile: { id: string; full_name: string }; role: string; demo: boolean; emailDue: boolean; playerId: null };
const as = (id: string, role = "player"): V => ({ profile: { id, full_name: id }, role, demo: false, emailDue: false, playerId: null });

const TODAY = "2026-11-24"; // a Tuesday: this week is Mon Nov 23 to Sun Nov 29
function seed() {
  db.missing = new Set();
  db.tables = {
    elite_tracker_clubs: [
      { id: "club-a", name: "Cedar Run 09s", kind: "player", captain_id: "cap", archived_at: null },
      { id: "club-b", name: "Other FC", kind: "player", captain_id: "x", archived_at: null },
    ],
    elite_tracker_club_members: [
      { club_id: "club-a", profile_id: "cap", joined_at: "2026-10-01" },
      { club_id: "club-a", profile_id: "p1", joined_at: "2026-10-02" },
      { club_id: "club-a", profile_id: "p2", joined_at: "2026-10-03" },
      { club_id: "club-b", profile_id: "q1", joined_at: "2026-10-03" },
    ],
    elite_profiles: [
      { id: "cap", full_name: "Cap Tain", role: "player", email: "cap@x.com", username: "cap" },
      { id: "p1", full_name: "Diego Ruiz", role: "player", email: "d@x.com", username: "diego" },
      { id: "p2", full_name: "Nico Alvarez", role: "player", email: "n@x.com", username: "nico" },
      { id: "q1", full_name: "Quinn One", role: "player", email: "q@x.com", username: "quinn" },
      { id: "coachA", full_name: "Mike Stone", role: "player", email: "mike@club.com", username: "coachmike" },
      { id: "coachB", full_name: "Dana Reyes", role: "player", email: "dana@club.com", username: "dana" },
      { id: "staff", full_name: "Coach Yinka", role: "admin", email: "y@strive.com", username: null },
    ],
    elite_club_coaches: [{ club_id: "club-a", profile_id: "coachA", created_at: "2026-12-01T00:00:00Z" }],
    elite_training_logs: [
      // p1: timed training this week, gym, a typed length, and a photo post
      { id: "l1", profile_id: "p1", trained_on: "2026-11-23", minutes: 50, kind: "training", proof: "clock", photo_path: "p1/a.jpg", caption: "weak foot" },
      { id: "l2", profile_id: "p1", trained_on: "2026-11-24", minutes: 30, kind: "training", proof: "session", photo_path: null, caption: null },
      { id: "l3", profile_id: "p1", trained_on: "2026-11-24", minutes: 90, kind: "gym", proof: "clock", photo_path: null, caption: null },
      { id: "l4", profile_id: "p1", trained_on: "2026-11-23", minutes: 120, kind: "training", proof: "typed", photo_path: null, caption: null },
      // p2: only before this week, inside the last 4 weeks
      { id: "l5", profile_id: "p2", trained_on: "2026-11-10", minutes: 40, kind: "training", proof: "clock", photo_path: "p2/b.jpg", caption: "secret note" },
      // q1 is on another club
      { id: "l6", profile_id: "q1", trained_on: "2026-11-24", minutes: 70, kind: "training", proof: "clock", photo_path: null, caption: null },
    ],
  };
}

// ---- The pure rules ------------------------------------------------------------

describe("who may read a club's coach view", () => {
  it("a listed coach, and Strive staff; never a member, the captain included", () => {
    expect(mayReadCoachView({ role: "player", clubId: "a", coachOf: new Set(["a"]) })).toBe(true);
    expect(mayReadCoachView({ role: "coach", clubId: "a", coachOf: new Set() })).toBe(true);
    expect(mayReadCoachView({ role: "admin", clubId: "a", coachOf: new Set() })).toBe(true);
    expect(mayReadCoachView({ role: "player", clubId: "a", coachOf: new Set() })).toBe(false);
    // a coach of club B cannot read club A
    expect(mayReadCoachView({ role: "player", clubId: "a", coachOf: new Set(["b"]) })).toBe(false);
  });
});

describe("adding a coach", () => {
  const ok = { adderRole: "admin", target: { role: "player" }, already: false, count: 0, ended: false };
  it("Strive staff only: a player, a club's captain included, can never add one", () => {
    expect(coachAddDecision(ok)).toBe("ok");
    expect(coachAddDecision({ ...ok, adderRole: "coach" })).toBe("ok");
    expect(coachAddDecision({ ...ok, adderRole: "player" })).toBe("not_staff");
  });
  it(`${CLUB_COACHES_MAX} coaches a club at most`, () => {
    expect(CLUB_COACHES_MAX).toBe(5);
    expect(coachAddDecision({ ...ok, count: 4 })).toBe("ok");
    expect(coachAddDecision({ ...ok, count: 5 })).toBe("full");
    expect(COACH_ADD_REFUSED.full).toBe("A club has 5 coaches at most. Remove one first.");
  });
  it("no account, a staff account, already a coach, or a club that ended is refused", () => {
    expect(coachAddDecision({ ...ok, target: null })).toBe("no_account");
    expect(coachAddDecision({ ...ok, target: { role: "admin" } })).toBe("staff_account");
    expect(coachAddDecision({ ...ok, already: true })).toBe("already");
    expect(coachAddDecision({ ...ok, ended: true })).toBe("ended");
  });
  it("an exact email or an exact @username", () => {
    expect(parseCoachHandle(" Mike@Club.com ")).toEqual({ kind: "email", value: "mike@club.com" });
    expect(parseCoachHandle("@CoachMike")).toEqual({ kind: "username", value: "coachmike" });
    expect(parseCoachHandle("coach.mike")).toEqual({ kind: "username", value: "coach.mike" });
    expect(parseCoachHandle("")).toBeNull();
    expect(parseCoachHandle("two words")).toBeNull();
    expect(parseCoachHandle(42)).toBeNull();
  });
});

describe("what the players are told", () => {
  it("names each coach by first name", () => {
    expect(coachesLine([])).toBeNull();
    expect(coachesLine(["Mike Stone"])).toBe("Coach Mike sees this club's training time.");
    expect(coachesLine(["Mike Stone", "Dana Reyes"])).toBe("Coaches Mike and Dana see this club's training time.");
    expect(coachesLine(["Mike Stone", "Dana Reyes", "Sam Kerr"])).toBe("Coaches Mike, Dana and Sam see this club's training time.");
  });
});

describe("the period", () => {
  it("New York weeks, Monday to Sunday: this week, or this week and the 3 before", () => {
    expect(periodRange("week", TODAY)).toEqual({ since: "2026-11-23", until: "2026-11-29" });
    expect(periodRange("four", TODAY)).toEqual({ since: "2026-11-02", until: "2026-11-29" });
    // a Sunday still belongs to its own week
    expect(periodRange("week", "2026-11-29")).toEqual({ since: "2026-11-23", until: "2026-11-29" });
    expect(cleanPeriod("four")).toBe("four");
    expect(cleanPeriod("anything")).toBe("week");
    expect(COACH_PERIODS.map((p) => p.label)).toEqual(["This week", "Last 4 weeks"]);
  });
});

describe("the rows", () => {
  const members = [
    { id: "a", fullName: "Diego Ruiz", photo: "pa" },
    { id: "b", fullName: "Nico Alvarez", photo: null },
    { id: "c", fullName: "Eli Park", photo: null },
  ];
  const logs: CoachLog[] = [
    { profile_id: "a", trained_on: "2026-11-23", minutes: 60, kind: "training", proof: "clock" },
    { profile_id: "a", trained_on: "2026-11-24", minutes: 30, kind: "training", proof: "session" },
    { profile_id: "a", trained_on: "2026-11-24", minutes: 200, kind: "gym", proof: "clock" },
    { profile_id: "b", trained_on: "2026-11-23", minutes: 45, kind: "training", proof: "before" },
    { profile_id: "b", trained_on: "2026-11-23", minutes: 300, kind: "training", proof: "typed" },
    { profile_id: "b", trained_on: "2026-11-09", minutes: 45, kind: "training", proof: "clock" },
  ];
  const lastDay = new Map([
    ["a", "2026-11-24"],
    ["b", "2026-11-23"],
  ]);

  it("timed training only, the most first; gym and typed time never count", () => {
    const { rows, totals } = coachRows({ members, logs, lastDay, period: "week", today: TODAY });
    expect(rows.map((r) => [r.name, r.sessions, r.minutes])).toEqual([
      ["Diego R.", 2, 90],
      ["Nico A.", 1, 45],
      ["Eli P.", 0, 0],
    ]);
    expect(rows[0].share).toBe(1);
    expect(rows[1].share).toBe(0.5);
    expect(rows[2].time).toBe(NO_TIMED_TRAINING);
    expect(rows[2].last).toBe("No timed training yet");
    expect(totals).toEqual({ players: 3, trained: 2, minutes: 135, total: "2h 15m", perPlayer: "45m" });
  });

  it("the last 4 weeks reach back three weeks", () => {
    const { rows } = coachRows({ members, logs, lastDay, period: "four", today: TODAY });
    expect(rows.find((r) => r.id === "b")!.minutes).toBe(90);
  });

  it("says when each player last trained, never what was missed", () => {
    expect(coachLastLine("2026-11-24", TODAY)).toBe("Trained today");
    expect(coachLastLine("2026-11-23", TODAY)).toBe("Last trained yesterday");
    expect(coachLastLine("2026-11-20", TODAY)).toBe("Last trained Friday");
    expect(coachLastLine("2026-10-14", TODAY)).toBe("Last trained Oct 14");
    expect(coachLastLine(null, TODAY)).toBe("No timed training yet");
  });

  it("a row carries the profile photo and the time, nothing else", () => {
    const { rows } = coachRows({ members, logs, lastDay, period: "week", today: TODAY });
    expect(Object.keys(rows[0]).sort()).toEqual(["id", "initials", "last", "minutes", "name", "photo", "sessions", "share", "time"]);
  });
});

// ---- The server ----------------------------------------------------------------

describe("the coach view on the server", () => {
  beforeEach(seed);

  it("a listed coach reads their club", async () => {
    const view = await (await server()).clubCoachViewFor(as("coachA") as never, "club-a", "week", TODAY);
    expect(typeof view).toBe("object");
    if (typeof view === "string") return;
    expect(view.line).toBe(COACH_VIEW_LINE);
    expect(view.rows.map((r) => [r.name, r.minutes])).toEqual([
      ["Diego R.", 80],
      ["Cap T.", 0],
      ["Nico A.", 0],
    ]);
    // Nico trained before this week: the last day is read all the same
    expect(view.rows.find((r) => r.name === "Nico A.")!.last).toBe("Last trained Nov 10");
    // the coach is not a member, and is never counted in the club
    expect(view.totals.players).toBe(3);
  });

  it("a member who is not a coach, the captain included, is refused", async () => {
    const s = await server();
    expect(await s.clubCoachViewFor(as("p1") as never, "club-a", "week", TODAY)).toBe("forbidden");
    expect(await s.clubCoachViewFor(as("cap") as never, "club-a", "week", TODAY)).toBe("forbidden");
  });

  it("a coach of one club cannot read another", async () => {
    expect(await (await server()).clubCoachViewFor(as("coachA") as never, "club-b", "week", TODAY)).toBe("forbidden");
  });

  it("Strive staff read any club", async () => {
    const view = await (await server()).clubCoachViewFor(as("staff", "admin") as never, "club-b", "week", TODAY);
    expect(typeof view === "object" && view.rows[0].minutes).toBe(70);
  });

  it("carries no training photo, post id, caption, note or props", async () => {
    const view = await (await server()).clubCoachViewFor(as("coachA") as never, "club-a", "four", TODAY);
    const text = JSON.stringify(view);
    for (const leak of ["p1/a.jpg", "p2/b.jpg", "weak foot", "secret note", '"l1"', '"l5"', "props", "caption", "photo_path"]) expect(text).not.toContain(leak);
    // the profile photo is the only picture, a signed avatar
    for (const r of (view as { rows: { photo: string | null }[] }).rows) expect(r.photo ?? "").toMatch(/^(https:\/\/signed\/avatars\/|)/);
  });

  it("fails closed before 102 is applied: nobody is a coach, nothing is shown", async () => {
    db.missing.add("elite_club_coaches");
    const s = await server();
    expect(await s.clubCoachViewFor(as("coachA") as never, "club-a", "week", TODAY)).toBe("forbidden");
    expect(await s.coachingCardsFor(as("coachA") as never)).toBeNull();
    expect(await s.coachesLineFor(admin as never, "club-a")).toBeNull();
    expect((await s.coachesOfClub(admin as never, "club-a")).available).toBe(false);
    const added = await s.addClubCoach(as("staff", "admin") as never, "club-a", "dana@club.com");
    expect(added).toEqual({ ok: false, error: "Club coaches are not switched on yet." });
  });

  it("the club's players are told who sees its training time", async () => {
    expect(await (await server()).coachesLineFor(admin as never, "club-a")).toBe("Coach Mike sees this club's training time.");
    expect(await (await server()).coachesLineFor(admin as never, "club-b")).toBeNull();
  });

  it("the Clubs tab gets a card for each club the account coaches", async () => {
    const cards = await (await server()).coachingCardsFor(as("coachA") as never);
    expect(cards).toEqual([{ id: "club-a", name: "Cedar Run 09s", members: 3 }]);
    expect(await (await server()).coachingCardsFor(as("p1") as never)).toBeNull();
  });

  it("staff add by email or @username; a captain never can; 5 at most", async () => {
    const s = await server();
    expect(await s.addClubCoach(as("cap") as never, "club-a", "dana@club.com")).toEqual({ ok: false, error: COACH_ADD_REFUSED.not_staff });
    expect(await s.addClubCoach(as("staff", "admin") as never, "club-a", "@dana")).toEqual({ ok: true, name: "Dana Reyes" });
    expect(await s.addClubCoach(as("staff", "admin") as never, "club-a", "dana@club.com")).toEqual({ ok: false, error: COACH_ADD_REFUSED.already });
    expect(await s.addClubCoach(as("staff", "admin") as never, "club-a", "y@strive.com")).toEqual({ ok: false, error: COACH_ADD_REFUSED.staff_account });
    expect(await s.addClubCoach(as("staff", "admin") as never, "club-a", "nobody@x.com")).toEqual({ ok: false, error: COACH_ADD_REFUSED.no_account });
    expect(await s.coachesLineFor(admin as never, "club-a")).toBe("Coaches Mike and Dana see this club's training time.");
    for (const id of ["c3", "c4", "c5"]) db.tables.elite_club_coaches.push({ club_id: "club-a", profile_id: id, created_at: "2026-12-02" });
    expect(await s.addClubCoach(as("staff", "admin") as never, "club-a", "quinn")).toEqual({ ok: false, error: COACH_ADD_REFUSED.full });
    expect(await s.removeClubCoach(as("cap") as never, "club-a", "coachA")).toEqual({ ok: false, error: COACH_ADD_REFUSED.not_staff });
    expect(await s.removeClubCoach(as("staff", "admin") as never, "club-a", "coachA")).toEqual({ ok: true });
    expect(await s.clubCoachViewFor(as("coachA") as never, "club-a", "week", TODAY)).toBe("forbidden");
  });

  it("being a coach never makes the account a member of the club", async () => {
    await (await server()).addClubCoach(as("staff", "admin") as never, "club-a", "@dana");
    expect(db.tables.elite_tracker_club_members.some((m) => m.profile_id === "coachB")).toBe(false);
  });
});

// ---- The wiring ------------------------------------------------------------------

describe("the wiring", () => {
  it("the migration is additive, row security on, one staff read policy, no write policy", () => {
    const sql = code("supabase/migrations/102_club_coaches.sql");
    expect(sql).toMatch(/create table if not exists public\.elite_club_coaches/);
    expect(sql).toMatch(/primary key \(club_id, profile_id\)/);
    expect(sql).toMatch(/enable row level security/);
    expect(sql).toMatch(/for select using \(public\.elite_is_coach\(\)\)/);
    expect(sql).not.toMatch(/\bdrop\b/i);
    expect(sql).not.toMatch(/for (insert|update|delete|all)\b/i);
  });

  it("the app's route checks who is asking, and the staff actions are staff only", () => {
    const route = code("app/api/app/free/clubs/[id]/coach/route.ts");
    expect(route).toContain("clubCoachViewFor");
    expect(route).toContain("403");
    const actions = code("lib/elite/club-coaches-actions.ts");
    expect(actions).toMatch(/viewer\.role === "player"\) return \{ ok: false, error: COACH_ADD_REFUSED\.not_staff \}/);
  });

  it("the coach view's read never selects a photo, a caption or a note", () => {
    const s = code("lib/elite/club-coaches-server.ts");
    const select = s.match(/from\("elite_training_logs"\)\s*\.select\("([^"]+)"\)/g) ?? [];
    expect(select.length).toBeGreaterThan(0);
    for (const sel of select) expect(sel).not.toMatch(/photo|caption|note|audience/);
  });

  it("the screen is one the gatekeeper knows (club/[id]/coach under club)", () => {
    expect(readdirSync(path.join(root, "mobile/app/club/[id]"))).toContain("coach.tsx");
    expect(code("mobile/src/navigation.ts")).toMatch(/FREE_ROUTES = new Set\(\[[^\]]*"club"/);
    expect(code("mobile/src/navigation.ts")).toContain("app/club/[id]/coach.tsx");
  });

  it("the coach screen draws no post, props or training photo", () => {
    const screen = code("mobile/app/club/[id]/coach.tsx");
    for (const bad of ["PhotoTiles", "FeedCards", "useProps", "photoUrl", "caption", "PlayerLink"]) expect(screen).not.toContain(bad);
    // a row opens nothing
    expect(screen).not.toMatch(/router\.push\(`\/player/);
  });

  it("the players are told, on the phone and the website, and in the Privacy Policy and for parents", () => {
    expect(code("mobile/app/club/[id]/index.tsx")).toContain("c.coachesLine");
    expect(code("components/elite/ClubScreen.tsx")).toContain("coachesLine");
    const privacy = code("app/privacy/page.tsx");
    expect(privacy).toMatch(/A club&apos;s coaches/);
    expect(privacy).toMatch(/NOT LAWYER-READ \(Dec 7 2026, "A club's coaches"\)/);
    expect(privacy).toMatch(/never\s+see a player&apos;s training photos, posts/);
    expect(code("app/parents/page.tsx")).toMatch(/never their training photos or posts/);
  });

  it("the example mode shows a coach view, and the simulator pictures it", () => {
    expect(code("mobile/src/api/fixtures-clubs.ts")).toContain('more === "coach"');
    expect(code("mobile/sim/shots.sh")).toMatch(/^46b-club-coach-view\|locked\|club\/c-cedar\/coach\|/m);
  });
});
