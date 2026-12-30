// SUNDAY LIVE, WATCHED IN THE APP (migration 109; Coach Yinka, Dec 22 2026:
// "YES live in app"). Coach Yinka and the guest talk on Zoom or StreamYard,
// which sends the call over RTMP to Mux; members watch it inside the iPhone
// app. Questions (108) sit under the video, the one Coach Yinka is asking pops
// up for everyone, the faces of who is watching sit over it, and a fire button
// lets the room react. After the call the same screen plays the recording, and
// every asked question is a jump point.
//
// Pure: which mode the screen is in, the countdown, the people lines, the
// question "on the call now", the jump points, the Mux token's claims, the
// Mux webhook's header and event, and every word a member, a free player and
// a coach read about it. Shared with the phone as @shared/sunday-live (no
// imports from server code). The server half is sunday-live-server.ts and
// mux.ts; tests/sunday-live.test.ts holds the rules.
//
// OFF UNTIL MUX IS SET UP: no keys in the environment, or no stream made on
// /coach/calls, and the card behaves exactly as before (the Zoom link).
// A playback address (signed, short-lived) is only ever handed to a member
// whose offer includes the call; a free player sees a blurred still and a
// count, never the stream.
import { LIVE_CALL_MINUTES, LIVE_JOIN_EARLY_MINUTES, LIVE_REPLAY_DAYS, hasReplay, type LiveCallRow } from "./live-call";

const MIN = 60_000;

export const LIVE_HEARTBEAT_MS = 30_000; // the screen says "still here" this often
export const LIVE_WATCHING_MS = 75_000; // seen inside this counts as watching
export const LIVE_POLL_MS = 5_000; // the screen reads the room this often while live
export const LIVE_ON_CALL_MS = 60_000; // the question being asked stays up this long
export const LIVE_FACES_MAX = 5; // faces over the video and on the card
export const LIVE_REACT_BUCKET_S = 10; // fire taps are counted per 10 seconds
export const LIVE_REACT_MAX_PER_SEND = 20; // one send carries at most this many taps
export const LIVE_FIRES_SHOWN_MAX = 12; // other people's fires shown per read
export const LIVE_TOKEN_SECONDS = 6 * 60 * 60; // a playback token lasts 6 hours
// A stream that never sent "idle" stops counting as live this long after the start.
export const LIVE_MAX_HOURS = 4;
// A webhook belongs to the call whose start is within this window of it.
export const LIVE_EVENT_BEFORE_MIN = 180;
export const LIVE_EVENT_AFTER_MIN = 360;

// Mux's RTMP ingest address. FROM MEMORY, not confirmed against Mux's docs
// (blocked from the build session): the coach page shows it with the key.
export const MUX_RTMP_URL = "rtmps://global-live.mux.com:443/app";
export const MUX_PLAYBACK_HOST = "https://stream.mux.com";

export const SUNDAY_LIVE_WORDS = {
  name: "Sunday Live",
  watch: "Watch live",
  watchReplay: "Watch the replay",
  live: "LIVE",
  liveNow: "LIVE NOW",
  waiting: "Starting soon. Stay right here.",
  processing: "The replay is on its way. It shows here in a few minutes.",
  ended: "That one is done. The next one shows here once it is set.",
  none: "There's no Sunday Live set yet.",
  onCallNow: "ON THE CALL NOW",
  questions: "Questions",
  jumpTitle: "Jump to a question",
  fire: "Send fire",
  asked: "Asked on Sunday Live",
  startingNow: "Starting now",
  notMember: "Sunday Live comes with Strive Elite.",
  offline: "We couldn't reach Strive. Check your connection and try again.",
  noVideo: "The video didn't load. Pull down to try again.",
  // the coach page
  coachTitle: "Watch in the app",
  coachOff: "Off. Add the Mux keys in Vercel to turn it on:",
  coachSetUp: "Set up the stream",
  coachReady: "Ready. Paste these into StreamYard, or Zoom's custom live stream settings.",
  coachServer: "Server",
  coachKey: "Stream key",
  coachCopy: "Copy",
  coachCopied: "Copied",
  coachIdle: "Idle",
  coachLive: "Live",
  coachHow: "Start streaming from StreamYard or Zoom a few minutes before 7. Members see it in the app the moment it is live.",
} as const;

