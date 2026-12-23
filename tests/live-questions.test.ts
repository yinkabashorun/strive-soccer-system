import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// QUESTIONS FOR THE SUNDAY LIVE CALL (108; Coach Yinka, Dec 22 2026: "they
// submit questions in the app and i ask the guest the questions on the
// call"). What is held here:
//   - the rules: 3 a member a call, 200 characters, cleaned, the word filter,
//     open until the call ends, most wanted first
//   - who sees what: never across a block, never one you reported, a hidden
//     one only to its writer
//   - votes: one a member, never your own, taken back
//   - delete: your own, until it is asked; report: never your own
//   - "Asked" tells the writer once, whatever the coach toggles after
//   - the routes are member-gated; the migration's shape

const CALL = {
  id: "11111111-1111-4111-8111-111111111111",
  scheduled_at: "2027-01-11T00:00:00.000Z", // Sun Jan 10 2027, 7 PM New York
  zoom_url: "https://zoom.us/j/1",
  guest_name: "Coach Gary",
  guest_line: "Armenia U19",
  guest_photo_url: null,
  replay_url: null,
};
const START = Date.parse(CALL.scheduled_at);
const MIN = 60_000;

type Row = Record<string, unknown>;
const db = {
  questions: [] as Row[],
  votes: [] as Row[],
  reports: [] as Row[],
  players: [] as Row[],
  blocks: [] as { blocker: string; blocked: string }[],
  notified: [] as { player: string; title: string; body: string; key: string | null }[],
  claimed: new Set<string>(),
  missing: false,
};
let seq = 0;
const table = (t: string): Row[] =>
  t === "elite_live_questions" ? db.questions : t === "elite_live_question_votes" ? db.votes : t === "elite_live_question_reports" ? db.reports : t === "elite_players" ? db.players : [];

function builder(t: string) {
  let mode: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  let payload: Row | null = null;
  let head = false;
  let filters: ((r: Row) => boolean)[] = [];
  let single = false;
  const run = () => {
    if (db.missing && t.startsWith("elite_live_question")) return { data: null, count: null, error: { code: "42P01", message: `relation "${t}" does not exist` } };
    const rows = table(t);
    const match = rows.filter((r) => filters.every((f) => f(r)));
    if (mode === "insert") {
      if (t === "elite_live_questions") {
        const n = rows.filter((r) => r.call_id === payload!.call_id && r.player_id === payload!.player_id).length;
        if (n >= 3) return { data: null, error: { code: "P0001", message: "live_question_cap" } };
      }
      const row = { id: `q${++seq}`, hidden: false, asked_at: null, created_at: new Date(Date.now() + seq).toISOString(), ...payload };
      rows.push(row);
      return { data: row, error: null };
    }
    if (mode === "upsert") {
      if (!rows.some((r) => r.question_id === payload!.question_id && r.player_id === payload!.player_id)) rows.push({ ...payload });
      return { data: null, error: null };
    }
    if (mode === "update") {
      for (const r of match) Object.assign(r, payload);
      return { data: single ? match[0] ?? null : match, error: null };
    }
    if (mode === "delete") {
      for (const r of match) rows.splice(rows.indexOf(r), 1);
      return { data: null, error: null };
    }
    if (head) return { data: null, count: match.length, error: null };
    return { data: single ? match[0] ?? null : match, error: null };
  };
  const b: Record<string, unknown> = {
    select: (_c?: string, o?: { head?: boolean }) => ((head = Boolean(o?.head)), b),
    insert: (p: Row) => ((mode = "insert"), (payload = p), b),
    upsert: (p: Row) => ((mode = "upsert"), (payload = p), b),
    update: (p: Row) => ((mode = "update"), (payload = p), b),
    delete: () => ((mode = "delete"), b),
    eq: (c: string, v: unknown) => ((filters = [...filters, (r) => r[c] === v]), b),
    is: (c: string, v: unknown) => ((filters = [...filters, (r) => (r[c] ?? null) === v]), b),
    in: (c: string, vs: unknown[]) => ((filters = [...filters, (r) => vs.includes(r[c])]), b),
    order: () => b,
    limit: () => b,
    single: () => ((single = true), b),
    maybeSingle: () => ((single = true), b),
    then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, bad),
  };
  return b;
}
vi.mock("@/lib/elite/supabase/server", () => ({ createServiceClient: () => ({ from: (t: string) => builder(t) }) }));
vi.mock("next/cache", async (actual) => ({ ...(await actual<typeof import("next/cache")>()), unstable_noStore: () => undefined }));
vi.mock("@/lib/elite/live-call-data", () => ({ getCurrentLiveCall: async () => CALL }));
vi.mock("@/lib/elite/tracker-server", () => ({
  commentBlockedAmong: async (_a: unknown, me: string, ids: string[]) => {
    const out = new Set<string>();
    for (const b of db.blocks) {
      if (b.blocker === me && ids.includes(b.blocked)) out.add(b.blocked);
      if (b.blocked === me && ids.includes(b.blocker)) out.add(b.blocker);
    }
    return out;
  },
}));
vi.mock("@/lib/elite/notify", () => ({
  notifyPlayer: async (player: string, n: { title: string; body: string; key: string | null }) => {
    const k = `${player}:${n.key}`;
    if (db.claimed.has(k)) return { bell: "already", pushed: 0, held: "already" };
    db.claimed.add(k);
    db.notified.push({ player, title: n.title, body: n.body, key: n.key });
    return { bell: "written", pushed: 1, held: null };
  },
}));

