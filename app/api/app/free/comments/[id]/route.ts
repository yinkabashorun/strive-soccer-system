import { UUID, appJson, appRoute } from "@/lib/elite/app-api";
import { deleteComment } from "@/lib/elite/comments-actions";
import { COMMENT_WORDS } from "@/lib/elite/comments";

// Delete a comment (105): the one who wrote it, or the post's owner (the
// website's own action checks it again).
//   DELETE
export const dynamic = "force-dynamic";

export function DELETE(req: Request, ctx?: { params?: { id?: string } }): Promise<Response> {
  const id = ctx?.params?.id;
  return appRoute({ name: "free-comment-delete", access: "free_app", limit: 30 }, async () => {
    if (typeof id !== "string" || !UUID.test(id)) return appJson({ ok: false, error: COMMENT_WORDS.goneComment }, 400);
    const res = await deleteComment(id);
    return res.ok ? { ok: true } : appJson({ ok: false, error: res.error }, 400);
  })(req);
}
