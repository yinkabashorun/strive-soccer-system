// SUNDAY LIVE, WATCHED IN THE APP (109), the server half. NOT a server
// action: who is acting comes from the caller (the app's routes read the
// signed-in session; the webhook is checked by its Mux signature), and only
// then is the service client used here.
//
// FAILS SOFT: before 109 is applied, or with no Mux keys, or with no stream
// made, every reader here answers "not in the app" and the card stays the
// Zoom card it was.
import { unstable_noStore as noStore } from "next/cache";
import { createServiceClient } from "./supabase/server";
import type { Admin } from "./tracker-server";
import { shortName, firstNameOf } from "./tracker";
import { getCurrentLiveCall, getLiveCallById, missingColumn } from "./live-call-data";
import { cleanHttps, cleanOwnPhoto, clockOf, guestWords, hasReplay, liveCallEnd, muxReplayPublished, publishedPlaybackId, type LiveCallRow } from "./live-call";
import { facesFor, blockedAmong, type LivePerson } from "./live-faces-server";
import { getLiveStream, createLiveStream, missingMuxKeys, muxConfigured, signedPlaybackUrl } from "./mux";
import {
  LIVE_FACES_MAX,
  LIVE_WATCHING_MS,
  SUNDAY_LIVE_WORDS as W,
  askersLine,
  callForEvent,
  clampTaps,
  cleanStreamSettings,
  jumpPoints,
  liveNowTease,
  modeLine,
  muxEventAction,
  onCallNow,
  pickFaces,
  reactBucket,
  sundayLiveMode,
  watchLabel,
  watchingLine,
  type AskedQuestion,
  type LiveCardExtra,
  type LiveNowTease,
  type LiveStreamSettings,
  type SundayLiveMode,
  type SundayLiveView,
} from "./sunday-live";

function admin(): Admin | null {
  noStore();
  return createServiceClient();
}

const SETTINGS_KEY = "live_stream";

// ---- The stream ----------------------------------------------------------

let streamKept: { at: number; value: LiveStreamSettings | null } | null = null;

export async function streamSettings(db: Admin | null = admin()): Promise<LiveStreamSettings | null> {
  if (streamKept && Date.now() - streamKept.at < 30_000) return streamKept.value;
  if (!db) return null;
  const { data, error } = await db.from("elite_settings").select("value").eq("key", SETTINGS_KEY).maybeSingle();
  const value = error ? null : cleanStreamSettings((data as { value?: unknown } | null)?.value);
  streamKept = { at: Date.now(), value };
  return value;
}

// Watched in the app: the five Mux keys are set and a stream is made.
export async function liveInApp(db: Admin | null = admin()): Promise<LiveStreamSettings | null> {
  if (!muxConfigured()) return null;
  return streamSettings(db);
}

// ---- The room, shared by every member, kept 3 seconds a server ----------

type AskedRow = { id: string; player_id: string; body: string; asked_at: string | null; hidden: boolean };
type Room = {
  callId: string;
  watchers: { playerId: string; profileId: string; fullName: string }[];
  fires: number;
  asked: AskedRow[];
  // player row -> account and name, for the watchers and the askers
  names: Map<string, { profile_id: string; full_name: string }>;
};
let roomKept: { at: number; room: Room } | null = null;

async function playersOf(db: Admin, ids: string[]): Promise<Map<string, { profile_id: string; full_name: string }>> {
  const out = new Map<string, { profile_id: string; full_name: string }>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 200) {
    const { data } = await db.from("elite_players").select("id, profile_id, full_name").in("id", unique.slice(i, i + 200));
    for (const p of (data as { id: string; profile_id: string; full_name: string | null }[] | null) ?? []) {
      out.set(p.id, { profile_id: p.profile_id, full_name: p.full_name ?? "" });
    }
  }
  return out;
}