export const MUX_ENV_KEYS = ["MUX_TOKEN_ID", "MUX_TOKEN_SECRET", "MUX_SIGNING_KEY_ID", "MUX_SIGNING_KEY_PRIVATE", "MUX_WEBHOOK_SECRET"] as const;

// ---- The stream on the call --------------------------------------------

export type LiveStreamFacts = {
  went_live_at?: string | null;
  ended_at?: string | null;
  replay_playback_id?: string | null;
  replay_published_at?: string | null;
};

export type SundayLiveMode = "none" | "upcoming" | "waiting" | "live" | "processing" | "replay" | "ended";

const t = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : NaN);

// Which mode the screen is in. `ready`: the stream is set up (keys and a
// stream), so the call is watched in the app.
export function sundayLiveMode(
  call: (Pick<LiveCallRow, "scheduled_at"> & LiveStreamFacts & { replay_url?: string | null }) | null,
  now = Date.now()
): SundayLiveMode {
  if (!call) return "none";
  const start = t(call.scheduled_at);
  const wentLive = t(call.went_live_at);
  const ended = t(call.ended_at);
  if (Number.isFinite(wentLive) && !Number.isFinite(ended) && now < Math.max(start, wentLive) + LIVE_MAX_HOURS * 60 * MIN) return "live";
  const scheduledEnd = start + LIVE_CALL_MINUTES * MIN;
  const over = Number.isFinite(ended) ? ended : Number.isFinite(wentLive) ? Math.max(start, wentLive) + LIVE_MAX_HOURS * 60 * MIN : scheduledEnd;
  if (Number.isFinite(wentLive) && now >= over) {
    if (now - over > LIVE_REPLAY_DAYS * 24 * 60 * MIN) return "ended";
    // 110: a recording the coach has not published yet is a draft. Members
    // see the call as done (never "on its way", it may be deleted).
    if (hasReplay(call)) return "replay";
    return call.replay_playback_id ? "ended" : "processing";
  }
  if (now < start - LIVE_JOIN_EARLY_MINUTES * MIN) return "upcoming";
  if (now < scheduledEnd + 30 * MIN) return "waiting";
  return call.replay_url ? "replay" : "ended";
}

// ---- The countdown ------------------------------------------------------

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// "Starts in 2 days, 4 hours", "Starts in 3 hours, 12 minutes", "Starts in
// 9 minutes", "Starting now".
export function countdownWords(startIso: string, now = Date.now()): string {
  const ms = t(startIso) - now;
  if (!Number.isFinite(ms) || ms <= 30_000) return SUNDAY_LIVE_WORDS.startingNow;
  const mins = Math.ceil(ms / MIN);
  const days = Math.floor(mins / (24 * 60));
  const hours = Math.floor((mins % (24 * 60)) / 60);
  const minutes = mins % 60;
  if (days > 0) return hours > 0 ? `Starts in ${plural(days, "day")}, ${plural(hours, "hour")}` : `Starts in ${plural(days, "day")}`;
  if (hours > 0) return minutes > 0 ? `Starts in ${plural(hours, "hour")}, ${plural(minutes, "minute")}` : `Starts in ${plural(hours, "hour")}`;
  return `Starts in ${plural(minutes, "minute")}`;
}

// How often the card's countdown needs to move: every minute inside a day.
export function countdownTickMs(startIso: string, now = Date.now()): number {
  const ms = t(startIso) - now;
  return Number.isFinite(ms) && ms < 24 * 60 * MIN ? 15_000 : 5 * MIN;
}

// ---- The people lines ---------------------------------------------------

export type LiveFace = { id: string; first: string; initials: string; photo: string | null; friend: boolean };

// Friends first, then the rest, the order kept inside each; at most `max`.
export function pickFaces<T extends { friend: boolean }>(people: readonly T[], max = LIVE_FACES_MAX): T[] {
  return [...people.filter((p) => p.friend), ...people.filter((p) => !p.friend)].slice(0, max);
}

