import { UUID, appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { LIVE_QUESTION_WORDS } from "@/lib/elite/live-questions";
import { mayUseQuestions, reportQuestion } from "@/lib/elite/live-questions-server";

// Report a live call question (108; App Review 1.2: what members see of
// each other can be reported). Hidden for the reporter at once, flagged on
// the coach page.
//   POST { id }
export const dynamic = "force-dynamic";

export const POST = appRoute({ name: "live-question-report", access: "member", limit: 20 }, async ({ req, viewer, player }) => {
  if (!player || !mayUseQuestions(player)) return appJson({ ok: false, error: LIVE_QUESTION_WORDS.notMember }, 403);
  const body = await readJson(req);
  if (typeof body?.id !== "string" || !UUID.test(body.id)) return appJson({ ok: false, error: LIVE_QUESTION_WORDS.notThere }, 400);
  const res = await reportQuestion({ playerId: player.id, profileId: viewer.profile.id }, body.id);
  return res.ok ? { ok: true } : appJson(res, 400);
});
