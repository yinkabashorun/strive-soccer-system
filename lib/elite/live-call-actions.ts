"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "./session";
import { createServiceClient } from "./supabase/server";
import { isDay, isTime } from "./film-room";
import { cleanHttps, cleanName, cleanOwnPhoto, liveCallIso } from "./live-call";
import { cleanJpeg } from "./tracker";
import { GUEST_BUCKET, GUEST_PHOTO_MAX_BYTES, guestPhotoPath, guestStorageKey } from "./live-guest-photo";

// The coach side of the Sunday live call (107): add a call, change it, add
// the replay link after, delete it. Coaches only (the viewer is checked
// here); writes go through the service client after that check, with the
// database's own checks under it (https links, a photo on our own site,
// one call at a time). Saving sends nothing: the one push goes an hour
// before the call, from the hourly job (live-call-server.ts).

async function requireCoach() {
  const viewer = await getViewer();
  if (!viewer || viewer.role === "player") return null;
  return viewer;
}

function refresh() {
  revalidatePath("/coach/calls");
  revalidatePath("/dashboard");
}

export type LiveCallInput = {
  id?: string;
  day: string;
  time: string;
  zoom_url: string;
  guest_name: string;
  guest_line: string;
  guest_photo_url?: string;
  replay_url?: string;
};

export async function saveLiveCall(input: LiveCallInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const viewer = await requireCoach();
  if (!viewer) return { ok: false, error: "Coaches only." };
  if (!isDay(input.day) || !isTime(input.time)) return { ok: false, error: "Pick the day and the time." };
  const zoom = cleanHttps(input.zoom_url);
  if (input.zoom_url.trim() && !zoom) return { ok: false, error: "The Zoom link needs to start with https://" };
  const replay = cleanHttps(input.replay_url ?? "");
  if ((input.replay_url ?? "").trim() && !replay) return { ok: false, error: "The replay link needs to start with https://" };
  const photoRaw = (input.guest_photo_url ?? "").trim();
  const photo = cleanOwnPhoto(photoRaw);
  if (photoRaw && !photo) {
    return { ok: false, error: "That guest photo didn't save. Add it again." };
  }
  const row = {
    scheduled_at: liveCallIso(input.day, input.time),
    zoom_url: zoom,
    guest_name: cleanName(input.guest_name),
    guest_line: cleanName(input.guest_line),
    guest_photo_url: photo,
    replay_url: replay || null,
  };
  const db = createServiceClient();
  if (!db) return { ok: true };
  if (input.id) {
    const { error } = await db.from("elite_live_calls").update(row).eq("id", input.id);
    if (error) return { ok: false, error: error.code === "23505" ? "There is already a call at that time." : "Couldn't save." };
    refresh();
    return { ok: true };
  }
  if (new Date(row.scheduled_at).getTime() < Date.now()) {
    return { ok: false, error: "That time has already passed. Pick the next one." };
  }
  const { error } = await db.from("elite_live_calls").insert({ ...row, created_by: viewer.profile.id });
  if (error) {
    return {
      ok: false,
      error: error.code === "23505" ? "There is already a call at that time." : "Couldn't save. Run database migration 107 first.",
    };
  }
  refresh();
  return { ok: true };
}

export async function deleteLiveCall(id: string): Promise<{ ok: boolean }> {
  if (!(await requireCoach())) return { ok: false };
  const db = createServiceClient();
  if (!db) return { ok: true };
  await db.from("elite_live_calls").delete().eq("id", id);
  refresh();
  return { ok: true };
}

// The guest photo from the coach's phone (live-guest-photo.ts). Returns the
// path to keep on the call; the call itself is saved by saveLiveCall.
export async function uploadGuestPhoto(form: FormData): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const viewer = await requireCoach();
  if (!viewer) return { ok: false, error: "Coaches only." };
  const file = form.get("photo");
  if (!(file instanceof Blob) || file.size === 0) return { ok: false, error: "Pick a photo." };
  if (file.size > GUEST_PHOTO_MAX_BYTES) return { ok: false, error: "That photo is too big. Try another one." };
  const clean = cleanJpeg(new Uint8Array(await file.arrayBuffer()));
  if (!clean) return { ok: false, error: "That photo didn't work. Try another one." };
  const db = createServiceClient();
  if (!db) return { ok: false, error: "That didn't go through. Try again." };
  const path = guestPhotoPath(crypto.randomUUID());
  const key = path ? guestStorageKey(path.split("/").pop() ?? "") : null;
  if (!path || !key) return { ok: false, error: "That didn't go through. Try again." };
  const up = await db.storage.from(GUEST_BUCKET).upload(key, clean, { contentType: "image/jpeg", upsert: false });
  if (up.error) return { ok: false, error: "That didn't go through. Try again." };
  return { ok: true, path };
}
