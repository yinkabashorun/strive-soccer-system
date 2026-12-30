// QUESTIONS FOR THE SUNDAY LIVE CALL (migration 108; Coach Yinka, Dec 22
// 2026: "I think they submit questions in the app and i ask the guest the
// questions on the call"). Members whose offer includes the call (tiers.ts
// "liveCall") ask from the moment a call is added until it ends; Coach Yinka
// asks the guest the chosen ones live.
//
// Pure: the limits, the cleaning, the order, who may do what, and every
// word a member and a coach read. Shared with the phone as
// @shared/live-questions (no imports from server code). The server half is
// live-questions-server.ts; tests/live-questions.test.ts holds the rules.
//
// THE RULES
//   - up to 3 questions a player a call, 200 characters each (trimmed, every
//     run of spaces or line breaks one space), through the word filter
//   - "I want to know too": one vote a player a question, never on your own,
//     can be taken back; the list is most wanted first, then oldest first
//   - a writer deletes their own until it is marked asked
//   - a member reports another member's question: it is hidden for the
//     reporter at once and flagged on the coach page
//   - a question from someone the viewer blocked, or who blocked the viewer,
//     is never shown to the viewer
//   - a coach hides a question: gone for everyone but its writer, who is not
//     told
//   - asking and voting close when the call ends; after that the members'
//     list is not shown
//   - marking a question asked tells its writer once (notices.ts
//     liveQuestionNotice, key live_question:<id>)
import { LIVE_CALL_MINUTES } from "./live-call";

export const LIVE_QUESTION_MAX = 200;
export const LIVE_QUESTIONS_PER_CALL = 3;
// the most questions one call's list carries
export const LIVE_QUESTIONS_SHOWN_MAX = 300;
// the coach page reads the list again this often during the call
export const LIVE_QUESTIONS_REFRESH_MS = 15_000;

export const LIVE_QUESTION_WORDS = {
  row: "Ask a question",
  none: "Be the first to ask.",
  placeholder: "Ask a question",
  send: "Send",
  vote: "I want to know too",
  voted: "You want to know too",
  yours: "Yours",
  asked: "Asked on the call",
  maxed: `You've asked ${LIVE_QUESTIONS_PER_CALL}. That's the most for one call.`,
  closed: "Questions are closed. The call is over.",
  noCall: "There's no live call set yet. Questions open once the next one is added.",
  empty: "No questions yet. Be the first to ask.",
  intro: "The questions most members want to know go first. Coach Yinka asks the guest live.",
  delete: "Delete my question",
  deleteAsk: "Delete your question?",
  deleteBody: "It comes off the list for everyone.",
  report: "Report question",
  reportAsk: "Report this question?",
  reportBody: "It comes off your list, and a coach looks at it.",
  reported: "Thanks. A coach looks at every report.",
  cancel: "Cancel",
  emptyBody: "Write your question first.",
  tooLong: `A question can be ${LIVE_QUESTION_MAX} characters at most.`,
  notReady: "Questions aren't ready yet. Try again later.",
  notThere: "That question isn't there any more.",
  notYours: "You can only delete your own question.",
  alreadyAsked: "That question was already asked on the call, so it stays.",
  ownVote: "You can't vote on your own question.",
  offline: "We couldn't reach Strive. Check your connection and try again.",
  notMember: "Questions for the live call come with Strive Elite.",
} as const;

// "2 left", "1 left"
export function leftWords(mine: number): string {
  const left = Math.max(0, LIVE_QUESTIONS_PER_CALL - mine);
  return left === 0 ? LIVE_QUESTION_WORDS.maxed : `${left} left`;
}

// The row on the card: "3 questions so far" / "1 question so far" / "Be the
// first to ask."
export function countWords(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return LIVE_QUESTION_WORDS.none;
  return count === 1 ? "1 question so far" : `${count} questions so far`;
}

