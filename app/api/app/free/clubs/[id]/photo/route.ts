import { revalidatePath } from "next/cache";
import { UUID, appJson, appRoute } from "@/lib/elite/app-api";
import { removeMyClubPhoto } from "@/lib/elite/club-photo-actions";
import { saveClubImageAs } from "@/lib/elite/club-photo-server";
import { CLUB_PHOTO_MAX_BYTES, CLUB_PHOTO_WORDS, clubImageSlot, clubImageWords } from "@/lib/elite/club-photo";
import { FREE_HOME, FREE_WEEK, cleanJpeg } from "@/lib/elite/tracker";
import { rateLimit } from "@/lib/rate-limit";

// The club's own images, set by its captain: the logo (094, the default)
// and, with ?slot=backdrop, the backdrop (100). Only the club's members and
// the coaches are ever sent them (the logo also rides on the club's invite).
//   POST   multipart { photo }  the captain sets or changes that image
//   DELETE                      the captain takes that image off
// The phone shrinks the photo first; the server checks who is signed in,
// that the file is a small whole JPEG, takes out where and when it was
// taken, and only then stores it in the club's own folder of the private
// bucket, deleting the image it replaces (club-photo-server.ts
// saveClubImageAs, which checks the caller is this club's captain). The
// club comes from the address and is checked against the signed-in
// account; the path is the server's, never the form's.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOT_A_CLUB = "That club is not there any more.";
type Ctx = { params?: { id?: string } };
const no = (error: string, status: number) => appJson({ ok: false, error }, status);

export function POST(req: Request, ctx?: Ctx): Promise<Response> {
  const id = ctx?.params?.id;
  return appRoute({ name: "free-club-photo", access: "free_app", limit: 10 }, async ({ req: r, viewer }) => {
    if (typeof id !== "string" || !UUID.test(id)) return no(NOT_A_CLUB, 400);
    if (!rateLimit(`club-photo:${viewer.profile.id}`, 10, 10 * 60_000)) return no(CLUB_PHOTO_WORDS.tooMany, 429);
    let form: FormData;
    try {
      form = await r.formData();
    } catch {
      return no(CLUB_PHOTO_WORDS.refused, 400);
    }
    const file = form.get("photo");
    if (!(file instanceof Blob) || file.size === 0) return no(CLUB_PHOTO_WORDS.refused, 400);
    if (file.size > CLUB_PHOTO_MAX_BYTES) return no(CLUB_PHOTO_WORDS.tooBig, 413);
    // a whole JPEG of a real size, with where and when it was taken removed
    const photo = cleanJpeg(new Uint8Array(await file.arrayBuffer()));
    if (!photo) return no(CLUB_PHOTO_WORDS.refused, 400);

    const slot = clubImageSlot(new URL(r.url).searchParams.get("slot"));
    const saved = await saveClubImageAs(viewer.profile.id, id, photo, slot);
    if (saved === "no_club") return no(NOT_A_CLUB, 404);
    if (saved === "not_captain") return no(CLUB_PHOTO_WORDS.captainOnly, 403);
    if (saved === "unavailable") return no(CLUB_PHOTO_WORDS.notReady, 409);
    if (saved === "bad") return no(CLUB_PHOTO_WORDS.refused, 400);
    if (saved !== "ok") return no(clubImageWords(slot).notSaved, 502);
    revalidatePath(FREE_HOME);
    revalidatePath(FREE_WEEK);
    revalidatePath(`/log/club/${id}`);
    return { ok: true };
  })(req);
}

export function DELETE(req: Request, ctx?: Ctx): Promise<Response> {
  const id = ctx?.params?.id;
  return appRoute({ name: "free-club-photo", access: "free_app", limit: 10 }, async ({ req: r }) => {
    if (typeof id !== "string" || !UUID.test(id)) return no(NOT_A_CLUB, 400);
    const res = await removeMyClubPhoto(id, clubImageSlot(new URL(r.url).searchParams.get("slot")));
    return res.ok ? { ok: true } : no(res.error, 400);
  })(req);
}