function namesLine(names: readonly string[], total: number): string {
  const shown = names.filter(Boolean).slice(0, 2);
  const others = Math.max(0, total - shown.length);
  if (shown.length === 0) return others === 1 ? "1 member" : `${others} members`;
  if (others === 0) return shown.length === 1 ? shown[0] : `${shown[0]} and ${shown[1]}`;
  return `${shown.join(", ")} and ${others === 1 ? "1 other" : `${others} others`}`;
}

// Only FRIENDS who are watching are ever named or counted (Coach Yinka,
// Dec 24 2026: "I dont want them to be able to see how many viewers, but i
// want them to see if a friend is on, or how many friends. but if 0 show
// nothing"). "Diego is watching", "Diego and Kai are watching", "Diego, Kai
// and 3 other friends are watching"; no friend watching = "" and the
// server sends no line at all.
export function watchingLine(friends: readonly Pick<LiveFace, "first">[]): string {
  const names = friends.map((f) => f.first).filter(Boolean);
  if (names.length === 0) return "";
  if (names.length === 1) return `${names[0]} is watching`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are watching`;
  const others = names.length - 2;
  return `${names[0]}, ${names[1]} and ${others === 1 ? "1 other friend" : `${others} other friends`} are watching`;
}

// "Diego, Kai and 12 others asked questions", "Diego asked a question".
// `total` is how many members asked (not how many questions).
export function askersLine(faces: readonly Pick<LiveFace, "first">[], total: number, questions = total): string {
  if (total <= 0) return "";
  const what = questions === 1 ? "a question" : "questions";
  return `${namesLine(faces.map((f) => f.first), total)} asked ${what}`;
}

// The free player's line on the locked Train tab while a call is live:
// "LIVE NOW · Coach Gary". No viewer count, ever (Dec 24 2026), and never a
// name. `watching` stays in the shape for builds that read it, always 0.
export type LiveNowTease = { line: string; watching: number; still: string | null };
// The guest is named and pictured only once a real photo is uploaded (Dec
// 27 2026); with no photo it reads Coach Yinka and nothing is pictured.
export function liveNowTease(guest: string | null | undefined, still: string | null): LiveNowTease {
  const who = still ? (guest ?? "").replace(/\s+/g, " ").trim().slice(0, 80) : "";
  return { line: [SUNDAY_LIVE_WORDS.liveNow, who || "Coach Yinka"].join(" · "), watching: 0, still };
}

// ---- The question on the call now ---------------------------------------

export type AskedQuestion = { id: string; name: string; first?: string; photo?: string | null; body: string; askedAt: string | null; mine?: boolean };

// The newest question Coach Yinka marked asked, while it is under a minute
// old. Null when none is.
export function onCallNow<T extends AskedQuestion>(questions: readonly T[], now = Date.now()): T | null {
  let best: T | null = null;
  for (const q of questions) {
    const at = t(q.askedAt);
    if (!Number.isFinite(at) || at > now + 5_000 || now - at > LIVE_ON_CALL_MS) continue;
    if (!best || at > t(best.askedAt)) best = q;
  }
  return best;
}

// ---- Jump points in the replay ------------------------------------------

export type JumpPoint = { id: string; label: string; seconds: number; clock: string };

function firstOf(q: AskedQuestion): string {
  return (q.first ?? q.name.split(" ")[0] ?? "").trim();
}

// "1:04:09", "12:30"
export function clockWords(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

// Every asked question, as a place in the recording: when it was marked
// asked, counted from when the stream went live, in the order they were
// asked. "Jump to Mateo's question", "Jump to your question".
export function jumpPoints(questions: readonly AskedQuestion[], wentLiveAt: string | null | undefined): JumpPoint[] {
  const start = t(wentLiveAt);
  if (!Number.isFinite(start)) return [];
  return questions
    .filter((q) => Number.isFinite(t(q.askedAt)))
    .sort((a, b) => t(a.askedAt) - t(b.askedAt))
    .map((q) => {
      const seconds = Math.max(0, Math.round((t(q.askedAt) - start) / 1000));
      const who = q.mine ? "your" : `${firstOf(q) || "a member"}'s`;
      return { id: q.id, label: `Jump to ${who} question`, seconds, clock: clockWords(seconds) };
    });
}

