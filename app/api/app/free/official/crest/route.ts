import { UUID, appJson, appRoute } from "@/lib/elite/app-api";
import { saveOrgCrest } from "@/lib/elite/official-teams-server";
import { OFFICIAL_WORDS } from "@/lib/elite/official-teams";
import { CLUB_PHOTO_MAX_BYTES, CLUB_PHOTO_WORDS } from "@/lib/elite/club-photo";
import { cleanJpeg } from "@/lib/elite/tracker";
import { rateLimit } from "@/lib/rate-limit";

// A club's crest (103), set by its director: the club photo pattern
// (club-photo route). POST multipart { photo } with ?org=ID. The phone
// shrinks it first; the server checks who is signed in and that they direct
// this club, keeps only a small whole JPEG with where and when removed, and
// stores it in the club's own folder of the private bucket.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const no = (error: string, status: number) => appJson({ ok: false, error }, status);

export const POST = appRoute({ name: "free-official-crest", access: "free_app", limit: 10 }, async ({ req, viewer }) => {
  const org = new URL(req.url).searchParams.get("org");
  if (!org || !UUID.test(org)) return no("That club is not there any more.", 400);
  if (!rateLimit(`org-crest:${viewer.profile.id}`, 10, 10 * 60_000)) return no(CLUB_PHOTO_WORDS.tooMany, 429);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return no(CLUB_PHOTO_WORDS.refused, 400);
  }
  const file = form.get("photo");
  if (!(file instanceof Blob) || file.size === 0) return no(CLUB_PHOTO_WORDS.refused, 400);
  if (file.size > CLUB_PHOTO_MAX_BYTES) return no(CLUB_PHOTO_WORDS.tooBig, 413);
  const photo = cleanJpeg(new Uint8Array(await file.arrayBuffer()));
  if (!photo) return no(CLUB_PHOTO_WORDS.refused, 400);
  const saved = await saveOrgCrest(viewer, org, photo);
  if (saved === "not_director") return no("Only the club director can do that.", 403);
  if (saved === "unavailable") return no(OFFICIAL_WORDS.notReady, 409);
  if (saved === "bad") return no(CLUB_PHOTO_WORDS.refused, 400);
  if (saved !== "ok") return no("That didn't go through. Try again.", 502);
  return { ok: true };
});
