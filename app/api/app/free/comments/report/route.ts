import { UUID, appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { reportComment } from "@/lib/elite/comments-actions";
import { cleanCommentReason } from "@/lib/elite/comments";

// Report a comment (App Review 1.2: shared content can be reported). It is
// hidden from the reporter at once and waits for a coach; the coaches are
// texted the first time a comment is reported.
//   POST { id, reason }
export const dynamic = "force-dynamic";

export const POST = appRoute({ name: "free-comment-report", access: "free_app", limit: 20 }, async ({ req }) => {
  const body = await readJson(req);
  const reason = cleanCommentReason(body?.reason);
  if (typeof body?.id !== "string" || !UUID.test(body.id) || !reason) {
    return appJson({ ok: false, error: "Pick what is wrong with it." }, 400);
  }
  const res = await reportComment(body.id, reason);
  return res.ok ? { ok: true } : appJson({ ok: false, error: res.error }, 400);
});
