import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// FIVE FRIENDS IN FIVE DAYS, END TO END (Coach Yinka, Dec 1 2026: "before
// you merge make sure the 5 invites works on both sides and all is tracked
// and live. the last thing we want is people saying we scammed them").
//
// The real server code (lib/elite/squad-pass-server.ts) runs here against
// an in-memory copy of the tables it touches, with their real keys: a
// friend counts once (teammate is the primary key), a month once per
// (player, number), a reminder once per (player, round, stage). Only the
// edges are stood in for: Stripe, the push sender and the account reader.
// Every step a player and their friends take is played in order, with the
// clock moved forward, and what each side sees is checked.

type Row = Record<string, unknown>;
const KEYS: Record<string, string[][]> = {
  elite_squad_counts: [["teammate"]],
  elite_pro_passes: [["id"], ["profile_id", "number"]],
  elite_squad_reminders: [["profile_id", "round_start", "stage"]],
  elite_players: [["id"]],
  elite_trackers: [["profile_id"]],
  elite_profiles: [["id"]],
  elite_subscriptions: [["id"]],
};
const DEFAULTS: Record<string, () => Row> = {
  elite_squad_counts: () => ({ counted_at: new Date().toISOString() }),
  elite_pro_passes: () => ({ id: `pass-${Math.random().toString(36).slice(2)}`, earned_at: new Date().toISOString(), started_at: null, ends_at: null, ended_at: null, credited_at: null }),
  elite_squad_reminders: () => ({ sent_at: new Date().toISOString() }),
  elite_players: () => ({ id: `player-${Math.random().toString(36).slice(2)}` }),
};
let db: Record<string, Row[]> = {};

class Query {
  private filters: ((r: Row) => boolean)[] = [];
  private op: "select" | "insert" | "update" = "select";
  private payload: Row = {};
  private head = false;
  private wantRows = true;
  private ordered: string | null = null;
  constructor(private table: string) {}
  select(_cols?: string, opts?: { count?: string; head?: boolean }) {
    if (this.op === "select") this.head = Boolean(opts?.head);
    else this.wantRows = true;
    return this;
  }
  insert(row: Row) {
    this.op = "insert";
    this.payload = row;
    this.wantRows = false;
    return this;
  }
  update(row: Row) {
    this.op = "update";
    this.payload = row;
    this.wantRows = false;
    return this;
  }
  eq(c: string, v: unknown) { this.filters.push((r) => r[c] === v); return this; }
  neq(c: string, v: unknown) { this.filters.push((r) => r[c] !== v); return this; }
  is(c: string, v: unknown) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
  not(c: string, _op: string, v: unknown) { this.filters.push((r) => (r[c] ?? null) !== v); return this; }
  in(c: string, vs: unknown[]) { this.filters.push((r) => vs.includes(r[c])); return this; }
  gte(c: string, v: string) { this.filters.push((r) => String(r[c]) >= v); return this; }
  lte(c: string, v: string) { this.filters.push((r) => r[c] != null && String(r[c]) <= v); return this; }
  order(c: string) { this.ordered = c; return this; }
  limit() { return this; }
  maybeSingle() { return this.run().then((r) => ({ data: (r.data as Row[] | null)?.[0] ?? null, error: r.error })); }
  then<T>(ok: (v: { data: unknown; error: unknown; count?: number }) => T, bad?: (e: unknown) => T) { return this.run().then(ok, bad); }
  private async run(): Promise<{ data: unknown; error: unknown; count?: number }> {
    const rows = (db[this.table] ??= []);
    if (this.op === "insert") {
      const row = { ...(DEFAULTS[this.table]?.() ?? {}), ...this.payload };
      for (const key of KEYS[this.table] ?? []) {
        if (rows.some((r) => key.every((k) => r[k] === row[k]))) return { data: null, error: { code: "23505", message: "duplicate key" } };
      }
      rows.push(row);
      return { data: [row], error: null };
    }
    const hit = rows.filter((r) => this.filters.every((f) => f(r)));
    if (this.op === "update") {
      for (const r of hit) Object.assign(r, this.payload);
      return { data: this.wantRows ? hit.map((r) => ({ ...r })) : null, error: null };
    }
    const out = this.ordered ? [...hit].sort((a, b) => String(a[this.ordered!]).localeCompare(String(b[this.ordered!]))) : hit;
    return { data: this.head ? null : out.map((r) => ({ ...r })), error: null, count: hit.length };
  }
}
const fake = { from: (t: string) => new Query(t) };

