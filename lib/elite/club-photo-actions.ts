"use server";

import { revalidatePath } from "next/cache";
import { createServiceClient } from "./supabase/server";
import { getViewer } from "./session";
import { APP_URL } from "./app-url";
import { textCoaches } from "./coach-alerts";
import { clubById, getTracker, membersOf, type Admin } from "./tracker-server";
import { FREE_HOME, FREE_WEEK } from "./tracker";
import { CLUB_PHOTO_WORDS, clubImageSlot, clubPhotoReportText, mayReportClubPhoto, maySetClubPhoto, type ClubImageSlot } from "./club-photo";
import { clearClubImage, clearClubPhoto, dismissClubPhotoReportsFor, recordClubPhotoReport } from "./club-photo-server";

// The club photo (094): what is done to one that is already there. The
// same shape as tracker-actions.ts: the signed-in viewer is resolved
// first, who is acting comes from the session and never from the browser,
// and only then is the service client used. The example account answers
// ok and saves nothing.
//
// Setting or changing the photo is not here: it carries a file, so it is
// the app's photo route (app/api/app/free/clubs/[id]/photo), which checks
// the captain the same way (club-photo-server.ts saveClubPhotoAs).
//
// Nothing here sends anything to a player. The one text goes to the
// coaches, once, the first time a club's photo is reported.

type Fail = { ok: false; error: string };
type Ok = { ok: true };
const fail = (error: string): Fail => ({ ok: false, error });
const OFFLINE = "We could not reach the server. Try again in a minute.";
const NOT_A_CLUB = "That club is not there any more.";
const ONLY_COACH = "Only a coach can do this.";

type Player = { kind: "no"; error: string } | { kind: "demo" } | { kind: "ok"; admin: Admin; profileId: string };

async function player(): Promise<Player> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "player") return { kind: "no", error: "Sign in first." };
  if (viewer.demo) return { kind: "demo" };
  const admin = createServiceClient();
  if (!admin) return { kind: "demo" };
  if (!(await getTracker(viewer.profile.id))) return { kind: "no", error: "Sign in first." };
  return { kind: "ok", admin, profileId: viewer.profile.id };
}

type Coach = { kind: "no" } | { kind: "demo" } | { kind: "ok"; admin: Admin; profileId: string };

async function coach(): Promise<Coach> {
  const viewer = await getViewer();
  if (!viewer || viewer.role === "player") return { kind: "no" };
  if (viewer.demo) return { kind: "demo" };
  const admin = createServiceClient();
  if (!admin) return { kind: "demo" };
  return { kind: "ok", admin, profileId: viewer.profile.id };
}

function touch(clubId: string) {
  revalidatePath(FREE_HOME);
  revalidatePath(FREE_WEEK);
  revalidatePath(`/log/club/${clubId}`);
}

// "Remove the club logo" or "Remove the backdrop": the captain takes one
// image off. The file is deleted; the club goes back to its crest, or its
// page to black. The other image stays.
export async function removeMyClubPhoto(clubId: string, slot: ClubImageSlot = "logo"): Promise<Ok | Fail> {
  const p = await player();
  if (p.kind === "no") return fail(p.error);
  if (p.kind === "demo") return { ok: true };
  const club = typeof clubId === "string" && clubId ? await clubById(p.admin, clubId) : null;
  if (!club) return fail(NOT_A_CLUB);
  if (!maySetClubPhoto(club, p.profileId)) return fail(CLUB_PHOTO_WORDS.captainOnly);
  if (!(await clearClubImage(p.admin, clubId, clubImageSlot(slot), { action: "replaced", by: null }))) return fail(OFFLINE);
  touch(clubId);
  return { ok: true };
}

// "Report the club photo", from the club's page, by a member who is not
// its captain. It waits in the coach queue, the reporter stops being sent
// that photo, and the coaches get one text the first time a photo is
// reported. Nobody on the club is told who reported it.
export async function reportClubPhoto(clubId: string): Promise<Ok | Fail> {
  const p = await player();
  if (p.kind === "no") return fail(p.error);
  if (p.kind === "demo") return { ok: true };
  const club = typeof clubId === "string" && clubId ? await clubById(p.admin, clubId) : null;
  if (!club) return fail(NOT_A_CLUB);
  const memberIds = (await membersOf(p.admin, clubId)).map((m) => m.profile_id);
  // a player who is not on the club is told nothing about it
  if (!mayReportClubPhoto({ captainId: club.captain_id, memberIds, viewerId: p.profileId })) return fail(NOT_A_CLUB);
  const res = await recordClubPhotoReport(p.admin, clubId, p.profileId);
  if (!res.ok) return fail(res.reason === "none" ? CLUB_PHOTO_WORDS.gone : OFFLINE);
  if (res.first) await textCoaches(clubPhotoReportText(club.name, `${APP_URL}/coach/free`)).catch(() => 0);
  touch(clubId);
  return { ok: true };
}

// ---- Coach side (/coach/free) ------------------------------------------------

// "Remove the photo": a coach takes any club's photo down (a reported one,
// or any). The file is deleted and its reports are closed. A coach never
// sets a club's photo.
export async function removeClubPhoto(clubId: string): Promise<Ok | Fail> {
  const c = await coach();
  if (c.kind === "no") return fail(ONLY_COACH);
  if (c.kind === "demo") return { ok: true };
  if (typeof clubId !== "string" || !clubId) return fail(NOT_A_CLUB);
  if (!(await clearClubPhoto(c.admin, clubId, { action: "removed", by: c.profileId }))) return fail(OFFLINE);
  revalidatePath("/coach/free");
  touch(clubId);
  return { ok: true };
}

// "No action": the reports are closed and the photo stays up.
export async function dismissClubPhotoReports(clubId: string): Promise<Ok | Fail> {
  const c = await coach();
  if (c.kind === "no") return fail(ONLY_COACH);
  if (c.kind === "demo") return { ok: true };
  if (typeof clubId !== "string" || !clubId) return fail(NOT_A_CLUB);
  if (!(await dismissClubPhotoReportsFor(c.admin, clubId, c.profileId))) return fail(OFFLINE);
  revalidatePath("/coach/free");
  return { ok: true };
}