async function roomOf(db: Admin, callId: string, now = Date.now()): Promise<Room> {
  if (roomKept && roomKept.room.callId === callId && now - roomKept.at < 3_000) return roomKept.room;
  const since = new Date(now - LIVE_WATCHING_MS).toISOString();
  const [presence, reactions, asked] = await Promise.all([
    db.from("elite_live_presence").select("player_id").eq("call_id", callId).gte("seen_at", since).limit(2000),
    db.from("elite_live_reactions").select("count").eq("call_id", callId).limit(2000),
    db.from("elite_live_questions").select("id, player_id, body, asked_at, hidden").eq("call_id", callId).not("asked_at", "is", null).limit(300),
  ]);
  const watcherIds = ((presence.data as { player_id: string }[] | null) ?? []).map((r) => r.player_id);
  const askedRows = ((asked.data as AskedRow[] | null) ?? []).filter((r) => !r.hidden);
  const players = await playersOf(db, [...watcherIds, ...askedRows.map((r) => r.player_id)]);
  const room: Room = {
    callId,
    watchers: watcherIds
      .map((id) => ({ playerId: id, profileId: players.get(id)?.profile_id ?? "", fullName: players.get(id)?.full_name ?? "" }))
      .filter((w) => w.profileId),
    fires: ((reactions.data as { count: number }[] | null) ?? []).reduce((a, r) => a + (r.count ?? 0), 0),
    asked: askedRows,
    names: players,
  };
  roomKept = { at: now, room };
  return room;
}

// ---- A member ------------------------------------------------------------

export type LiveMember = { playerId: string; profileId: string };

function modeOf(call: LiveCallRow | null, now: number): SundayLiveMode {
  return sundayLiveMode(call, now);
}

function eyebrowOf(call: LiveCallRow): string {
  return `${W.name} · ${clockOf(call.scheduled_at)} ET`;
}

async function reportedBy(db: Admin, playerId: string): Promise<Set<string>> {
  const { data, error } = await db.from("elite_live_question_reports").select("question_id").eq("player_id", playerId).limit(500);
  if (error) return new Set();
  return new Set(((data as { question_id: string }[] | null) ?? []).map((r) => r.question_id));
}

// The asked questions this member may see, as AskedQuestion, with photos.
async function askedFor(db: Admin, room: Room, me: LiveMember): Promise<AskedQuestion[]> {
  if (room.asked.length === 0) return [];
  const names = room.names;
  const profiles = room.asked.map((r) => names.get(r.player_id)?.profile_id ?? "").filter(Boolean);
  const [blocked, reported] = await Promise.all([blockedAmong(db, me.profileId, profiles), reportedBy(db, me.playerId)]);
  const people: LivePerson[] = room.asked
    .map((r) => ({ profileId: names.get(r.player_id)?.profile_id ?? "", fullName: names.get(r.player_id)?.full_name ?? "" }))
    .filter((p) => p.profileId);
  const faces = new Map((await facesFor(db, me.profileId, people)).map((f) => [f.id, f]));
  return room.asked
    .filter((r) => !reported.has(r.id))
    .filter((r) => {
      const pid = names.get(r.player_id)?.profile_id ?? "";
      return r.player_id === me.playerId || (pid && !blocked.has(pid));
    })
    .map((r) => {
      const full = names.get(r.player_id)?.full_name ?? "";
      const pid = names.get(r.player_id)?.profile_id ?? "";
      const mine = r.player_id === me.playerId;
      return { id: r.id, name: shortName(full), first: firstNameOf(full), photo: mine ? null : faces.get(pid)?.photo ?? null, body: r.body, askedAt: r.asked_at, mine };
    });
}

// The recording a member may play: a published one only (110), signed.
function replayPlayback(call: LiveCallRow): string | null {
  const id = publishedPlaybackId(call);
  return id ? signedPlaybackUrl(id) : null;
}

