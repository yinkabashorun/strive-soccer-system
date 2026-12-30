// THE SUNDAY LIVE CALL (migration 107; Coach Yinka, Dec 22 2026: "Sunday
// 7pm, $49 for new members", first call Sun Jan 10 2027). Every Sunday at
// 7 PM New York a live Zoom, Coach Yinka hosting with a guest, for paying
// members (lib/elite/tiers.ts "liveCall": Strive Elite, and the Strive Coaching
// families with lifetime access).
//
// Pure: which call is this week's, when Join shows, when the replay shows,
// and every word a member, a free player and a coach read about it. The
// server (live-call-data.ts, the routes, the hourly reminder) only calls
// these, so the rules live once and are unit-tested (tests/live-call.test.ts).
//
// THE LINK IS NEVER HANDED OUT LIGHTLY: the member card carries the Zoom
// link only inside the join window (15 minutes before the start to the
// end), and only to a member the server confirmed. A free player's tease
// carries the guest's name and nothing that opens the call. No notice ever
// carries a link.
//
// No name for the call yet (his to give): it is "the live call", "your
// Sunday call".
import { fmtWhen, nextSunday, nyLocalToIso } from "./film-room";
import { nyDayOf } from "./time";

const NY = "America/New_York";

export const LIVE_CALL_TIME = "19:00"; // Sunday 7 PM ET, his word
export const LIVE_CALL_MINUTES = 60; // a call lasts an hour
export const LIVE_JOIN_EARLY_MINUTES = 15; // Join shows 15 minutes before
export const LIVE_REPLAY_DAYS = 7; // a replay stays on the card for a week
// The one push: an hour before (6 PM for a 7 PM call). The hourly job asks
// at whatever minute it runs, so it is due from 75 to 15 minutes out.
export const LIVE_REMIND_FROM_MINUTES = 15;
export const LIVE_REMIND_TO_MINUTES = 75;

export type LiveCallRow = {
  id: string;
  scheduled_at: string;
  zoom_url: string;
  guest_name: string;
  guest_line: string;
  guest_photo_url: string | null;
  replay_url: string | null;
  // 109, Sunday Live in the app (sunday-live.ts): absent before it is applied
  went_live_at?: string | null;
  ended_at?: string | null;
  replay_playback_id?: string | null;
  // 110, replays the coach publishes or deletes: absent before it is applied,
  // and absent reads as a DRAFT (never shown to a member)
  replay_asset_id?: string | null;
  replay_published_at?: string | null;
};

// THE PUBLISHED RULE (110; Coach Yinka, Dec 24 2026: "make it so i can delete
// or publish"). A recording Mux makes arrives as a DRAFT: members never see it,
// and the server never signs it for them, until a coach taps Publish on
// /coach/calls. A replay link the coach typed by hand counts as published (he
// typed it on purpose). Before 110 is applied replay_published_at is absent,
// so every Mux recording reads as a draft: fails closed.
export type ReplayFacts = { replay_url?: string | null; replay_playback_id?: string | null; replay_published_at?: string | null };
export function muxReplayPublished(c: ReplayFacts): boolean {
  return Boolean(c.replay_playback_id && c.replay_published_at);
}
// The recording's playback id, only once it is published.
export function publishedPlaybackId(c: ReplayFacts): string | null {
  return muxReplayPublished(c) ? (c.replay_playback_id as string) : null;
}
// A recording to watch: a coach-pasted link (107) or the stream's own (109),
// the stream's only once published (110).
export function hasReplay(c: ReplayFacts): boolean {
  return Boolean(c.replay_url) || muxReplayPublished(c);
}
// For the coach: is there a recording at all, and is it out.
export type ReplayStatus = "draft" | "published" | null;
export function replayStatus(c: ReplayFacts): ReplayStatus {
  if (!c.replay_url && !c.replay_playback_id) return null;
  return hasReplay(c) ? "published" : "draft";
}

