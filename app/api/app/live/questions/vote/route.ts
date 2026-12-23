import { UUID, appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { LIVE_QUESTION_WORDS } from "@/lib/elite/live-questions";
import { mayUseQuestions, voteQuestion } from "@/lib/elite/live-questions-server";

// "I want to know too" on a live call question (108), or taking it back.
//   POST { id, on }
export const dynamic = "force-dynamic";

export const POST = appRoute({ name: "live-question-vote", access: "member", limit: 60 }, async ({ req, viewer, player }) => {
  if (!player || !mayUseQuestions(player)) return appJson({ ok: false, error: LIVE_QUESTION_WORDS.notMember }, 403);
  const body = await readJson(req);
  if (typeof body?.id !== "string" || !UUID.test(body.id)) return appJson({ ok: false, error: LIVE_QUESTION_WORDS.notThere }, 400);
  const res = await voteQuestion({ playerId: player.id, profileId: viewer.profile.id }, body.id, body.on !== false);
  return res.ok ? { ok: true } : appJson(res, 400);
});