// ---- The fire button ----------------------------------------------------

export function reactBucket(now = Date.now()): number {
  return Math.floor(now / 1000 / LIVE_REACT_BUCKET_S);
}
export function clampTaps(n: unknown): number {
  const v = typeof n === "number" && Number.isFinite(n) ? Math.floor(n) : 0;
  return Math.max(0, Math.min(LIVE_REACT_MAX_PER_SEND, v));
}
// Other people's fires to float up after a read: the new total, less what
// was there and what this phone sent itself since, capped.
export function othersFires(prevTotal: number | null, nextTotal: number, mineSince: number, cap = LIVE_FIRES_SHOWN_MAX): number {
  if (prevTotal === null) return 0; // the first read shows nothing
  return Math.max(0, Math.min(cap, nextTotal - prevTotal - Math.max(0, mineSince)));
}

// ---- The playback address -----------------------------------------------

// Mux's signed playback token, as Mux's own SDK builds it
// (@mux/mux-node lib/jwt.ts and resources/jwt.ts, read Dec 22 2026):
// header { alg RS256, typ JWT }; claims sub = the playback id, aud "v" for
// video, exp, and the signing key's id as "kid" IN THE CLAIMS; no iat.
export function muxTokenParts(playbackId: string, keyId: string, nowSec: number, ttl = LIVE_TOKEN_SECONDS) {
  return {
    header: { alg: "RS256", typ: "JWT" },
    claims: { sub: playbackId, aud: "v", exp: Math.floor(nowSec) + ttl, kid: keyId },
  };
}
export const PLAYBACK_ID = /^[A-Za-z0-9]{1,100}$/;
export function playbackUrl(playbackId: string, token: string): string | null {
  if (!PLAYBACK_ID.test(playbackId)) return null;
  return `${MUX_PLAYBACK_HOST}/${playbackId}.m3u8?token=${encodeURIComponent(token)}`;
}
// A still from the stream (thumbnail.jpg), signed with aud "t". Not used for
// free players: they get the guest photo blurred.

// ---- The Mux webhook ----------------------------------------------------

// "t=1700000000,v1=abc...,v1=def..." (Mux-Signature, as the SDK reads it).
export function parseMuxSignature(header: string | null | undefined): { timestamp: number; signatures: string[] } | null {
  if (typeof header !== "string" || !header) return null;
  let timestamp = -1;
  const signatures: string[] = [];
  for (const item of header.split(",")) {
    const [k, v] = item.split("=");
    if (k?.trim() === "t") timestamp = parseInt(v ?? "", 10);
    if (k?.trim() === "v1" && typeof v === "string" && v) signatures.push(v.trim());
  }
  if (!Number.isFinite(timestamp) || timestamp < 0 || signatures.length === 0) return null;
  return { timestamp, signatures };
}
export const MUX_SIGNATURE_TOLERANCE_S = 300;
// What the HMAC is taken over: "<timestamp>.<raw body>".
export function muxSignedPayload(timestamp: number, body: string): string {
  return `${timestamp}.${body}`;
}

export type MuxEventAction =
  | { kind: "active"; streamId: string; at: string }
  | { kind: "idle"; streamId: string; at: string }
  | { kind: "replay"; streamId: string; at: string; playbackId: string; assetId: string | null }
  | { kind: "ignore" };

type PlaybackIdRow = { id?: unknown; policy?: unknown };