// The screen's title: "Questions for Coach Gary" (Coach Yinka on a call
// with no guest written yet).
export function questionsTitle(guest: string | null | undefined): string {
  const name = (guest ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  return `Questions for ${name || "Coach Yinka"}`;
}

// A vote count on the coach page: "1 wants to know", "4 want to know"
export function voteWords(votes: number): string {
  if (!Number.isFinite(votes) || votes <= 0) return "No votes yet";
  return votes === 1 ? "1 wants to know" : `${votes} want to know`;
}

// A question as stored: trimmed, each run of spaces or line breaks one
// space. Empty or too long: the reason why.
export function cleanQuestion(raw: unknown): { ok: true; body: string } | { ok: false; error: string } {
  if (typeof raw !== "string") return { ok: false, error: LIVE_QUESTION_WORDS.emptyBody };
  const body = raw.replace(/\s+/g, " ").trim();
  if (!body) return { ok: false, error: LIVE_QUESTION_WORDS.emptyBody };
  if ([...body].length > LIVE_QUESTION_MAX) return { ok: false, error: LIVE_QUESTION_WORDS.tooLong };
  return { ok: true, body };
}

// Open from the moment a call is added until it ends.
export function questionsOpen(call: { scheduled_at: string } | null | undefined, now = Date.now()): boolean {
  if (!call) return false;
  const start = new Date(call.scheduled_at).getTime();
  return Number.isFinite(start) && now < start + LIVE_CALL_MINUTES * 60_000;
}

export function mayAsk(mine: number): boolean {
  return mine < LIVE_QUESTIONS_PER_CALL;
}
export function mayDeleteQuestion(q: { mine: boolean; asked: boolean }): boolean {
  return q.mine && !q.asked;
}
export function mayReportQuestion(q: { mine: boolean }): boolean {
  return !q.mine;
}
export function mayVoteQuestion(q: { mine: boolean; hidden: boolean }): boolean {
  return !q.mine && !q.hidden;
}

export type LiveQuestionRow = {
  id: string;
  call_id: string;
  player_id: string;
  body: string;
  hidden: boolean;
  asked_at: string | null;
  created_at: string;
};

// Most wanted first, then the oldest first, then by id so the order never
// flickers between two reads.
export function sortQuestions<T extends { votes: number; created_at: string; id: string }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => b.votes - a.votes || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}

// What one member sees of a call's questions: never one by someone blocked
// either way, never one they reported, and a hidden one only when it is
// their own (the writer is not told).
export function visibleQuestions<T extends LiveQuestionRow & { votes: number }>(
  rows: readonly T[],
  viewer: { playerId: string; blockedPlayerIds: ReadonlySet<string>; reportedIds: ReadonlySet<string> }
): T[] {
  const shown = rows.filter((r) => {
    if (r.player_id === viewer.playerId) return true;
    if (r.hidden) return false;
    if (viewer.blockedPlayerIds.has(r.player_id)) return false;
    return !viewer.reportedIds.has(r.id);
  });
  return sortQuestions(shown).slice(0, LIVE_QUESTIONS_SHOWN_MAX);
}

// One question as the phone gets it.
export type LiveQuestionView = {
  id: string;
  name: string; // first name and last initial
  body: string;
  votes: number;
  voted: boolean;
  mine: boolean;
  asked: boolean;
  canDelete: boolean;
  canReport: boolean;
  canVote: boolean;
  // Sunday Live in the app (109): the asker's photo when the viewer may see
  // it (live-faces-server.ts), their initials otherwise, and when Coach
  // Yinka marked it asked. Absent from a server before it.
  photo?: string | null;
  initials?: string;
  askedAt?: string | null;
};

// The members' screen: GET /api/app/live/questions.
export type LiveQuestionsView = {
  callId: string | null;
  title: string;
  open: boolean;
  // the line under the title: why the list is closed, or how it is ordered
  line: string;
  mine: number;
  left: string;
  questions: LiveQuestionView[];
};

// The row on the member's live call card.
export type LiveQuestionsRow = { open: boolean; count: number; label: string; line: string };

export function questionsRow(count: number, open: boolean): LiveQuestionsRow {
  return { open, count, label: LIVE_QUESTION_WORDS.row, line: countWords(count) };
}

// One question as the coach page gets it.
export type CoachLiveQuestion = {
  id: string;
  name: string; // the full name, for the coach
  body: string;
  votes: number;
  asked: boolean;
  hidden: boolean;
  reports: number;
  created_at: string;
};

export type CoachLiveQuestions = {
  callId: string | null;
  title: string;
  questions: CoachLiveQuestion[];
};
