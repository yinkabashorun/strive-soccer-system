import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// THE 24-HOUR LEVELS, END TO END (Coach Yinka, Dec 5 2026: "24 hours to
// invite 5 friends to sign up ... a sequence of these", levels 5, 10, 20).
// First written Dec 1 2026 ("make sure the 5 invites works on both sides
// and all is tracked and live. the last thing we want is people saying we
// scammed them").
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
// the friend adds a profile photo (the photo route then counts them)
const photo = (id: string) => {
  db.elite_profiles.find((p) => p.id === id)!.avatar_path = `${id}/avatar/x.jpg`;
  return countTeammate(id);
};
// a friend who joins and adds a photo
const bring = async (id: string, name = `Friend ${id}`) => {
  join(id, name);
  await photo(id);
};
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

const clockPushes = () => pushes.filter((p) => p.title.endsWith("on your 24 hours"));

// The reward is switched off (Dec 26 2026, SQUAD_REWARD_ON). These run again
// the day it is switched back on.
import { SQUAD_REWARD_ON } from "@/lib/elite/squad-pass";
describe.skipIf(!SQUAD_REWARD_ON)("the 24-hour levels, end to end", () => {
  it("the whole way: joined, counted on the photo, the clock, the reminder, the month earned, started, and ended", async () => {
    // a friend who joined and has no photo yet: shown, not counted, no clock
    join("diego", "Diego Ramos");
    let card = await squadFor("marcus");
    expect(card.slots.map((x) => x.state)).toEqual(["joined", "open", "open", "open", "open"]);
    expect(card.endsAt).toBeNull();
    expect(card.waiting).toBe("Diego R. joined. Diego R. counts after adding a profile photo.");

    // Diego adds his photo: 1 of 5, the 24 hours start, Marcus is told when they end
    await photo("diego");
    card = await squadFor("marcus");
    expect(card.slots.map((x) => x.state)).toEqual(["trained", "open", "open", "open", "open"]);
    expect(card.endsAt).toBe(new Date(T0 + 24 * HOUR).toISOString());
    expect(card.body).toBe("1 of 5 so far. Your 24 hours end Thursday, Dec 3 at 2:00 PM ET.");
    expect(card.title).toBe("Get 5 friends to join in 24 hours. Get a month of Strive Elite free.");
    expect(pushes.map((p) => p.title)).toEqual(["Your 24 hours started"]);
    expect(pushes[0].body).toBe("Diego joined with your link. That's 1 of 5. 4 more friends by Thursday, Dec 3 at 2:00 PM ET earn you a month of Strive Elite.");

    // a new photo or a post never counts twice, and never tells Marcus twice
    await photo("diego");
    await countTeammate("diego");
    expect(db.elite_squad_counts).toHaveLength(1);
    expect(pushes).toHaveLength(1);

    // three more that afternoon
    for (const [i, id] of ["kai", "nico", "jalen"].entries()) {
      at(T0 + (i + 1) * 2 * HOUR);
      await bring(id, `${id[0].toUpperCase()}${id.slice(1)} Lee`);
    }
    expect((await squadFor("marcus")).body).toMatch(/^4 of 5 so far\./);

    // 3 hours left: the one reminder, and only one however often the hour runs
    at(T0 + 21 * HOUR);
    await remindSquadRounds();
    await remindSquadRounds();
    expect(clockPushes()).toEqual([
      expect.objectContaining({ title: "3 hours left on your 24 hours", body: "You're at 4 of 5. 1 more friend who joins earns you a month of Strive Elite." }),
    ]);

    // the fifth friend, one minute before the deadline: the month is earned
    at(T0 + 24 * HOUR - 60_000);
    await bring("andre", "Andre Smith");
    card = await squadFor("marcus");
    expect(db.elite_pro_passes).toHaveLength(1);
    expect(card.ready).toBe(1);
    expect(card.title).toBe("You earned a month of Strive Elite.");
    expect(card.endsAt).toBeNull();
    expect(pushes.at(-1)).toMatchObject({ title: "You earned a month of Strive Elite", body: "5 friends joined in 24 hours. Start it when you're ready." });

    // the hour after the deadline: no reminder for a round that was won
    at(T0 + 25 * HOUR);
    const before = pushes.length;
    await remindSquadRounds();
    expect(pushes).toHaveLength(before);

    // Marcus starts it: Strive Elite is on for 30 days, no card, tracked
    expect(await startPass(viewer, null)).toEqual({ ok: true });
    const pass = db.elite_pro_passes[0];
    expect(Date.parse(pass.ends_at as string) - Date.parse(pass.started_at as string)).toBe(30 * 24 * HOUR);
    expect(db.elite_players.find((p) => p.profile_id === "marcus")).toMatchObject({ tier: "pro", subscription_status: "trialing" });
    // a second tap starts nothing more
    expect(await startPass(viewer, null)).toMatchObject({ ok: false });
    card = await squadFor("marcus");
    expect(card.runningUntil).toBeTruthy();
    expect(card.daysLeft).toBe(30);
    // and the next level is on the card
    expect(card.title).toBe("Level 2: get 10 friends to join in 24 hours. Get 2 months of Strive Elite free.");
    expect(card).toMatchObject({ level: 2, need: 10, got: 0 });

    // day 29: still on. Day 30: back to free, told once, nothing else lost
    at(Date.parse(pass.ends_at as string) - HOUR);
    await endDuePasses();
    expect(db.elite_players.find((p) => p.profile_id === "marcus")?.subscription_status).toBe("trialing");
    at(Date.parse(pass.ends_at as string) + HOUR);
    await endDuePasses();
    await endDuePasses();
    expect(db.elite_players.find((p) => p.profile_id === "marcus")?.subscription_status).toBe("none");
    expect(pushes.filter((p) => p.title === "Your free month of Strive Elite ended")).toHaveLength(1);
    expect(db.elite_trackers.find((t) => t.profile_id === "marcus")).toBeTruthy();
  });

  it("THE LEVELS: 5 for a month, then 10 for 2 months, then 20 for 3, six months in all, then done", async () => {
    let n = 0;
    const many = async (count: number, start: number) => {
      for (let i = 0; i < count; i++) {
        at(start + i * 10 * 60_000);
        await bring(`f${n++}`);
      }
    };
    await many(5, T0);
    expect(db.elite_pro_passes).toHaveLength(1);
    // an earned month waiting is the card's one ask; once it is started the
    // next level shows
    await startPass(viewer, null);

    // level 2: 10 friends inside a fresh 24 hours, the bar on the card
    await many(3, T0 + 48 * HOUR);
    let card = await squadFor("marcus");
    expect(card).toMatchObject({ level: 2, need: 10, got: 3 });
    expect(card.body).toMatch(/^3 of 10 so far\./);
    expect(card.slots).toHaveLength(5); // an older build still draws one row of five
    await many(7, T0 + 48 * HOUR + 3 * 10 * 60_000);
    expect(db.elite_pro_passes.map((p) => p.number)).toEqual([1, 2, 3]);
    expect(pushes.at(-1)).toMatchObject({ title: "You earned 2 months of Strive Elite", body: "10 friends joined in 24 hours. Start it when you're ready." });
    card = await squadFor("marcus");
    expect(card.title).toBe("You have 2 months of Strive Elite ready.");

    // level 3: 20 friends, 3 months
    await many(20, T0 + 96 * HOUR);
    expect(db.elite_pro_passes).toHaveLength(6);
    expect(pushes.at(-1)?.title).toBe("You earned 3 months of Strive Elite");

    // every level done: more friends earn nothing more, and no clock runs
    await many(5, T0 + 200 * HOUR);
    expect(db.elite_pro_passes).toHaveLength(6);
    for (let i = 0; i < 5; i++) await startPass(viewer, null);
    card = await squadFor("marcus");
    expect(card.canEarnMore).toBe(false);
    expect(card.title).toBe("Every level done.");
    expect(card.endsAt).toBeNull();
  });

  it("A FIRM DEADLINE: four by the deadline earns nothing, says so, and the next friend starts a fresh 24 hours at the same level", async () => {
    for (const [i, id] of ["a1", "a2", "a3", "a4"].entries()) {
      at(T0 + i * HOUR);
      await bring(id);
    }
    // the fifth joins exactly as the 24 hours end: too late
    at(T0 + 24 * HOUR);
    await bring("a5");
    expect(db.elite_pro_passes).toHaveLength(0);
    let card = await squadFor("marcus");
    expect(card.body).toMatch(/^1 of 5 so far\./);
    expect(card.level).toBe(1);
    expect(pushes.filter((p) => p.title === "Your 24 hours started")).toHaveLength(2);

    // that round runs out with nobody else: the card says it plainly
    at(T0 + 49 * HOUR);
    card = await squadFor("marcus");
    expect(card.endsAt).toBeNull();
    expect(card.body).toBe("Time ran out at 1 of 5. Your next 24 hours start when your next friend joins.");
    expect(card.slots.every((x) => x.state === "open")).toBe(true);
  });

  it("the reminder: one, 3 hours out, never at night, never more than once a round", async () => {
    await bring("b1");
    // 12 hours in, 2:00 AM New York: nothing
    at(T0 + 12 * HOUR);
    await remindSquadRounds();
    // 4 hours left: nothing yet
    at(T0 + 20 * HOUR);
    await remindSquadRounds();
    expect(clockPushes()).toHaveLength(0);
    // 2 and a half hours left: the one reminder; then nothing more
    at(T0 + 21.5 * HOUR);
    await remindSquadRounds();
    at(T0 + 23 * HOUR);
    await remindSquadRounds();
    expect(clockPushes().map((p) => p.title)).toEqual(["2 hours left on your 24 hours"]);
    expect(db.elite_squad_reminders.map((r) => r.stage)).toEqual(["last"]);
    // the whole round: the start and the reminder, two pushes at most
    expect(pushes).toHaveLength(2);
  });

  it("no photo, no count; a friend only counts for whoever brought them; nobody brings themselves", async () => {
    join("nophoto", "No Photo");
    await countTeammate("nophoto");
    expect(db.elite_squad_counts).toHaveLength(0);
    player("stranger", "Stranger Danger");
    await photo("stranger");
    expect(db.elite_squad_counts).toHaveLength(0);
    db.elite_trackers.find((t) => t.profile_id === "marcus")!.referred_by = "marcus";
    await photo("marcus");
    expect(db.elite_squad_counts).toHaveLength(0);
  });

  it("a player who pays by card: five in 24 hours makes the next month free, through Stripe, once", async () => {
    db.elite_players.push({ id: "player-marcus", profile_id: "marcus", tier: "pro", subscription_status: "active" });
    db.elite_subscriptions.push({ id: "sub1", profile_id: "marcus", status: "active" });
    for (const [i, id] of ["c1", "c2", "c3", "c4", "c5"].entries()) {
      at(T0 + i * HOUR);
      await bring(id);
    }
    const card = await squadFor("marcus");
    expect(card.title).toBe("You earned a free month.");
    expect(pushes.find((p) => p.title === "Your 24 hours started")?.body).toMatch(/make your next month free\.$/);
    expect(await startPass(viewer, null)).toEqual({ ok: true });
    expect(await startPass(viewer, null)).toMatchObject({ ok: false });
    expect(credits).toHaveLength(1);
    expect(db.elite_pro_passes[0].credited_at).toBeTruthy();
  });
});