const pushes: { to: string; title: string; body: string; key: string | null }[] = [];
vi.mock("@/lib/elite/supabase/server", () => ({ createServiceClient: () => fake, createClient: () => fake }));
vi.mock("@/lib/elite/notify", () => ({
  notifyProfile: async (to: string, n: { title: string; body: string; key: string | null }) => {
    pushes.push({ to, title: n.title, body: n.body, key: n.key });
    return { bell: "none", pushed: 1, held: null };
  },
}));
vi.mock("@/lib/elite/legal-server", () => ({ recordConsent: async () => true }));
vi.mock("@/lib/elite/tracker-server", () => ({ getTracker: async (id: string) => db.elite_trackers.find((t) => t.profile_id === id) ?? null }));
vi.mock("@/lib/elite/free-upgrade-server", () => ({ ageOf: () => 15 }));
const credits: string[] = [];
vi.mock("@/lib/elite/pro-server", () => ({
  createProMember: async (_admin: unknown, p: { profileId: string }) => {
    db.elite_players.push({ id: `player-${p.profileId}`, profile_id: p.profileId, tier: "pro", subscription_status: "none" });
    return true;
  },
  hasRunningSubscription: async (id: string) => (db.elite_subscriptions ?? []).some((s) => s.profile_id === id && s.status === "active"),
  creditNextMonth: async (_profile: string, passId: string) => {
    credits.push(passId);
    return { result: "credited", id: `cr_${passId}` };
  },
}));

const { countTeammate, squadFor, startPass, endDuePasses, remindSquadRounds } = await import("@/lib/elite/squad-pass-server");

// 2:00 PM New York, so no push falls in the quiet hours unless a test says so
const T0 = Date.parse("2026-12-02T19:00:00Z");
const HOUR = 3_600_000;
const at = (ms: number) => vi.setSystemTime(new Date(ms));

function player(id: string, name: string, extra: Row = {}) {
  db.elite_profiles.push({ id, full_name: name, email: `${id}@example.com` });
  db.elite_trackers.push({ profile_id: id, referral_code: `CODE${id.toUpperCase()}`, referred_by: null, created_at: new Date().toISOString(), phone: null, ...extra });
}
// a friend who joined with Marcus's link (the join route writes referred_by)
const join = (id: string, name: string) => player(id, name, { referred_by: "marcus" });
// the friend's first timed training (the clock's finish, or a session photo)
const post = (id: string) => countTeammate(id);
const viewer = { profile: { id: "marcus", full_name: "Marcus Bryant", email: "marcus@example.com" } } as Parameters<typeof startPass>[0];

beforeEach(() => {
  vi.useFakeTimers();
  at(T0);
  db = { elite_squad_counts: [], elite_pro_passes: [], elite_squad_reminders: [], elite_players: [], elite_trackers: [], elite_profiles: [], elite_subscriptions: [] };
  pushes.length = 0;
  credits.length = 0;
  player("marcus", "Marcus Bryant");
});
afterEach(() => vi.useRealTimers());

