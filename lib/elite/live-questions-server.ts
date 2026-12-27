// QUESTIONS FOR THE SUNDAY LIVE CALL (108), the server half. NOT a server
// action: who is acting is resolved by the caller (the app's routes from
// the signed-in session, live-questions-actions.ts for a coach) and never
// comes from the browser; only then is the service client used here.
//
// FAILS SOFT until 108 is applied: a missing table reads as no questions,
// and asking says questions aren't ready yet.
import { unstable_noStore as noStore } from "next/cache";
import { createServiceClient } from "./supabase/server";
import { liveCallOn } from "./tiers";
import { isOffensive, OFFENSIVE_MESSAGE } from "./text-filter";
import { commentBlockedAmong, type Admin } from "./tracker-server";
import { initialsOf, shortName } from "./tracker";
import { facesFor } from "./live-faces-server";
import { getCurrentLiveCall } from "./live-call-data";
import { liveQuestionNotice } from "./notices";
import { notifyPlayer } from "./notify";
import type { LiveCallRow } from "./live-call";
import {
  LIVE_QUESTION_WORDS as W,
  LIVE_QUESTIONS_SHOWN_MAX,
  cleanQuestion,
  leftWords,
  mayAsk,
  mayDeleteQuestion,
  mayReportQuestion,
  mayVoteQuestion,
  questionsOpen,
  questionsRow,
  questionsTitle,
  sortQuestions,
  visibleQuestions,
  type CoachLiveQuestions,
  type LiveQuestionRow,
  type LiveQuestionsRow,
  type LiveQuestionsView,
} from "./live-questions";

type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });
const COLUMNS = "id, call_id, player_id, body, hidden, asked_at, created_at";

// The member asking: their player row and their account (blocks are kept
// by account).
export type Asker = { playerId: string; profileId: string };

// The members who may ask: an offer with the call, a membership that is on.
export function mayUseQuestions(
  player: { tier?: string | null; subscription_status?: string | null; lifetime_access?: boolean | null; club_covered_org?: string | null } | null | undefined
): boolean {
  if (!player || !liveCallOn(player)) return false;
  return player.subscription_status === "active" || player.subscription_status === "trialing" || player.lifetime_access === true;
}

function admin(): Admin | null {
  noStore();
  return createServiceClient();
}

// The question tables are not there yet (108 not applied).
export function missingQuestionTables(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return ["42P01", "PGRST205", "PGRST200"].includes(error.code ?? "") || /elite_live_question/i.test(error.message ?? "");
}

type Loaded = { rows: (LiveQuestionRow & { votes: number })[]; votedByMe: Set<string>; reports: Map<string, number> } | "missing";

// A call's questions with their vote counts. `me`: whose votes to mark.
async function loadCall(db: Admin, callId: string, me: string | null): Promise<Loaded> {
  const { data, error } = await db
    .from("elite_live_questions")
    .select(COLUMNS)
    .eq("call_id", callId)
    .order("created_at", { ascending: true })
    .limit(LIVE_QUESTIONS_SHOWN_MAX * 2);
  if (error) return missingQuestionTables(error) ? "missing" : { rows: [], votedByMe: new Set(), reports: new Map() };
  const rows = (data as LiveQuestionRow[] | null) ?? [];
  const ids = rows.map((r) => r.id);
  const votes = new Map<string, number>();
  const votedByMe = new Set<string>();
  const reports = new Map<string, number>();
  for (let i = 0; i < ids.length; i += 200) {
    const some = ids.slice(i, i + 200);
    const [{ data: v }, { data: rp }] = await Promise.all([
      db.from("elite_live_question_votes").select("question_id, player_id").in("question_id", some),
      db.from("elite_live_question_reports").select("question_id, player_id").in("question_id", some),
    ]);
    for (const x of (v as { question_id: string; player_id: string }[] | null) ?? []) {
      votes.set(x.question_id, (votes.get(x.question_id) ?? 0) + 1);
      if (me && x.player_id === me) votedByMe.add(x.question_id);
    }
    for (const x of (rp as { question_id: string; player_id: string }[] | null) ?? []) {
      reports.set(x.question_id, (reports.get(x.question_id) ?? 0) + 1);
    }
  }
  return { rows: rows.map((r) => ({ ...r, votes: votes.get(r.id) ?? 0 })), votedByMe, reports };
}