// THE SCREEN: GET /api/app/live/watch. The caller has checked this member's
// offer includes the call (live-questions-server.ts mayUseQuestions).
// `callId` (110): a past show opened from the library. Null when that call
// has no published replay: the route refuses it, nothing is signed.
export async function watchViewFor(me: LiveMember, base: string, now = Date.now(), callId?: string | null): Promise<SundayLiveView | null> {
  const db = admin();
  if (callId) return pastShowView(me, base, callId, now);
  const call = await getCurrentLiveCall(now).catch(() => null);
  const empty: SundayLiveView = {
    callId: null,
    mode: "none",
    title: "",
    eyebrow: W.name,
    line: W.none,
    startsAt: null,
    photo: null,
    playbackUrl: null,
    replayLink: null,
    watching: null,
    onCall: null,
    jumps: [],
    fires: 0,
  };
  if (!call || !db) return empty;
  const stream = await liveInApp(db);
  const mode = modeOf(call, now);
  const photo = cleanOwnPhoto(call.guest_photo_url);
  const view: SundayLiveView = {
    ...empty,
    callId: call.id,
    mode,
    title: guestWords(call),
    eyebrow: eyebrowOf(call),
    line: modeLine(mode, call.scheduled_at, now),
    startsAt: call.scheduled_at,
    photo: photo ? `${base.replace(/\/+$/, "")}${photo}` : null,
    replayLink: mode === "replay" && !muxReplayPublished(call) ? cleanHttps(call.replay_url) || null : null,
  };
  if (!stream) return view;
  if (mode === "live") view.playbackUrl = signedPlaybackUrl(stream.playback_id);
  if (mode === "replay") view.playbackUrl = replayPlayback(call);

  if (mode === "live" || mode === "waiting" || mode === "replay") {
    const room = await roomOf(db, call.id, now).catch(() => null);
    if (room) {
      view.fires = room.fires;
      const asked = await askedFor(db, room, me).catch(() => [] as AskedQuestion[]);
      if (mode === "replay") {
        view.jumps = jumpPoints(asked, call.went_live_at);
      } else {
        const others = room.watchers.filter((w) => w.playerId !== me.playerId);
        const faces = await facesFor(db, me.profileId, others.map((w) => ({ profileId: w.profileId, fullName: w.fullName })));
        // friends only: nobody sees how many people are watching (Dec 24 2026)
        const friends = faces.filter((f) => f.friend);
        const line = watchingLine(friends);
        view.watching = line ? { faces: pickFaces(friends, LIVE_FACES_MAX), line, count: friends.length } : null;
        const now1 = onCallNow(asked, now);
        view.onCall = now1 ? { ...now1, label: W.onCallNow } : null;
      }
    }
  }
  return view;
}

// A PAST SHOW (110): any call that is over and has a published replay, in
// replay mode, with its jump points. An unpublished, deleted or unknown call
// answers null (the route says it isn't up anymore).
async function pastShowView(me: LiveMember, base: string, callId: string, now: number): Promise<SundayLiveView | null> {
  const db = admin();
  const call = await getLiveCallById(callId).catch(() => null);
  if (!db || !call || !hasReplay(call) || liveCallEnd(call) > now) return null;
  const photo = cleanOwnPhoto(call.guest_photo_url);
  const view: SundayLiveView = {
    callId: call.id,
    mode: "replay",
    title: guestWords(call),
    eyebrow: eyebrowOf(call),
    line: modeLine("replay", call.scheduled_at, now),
    startsAt: call.scheduled_at,
    photo: photo ? `${base.replace(/\/+$/, "")}${photo}` : null,
    playbackUrl: replayPlayback(call),
    replayLink: muxReplayPublished(call) ? null : cleanHttps(call.replay_url) || null,
    watching: null,
    onCall: null,
    jumps: [],
    fires: 0,
  };
  const room = await roomOf(db, call.id, now).catch(() => null);
  if (room) view.jumps = jumpPoints(await askedFor(db, room, me).catch(() => [] as AskedQuestion[]), call.went_live_at);
  return view;
}

