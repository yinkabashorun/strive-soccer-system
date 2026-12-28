import { UUID, appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { TAG_WORDS } from "@/lib/elite/social-batch";
import { leaveTag } from "@/lib/elite/social-batch-server";

// TRAINED TOGETHER (122): a friend tagged on a timed post takes themselves
// off it. The post leaves their profile; it stays up for the one who made
// it. Only the caller's own tag, from the session.
//   POST { post }   -> { ok } | { ok: false, error }
export const dynamic = "force-dynamic";

export const POST = appRoute({ name: "free-tags", access: "free_app", limit: 30 }, async ({ req, viewer, tracker }) => {
  if (!tracker || viewer.demo) return appJson({ ok: false, error: TAG_WORDS.notReady }, 409);
  const body = await readJson(req);
  if (typeof body?.post !== "string" || !UUID.test(body.post)) return appJson({ ok: false, error: TAG_WORDS.notReady }, 400);
  const res = await leaveTag(viewer.profile.id, body.post);
  if (res.ok) return { ok: true };
  return appJson({ ok: false, error: res.reason === "not_there" ? "That post is not there any more." : TAG_WORDS.notReady }, 400);
});
