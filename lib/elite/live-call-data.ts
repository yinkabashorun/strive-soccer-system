import type { SupabaseClient } from "@supabase/supabase-js";
import { unstable_noStore as noStore } from "next/cache";
import { createServiceClient } from "./supabase/server";
import { liveCallOn, type LiveCallWho } from "./tiers";
import {
  LIVE_CALL_MINUTES,
  LIVE_REPLAY_DAYS,
  currentLiveCall,
  liveCallCard,
  liveCallTease,
  pastShow,
  publishedReplays,
  replayStatus,
  type PastShow,
  callShown,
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
// 110's columns (replays published or deleted by a coach). A database before
// 110 answers "no such column" and 109's set is read: every Mux recording then
// reads as a draft (live-call.ts hasReplay), so nothing unpublished shows.
const REPLAY_COLUMNS = `${STREAM_COLUMNS}, replay_asset_id, replay_published_at`;
export function missingColumn(error: { code?: string; message?: string } | null): boolean {
  return (
    Boolean(error) &&
    (["42703", "PGRST204"].includes(error?.code ?? "") || /went_live_at|ended_at|replay_playback_id|replay_asset_id|replay_published_at/.test(error?.message ?? ""))
  );
}

type Read = (cols: string) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>;
// Newest columns first, then each older set in turn.
async function readNewest(read: Read): Promise<LiveCallRow[]> {
  let { data, error } = await read(REPLAY_COLUMNS);
  if (missingColumn(error)) ({ data, error } = await read(STREAM_COLUMNS));
  if (missingColumn(error)) ({ data, error } = await read(COLUMNS));
  if (error || !data) return [];
  return data as LiveCallRow[];
}

// The calls that can be this week's: anything not ended a week ago or later.
async function recentCalls(now: number): Promise<LiveCallRow[]> {
  const db = admin();
  if (!db) return [];
  // a recording can run 4 hours past the start (sunday-live.ts LIVE_MAX_HOURS)
  const since = new Date(now - (Math.max(LIVE_CALL_MINUTES, 240) * 60_000 + LIVE_REPLAY_DAYS * 864e5)).toISOString();
  const rows = await readNewest((cols) => db.from("elite_live_calls").select(cols).gte("scheduled_at", since).order("scheduled_at", { ascending: true }).limit(20));
  // no guest photo: the call is shown to nobody (callShown, Dec 27 2026)
  return rows.filter(callShown);
}

// ONE CALL by its id (a past show opened from the library). Null when it is
// not there.
export async function getLiveCallById(id: string): Promise<LiveCallRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = admin();
  if (!db) return null;
  const rows = await readNewest((cols) => db.from("elite_live_calls").select(cols).eq("id", id).limit(1));
  const row = rows.find((r) => r.id === id) ?? null;
  return row && callShown(row) ? row : null;
}

// Calls that are over, newest first: what the library and the coach's
// Replays list are made from.
async function pastCalls(now: number): Promise<LiveCallRow[]> {
  const db = admin();
  if (!db) return [];
  return readNewest((cols) =>
    db.from("elite_live_calls").select(cols).lte("scheduled_at", new Date(now).toISOString()).order("scheduled_at", { ascending: false }).limit(200)
  );
}

// PAST SHOWS for a member (110): published replays only, newest first. Empty
// for anyone whose offer does not include the call.
export async function pastShowsFor(tier: LiveCallWho, base: string, now = Date.now()): Promise<PastShow[]> {
  if (!liveCallOn(tier)) return [];
  return publishedReplays((await pastCalls(now)).filter(callShown), now).map((c) => pastShow(c, base));
}

// THE COACH'S REPLAYS: every call with a recording or a replay link.
export async function getReplaysForCoach(now = Date.now()): Promise<LiveCallRow[]> {
  return (await pastCalls(now)).filter((c) => replayStatus(c) !== null);
}

export async function getCurrentLiveCall(now = Date.now()): Promise<LiveCallRow | null> {
  return currentLiveCall(await recentCalls(now), now);
}

// A MEMBER'S CARD. Null for anyone whose offer does not include the call
// (a free player, a membership without it) and when no call is set.
export async function liveCallCardFor(tier: LiveCallWho, base: string, now = Date.now()): Promise<LiveCallCard | null> {
  if (!liveCallOn(tier)) return null;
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