const MIN = 60_000;
const startOf = (c: Pick<LiveCallRow, "scheduled_at">) => new Date(c.scheduled_at).getTime();
export function liveCallEnd(c: Pick<LiveCallRow, "scheduled_at">): number {
  return startOf(c) + LIVE_CALL_MINUTES * MIN;
}

// ---- Cleaning what a coach types ---------------------------------------

// A link a phone may open: https only, nothing else.
export function cleanHttps(raw: unknown): string {
  const t = typeof raw === "string" ? raw.trim() : "";
  return /^https:\/\/\S+$/.test(t) && t.length <= 500 ? t : "";
}

// A picture on our own site (public/), the same shape the database checks.
export const OWN_PHOTO = /^\/[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*\.(jpg|jpeg|png|webp)$/;
export function cleanOwnPhoto(raw: unknown): string | null {
  const t = typeof raw === "string" ? raw.trim() : "";
  return OWN_PHOTO.test(t) ? t : null;
}

// A CALL IS SHOWN TO NOBODY UNTIL ITS GUEST PHOTO IS UPLOADED (Coach Yinka,
// Dec 27 2026: "with no photo dont show anything about the call to
// anybody"). No member card, no free preview, no live screen, no questions,
// no reminder and no past show; only the coaches see it on /coach/calls.
export function callShown(c: Pick<LiveCallRow, "guest_photo_url">): boolean {
  return cleanOwnPhoto(c.guest_photo_url) !== null;
}

export function cleanName(raw: unknown): string {
  return (typeof raw === "string" ? raw : "").replace(/\s+/g, " ").trim().slice(0, 80);
}

// ---- When --------------------------------------------------------------

// The form's default: the next Sunday at 7:00 PM (today, when today is a
// Sunday). `today` is a NY date, "2026-12-22".
export function defaultLiveCall(today: string): { day: string; time: string } {
  return { day: nextSunday(today), time: LIVE_CALL_TIME };
}
export function liveCallIso(day: string, time: string): string {
  return nyLocalToIso(day, time);
}

// THIS WEEK'S CALL: the earliest call that has not ended yet. With none
// coming, the last one that ended inside a week and has its replay, so the
// replay sits on the card until the next call is added.
// Watched in the app (109): a stream still live past its hour stays this
// week's call, and so does one whose recording Mux is still making.
const STREAM_HOURS = 4; // sunday-live.ts LIVE_MAX_HOURS
function streamOn(c: LiveCallRow, now: number): boolean {
  return Boolean(c.went_live_at) && !c.ended_at && now < startOf(c) + STREAM_HOURS * 60 * MIN;
}
export function currentLiveCall<T extends LiveCallRow>(rows: T[], now = Date.now()): T | null {
  const coming = rows.filter((c) => liveCallEnd(c) > now || streamOn(c, now)).sort((a, b) => startOf(a) - startOf(b));
  if (coming.length) return coming[0];
  const replays = rows
    .filter((c) => (hasReplay(c) || Boolean(c.went_live_at)) && liveCallEnd(c) <= now && now - liveCallEnd(c) <= LIVE_REPLAY_DAYS * 24 * 60 * MIN)
    .sort((a, b) => startOf(b) - startOf(a));
  return replays[0] ?? null;
}

export type LiveCallState = "upcoming" | "join" | "replay" | "ended";

export function liveCallState(c: Pick<LiveCallRow, "scheduled_at" | "replay_url"> & ReplayFacts, now = Date.now()): LiveCallState {
  const start = startOf(c);
  const end = liveCallEnd(c);
  if (now < start - LIVE_JOIN_EARLY_MINUTES * MIN) return "upcoming";
  if (now < end) return "join";
  return hasReplay(c) ? "replay" : "ended";
}

export function joinOpen(c: Pick<LiveCallRow, "scheduled_at" | "replay_url">, now = Date.now()): boolean {
  return liveCallState(c, now) === "join";
}

// The reminder an hour before: due from 75 to 15 minutes out.
export function liveReminderDue(scheduledIso: string, now = Date.now()): boolean {
  const to = (new Date(scheduledIso).getTime() - now) / MIN;
  return Number.isFinite(to) && to >= LIVE_REMIND_FROM_MINUTES && to <= LIVE_REMIND_TO_MINUTES;
}

// ---- The words ---------------------------------------------------------

// "Sunday", "7 PM" / "7:30 PM", in New York
function weekdayOf(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { weekday: "long", timeZone: NY });
}
export function clockOf(iso: string): string {
  return new Date(iso)
    .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: NY })
    .replace(":00", "")
    .replace(/\s+/g, " ");
}
// "7" / "7:30", for "Live at 7"
function hourOf(iso: string): string {
  return clockOf(iso).replace(/\s?[AP]M$/i, "");
}

