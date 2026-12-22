import type { SupabaseClient } from "@supabase/supabase-js";
import { unstable_noStore as noStore } from "next/cache";
import { createServiceClient } from "./supabase/server";
import { featureOn } from "./tiers";
import {
  LIVE_CALL_MINUTES,
  LIVE_REPLAY_DAYS,
  currentLiveCall,
  liveCallCard,
  liveCallTease,
  type LiveCallCard,
  type LiveCallRow,
  type LiveCallTease,
} from "./live-call";

// Readers for the Sunday live call (107). Everything reads with the service
// client AFTER the caller's own check: members never read the table, and
// the Zoom link leaves the server only in a member's card, only inside the
// join window (live-call.ts liveCallCard). Never served from Next's data
// cache, so a link or a guest the coaches just changed shows on the next
// load. A table that is not there yet (107 not applied) reads as no calls.

function admin(): SupabaseClient | null {
  noStore();
  return createServiceClient();
}

const COLUMNS = "id, scheduled_at, zoom_url, guest_name, guest_line, guest_photo_url, replay_url";
// 109's columns (Sunday Live in the app). Read with the rest when they are
// there; a database before 109 answers "no such column" and the old set is
// read instead.
const STREAM_COLUMNS = `${COLUMNS}, went_live_at, ended_at, replay_playback_id`;
function missingColumn(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error) && (["42703", "PGRST204"].includes(error?.code ?? "") || /went_live_at|ended_at|replay_playback_id/.test(error?.message ?? ""));
}

// The calls that can be this week's: anything not ended a week ago or later.
async function recentCalls(now: number): Promise<LiveCallRow[]> {
  const db = admin();
  if (!db) return [];
  // a recording can run 4 hours past the start (sunday-live.ts LIVE_MAX_HOURS)
  const since = new Date(now - (Math.max(LIVE_CALL_MINUTES, 240) * 60_000 + LIVE_REPLAY_DAYS * 864e5)).toISOString();
  const read = (cols: string) =>
    db.from("elite_live_calls").select(cols).gte("scheduled_at", since).order("scheduled_at", { ascending: true }).limit(20);
  let { data, error } = await read(STREAM_COLUMNS);
  if (missingColumn(error)) ({ data, error } = await read(COLUMNS));
  if (error || !data) return [];
  return data as unknown as LiveCallRow[];
}

export async function getCurrentLiveCall(now = Date.now()): Promise<LiveCallRow | null> {
  return currentLiveCall(await recentCalls(now), now);
}

// A MEMBER'S CARD. Null for anyone whose offer does not include the call
// (a free player, a membership without it) and when no call is set.
export async function liveCallCardFor(tier: string | null | undefined, base: string, now = Date.now()): Promise<LiveCallCard | null> {
  if (!featureOn(tier, "liveCall")) return null;
  const call = await getCurrentLiveCall(now);
  return call ? liveCallCard(call, now, base) : null;
}

// A FREE PLAYER'S TEASE: the guest's name and when, never a link.
export async function liveCallTeaseNow(now = Date.now()): Promise<LiveCallTease> {
  return liveCallTease(await getCurrentLiveCall(now).catch(() => null), now);
}

// The coach page: the next calls and the last eight.
export async function getLiveCallsForCoach(): Promise<LiveCallRow[]> {
  const db = admin();
  if (!db) return [];
  const { data, error } = await db.from("elite_live_calls").select(COLUMNS).order("scheduled_at", { ascending: false }).limit(16);
  if (error || !data) return [];
  return data as LiveCallRow[];
}