async function playersOf(db: Admin, ids: string[]): Promise<Map<string, { profile_id: string; full_name: string }>> {
  const out = new Map<string, { profile_id: string; full_name: string }>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 200) {
    const { data } = await db.from("elite_players").select("id, profile_id, full_name").in("id", unique.slice(i, i + 200));
    for (const p of (data as { id: string; profile_id: string; full_name: string | null }[] | null) ?? []) {
      out.set(p.id, { profile_id: p.profile_id, full_name: p.full_name ?? "" });
    }
  }
  return out;
}

async function reportedBy(db: Admin, playerId: string): Promise<Set<string>> {
  const { data, error } = await db.from("elite_live_question_reports").select("question_id").eq("player_id", playerId);
  if (error) return new Set();
  return new Set(((data as { question_id: string }[] | null) ?? []).map((r) => r.question_id));
}

function emptyView(call: LiveCallRow | null, open: boolean, line: string): LiveQuestionsView {
  return { callId: call?.id ?? null, title: questionsTitle(call?.guest_name), open, line, mine: 0, left: leftWords(0), questions: [] };
}

// THE MEMBERS' SCREEN: this week's call's questions as one member sees them.
export async function questionsFor(asker: Asker, now = Date.now()): Promise<LiveQuestionsView> {
  const call = await getCurrentLiveCall(now).catch(() => null);
  if (!call) return emptyView(null, false, W.noCall);
  if (!questionsOpen(call, now)) return emptyView(call, false, W.closed);
  const db = admin();
  if (!db) return emptyView(call, true, W.intro);
  const loaded = await loadCall(db, call.id, asker.playerId);
  if (loaded === "missing") return emptyView(call, true, W.intro);
  const authors = await playersOf(db, loaded.rows.map((r) => r.player_id));
  const authorProfiles = [...authors.values()].map((a) => a.profile_id);
  const [blockedProfiles, reportedIds] = await Promise.all([
    commentBlockedAmong(db, asker.profileId, authorProfiles),
    reportedBy(db, asker.playerId),
  ]);
  const blockedPlayerIds = new Set([...authors.entries()].filter(([, a]) => blockedProfiles.has(a.profile_id)).map(([id]) => id));
  const shown = visibleQuestions(loaded.rows, { playerId: asker.playerId, blockedPlayerIds, reportedIds });
  const faces = new Map(
    (
      await facesFor(
        db,
        asker.profileId,
        shown.map((r) => ({ profileId: authors.get(r.player_id)?.profile_id ?? "", fullName: authors.get(r.player_id)?.full_name ?? "" })).filter((p) => p.profileId)
      ).catch(() => [])
    ).map((f) => [f.id, f.photo])
  );
  const mine = loaded.rows.filter((r) => r.player_id === asker.playerId).length;
  return {
    callId: call.id,
    title: questionsTitle(call.guest_name),
    open: true,
    line: W.intro,
    mine,
    left: leftWords(mine),
    questions: shown.map((r) => {
      const isMine = r.player_id === asker.playerId;
      const asked = Boolean(r.asked_at);
      return {
        id: r.id,
        name: shortName(authors.get(r.player_id)?.full_name ?? ""),
        body: r.body,
        votes: r.votes,
        voted: loaded.votedByMe.has(r.id),
        mine: isMine,
        asked,
        canDelete: mayDeleteQuestion({ mine: isMine, asked }),
        canReport: mayReportQuestion({ mine: isMine }),
        canVote: mayVoteQuestion({ mine: isMine, hidden: r.hidden }),
        photo: faces.get(authors.get(r.player_id)?.profile_id ?? "") ?? null,
        initials: initialsOf(authors.get(r.player_id)?.full_name ?? ""),
        askedAt: r.asked_at,
      };
    }),
  };
}