// "Still watching": one row a member a call, its time moved on.
export async function heartbeat(me: LiveMember, now = Date.now()): Promise<{ ok: boolean }> {
  const db = admin();
  if (!db) return { ok: false };
  const call = await getCurrentLiveCall(now).catch(() => null);
  if (!call || !(await liveInApp(db))) return { ok: false };
  const mode = modeOf(call, now);
  if (mode !== "live" && mode !== "waiting") return { ok: false };
  const { error } = await db
    .from("elite_live_presence")
    .upsert({ call_id: call.id, player_id: me.playerId, seen_at: new Date(now).toISOString() }, { onConflict: "call_id,player_id" });
  return { ok: !error };
}

// The fire button: taps sent together, 20 at most a send, only while live.
export async function react(me: LiveMember, n: unknown, now = Date.now()): Promise<{ ok: boolean; fires?: number }> {
  const taps = clampTaps(n);
  if (taps === 0) return { ok: true };
  const db = admin();
  if (!db) return { ok: false };
  const call = await getCurrentLiveCall(now).catch(() => null);
  if (!call || modeOf(call, now) !== "live" || !(await liveInApp(db))) return { ok: false };
  const { error } = await db.rpc("elite_live_react", { p_call: call.id, p_bucket: reactBucket(now), p_n: taps });
  void me;
  return { ok: !error };
}

// THE CARD'S EXTRA (GET /api/app/live): when it starts, the Watch button
// once the stream is set up, and the faces of who asked.
export async function cardExtraFor(me: LiveMember, questionsOpen: boolean, now = Date.now()): Promise<LiveCardExtra | null> {
  const db = admin();
  const call = await getCurrentLiveCall(now).catch(() => null);
  if (!call || !db) return null;
  const stream = await liveInApp(db);
  const extra: LiveCardExtra = { startsAt: call.scheduled_at, watch: stream ? watchLabel(modeOf(call, now)) : null, askers: null };
  if (!questionsOpen) return extra;
  const { data, error } = await db.from("elite_live_questions").select("player_id, hidden").eq("call_id", call.id).limit(600);
  if (error || !data) return extra;
  const rows = (data as { player_id: string; hidden: boolean }[]).filter((r) => !r.hidden);
  const players = await playersOf(db, rows.map((r) => r.player_id));
  const people = [...new Set(rows.map((r) => r.player_id))]
    .map((id) => ({ profileId: players.get(id)?.profile_id ?? "", fullName: players.get(id)?.full_name ?? "" }))
    .filter((p) => p.profileId);
  const faces = await facesFor(db, me.profileId, people);
  if (faces.length === 0) return extra;
  const shown = pickFaces(faces, LIVE_FACES_MAX);
  const questions = rows.filter((r) => faces.some((f) => f.id === players.get(r.player_id)?.profile_id)).length;
  extra.askers = { faces: shown, line: askersLine(shown, faces.length, questions) };
  return extra;
}

// A FREE PLAYER, while a call is live in the app: the guest (only with a
// real photo) blurred. Never the stream, never a viewer count.
export async function liveNowTeaseFor(base: string, now = Date.now()): Promise<LiveNowTease | null> {
  const db = admin();
  const call = await getCurrentLiveCall(now).catch(() => null);
  if (!call || !db || modeOf(call, now) !== "live" || !(await liveInApp(db))) return null;
  const room = await roomOf(db, call.id, now).catch(() => null);
  const photo = cleanOwnPhoto(call.guest_photo_url);
  return liveNowTease(call.guest_name, photo ? `${base.replace(/\/+$/, "")}${photo}` : null);
}

