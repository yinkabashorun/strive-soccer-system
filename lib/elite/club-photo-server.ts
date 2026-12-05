// The club's images on the server: its logo (094, photo_path) and its
// backdrop (100, backdrop_path). Where they are stored, who is handed a
// link to them, and what happens to the files when they are replaced,
// removed, reported or their club ends. The rules are lib/elite/club-photo.ts.
//
// The files sit in the private tracker-posts bucket, in the club's own
// folder (clubs/<club id>/photo-<id>.jpg, clubs/<club id>/backdrop-<id>.jpg),
// and are only ever handed out as short-lived signed addresses: to a member
// of that club (read here again for the viewer, never taken from the
// caller) or, in the coach queue, to a coach. The logo alone also rides on
// the club's own invite. There is no public address and no other reader.
//
// Until 094 (the logo) or 100 (the backdrop) is applied, that column is not
// there. Every reader of it then answers "not available": no club has that
// image, the app is told it cannot be set, and every club looks as before.
//
// NOT server actions: called by the app's photo route, the club photo
// actions (club-photo-actions.ts), the readers that draw a club for one of
// its members, and the places a club ends. This file imports nothing that
// reads clubs for a screen, so those can all import it.
import { createServiceClient } from "./supabase/server";
import { POST_BUCKET, POST_URL_SECONDS, looksLikeJpeg } from "./tracker";
import {
  CLUB_IMAGE_COLUMN,
  CLUB_IMAGE_SLOTS,
  CLUB_PHOTO_MAX_BYTES,
  clubImagePath,
  maySeeClubPhoto,
  maySetClubPhoto,
  ownsClubImagePath,
  type ClubImageSlot,
  type ClubPhotoReportAction,
} from "./club-photo";

type Admin = NonNullable<ReturnType<typeof createServiceClient>>;

// The stored path of one image of each of these clubs (only a path in the
// club's own folder). null when the column cannot be read (its migration
// not applied, or the database did not answer): then nothing is shown and
// nothing is set.
export async function clubImagePathsOf(admin: Admin, clubIds: string[], slot: ClubImageSlot): Promise<Map<string, string> | null> {
  const out = new Map<string, string>();
  const unique = [...new Set(clubIds)];
  const column = CLUB_IMAGE_COLUMN[slot];
  for (let i = 0; i < unique.length; i += 200) {
    const { data, error } = await admin.from("elite_tracker_clubs").select(`id, ${column}`).in("id", unique.slice(i, i + 200));
    if (error) return null;
    for (const r of (data as unknown as ({ id: string } & Record<string, string | null>)[] | null) ?? []) {
      const path = r[column];
      if (ownsClubImagePath(path, r.id, slot)) out.set(r.id, path);
    }
  }
  return out;
}
export function clubPhotoPathsOf(admin: Admin, clubIds: string[]): Promise<Map<string, string> | null> {
  return clubImagePathsOf(admin, clubIds, "logo");
}

async function sign(admin: Admin, paths: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (paths.length === 0) return out;
  const { data } = await admin.storage.from(POST_BUCKET).createSignedUrls(paths, POST_URL_SECONDS);
  for (const row of data ?? []) if (row.path && row.signedUrl) out.set(row.path, row.signedUrl);
  return out;
}

// The club photo on the club's own invite (Coach Yinka, Dec 5 2026: "the pfp
// of the team needs to carry in the invite"): anyone holding the club's
// code or link sees it, the way they see its name. A short signed address.
// The logo only; the backdrop stays with the club's members.
export async function clubInvitePhoto(admin: Admin, clubId: string): Promise<string | null> {
  const paths = await clubPhotoPathsOf(admin, [clubId]);
  const path = paths?.get(clubId);
  if (!path) return null;
  return (await sign(admin, [path])).get(path) ?? null;
}

export type ClubPhotos = {
  // false until the image's migration is applied: nothing can be shown or set
  available: boolean;
  // club id -> a signed address, only for clubs this viewer is in
  urls: Map<string, string>;
};

