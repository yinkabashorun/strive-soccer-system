import { UUID, appJson, appRoute } from "@/lib/elite/app-api";
import { LIVE_QUESTION_WORDS } from "@/lib/elite/live-questions";
import { deleteQuestion, mayUseQuestions } from "@/lib/elite/live-questions-server";

// Delete your own live call question (108), until it is marked asked.
//   DELETE
export const dynamic = "force-dynamic";

export function DELETE(req: Request, ctx?: { params?: { id?: string } }): Promise<Response> {
  const id = ctx?.params?.id;
  return appRoute({ name: "live-question-delete", access: "member", limit: 30 }, async ({ viewer, player }) => {
    if (!player || !mayUseQuestions(player)) return appJson({ ok: false, error: LIVE_QUESTION_WORDS.notMember }, 403);
    if (typeof id !== "string" || !UUID.test(id)) return appJson({ ok: false, error: LIVE_QUESTION_WORDS.notThere }, 400);
    const res = await deleteQuestion({ playerId: player.id, profileId: viewer.profile.id }, id);
    return res.ok ? { ok: true } : appJson(res, 400);
  })(req);
}