// "Asked on Sunday Live" on a profile: one of their questions was asked on a
// call (and not hidden). Fails soft to false.
export async function askedOnLive(profileId: string): Promise<boolean> {
  const db = admin();
  if (!db) return false;
  const { data: players } = await db.from("elite_players").select("id").eq("profile_id", profileId).limit(5);
  const ids = ((players as { id: string }[] | null) ?? []).map((p) => p.id);
  if (ids.length === 0) return false;
  const { data, error } = await db
    .from("elite_live_questions")
    .select("id")
    .in("player_id", ids)
    .not("asked_at", "is", null)
    .eq("hidden", false)
    .limit(1);
  return !error && ((data as unknown[] | null) ?? []).length > 0;
}

// ---- The Mux webhook (already checked by its signature) ------------------

export async function applyMuxEvent(event: unknown): Promise<"applied" | "ignored"> {
  const action = muxEventAction(event);
  if (action.kind === "ignore") return "ignored";
  const db = admin();
  if (!db) return "ignored";
  const stream = await streamSettings(db);
  if (!stream || stream.id !== action.streamId) return "ignored";
  const at = new Date(action.at).getTime();
  const { data } = await db
    .from("elite_live_calls")
    .select("id, scheduled_at, went_live_at, ended_at, replay_playback_id")
    .gte("scheduled_at", new Date(at - 7 * 3600_000).toISOString())
    .lte("scheduled_at", new Date(at + 4 * 3600_000).toISOString())
    .limit(10);
  const call = callForEvent((data as (LiveCallRow & { went_live_at: string | null })[] | null) ?? [], action.at);
  if (!call) return "ignored";
  const patch =
    action.kind === "active"
      ? { went_live_at: call.went_live_at ?? action.at, ended_at: null }
      : action.kind === "idle"
        ? call.went_live_at
          ? { ended_at: action.at }
          : null
        : // 110: the newest recording replaces any before it, and comes in as a
          // DRAFT (replay_published_at cleared) until a coach publishes it.
          { replay_playback_id: action.playbackId, replay_asset_id: action.assetId, replay_published_at: null };
  if (!patch) return "ignored";
  let { error } = await db.from("elite_live_calls").update(patch).eq("id", call.id);
  // before 110: the playback id alone (it reads as a draft, never shown)
  if (missingColumn(error) && action.kind === "replay") ({ error } = await db.from("elite_live_calls").update({ replay_playback_id: action.playbackId }).eq("id", call.id));
  roomKept = null;
  return error ? "ignored" : "applied";
}

// ---- The coach page ------------------------------------------------------

export type CoachLiveStream = {
  configured: boolean;
  missing: string[];
  stream: (LiveStreamSettings & { status: string }) | null;
};

export async function liveStreamForCoach(): Promise<CoachLiveStream> {
  const missing = missingMuxKeys();
  if (missing.length) return { configured: false, missing, stream: null };
  streamKept = null;
  const saved = await streamSettings();
  if (!saved) return { configured: true, missing: [], stream: null };
  const live = await getLiveStream(saved.id);
  return { configured: true, missing: [], stream: live ?? { ...saved, status: "idle" } };
}

// Make the one stream (or take the one named in MUX_LIVE_STREAM_ID), and keep
// it in the settings row. The caller has checked this is a coach.
export async function setUpLiveStream(): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!muxConfigured()) return { ok: false, error: `${W.coachOff} ${missingMuxKeys().join(", ")}` };
  const db = admin();
  if (!db) return { ok: false, error: "Couldn't reach the database." };
  const existing = await streamSettings(db);
  if (existing) return { ok: true };
  const named = (process.env.MUX_LIVE_STREAM_ID ?? "").trim();
  const made = named ? await getLiveStream(named) : await createLiveStream();
  if (!made) return { ok: false, error: "Mux didn't make the stream. Check the Mux keys in Vercel and try again." };
  const value: LiveStreamSettings = { id: made.id, playback_id: made.playback_id, stream_key: made.stream_key };
  const { error } = await db.from("elite_settings").upsert({ key: SETTINGS_KEY, value, updated_at: new Date().toISOString() }, { onConflict: "key" });
  streamKept = null;
  return error ? { ok: false, error: "Couldn't save the stream." } : { ok: true };
}
