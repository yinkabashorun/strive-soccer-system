import { appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { LIVE_QUESTION_WORDS } from "@/lib/elite/live-questions";
import { askQuestion, mayUseQuestions, questionsFor } from "@/lib/elite/live-questions-server";

// QUESTIONS FOR THE SUNDAY LIVE CALL (108, lib/elite/live-questions.ts).
// Members whose offer includes the call, with the membership on; who is
// asking comes from the session, never from the phone.
//   GET                 this week's call's questions as this member sees them
//   POST { body }       ask one (1 to 200 characters, 3 a call)
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "live-questions", access: "member" }, async ({ viewer, player }) => {
  if (!player || !mayUseQuestions(player)) return appJson({ ok: false, error: LIVE_QUESTION_WORDS.notMember }, 403);
  return { ok: true, ...(await questionsFor({ playerId: player.id, profileId: viewer.profile.id })) };
});

export const POST = appRoute({ name: "live-question-ask", access: "member", limit: 20 }, async ({ req, viewer, player }) => {
  if (!player || !mayUseQuestions(player)) return appJson({ ok: false, error: LIVE_QUESTION_WORDS.notMember }, 403);
  const body = await readJson(req);
  if (typeof body?.body !== "string") return appJson({ ok: false, error: LIVE_QUESTION_WORDS.emptyBody }, 400);
  const res = await askQuestion({ playerId: player.id, profileId: viewer.profile.id }, body.body);
  return res.ok ? { ok: true, id: res.id } : appJson(res, 400);
});