describe("five friends in five days, end to end", () => {
  it("the whole way: joined, counted, the clock, the reminders, the month earned, started, and ended", async () => {
    // a friend who joined and has not trained: shown, not counted, no clock
    join("diego", "Diego Ramos");
    let card = await squadFor("marcus");
    expect(card.slots.map((x) => x.state)).toEqual(["joined", "open", "open", "open", "open"]);
    expect(card.endsAt).toBeNull();
    expect(card.waiting).toBe("Diego R. joined. Diego R. counts after posting a first timed training.");

    // Diego trains: 1 of 5, the 5 days start, Marcus is told when they end
    await post("diego");
    card = await squadFor("marcus");
    expect(card.slots.map((x) => x.state)).toEqual(["trained", "open", "open", "open", "open"]);
    expect(card.endsAt).toBe(new Date(T0 + 120 * HOUR).toISOString());
    expect(card.body).toMatch(/^1 of 5 so far\. Your 5 days end Monday, Dec 7 at 2:00 PM ET\.$/);
    expect(pushes.map((p) => p.title)).toEqual(["Your 5 days started"]);
    expect(pushes[0].body).toBe("Diego posted a timed training. That's 1 of 5. 4 more friends by Monday, Dec 7 at 2:00 PM ET earn you a month of Strive Pro.");

    // posting again never counts twice, and never tells Marcus twice
    await post("diego");
    expect(db.elite_squad_counts).toHaveLength(1);
    expect(pushes).toHaveLength(1);

    // three more over the next three days
    for (const [i, id] of ["kai", "nico", "jalen"].entries()) {
      at(T0 + (i + 1) * 24 * HOUR);
      join(id, `${id[0].toUpperCase()}${id.slice(1)} Lee`);
      await post(id);
    }
    expect((await squadFor("marcus")).body).toMatch(/^4 of 5 so far\./);

    // a day left: one reminder, and only one however often the hour runs
    at(T0 + 100 * HOUR);
    await remindSquadRounds();
    await remindSquadRounds();
    expect(pushes.filter((p) => p.title.endsWith("on your 5 days"))).toEqual([
      expect.objectContaining({ title: "20 hours left on your 5 days", body: "You're at 4 of 5. 1 more friend who posts a timed training earns you a month of Strive Pro." }),
    ]);

    // the fifth friend, one minute before the deadline: the month is earned
    at(T0 + 120 * HOUR - 60_000);
    join("andre", "Andre Smith");
    await post("andre");
    card = await squadFor("marcus");
    expect(db.elite_pro_passes).toHaveLength(1);
    expect(card.ready).toBe(1);
    expect(card.title).toBe("You earned a month of Strive Pro.");
    expect(card.endsAt).toBeNull();
    expect(pushes.at(-1)).toMatchObject({ title: "You earned a month of Strive Pro", body: "Five friends trained in 5 days. Start it when you're ready." });

    // the hour after the deadline: no reminder for a round that was won
    at(T0 + 121 * HOUR);
    const before = pushes.length;
    await remindSquadRounds();
    expect(pushes).toHaveLength(before);

    // Marcus starts it: Strive Pro is on for 30 days, no card, tracked
    const started = await startPass(viewer, null);
    expect(started).toEqual({ ok: true });
    const pass = db.elite_pro_passes[0];
    expect(pass.started_at).toBeTruthy();
    expect(Date.parse(pass.ends_at as string) - Date.parse(pass.started_at as string)).toBe(30 * 24 * HOUR);
    expect(db.elite_players.find((p) => p.profile_id === "marcus")).toMatchObject({ tier: "pro", subscription_status: "trialing" });
    // a second tap starts nothing more
    expect(await startPass(viewer, null)).toMatchObject({ ok: false });
    card = await squadFor("marcus");
    expect(card.runningUntil).toBeTruthy();
    expect(card.daysLeft).toBe(30);

    // day 29: still on. Day 30: back to free, told once, nothing else lost
    at(Date.parse(pass.ends_at as string) - HOUR);
    await endDuePasses();
    expect(db.elite_players.find((p) => p.profile_id === "marcus")?.subscription_status).toBe("trialing");
    at(Date.parse(pass.ends_at as string) + HOUR);
    await endDuePasses();
    await endDuePasses();
    expect(db.elite_players.find((p) => p.profile_id === "marcus")?.subscription_status).toBe("none");
    expect(pass.ended_at).toBeTruthy();
    expect(pushes.filter((p) => p.title === "Your free month of Strive Pro ended")).toHaveLength(1);
    expect(db.elite_trackers.find((t) => t.profile_id === "marcus")).toBeTruthy();
  });

  it("A FIRM DEADLINE: four by the deadline earns nothing, says so, and the next friend starts a fresh 5 days", async () => {
    for (const [i, id] of ["a1", "a2", "a3", "a4"].entries()) {
      at(T0 + i * HOUR);
      join(id, `Friend ${id}`);
      await post(id);
    }
    // the fifth posts exactly as the 5 days end: too late
    at(T0 + 120 * HOUR);
    join("a5", "Friend a5");
    await post("a5");
    expect(db.elite_pro_passes).toHaveLength(0);
    // a5 opened the next round, and Marcus is told that 5 days started again
    let card = await squadFor("marcus");
    expect(card.body).toMatch(/^1 of 5 so far\./);
    expect(pushes.filter((p) => p.title === "Your 5 days started")).toHaveLength(2);

    // that round runs out with nobody else: the card says it plainly
    at(T0 + 241 * HOUR);
    card = await squadFor("marcus");
    expect(card.endsAt).toBeNull();
    expect(card.body).toBe("Time ran out at 1 of 5. Your next 5 days start when your next friend posts a timed training.");
    expect(card.slots.every((x) => x.state === "open")).toBe(true);
  });

  it("the reminders: a day out and 3 hours out, at most twice a round, never at night, never once it is won", async () => {
    join("b1", "Friend b1");
    await post("b1");
    // 30 hours left: nothing yet
    at(T0 + 90 * HOUR);
    await remindSquadRounds();
    expect(pushes.filter((p) => p.title.endsWith("on your 5 days"))).toHaveLength(0);
    // 13 hours left, but 1:00 AM in New York: held to the morning
    at(Date.parse("2026-12-07T06:00:00Z"));
    await remindSquadRounds();
    expect(pushes.filter((p) => p.title.endsWith("on your 5 days"))).toHaveLength(0);
    // 7:00 AM: the day-out reminder
    at(Date.parse("2026-12-07T12:00:00Z"));
    await remindSquadRounds();
    // 2 hours left: the last one; then nothing more
    at(T0 + 118 * HOUR);
    await remindSquadRounds();
    await remindSquadRounds();
    const sent = pushes.filter((p) => p.title.endsWith("on your 5 days"));
    expect(sent.map((p) => p.title)).toEqual(["7 hours left on your 5 days", "2 hours left on your 5 days"]);
    expect(db.elite_squad_reminders.map((r) => r.stage)).toEqual(["day", "last"]);
  });

  it("a friend only counts for whoever brought them, once, and a player can never bring themselves", async () => {
    player("stranger", "Stranger Danger");
    await post("stranger");
    expect(db.elite_squad_counts).toHaveLength(0);
    db.elite_trackers.find((t) => t.profile_id === "marcus")!.referred_by = "marcus";
    await post("marcus");
    expect(db.elite_squad_counts).toHaveLength(0);
  });

  it("a player who pays by card: five in five days makes the next month free, through Stripe, once", async () => {
    db.elite_players.push({ id: "player-marcus", profile_id: "marcus", tier: "pro", subscription_status: "active" });
    db.elite_subscriptions.push({ id: "sub1", profile_id: "marcus", status: "active" });
    for (const [i, id] of ["c1", "c2", "c3", "c4", "c5"].entries()) {
      at(T0 + i * HOUR);
      join(id, `Friend ${id}`);
      await post(id);
    }
    const card = await squadFor("marcus");
    expect(card.title).toBe("You earned a free month.");
    expect(pushes.find((p) => p.title === "Your 5 days started")?.body).toMatch(/make your next month free\.$/);
    expect(await startPass(viewer, null)).toEqual({ ok: true });
    expect(await startPass(viewer, null)).toMatchObject({ ok: false });
    expect(credits).toHaveLength(1);
    expect(db.elite_pro_passes[0].credited_at).toBeTruthy();
  });
});