import {
  LIVE_QUESTION_MAX,
  LIVE_QUESTIONS_PER_CALL,
  LIVE_QUESTION_WORDS as W,
  cleanQuestion,
  countWords,
  leftWords,
  questionsOpen,
  questionsTitle,
  sortQuestions,
  visibleQuestions,
  type LiveQuestionRow,
} from "@/lib/elite/live-questions";
import { liveQuestionNotice, noticeProblems } from "@/lib/elite/notices";
import { OFFENSIVE_MESSAGE } from "@/lib/elite/text-filter";
import {
  askQuestion,
  deleteQuestion,
  mayUseQuestions,
  questionsFor,
  questionsForCoach,
  reportQuestion,
  setQuestionAsked,
  setQuestionHidden,
  voteQuestion,
} from "@/lib/elite/live-questions-server";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const A = { playerId: "pa", profileId: "fa" };
const B = { playerId: "pb", profileId: "fb" };
const C = { playerId: "pc", profileId: "fc" };
const OPEN = START - 2 * 864e5;

beforeEach(() => {
  db.questions = [];
  db.votes = [];
  db.reports = [];
  db.blocks = [];
  db.notified = [];
  db.claimed = new Set();
  db.missing = false;
  db.players = [
    { id: "pa", profile_id: "fa", full_name: "Marcus Brown" },
    { id: "pb", profile_id: "fb", full_name: "Diego Ramirez" },
    { id: "pc", profile_id: "fc", full_name: "Nico Alvarez" },
  ];
});