// THE ROW ON THE CARD: how many questions this member can see so far.
export async function questionsRowFor(asker: Asker, now = Date.now()): Promise<LiveQuestionsRow | null> {
  const view = await questionsFor(asker, now);
  if (!view.callId || !view.open) return null;
  return questionsRow(view.questions.length, true);
}

// The question a member acts on, on this week's call, while it is open.
async function openQuestion(db: Admin, id: string, now: number): Promise<LiveQuestionRow | "missing" | "closed" | null> {
  const { data, error } = await db.from("elite_live_questions").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) return missingQuestionTables(error) ? "missing" : null;
  const row = data as LiveQuestionRow | null;
  if (!row) return null;
  const call = await getCurrentLiveCall(now).catch(() => null);
  if (!call || call.id !== row.call_id) return null;
  if (!questionsOpen(call, now)) return "closed";
  return row;
}

// ASK: cleaned, filtered, on this week's open call, 3 at most.
export async function askQuestion(asker: Asker, raw: unknown, now = Date.now()): Promise<{ ok: true; id: string } | Fail> {
  const cleaned = cleanQuestion(raw);
  if (!cleaned.ok) return fail(cleaned.error);
  if (isOffensive(cleaned.body)) return fail(OFFENSIVE_MESSAGE);
  const call = await getCurrentLiveCall(now).catch(() => null);
  if (!call) return fail(W.noCall);
  if (!questionsOpen(call, now)) return fail(W.closed);
  const db = admin();
  if (!db) return fail(W.offline);
  const { count, error: countError } = await db
    .from("elite_live_questions")
    .select("id", { count: "exact", head: true })
    .eq("call_id", call.id)
    .eq("player_id", asker.playerId);
  if (countError) return fail(missingQuestionTables(countError) ? W.notReady : W.offline);
  if (!mayAsk(count ?? 0)) return fail(W.maxed);
  const { data, error } = await db
    .from("elite_live_questions")
    .insert({ call_id: call.id, player_id: asker.playerId, body: cleaned.body })
    .select("id")
    .single();
  if (error || !data) {
    if (error && /live_question_cap/.test(error.message ?? "")) return fail(W.maxed);
    return fail(missingQuestionTables(error) ? W.notReady : W.offline);
  }
  return { ok: true, id: (data as { id: string }).id };
}

// "I want to know too", or taking it back. Never on your own, never on a
// hidden one, never across a block (a blocked writer's question is never
// shown, so it is refused the same way).
export async function voteQuestion(asker: Asker, id: string, on: boolean, now = Date.now()): Promise<{ ok: true } | Fail> {
  const db = admin();
  if (!db) return fail(W.offline);
  const row = await openQuestion(db, id, now);
  if (row === "missing") return fail(W.notReady);
  if (row === "closed") return fail(W.closed);
  if (!row) return fail(W.notThere);
  const mine = row.player_id === asker.playerId;
  if (mine) return fail(W.ownVote);
  if (!mayVoteQuestion({ mine, hidden: row.hidden })) return fail(W.notThere);
  const author = (await playersOf(db, [row.player_id])).get(row.player_id);
  if (author && (await commentBlockedAmong(db, asker.profileId, [author.profile_id])).size > 0) return fail(W.notThere);
  if ((await reportedBy(db, asker.playerId)).has(id)) return fail(W.notThere);
  const res = on
    ? await db
        .from("elite_live_question_votes")
        .upsert({ question_id: id, player_id: asker.playerId }, { onConflict: "question_id,player_id", ignoreDuplicates: true })
    : await db.from("elite_live_question_votes").delete().eq("question_id", id).eq("player_id", asker.playerId);
  if (res.error) return fail(missingQuestionTables(res.error) ? W.notReady : W.offline);
  return { ok: true };
}

