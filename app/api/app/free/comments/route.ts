import { UUID, appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { addComment, loadComments } from "@/lib/elite/comments-actions";
import { COMMENT_WORDS } from "@/lib/elite/comments";

// Comments on a post (105). Only on a post this player may see (the feed's
// rule, or an open profile), never across a block (the website's own
// actions, lib/elite/comments-actions.ts). No notification is sent.
//   GET  ?post=<id>         the post's comments, oldest first
//   POST { post, body }     write one (1 to 300 characters, 30 a day)
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "free-comments", access: "free_app" }, async ({ req }) => {
  const post = new URL(req.url).searchParams.get("post");
  if (typeof post !== "string" || !UUID.test(post)) return appJson({ ok: false, error: COMMENT_WORDS.notThere }, 400);
  const res = await loadComments(post);
  return res.ok ? res : appJson(res, 404);
});

export const POST = appRoute({ name: "free-comment", access: "free_app", limit: 30 }, async ({ req }) => {
  const body = await readJson(req);
  if (typeof body?.post !== "string" || !UUID.test(body.post)) return appJson({ ok: false, error: COMMENT_WORDS.notThere }, 400);
  if (typeof body?.body !== "string") return appJson({ ok: false, error: COMMENT_WORDS.empty_body }, 400);
  const res = await addComment(body.post, body.body);
  return res.ok ? { ok: true, id: res.id } : appJson({ ok: false, error: res.error }, 400);
});
