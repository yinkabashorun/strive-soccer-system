import { UUID, appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { PIN_WORDS } from "@/lib/elite/social-batch";
import { setPin } from "@/lib/elite/social-batch-server";

// PINNED POSTS (122, social-batch.ts): pin one of your OWN posts to the top
// of your profile, three at most, or unpin it. The account comes from the
// session; the post is checked to be the caller's own (the database checks
// it again, and the three).
//   POST { post, on }   -> { ok, pinned } | { ok: false, error }
export const dynamic = "force-dynamic";

export const POST = appRoute({ name: "free-pins", access: "free_app", limit: 30 }, async ({ req, viewer, tracker }) => {
  if (!tracker || viewer.demo) return appJson({ ok: false, error: PIN_WORDS.notReady }, 409);
  const body = await readJson(req);
  if (typeof body?.post !== "string" || !UUID.test(body.post) || typeof body?.on !== "boolean") return appJson({ ok: false, error: PIN_WORDS.notYours }, 400);
  const res = await setPin(viewer.profile.id, body.post, body.on);
  if (res.ok) return res;
  const error = res.reason === "full" ? PIN_WORDS.full : res.reason === "not_yours" ? PIN_WORDS.notYours : PIN_WORDS.notReady;
  return appJson({ ok: false, error }, res.reason === "full" ? 409 : 400);
});