// REPORT: never your own; hidden for the reporter at once.
export async function reportQuestion(asker: Asker, id: string, now = Date.now()): Promise<{ ok: true } | Fail> {
  const db = admin();
  if (!db) return fail(W.offline);
  const row = await openQuestion(db, id, now);
  if (row === "missing") return fail(W.notReady);
  if (row === "closed") return fail(W.closed);
  if (!row) return fail(W.notThere);
  if (!mayReportQuestion({ mine: row.player_id === asker.playerId })) return fail(W.notThere);
  const { error } = await db
    .from("elite_live_question_reports")
    .upsert({ question_id: id, player_id: asker.playerId }, { onConflict: "question_id,player_id", ignoreDuplicates: true });
  if (error) return fail(missingQuestionTables(error) ? W.notReady : W.offline);
  return { ok: true };
}

// DELETE: the writer, until it is marked asked.
export async function deleteQuestion(asker: Asker, id: string, now = Date.now()): Promise<{ ok: true } | Fail> {
  const db = admin();
  if (!db) return fail(W.offline);
  const row = await openQuestion(db, id, now);
  if (row === "missing") return fail(W.notReady);
  if (row === "closed") return fail(W.closed);
  if (!row) return fail(W.notThere);
  const mine = row.player_id === asker.playerId;
  if (!mine) return fail(W.notYours);
  if (!mayDeleteQuestion({ mine, asked: Boolean(row.asked_at) })) return fail(W.alreadyAsked);
  const { error } = await db.from("elite_live_questions").delete().eq("id", id).eq("player_id", asker.playerId).is("asked_at", null);
  if (error) return fail(W.offline);
  return { ok: true };
}

// ---- The coach page ---------------------------------------------------

// This week's call (the next one, or the one going on), every question on
// it with the writer's full name, most wanted first.
export async function questionsForCoach(now = Date.now()): Promise<CoachLiveQuestions> {
  const call = await getCurrentLiveCall(now).catch(() => null);
  if (!call) return { callId: null, title: questionsTitle(null), questions: [] };
  const db = admin();
  if (!db) return { callId: call.id, title: questionsTitle(call.guest_name), questions: [] };
  const loaded = await loadCall(db, call.id, null);
  if (loaded === "missing") return { callId: call.id, title: questionsTitle(call.guest_name), questions: [] };
  const authors = await playersOf(db, loaded.rows.map((r) => r.player_id));
  return {
    callId: call.id,
    title: questionsTitle(call.guest_name),
    questions: sortQuestions(loaded.rows).map((r) => ({
      id: r.id,
      name: (authors.get(r.player_id)?.full_name ?? "").trim() || "A member",
      body: r.body,
      votes: r.votes,
      asked: Boolean(r.asked_at),
      hidden: r.hidden,
      reports: loaded.reports.get(r.id) ?? 0,
      created_at: r.created_at,
    })),
  };
}

// "Asked" on or off. Marking it asked tells the writer once: the bell row's
// key is the question, so a second mark after taking it off sends nothing.
export async function setQuestionAsked(id: string, asked: boolean): Promise<boolean> {
  const db = admin();
  if (!db) return false;
  const { data, error } = await db
    .from("elite_live_questions")
    .update({ asked_at: asked ? new Date().toISOString() : null })
    .eq("id", id)
    .select("id, player_id, body")
    .maybeSingle();
  if (error || !data) return false;
  if (asked) {
    const row = data as { id: string; player_id: string; body: string };
    await notifyPlayer(row.player_id, liveQuestionNotice({ questionId: row.id, body: row.body }), { db }).catch(() => null);
  }
  return true;
}

// "Hide" on or off: a hidden question is gone for everyone but its writer.
export async function setQuestionHidden(id: string, hidden: boolean): Promise<boolean> {
  const db = admin();
  if (!db) return false;
  const { error } = await db.from("elite_live_questions").update({ hidden }).eq("id", id);
  return !error;
}