// One image of these clubs that one PLAYER is handed: of the clubs asked
// for, only the ones this player is a member of right now (the membership
// is read here, whatever the caller believes), and never an image this
// player reported. A club without that image is simply not in the map.
export async function clubOwnImagesFor(admin: Admin, viewerId: string, clubIds: string[], slot: ClubImageSlot): Promise<ClubPhotos> {
  const asked = [...new Set(clubIds)];
  if (asked.length === 0) return { available: false, urls: new Map() };
  const { data: rows, error } = await admin.from("elite_tracker_club_members").select("club_id").eq("profile_id", viewerId).in("club_id", asked);
  if (error) return { available: false, urls: new Map() };
  const memberOf = new Set(((rows as { club_id: string }[] | null) ?? []).map((r) => r.club_id));
  const mine = asked.filter((id) => maySeeClubPhoto({ member: memberOf.has(id), staff: false }));
  const paths = await clubImagePathsOf(admin, mine, slot);
  if (!paths) return { available: false, urls: new Map() };
  if (paths.size === 0) return { available: true, urls: new Map() };
  // an image this player reported is not sent to this player again
  const { data: reports } = await admin
    .from("elite_club_photo_reports")
    .select("photo_path")
    .eq("reporter_id", viewerId)
    .in("club_id", [...paths.keys()]);
  const reported = new Set(((reports as { photo_path: string }[] | null) ?? []).map((r) => r.photo_path));
  const shown = [...paths].filter(([, path]) => !reported.has(path));
  const signed = await sign(admin, shown.map(([, path]) => path));
  const urls = new Map<string, string>();
  for (const [id, path] of shown) {
    const url = signed.get(path);
    if (url) urls.set(id, url);
  }
  return { available: true, urls };
}
export function clubOwnPhotosFor(admin: Admin, viewerId: string, clubIds: string[]): Promise<ClubPhotos> {
  return clubOwnImagesFor(admin, viewerId, clubIds, "logo");
}

// A coach's link to one image of these clubs (the queue, a club's page
// opened by a coach). The caller has already established the viewer is a
// coach.
export async function clubPhotosForCoach(admin: Admin, clubIds: string[], slot: ClubImageSlot = "logo"): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  const paths = await clubImagePathsOf(admin, clubIds, slot);
  if (!paths || paths.size === 0) return urls;
  const signed = await sign(admin, [...paths.values()]);
  for (const [id, path] of paths) {
    const url = signed.get(path);
    if (url) urls.set(id, url);
  }
  return urls;
}

// Close every open report on one image of a club with what was done.
async function closeReports(admin: Admin, clubId: string, path: string, action: ClubPhotoReportAction, by: string | null) {
  return admin
    .from("elite_club_photo_reports")
    .update({ resolved_at: new Date().toISOString(), resolved_by: by, action })
    .eq("club_id", clubId)
    .eq("photo_path", path)
    .is("resolved_at", null);
}

export type SavedClubPhoto = "ok" | "not_captain" | "no_club" | "unavailable" | "bad" | "error";

// The captain sets or changes one of the club's images. The caller (the
// app's photo route) established who is signed in and cleaned the JPEG;
// this checks that person is the club's captain, stores the new file,
// points the club at it, and only then deletes the old file. A write that
// could not be finished leaves the club exactly as it was.
export async function saveClubImageAs(profileId: string, clubId: string, photo: Uint8Array, slot: ClubImageSlot): Promise<SavedClubPhoto> {
  const admin = createServiceClient();
  if (!admin) return "error";
  if (!looksLikeJpeg(photo) || photo.length > CLUB_PHOTO_MAX_BYTES) return "bad";
  const { data: club, error: clubError } = await admin.from("elite_tracker_clubs").select("id, captain_id, archived_at").eq("id", clubId).maybeSingle();
  if (clubError) return "error";
  if (!club) return "no_club";
  if (!maySetClubPhoto(club as { captain_id: string | null; archived_at: string | null }, profileId)) return "not_captain";
  const before = await clubImagePathsOf(admin, [clubId], slot);
  if (!before) return "unavailable";
  const path = clubImagePath(clubId, crypto.randomUUID(), slot);
  if (!path) return "no_club";
  const up = await admin.storage.from(POST_BUCKET).upload(path, photo, { contentType: "image/jpeg", upsert: false });
  if (up.error) return "error";
  // held to "still captained by this player, still not ended": a hand-over
  // or an ending that raced the upload changes nothing
  const { data: written, error } = await admin
    .from("elite_tracker_clubs")
    .update({ [CLUB_IMAGE_COLUMN[slot]]: path })
    .eq("id", clubId)
    .eq("captain_id", profileId)
    .is("archived_at", null)
    .select("id");
  if (error || (written?.length ?? 0) === 0) {
    await admin.storage.from(POST_BUCKET).remove([path]).catch(() => undefined);
    return error ? "error" : "not_captain";
  }
  const old = before.get(clubId);
  if (old && old !== path) {
    await admin.storage.from(POST_BUCKET).remove([old]).catch(() => undefined);
    // the image those reports were about is gone
    await closeReports(admin, clubId, old, "replaced", null);
  }
  return "ok";
}
export function saveClubPhotoAs(profileId: string, clubId: string, photo: Uint8Array): Promise<SavedClubPhoto> {
  return saveClubImageAs(profileId, clubId, photo, "logo");
}

