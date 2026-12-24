"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "./session";
import { liveStreamForCoach, setUpLiveStream, type CoachLiveStream } from "./sunday-live-server";
import { deleteReplay, setReplayPublished } from "./live-replays-server";

// The coach side of Sunday Live in the app (109), from /coach/calls: make the
// one stream every Sunday uses, and read where it stands. Coaches only (the
// viewer is checked here). The stream key leaves the server only to a coach.

async function isCoach(): Promise<boolean> {
  const viewer = await getViewer();
  return Boolean(viewer && viewer.role !== "player" && !viewer.demo);
}

export async function setUpSundayLive(): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(await isCoach())) return { ok: false, error: "Coaches only." };
  const res = await setUpLiveStream();
  revalidatePath("/coach/calls");
  return res;
}

export async function loadSundayLiveStream(): Promise<CoachLiveStream | null> {
  if (!(await isCoach())) return null;
  return liveStreamForCoach();
}

// REPLAYS (110): publish, unpublish or delete a recording. Coaches only.
export async function publishReplay(id: string, on: boolean): Promise<{ ok: true; message?: string } | { ok: false; error: string }> {
  if (!(await isCoach())) return { ok: false, error: "Coaches only." };
  const res = await setReplayPublished(id, on);
  revalidatePath("/coach/calls");
  return res;
}

export async function removeReplay(id: string): Promise<{ ok: true; message?: string } | { ok: false; error: string }> {
  if (!(await isCoach())) return { ok: false, error: "Coaches only." };
  const res = await deleteReplay(id);
  revalidatePath("/coach/calls");
  return res;
}