describe("the rules", () => {
  it("a question is 1 to 200 characters, trimmed, spaces folded", () => {
    expect(cleanQuestion("  How   do\n you  train? ")).toEqual({ ok: true, body: "How do you train?" });
    expect(cleanQuestion("  ")).toEqual({ ok: false, error: W.emptyBody });
    expect(cleanQuestion(4)).toEqual({ ok: false, error: W.emptyBody });
    expect(cleanQuestion("a".repeat(LIVE_QUESTION_MAX)).ok).toBe(true);
    expect(cleanQuestion("a".repeat(LIVE_QUESTION_MAX + 1))).toEqual({ ok: false, error: W.tooLong });
    expect(LIVE_QUESTION_MAX).toBe(200);
    expect(LIVE_QUESTIONS_PER_CALL).toBe(3);
  });

  it("open from the moment a call is added until it ends", () => {
    expect(questionsOpen(CALL, START - 7 * 864e5)).toBe(true);
    expect(questionsOpen(CALL, START + 59 * MIN)).toBe(true);
    expect(questionsOpen(CALL, START + 60 * MIN)).toBe(false);
    expect(questionsOpen(null)).toBe(false);
  });

  it("most wanted first, then the oldest", () => {
    const r = (id: string, votes: number, at: string) => ({ id, votes, created_at: at });
    expect(sortQuestions([r("a", 1, "2"), r("b", 4, "3"), r("c", 1, "1"), r("d", 4, "1")]).map((x) => x.id)).toEqual(["d", "b", "c", "a"]);
  });

  it("the words", () => {
    expect(countWords(0)).toBe("Be the first to ask.");
    expect(countWords(1)).toBe("1 question so far");
    expect(countWords(3)).toBe("3 questions so far");
    expect(leftWords(1)).toBe("2 left");
    expect(leftWords(3)).toBe("You've asked 3. That's the most for one call.");
    expect(questionsTitle("Coach Gary")).toBe("Questions for Coach Gary");
    expect(questionsTitle("")).toBe("Questions for Coach Yinka");
    for (const w of Object.values(W)) {
      expect(w, w).not.toMatch(/[—–]|\b(they|them|their)\b|!/i);
    }
  });

  it("who sees what: never across a block, never one you reported, a hidden one only to its writer", () => {
    const q = (id: string, player: string, hidden = false): LiveQuestionRow & { votes: number } => ({
      id, call_id: CALL.id, player_id: player, body: "x", hidden, asked_at: null, created_at: id, votes: 0,
    });
    const rows = [q("1", "pa"), q("2", "pb"), q("3", "pc"), q("4", "pa", true), q("5", "pb", true), q("6", "pd")];
    const seen = visibleQuestions(rows, { playerId: "pa", blockedPlayerIds: new Set(["pc"]), reportedIds: new Set(["6"]) });
    expect(seen.map((r) => r.id)).toEqual(["1", "2", "4"]);
  });

  it("only a member whose offer includes the call, with the membership on", () => {
    expect(mayUseQuestions({ tier: "pro", subscription_status: "active" })).toBe(true);
    expect(mayUseQuestions({ tier: "pro", subscription_status: "trialing" })).toBe(true);
    expect(mayUseQuestions({ tier: "elite", subscription_status: "none", lifetime_access: true })).toBe(true);
    expect(mayUseQuestions({ tier: "pro", subscription_status: "canceled" })).toBe(false);
    expect(mayUseQuestions(null)).toBe(false);
  });
});