// "with Gary, Fortuna Koln". A call with no guest written yet is Coach
// Yinka's own. Name the person, every time.
export function guestWords(c: Pick<LiveCallRow, "guest_name" | "guest_line">): string {
  const name = cleanName(c.guest_name);
  const line = cleanName(c.guest_line);
  if (!name) return "with Coach Yinka";
  return line ? `with ${name}, ${line}` : `with ${name}`;
}

// "This Sunday" when the call is the coming Sunday (or today), "Today" on
// the day itself, else its date: "Sunday, Jan 10".
export function dayWords(iso: string, now = Date.now()): string {
  const callDay = nyDayOf(new Date(iso));
  const today = nyDayOf(new Date(now));
  if (callDay === today) return "Today";
  if (callDay === nextSunday(today)) return `This ${weekdayOf(iso)}`;
  return new Date(iso).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: NY });
}

// WHAT A MEMBER SEES (the card on Train and on the member Home).
//   url: the Zoom link, ONLY while Join is open; the replay link after.
export type LiveCallCard = {
  id: string;
  eyebrow: string;
  title: string;
  when: string;
  state: LiveCallState;
  action: { label: string; url: string } | null;
  photo: string | null;
};

export const LIVE_JOIN = "Join on Zoom";
export const LIVE_REPLAY = "Watch the replay";

// `base`: the site's address, for the guest photo (a path on our own site).
export function liveCallCard(c: LiveCallRow, now = Date.now(), base = ""): LiveCallCard {
  const state = liveCallState(c, now);
  const zoom = cleanHttps(c.zoom_url);
  const replay = cleanHttps(c.replay_url);
  const photo = cleanOwnPhoto(c.guest_photo_url);
  const action =
    state === "join" && zoom
      ? { label: LIVE_JOIN, url: zoom }
      : state === "replay" && replay
        ? { label: LIVE_REPLAY, url: replay }
        : null;
  const when =
    state === "join"
      ? zoom
        ? "Live now. Come on in."
        : "Live now. The Zoom link is on its way."
      : state === "upcoming"
        ? `${dayWords(c.scheduled_at, now)} at ${clockOf(c.scheduled_at)} ET`
        : state === "replay"
          ? "The replay is up."
          : "That one is done. The next one shows here once it is set.";
  return {
    id: c.id,
    eyebrow: `Live ${weekdayOf(c.scheduled_at)} ${clockOf(c.scheduled_at)} ET`,
    title: guestWords(c),
    when,
    state,
    action,
    photo: photo ? `${base.replace(/\/+$/, "")}${photo}` : null,
  };
}

// WHAT A FREE PLAYER SEES on the locked Train tab: the guest, never a link.
export type LiveCallTease = { label: string; line: string; members: string };

export const LIVE_TEASE_LABEL = "Every Sunday, live";
export const LIVE_TEASE_MEMBERS = "Strive Elite members are on the call.";
export const LIVE_TEASE_NONE = "Every Sunday at 7 PM ET, Strive Elite members get a live call with Coach Yinka and a guest.";

