import { appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { POST_VIDEO_MAX_BYTES, VIDEO_WORDS } from "@/lib/elite/social-batch";
import { startVideoUpload } from "@/lib/elite/social-batch-server";

// VIDEO POSTS (122): where the phone sends a finish video. A clip is too
// big for one request to our server, so the phone sends it straight to the
// private bucket at a one-time address made here, in the player's own
// folder, then names the path in the clock's finish (which checks the file
// is there, the player's own, and 25 MB at most). Kid accounts never reach
// this (not in KID_ROUTES).
//   POST { type, bytes }   type "video/mp4" | "video/quicktime"
//     -> { ok, path, url } | { ok: false, error }
export const dynamic = "force-dynamic";

export const POST = appRoute({ name: "free-video", access: "free_app", limit: 12, windowMs: 10 * 60_000 }, async ({ req, viewer, tracker }) => {
  if (!tracker || viewer.demo || tracker.kid) return appJson({ ok: false, error: VIDEO_WORDS.notReady }, 409);
  const body = await readJson(req);
  const type = body?.type === "video/quicktime" ? "mov" : body?.type === "video/mp4" ? "mp4" : null;
  const bytes = body?.bytes;
  if (!type || typeof bytes !== "number" || !(bytes > 0)) return appJson({ ok: false, error: VIDEO_WORDS.failed }, 400);
  if (bytes > POST_VIDEO_MAX_BYTES) return appJson({ ok: false, error: VIDEO_WORDS.tooBig }, 413);
  const res = await startVideoUpload(viewer.profile.id, type);
  if (res.ok) return res;
  return appJson({ ok: false, error: res.reason === "not_ready" ? VIDEO_WORDS.notReady : VIDEO_WORDS.failed }, res.reason === "not_ready" ? 409 : 502);
});