describe("asking, voting, reporting, deleting", () => {
  it("asks up to 3, through the word filter, and the list shows first names and last initials", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(OPEN);
    try {
      expect((await askQuestion(A, "How did you get noticed at 16?")).ok).toBe(true);
      expect(await askQuestion(A, "fuck this")).toEqual({ ok: false, error: OFFENSIVE_MESSAGE });
      expect((await askQuestion(A, "Two?")).ok).toBe(true);
      expect((await askQuestion(A, "Three?")).ok).toBe(true);
      expect(await askQuestion(A, "Four?")).toEqual({ ok: false, error: W.maxed });
      const view = await questionsFor(B);
      expect(view.open).toBe(true);
      expect(view.title).toBe("Questions for Coach Gary");
      expect(view.questions).toHaveLength(3);
      expect(view.questions[0].name).toBe("Marcus B.");
      expect(view.questions[0].canVote).toBe(true);
      expect(view.questions[0].canDelete).toBe(false);
      const mine = await questionsFor(A);
      expect(mine.mine).toBe(3);
      expect(mine.left).toBe(W.maxed);
      expect(mine.questions.every((q) => q.mine && q.canDelete && !q.canVote && !q.canReport)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("one vote a member, never your own, taken back; the most wanted goes first", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(OPEN);
    try {
      const first = (await askQuestion(A, "First?")) as { id: string };
      const second = (await askQuestion(C, "Second?")) as { id: string };
      expect(await voteQuestion(A, first.id, true)).toEqual({ ok: false, error: W.ownVote });
      await voteQuestion(B, second.id, true);
      await voteQuestion(B, second.id, true);
      expect(db.votes).toHaveLength(1);
      expect((await questionsFor(B)).questions.map((q) => [q.id, q.votes, q.voted])).toEqual([
        [second.id, 1, true],
        [first.id, 0, false],
      ]);
      await voteQuestion(B, second.id, false);
      expect(db.votes).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a block either way hides a question; a report hides it for the reporter and flags it for the coach", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(OPEN);
    try {
      const a = (await askQuestion(A, "From A?")) as { id: string };
      await askQuestion(C, "From C?");
      db.blocks.push({ blocker: "fc", blocked: "fb" });
      expect((await questionsFor(B)).questions.map((q) => q.body)).toEqual(["From A?"]);
      expect(await reportQuestion(A, a.id)).toEqual({ ok: false, error: W.notThere });
      expect((await reportQuestion(B, a.id)).ok).toBe(true);
      expect((await questionsFor(B)).questions).toEqual([]);
      expect((await questionsFor(C)).questions.map((q) => q.body)).toEqual(["From A?", "From C?"]);
      const coach = await questionsForCoach();
      expect(coach.questions.find((q) => q.id === a.id)?.reports).toBe(1);
      expect(coach.questions.find((q) => q.id === a.id)?.name).toBe("Marcus Brown");
    } finally {
      vi.useRealTimers();
    }
  });

  it("a hidden question is gone for everyone but its writer, who is not told", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(OPEN);
    try {
      const a = (await askQuestion(A, "Hide me?")) as { id: string };
      expect(await setQuestionHidden(a.id, true)).toBe(true);
      expect((await questionsFor(B)).questions).toEqual([]);
      const mine = (await questionsFor(A)).questions;
      expect(mine).toHaveLength(1);
      expect(JSON.stringify(mine)).not.toMatch(/hidden/i);
      expect(await voteQuestion(B, a.id, true)).toEqual({ ok: false, error: W.notThere });
    } finally {
      vi.useRealTimers();
    }
  });

  it("delete: your own, until it is asked", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(OPEN);
    try {
      const a = (await askQuestion(A, "Mine?")) as { id: string };
      const b = (await askQuestion(A, "Asked?")) as { id: string };
      expect(await deleteQuestion(B, a.id)).toEqual({ ok: false, error: W.notYours });
      await setQuestionAsked(b.id, true);
      expect(await deleteQuestion(A, b.id)).toEqual({ ok: false, error: W.alreadyAsked });
      expect((await questionsFor(A)).questions.find((q) => q.id === b.id)?.asked).toBe(true);
      expect(await deleteQuestion(A, a.id)).toEqual({ ok: true });
      expect(db.questions.map((q) => q.id)).toEqual([b.id]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("closed after the call ends: no asking, no voting, no list", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(OPEN);
    const a = (await askQuestion(A, "Before?")) as { id: string };
    vi.setSystemTime(START + 61 * MIN);
    try {
      expect(await askQuestion(A, "After?")).toEqual({ ok: false, error: W.closed });
      expect(await voteQuestion(B, a.id, true)).toEqual({ ok: false, error: W.closed });
      const view = await questionsFor(B);
      expect(view.open).toBe(false);
      expect(view.line).toBe(W.closed);
      expect(view.questions).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("before 108 is applied: no questions, and asking says not ready", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(OPEN);
    db.missing = true;
    try {
      expect((await questionsFor(A)).questions).toEqual([]);
      expect(await askQuestion(A, "Ready?")).toEqual({ ok: false, error: W.notReady });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Asked tells the writer once", () => {
  it("one notice per question, whatever the coach toggles after", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(OPEN);
    try {
      const a = (await askQuestion(A, "How do I get faster?")) as { id: string };
      await setQuestionAsked(a.id, true);
      await setQuestionAsked(a.id, false);
      await setQuestionAsked(a.id, true);
      expect(db.notified).toEqual([
        { player: "pa", title: "Your question was asked on the call", body: "How do I get faster?", key: `live_question:${a.id}` },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("the notice passes the rule and cuts a long question", () => {
    const n = liveQuestionNotice({ questionId: "q1", body: `WOW! ${"a".repeat(150)}` });
    expect(n.kind).toBe("live_question");
    expect(n.topic).toBe("week");
    expect(n.push && n.bell).toBe(true);
    expect(n.body.length).toBeLessThanOrEqual(100);
    expect(n.body).not.toContain("!");
    expect(noticeProblems(liveQuestionNotice({ questionId: "q1", body: "What do you eat on a game day?" }))).toEqual([]);
  });
});

describe("the routes, the screens, the migration", () => {
  it("every route is member-gated and checks the offer", () => {
    for (const f of [
      "app/api/app/live/questions/route.ts",
      "app/api/app/live/questions/vote/route.ts",
      "app/api/app/live/questions/report/route.ts",
      "app/api/app/live/questions/[id]/route.ts",
    ]) {
      const s = read(f);
      expect(s, f).toContain('access: "member"');
      expect(s, f).toContain("mayUseQuestions(player)");
      expect(s, f).toContain("viewer.profile.id");
      expect(s, f).toContain('export const dynamic = "force-dynamic"');
    }
  });

  it("the coach actions are coaches only", () => {
    const s = read("lib/elite/live-questions-actions.ts");
    expect(s.startsWith('"use server"')).toBe(true);
    expect(s.match(/await isCoach\(\)/g)).toHaveLength(3);
    expect(read("components/elite/LiveQuestionsAdmin.tsx")).toContain("LIVE_QUESTIONS_REFRESH_MS");
  });

  it("the phone's screen is one the gatekeeper knows and types in the shared form", () => {
    expect(read("mobile/src/navigation.ts")).toMatch(/APP_ROUTES = new Set\(\[[^\]]*"live"/);
    expect(read("mobile/src/navigation.ts")).toMatch(/TRAIN_ROUTES = new Set\(\[[^\]]*"live"/);
    expect(read("mobile/app/live/questions.tsx")).toMatch(/<FormScreen safeTop footer=/);
    expect(read("mobile/src/LiveCallCard.tsx")).toContain('router.push("/live/questions")');
  });

  it("108 is additive: three tables, the cap, row security, one coach policy each, no drop", () => {
    const sql = read("supabase/migrations/108_live_questions.sql");
    const code = sql.replace(/--.*$/gm, "");
    expect(code).not.toMatch(/\bdrop\b/i);
    for (const t of ["elite_live_questions", "elite_live_question_votes", "elite_live_question_reports"]) {
      expect(code).toContain(`create table if not exists public.${t}`);
      expect(code).toContain(`alter table public.${t} enable row level security`);
      expect(code).toMatch(new RegExp(`create policy \\w+ on public\\.${t}\\s+for all using \\(public\\.elite_is_coach\\(\\)\\)`));
    }
    expect(code).toContain("check (char_length(body) between 1 and 200)");
    expect(code).toContain(">= 3 then");
    expect(code).toContain("primary key (question_id, player_id)");
    expect(code).toContain("references public.elite_live_calls(id) on delete cascade");
  });

  it("the privacy policy says who sees a question", () => {
    expect(read("app/privacy/page.tsx")).toContain("Questions for the Sunday live call");
  });
});