// THE GUEST IS NAMED TO A FREE PLAYER ONLY ONCE A REAL PHOTO OF THE GUEST
// IS UPLOADED (Coach Yinka, Dec 27 2026: "show them the guest only when i
// upload an actual picture"). Until then the line says Coach Yinka.
export function liveCallTease(c: Pick<LiveCallRow, "scheduled_at" | "guest_name" | "guest_line" | "replay_url" | "guest_photo_url"> | null, now = Date.now()): LiveCallTease {
  if (!c || liveCallState(c, now) === "replay" || liveCallState(c, now) === "ended") {
    return { label: LIVE_TEASE_LABEL, line: LIVE_TEASE_NONE, members: LIVE_TEASE_MEMBERS };
  }
  const pictured = cleanOwnPhoto(c.guest_photo_url) !== null;
  const name = pictured ? cleanName(c.guest_name) : "";
  const line = pictured ? cleanName(c.guest_line) : "";
  const who = name ? (line ? `${name}, ${line}` : name) : "Coach Yinka";
  const when = liveCallState(c, now) === "join" ? "Live now" : `${dayWords(c.scheduled_at, now)} at ${clockOf(c.scheduled_at)} ET`;
  return { label: LIVE_TEASE_LABEL, line: `${when}: ${who}.`, members: LIVE_TEASE_MEMBERS };
}

// The push an hour before ("Live at 7 with Gary"); the words live in the
// catalogue (notices.ts liveCallNotice), this is what they are built from.
export function liveReminderFacts(c: Pick<LiveCallRow, "id" | "scheduled_at" | "guest_name">): { callId: string; at: string; guest: string } {
  return { callId: c.id, at: hourOf(c.scheduled_at), guest: cleanName(c.guest_name) || "Coach Yinka" };
}

// ---- Past shows (110) ---------------------------------------------------

// THE REPLAY LIBRARY: every published replay of a call that is over, newest
// first, with no 7-day limit (the card keeps its week).
export function publishedReplays<T extends LiveCallRow>(rows: readonly T[], now = Date.now()): T[] {
  return rows.filter((c) => hasReplay(c) && liveCallEnd(c) <= now).sort((a, b) => startOf(b) - startOf(a));
}

// One row of "Past shows" on the phone.
export type PastShow = { id: string; at: string; date: string; guest: string; line: string; photo: string | null };
export function pastShow(c: LiveCallRow, base = ""): PastShow {
  const photo = cleanOwnPhoto(c.guest_photo_url);
  return {
    id: c.id,
    at: c.scheduled_at,
    date: new Date(c.scheduled_at).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric", timeZone: NY }),
    guest: cleanName(c.guest_name) || "Coach Yinka",
    line: cleanName(c.guest_line),
    photo: photo ? `${base.replace(/\/+$/, "")}${photo}` : null,
  };
}

export const REPLAY_WORDS = {
  // the members' screen and the card's row
  title: "Past shows",
  row: "Past shows",
  rowLine: (n: number) => (n === 1 ? "1 show to watch" : `${n} shows to watch`),
  empty: "No past shows yet. Every Sunday Live shows up here once it's posted.",
  gone: "That show isn't up anymore.",
  // the coach page
  coachTitle: "Replays",
  coachHow: "A recording comes in as a draft. Members only see it once you tap Publish.",
  coachNone: "No recordings yet. Each Sunday Live shows up here after it ends.",
  draft: "Draft",
  published: "Published",
  publish: "Publish",
  unpublish: "Unpublish",
  delete: "Delete",
  confirmDelete: "Delete this recording? It can't be brought back.",
  linkNote: "Your replay link shows to members. Change or clear it in the call above.",
  linkAndRecording: "Your replay link also shows to members, published or not.",
  deleted: "Deleted.",
  deletedRowOnly: "Taken out of the app. This recording came in before we kept its Mux id, so it is still in your Mux account.",
  muxRefused: "Mux didn't delete it, so nothing changed. Try again.",
  muxOff: "The Mux keys aren't set, so the recording can't be deleted from Mux. Nothing changed.",
  needs110: "This needs the database update for replays (migration 110). Nothing changed.",
  noRecording: "There's no recording on this call.",
} as const;

// For the coach page: "Sunday, Jan 10 at 7:00 PM ET".
export { fmtWhen as liveWhen };