// The three events that matter; anything else is ignored.
export function muxEventAction(event: unknown): MuxEventAction {
  const e = (event ?? {}) as { type?: unknown; created_at?: unknown; data?: Record<string, unknown> };
  const data = e.data ?? {};
  const at = typeof e.created_at === "string" && Number.isFinite(t(e.created_at)) ? new Date(e.created_at).toISOString() : null;
  if (!at) return { kind: "ignore" };
  if (e.type === "video.live_stream.active" || e.type === "video.live_stream.idle") {
    const streamId = typeof data.id === "string" ? data.id : "";
    if (!streamId) return { kind: "ignore" };
    return { kind: e.type === "video.live_stream.active" ? "active" : "idle", streamId, at };
  }
  if (e.type === "video.asset.ready") {
    const streamId = typeof data.live_stream_id === "string" ? data.live_stream_id : "";
    const ids = Array.isArray(data.playback_ids) ? (data.playback_ids as PlaybackIdRow[]) : [];
    const signed = ids.find((p) => p?.policy === "signed" && typeof p.id === "string" && PLAYBACK_ID.test(p.id));
    if (!streamId || !signed) return { kind: "ignore" };
    // the asset's own id (110): what a coach's Delete removes from Mux
    const assetId = typeof data.id === "string" && /^[A-Za-z0-9]{1,100}$/.test(data.id) ? data.id : null;
    return { kind: "replay", streamId, at, playbackId: signed.id as string, assetId };
  }
  return { kind: "ignore" };
}

// Which call an event belongs to: the one whose start is nearest the event,
// from 3 hours before it to 6 hours after.
export function callForEvent<T extends Pick<LiveCallRow, "id" | "scheduled_at">>(calls: readonly T[], atIso: string): T | null {
  const at = t(atIso);
  let best: T | null = null;
  for (const c of calls) {
    const start = t(c.scheduled_at);
    if (at < start - LIVE_EVENT_BEFORE_MIN * MIN || at > start + LIVE_EVENT_AFTER_MIN * MIN) continue;
    if (!best || Math.abs(at - start) < Math.abs(at - t(best.scheduled_at))) best = c;
  }
  return best;
}

// The stream as stored in the settings row ("live_stream").
export type LiveStreamSettings = { id: string; playback_id: string; stream_key: string };
export function cleanStreamSettings(raw: unknown): LiveStreamSettings | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const ok = (v: unknown, re: RegExp) => typeof v === "string" && re.test(v);
  if (!ok(r.id, /^[A-Za-z0-9]{1,100}$/) || !ok(r.playback_id, PLAYBACK_ID) || !ok(r.stream_key, /^[A-Za-z0-9-]{1,200}$/)) return null;
  return { id: r.id as string, playback_id: r.playback_id as string, stream_key: r.stream_key as string };
}

// ---- What the phone gets ------------------------------------------------

// GET /api/app/live/watch, members only.
export type SundayLiveView = {
  callId: string | null;
  mode: SundayLiveMode;
  title: string; // "with Coach Gary, Armenia U19"
  eyebrow: string; // "Sunday Live · 7 PM ET"
  line: string; // what the mode means, or the countdown
  startsAt: string | null;
  photo: string | null;
  // signed, short-lived; only in "live" and "replay"
  playbackUrl: string | null;
  // a coach-pasted replay link, the fallback when there is no recording
  replayLink: string | null;
  watching: { faces: LiveFace[]; line: string; count: number } | null;
  onCall: (AskedQuestion & { label: string }) | null;
  jumps: JumpPoint[];
  fires: number;
};

// The extra the card carries (GET /api/app/live) once the stream is set up.
export type LiveCardExtra = {
  startsAt: string;
  // the screen opens from the card: "Watch live" / "Watch the replay"
  watch: { label: string } | null;
  askers: { faces: LiveFace[]; line: string } | null;
};

export function watchLabel(mode: SundayLiveMode): { label: string } | null {
  if (mode === "live" || mode === "waiting") return { label: SUNDAY_LIVE_WORDS.watch };
  if (mode === "replay") return { label: SUNDAY_LIVE_WORDS.watchReplay };
  return null;
}

export function modeLine(mode: SundayLiveMode, startsAt: string | null, now = Date.now()): string {
  switch (mode) {
    case "upcoming":
      return startsAt ? countdownWords(startsAt, now) : "";
    case "waiting":
      return SUNDAY_LIVE_WORDS.waiting;
    case "live":
      return "Live now.";
    case "processing":
      return SUNDAY_LIVE_WORDS.processing;
    case "replay":
      return "The replay is up.";
    case "ended":
      return SUNDAY_LIVE_WORDS.ended;
    default:
      return SUNDAY_LIVE_WORDS.none;
  }
}