// Take one image of a club off: the pointer, then the file, then its open
// reports closed with what happened. True when the club has no such image
// afterwards (it had none, or the migration is not applied: nothing to take
// off).
export async function clearClubImage(admin: Admin, clubId: string, slot: ClubImageSlot, closed: { action: ClubPhotoReportAction; by: string | null }): Promise<boolean> {
  const paths = await clubImagePathsOf(admin, [clubId], slot);
  if (!paths) return true;
  const { error } = await admin.from("elite_tracker_clubs").update({ [CLUB_IMAGE_COLUMN[slot]]: null }).eq("id", clubId);
  if (error) return false;
  const old = paths.get(clubId);
  if (old) {
    await admin.storage.from(POST_BUCKET).remove([old]).catch(() => undefined);
    await closeReports(admin, clubId, old, closed.action, closed.by);
  }
  return true;
}

// Take every image of a club off: a coach's "Remove the photos" on a
// report, and wherever a club ends (endClubPhoto below). The logo and the
// backdrop are reported together, so they come down together.
export async function clearClubPhoto(admin: Admin, clubId: string, closed: { action: ClubPhotoReportAction; by: string | null }): Promise<boolean> {
  let ok = true;
  for (const slot of CLUB_IMAGE_SLOTS) ok = (await clearClubImage(admin, clubId, slot, closed)) && ok;
  return ok;
}

// A club that has ended keeps its roster and loses its images: the files
// are deleted with it. Best effort, so a storage hiccup never stops a club
// from ending. Every place that sets archived_at on a club calls this
// (tests/club-photo.test.ts holds that).
export async function endClubPhoto(admin: Admin, clubId: string): Promise<void> {
  await clearClubPhoto(admin, clubId, { action: "replaced", by: null }).catch(() => false);
}

export type ReportedPhoto = { ok: true; first: boolean } | { ok: false; reason: "none" | "error" };

// One member's report of the club's images as they are now (the logo and
// the backdrop, whichever the club has), one row per image. `first` when
// nobody had reported any of these images before (the coaches are texted
// once). The caller established the reporter is a member and not the
// captain.
export async function recordClubPhotoReport(admin: Admin, clubId: string, reporterId: string): Promise<ReportedPhoto> {
  const paths: string[] = [];
  for (const slot of CLUB_IMAGE_SLOTS) {
    const p = (await clubImagePathsOf(admin, [clubId], slot))?.get(clubId);
    if (p) paths.push(p);
  }
  if (paths.length === 0) return { ok: false, reason: "none" };
  const { count, error: countError } = await admin
    .from("elite_club_photo_reports")
    .select("id", { count: "exact", head: true })
    .eq("club_id", clubId)
    .in("photo_path", paths);
  if (countError) return { ok: false, reason: "error" };
  const { error } = await admin
    .from("elite_club_photo_reports")
    .upsert(
      paths.map((path) => ({ club_id: clubId, photo_path: path, reporter_id: reporterId })),
      { onConflict: "club_id,reporter_id,photo_path", ignoreDuplicates: true }
    );
  if (error) return { ok: false, reason: "error" };
  return { ok: true, first: !count };
}

// A coach says "No action": the reports on the club's images as they are
// now are closed and the images stay up. They stay hidden from the players
// who reported them.
export async function dismissClubPhotoReportsFor(admin: Admin, clubId: string, coachId: string): Promise<boolean> {
  const { error } = await admin
    .from("elite_club_photo_reports")
    .update({ resolved_at: new Date().toISOString(), resolved_by: coachId, action: "none" satisfies ClubPhotoReportAction })
    .eq("club_id", clubId)
    .is("resolved_at", null);
  return !error;
}
