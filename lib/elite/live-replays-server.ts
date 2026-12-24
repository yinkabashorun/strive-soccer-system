// REPLAYS, PUBLISHED OR DELETED BY A COACH (110; Coach Yinka, Dec 24 2026:
// "make it so i can delete or publish"). The server half of the Replays list
// on /coach/calls. NOT a server action: the caller (sunday-live-actions.ts)
// has checked this is a coach; only then is the service client used here.
//
// Publish / Unpublish set or clear replay_published_at. Delete asks Mux to
// delete the recording first (a 404 counts as already gone), then clears the
// recording off the row; if Mux refuses, nothing changes. A recording that
// came in before 110 kept no asset id: Delete then only takes it out of the
// app and says the file is still in Mux.
import { unstable_noStore as noStore } from "next/cache";
import { createServiceClient } from "./supabase/server";
import { getReplaysForCoach, missingColumn } from "./live-call-data";
import { REPLAY_WORDS as R, liveWhen, replayStatus, type LiveCallRow, type ReplayStatus } from "./live-call";
import { deleteMuxAsset } from "./mux";

const ID = /^[0-9a-f-]{36}$/i;

export type CoachReplay = {
  id: string;
  when: string; // "Sunday, Jan 10 at 7:00 PM ET"
  guest: string;
  status: Exclude<ReplayStatus, null>;
  // a Mux recording on the row (Publish, Unpublish and Delete act on it)
  recording: boolean;
  // a replay link the coach typed (always shown to members)
  link: boolean;
  published: boolean; // the recording itself is published
};

export function coachReplay(c: LiveCallRow): CoachReplay | null {
  const status = replayStatus(c);
  if (!status) return null;
  return {
    id: c.id,
    when: liveWhen(c.scheduled_at),
    guest: (c.guest_name ?? "").trim() || "Coach Yinka",
    status,
    recording: Boolean(c.replay_playback_id),
    link: Boolean(c.replay_url),
    published: Boolean(c.replay_playback_id && c.replay_published_at),
  };
}

export async function replaysForCoach(now = Date.now()): Promise<CoachReplay[]> {
  return (await getReplaysForCoach(now)).map(coachReplay).filter((r): r is CoachReplay => r !== null);
}

type Result = { ok: true; message?: string } | { ok: false; error: string };

function admin() {
  noStore();
  return createServiceClient();
}

async function rowOf(id: string): Promise<{ row: { id: string; replay_playback_id: string | null; replay_asset_id?: string | null } | null; has110: boolean }> {
  const db = admin();
  if (!db) return { row: null, has110: false };
  let has110 = true;
  const read = (cols: string) => db.from("elite_live_calls").select(cols).eq("id", id).limit(1);
  let { data, error } = await read("id, replay_playback_id, replay_asset_id");
  if (missingColumn(error)) {
    has110 = false;
    ({ data, error } = await read("id, replay_playback_id"));
  }
  const rows = (error ? [] : (data as { id: string; replay_playback_id: string | null; replay_asset_id?: string | null }[] | null) ?? []).filter((r) => r.id === id);
  return { row: rows[0] ?? null, has110 };
}

// PUBLISH or UNPUBLISH the Mux recording on a call.
export async function setReplayPublished(id: string, on: boolean, now = Date.now()): Promise<Result> {
  if (!ID.test(id)) return { ok: false, error: R.noRecording };
  const db = admin();
  if (!db) return { ok: false, error: "Couldn't reach the database." };
  const { row, has110 } = await rowOf(id);
  if (!row?.replay_playback_id) return { ok: false, error: R.noRecording };
  if (!has110) return { ok: false, error: R.needs110 };
  const { error } = await db
    .from("elite_live_calls")
    .update({ replay_published_at: on ? new Date(now).toISOString() : null })
    .eq("id", id);
  if (error) return { ok: false, error: missingColumn(error) ? R.needs110 : "That didn't go through. Try again." };
  return { ok: true };
}

// DELETE the recording: from Mux first, then off the row.
export async function deleteReplay(id: string): Promise<Result> {
  if (!ID.test(id)) return { ok: false, error: R.noRecording };
  const db = admin();
  if (!db) return { ok: false, error: "Couldn't reach the database." };
  const { row, has110 } = await rowOf(id);
  if (!row?.replay_playback_id) return { ok: false, error: R.noRecording };
  const assetId = row.replay_asset_id ?? null;
  if (assetId) {
    const mux = await deleteMuxAsset(assetId);
    if (mux === "off") return { ok: false, error: R.muxOff };
    if (mux === "refused") return { ok: false, error: R.muxRefused };
  }
  const clear = has110 ? { replay_playback_id: null, replay_asset_id: null, replay_published_at: null } : { replay_playback_id: null };
  const { error } = await db.from("elite_live_calls").update(clear).eq("id", id);
  if (error) return { ok: false, error: assetId ? "Mux deleted the recording, but the app still lists it. Tap Delete again." : "That didn't go through. Try again." };
  return { ok: true, message: assetId ? R.deleted : R.deletedRowOnly };
}
