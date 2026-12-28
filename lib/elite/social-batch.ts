// THE SOCIAL BATCH (Coach Yinka, Dec 28 2026): seven things for the free
// app's Friends side, the pure rules and every word a player reads.
// Shared by the server, the website and the iPhone app ("@shared/social-batch"):
// nothing here reads a database or the network.
//
//   1. TRAINING NOW       a friend with a running clock gets a live gold
//                         ring at the top of Friends: "Kai is training now"
//   2. VIDEO POSTS        a finish video of up to 15 seconds instead of a
//                         finish photo (the start photo still starts the clock)
//   3. @MENTIONS          in comments: @username links to the profile, and
//                         the player mentioned hears once
//   4. PINNED POSTS       up to 3 of your own posts first on your profile
//   5. MONTHLY RECAP      the 1st to the 7th of each month, last month on You
//   6. SHARE TO YOUR CREW a post shared into one of your crews (the crew
//                         chat shows it; social-batch-server.ts crewSharedPostsFor)
//   7. TRAINED TOGETHER   tag up to 8 friends on a timed post: it shows on
//                         their profile ("with Marcus"); the time is the poster's
//
// Kid accounts (116) get none of it: the routes are not in KID_ROUTES
// (default deny), and every server reader leaves a kid out.
import { CLOCK_CAP_MINUTES } from "./training-clock";
import { fmtDuration } from "./time-trained";
import { pickLine } from "./voice";

// ---- 1. Training now --------------------------------------------------------

// A clock the server heard start (089): when the phone said it started is
// the moment the server heard it, less how long ago the phone said that was.
export type ClockSeen = { seen_at: string; ago_seconds: number };

export function clockStartedMs(row: ClockSeen): number | null {
  const seen = Date.parse(row.seen_at);
  if (!Number.isFinite(seen)) return null;
  const ago = Number.isFinite(row.ago_seconds) && row.ago_seconds > 0 ? row.ago_seconds : 0;
  return seen - ago * 1000;
}

// Is this clock still running? Only while it is under the clock's own cap
// (2h 30m): a clock left on past that is no longer "training now".
export function isTrainingNow(row: ClockSeen, nowMs: number): boolean {
  const started = clockStartedMs(row);
  if (started === null) return false;
  const ran = nowMs - started;
  return ran >= -60_000 && ran < CLOCK_CAP_MINUTES * 60_000;
}

// The one line over the faces. Names only, never what anyone has not done.
// One name: rotated by the day; two: both names; three or more: the first
// name and how many more.
export function trainingNowLine(firsts: string[], seed = ""): string | null {
  const names = firsts.filter((n) => n.trim().length > 0);
  if (names.length === 0) return null;
  if (names.length === 1) return pickLine([`${names[0]} is training now`, `${names[0]} is locked in right now`], `${seed}:${names[0]}:now`);
  if (names.length === 2) return `${names[0]} and ${names[1]} are training now`;
  const more = names.length - 1;
  return `${names[0]} and ${more} friends are training now`;
}

// ---- 2. Video posts ---------------------------------------------------------

export const POST_VIDEO_MAX_SECONDS = 15;
// a little over 15 seconds is still 15: the phone's own count rounds
export const POST_VIDEO_GRACE_MS = 600;
export const POST_VIDEO_MAX_BYTES = 25_000_000;
export const POST_VIDEO_TYPES = ["video/mp4", "video/quicktime"] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Where a post's video lives: the player's own folder, like the photo.
export function postVideoPath(profileId: string, id: string, ext: "mp4" | "mov" = "mp4"): string | null {
  return UUID.test(profileId) && UUID.test(id) ? `${profileId}/video-${id}.${ext}` : null;
}

export function ownsPostVideoPath(path: unknown, profileId: string): path is string {
  if (typeof path !== "string" || !UUID.test(profileId)) return false;
  const [folder, file, ...more] = path.split("/");
  const m = /^video-([0-9a-f-]{36})\.(mp4|mov)$/.exec(file ?? "");
  return more.length === 0 && folder === profileId && Boolean(m) && UUID.test(m?.[1] ?? "");
}

export function videoLengthOk(durationMs: unknown): boolean {
  return typeof durationMs === "number" && durationMs > 0 && durationMs <= POST_VIDEO_MAX_SECONDS * 1000 + POST_VIDEO_GRACE_MS;
}

export const VIDEO_WORDS = {
  finishWith: "Finish with a video",
  record: "Record 15 seconds",
  library: "Choose a video",
  sheetTitle: "Finish with a video",
  sheetBody: "Up to 15 seconds. The clock stops when you start.",
  recording: "Recording",
  stop: "Stop",
  tooLong: "Keep it to 15 seconds. Trim it and try again.",
  tooBig: "That video is too big. Record a shorter one.",
  failed: "That video didn't work. Try again, or take a photo.",
  notReady: "Video posts aren't ready yet. Take a finish photo for now.",
  uploading: "Sending your video",
  soundOn: "Sound on",
  soundOff: "Sound off",
  tapSound: "Tap for sound",
  badge: "Video",
} as const;

// ---- 3. @mentions -----------------------------------------------------------

// A handle is the username rule's shape (username.ts: a to z, 0 to 9, dot,
// underscore, 3 to 20), after an @ at the start or after a space.
export const MENTIONS_MAX = 5;
const MENTION = /(^|[^a-z0-9._@])@([a-z0-9._]{3,20})(?![a-z0-9_])/gi;

// The @handles in a comment, each once, in order, lowercase, five at most.
export function mentionHandles(body: string): string[] {
  const out: string[] = [];
  for (const m of body.matchAll(MENTION)) {
    const h = m[2].toLowerCase().replace(/\.+$/, "");
    if (h.length >= 3 && !out.includes(h)) out.push(h);
    if (out.length === MENTIONS_MAX) break;
  }
  return out;
}

// The comment cut into plain text and links. Only a handle the server
// found (links: handle -> profile id) becomes a link; any other @word is
// plain text.
export type MentionPiece = { text: string; id?: string; handle?: string };

export function mentionPieces(body: string, links: Readonly<Record<string, string>>): MentionPiece[] {
  const out: MentionPiece[] = [];
  let at = 0;
  for (const m of body.matchAll(MENTION)) {
    const lead = m[1] ?? "";
    const raw = m[2];
    const handle = raw.toLowerCase().replace(/\.+$/, "");
    const id = links[handle];
    if (!id) continue;
    const start = (m.index ?? 0) + lead.length;
    if (start > at) out.push({ text: body.slice(at, start) });
    out.push({ text: `@${raw.slice(0, handle.length)}`, id, handle });
    at = start + 1 + handle.length;
  }
  if (at < body.length) out.push({ text: body.slice(at) });
  return out.length ? out : [{ text: body }];
}

// What is being typed right now: an @ and up to 20 handle letters at the
// end of the box. null when the last word is not a mention.
export function mentionTyping(text: string): { start: number; query: string } | null {
  const m = /(^|\s)@([a-z0-9._]{0,20})$/i.exec(text);
  if (!m) return null;
  return { start: (m.index ?? 0) + m[1].length, query: m[2].toLowerCase() };
}

// The friends to suggest for what is typed: those with a username that
// starts with it (or whose name does), five at most, alphabetical.
export type MentionFriend = { id: string; name: string; username: string | null; photo?: string | null; initials?: string };

export function mentionSuggestions<T extends MentionFriend>(friends: readonly T[], query: string): T[] {
  const q = query.toLowerCase();
  return friends
    .filter((f) => f.username && (f.username.startsWith(q) || f.name.toLowerCase().startsWith(q)))
    .sort((a, b) => (a.username ?? "").localeCompare(b.username ?? ""))
    .slice(0, MENTIONS_MAX);
}

// The box with the @word being typed swapped for the picked handle and a space.
export function withMention(text: string, handle: string): string {
  const t = mentionTyping(text);
  if (!t) return `${text}${text && !/\s$/.test(text) ? " " : ""}@${handle} `;
  return `${text.slice(0, t.start)}@${handle} `;
}

export const MENTION_WORDS = {
  suggest: "Mention a friend",
  noFriend: "No friend with that @username yet.",
} as const;

// ---- 4. Pinned posts --------------------------------------------------------

export const PINS_MAX = 3;

export const PIN_WORDS = {
  pin: "Pin to profile",
  unpin: "Unpin from profile",
  pinned: "Pinned",
  section: "Pinned",
  full: `You can pin ${PINS_MAX} posts. Unpin one first.`,
  notYours: "You can only pin your own posts.",
  notReady: "Pinning isn't ready yet. Try again later.",
} as const;

// The profile's posts with the pinned ones first, in the order they were
// pinned (oldest pin first), then the rest. Only posts already in `posts`
// (the ones this viewer may see) can be pinned on screen.
export function withPinsFirst<T extends { id: string }>(posts: readonly T[], pinIds: readonly string[]): { pinned: T[]; rest: T[] } {
  const byId = new Map(posts.map((p) => [p.id, p] as const));
  const pinned = pinIds.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])).slice(0, PINS_MAX);
  const set = new Set(pinned.map((p) => p.id));
  return { pinned, rest: posts.filter((p) => !set.has(p.id)) };
}

// ---- 5. The monthly recap ---------------------------------------------------

export const RECAP_DAYS = 7;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// The month to look back on, on the 1st to the 7th of a month (New York):
// "2026-11" on "2026-12-03". Any other day: null.
export function recapMonthFor(today: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (d < 1 || d > RECAP_DAYS) return null;
  const py = mo === 1 ? y - 1 : y;
  const pm = mo === 1 ? 12 : mo - 1;
  return `${py}-${String(pm).padStart(2, "0")}`;
}

export function monthName(month: string): string {
  const i = Number(month.slice(5, 7)) - 1;
  return MONTHS[i] ?? "";
}

// The month's days, first and last.
export function monthBounds(month: string): { first: string; last: string } {
  const y = Number(month.slice(0, 4));
  const mo = Number(month.slice(5, 7));
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return { first: `${month}-01`, last: `${month}-${String(last).padStart(2, "0")}` };
}

// One entry of the month: timed means its time counts on the boards (a
// clock or a finished session, training-clock.ts countsOnBoards).
export type RecapEntry = { day: string; minutes: number; kind: "training" | "gym"; timed: boolean };

export type MonthRecap = {
  month: string; // "2026-11"
  monthName: string; // "November"
  title: string; // "Your November"
  minutes: number;
  hours: string; // "12h 30m"
  headline: string; // rotated
  lines: string[]; // one number a line
  key: string; // what "Got it" remembers on the phone
};

const ORD = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
};

// Monday of the week a day is in, as YYYY-MM-DD.
function mondayOf(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - back);
  return d.toISOString().slice(0, 10);
}

// Last month, from timed training only (gym and typed time are on the
// player's own week, never in a number they share). Nothing timed: no
// card at all, so a quiet month is never put in front of anyone.
export function monthRecap(input: {
  month: string;
  entries: readonly RecapEntry[];
  topFriend?: { first: string; minutes: number } | null;
  crew?: { name: string; place: number } | null;
  seed?: string;
}): MonthRecap | null {
  const { first, last } = monthBounds(input.month);
  const timed = input.entries.filter((e) => e.kind === "training" && e.timed && e.day >= first && e.day <= last && e.minutes > 0);
  const minutes = timed.reduce((s, e) => s + e.minutes, 0);
  if (minutes <= 0) return null;
  const weeks = new Map<string, number>();
  for (const e of timed) weeks.set(mondayOf(e.day), (weeks.get(mondayOf(e.day)) ?? 0) + e.minutes);
  const best = [...weeks.values()].sort((a, b) => b - a)[0] ?? 0;
  const name = monthName(input.month);
  const lines: string[] = [];
  lines.push(timed.length === 1 ? "1 session on the clock." : `${timed.length} sessions on the clock.`);
  if (weeks.size > 1) lines.push(`Best week: ${fmtDuration(best)}.`);
  if (input.topFriend && input.topFriend.minutes > 0) {
    lines.push(
      input.topFriend.minutes > minutes
        ? `${input.topFriend.first} put in the most. ${nextMonthName(input.month)} is yours to take.`
        : `You outworked ${input.topFriend.first} this month.`
    );
  }
  if (input.crew && input.crew.place > 0) lines.push(`${ORD(input.crew.place)} in ${input.crew.name}.`);
  const headline = pickLine([`${name} was work.`, `Locked in all ${name}.`, `That was a real ${name}.`], `${input.seed ?? ""}:recap:${input.month}`);
  return {
    month: input.month,
    monthName: name,
    title: `Your ${name}`,
    minutes,
    hours: fmtDuration(minutes),
    headline,
    lines,
    key: `recap:${input.month}`,
  };
}

function nextMonthName(month: string): string {
  const i = Number(month.slice(5, 7)) % 12;
  return MONTHS[i] ?? "";
}

export const RECAP_WORDS = {
  eyebrow: "Monthly recap",
  share: "Share to Instagram",
  save: "Save to Photos",
  saved: "Saved to Photos.",
  gotIt: "Got it",
  timedLine: "Timed training",
} as const;

// ---- 6. Share a post to your crew -------------------------------------------

export const CREW_SHARE_WORDS = {
  menu: "Share to my crew",
  pick: "Which crew?",
  ask: (crew: string) => `Share this post to ${crew}?`,
  askBody: "Everyone in the crew sees it in the crew chat.",
  share: "Share",
  cancel: "Cancel",
  done: (crew: string) => `Shared to ${crew}.`,
  already: (crew: string) => `Already shared to ${crew}.`,
  noCrew: "Join a crew first. Then you can share posts there.",
  notThere: "That post is not there any more.",
  notReady: "Sharing to a crew isn't ready yet. Try again later.",
  notYourCrew: "You can only share to a crew you're in.",
  sharedBy: (first: string) => `${first} shared a post`,
} as const;

// Who may share a post into a crew: a member of that crew, and only a post
// every member could already open (an open post, the sharer's own, or a
// crewmate's). Checked by the server with the real rows.
export function mayShareToCrew(input: { member: boolean; postVisibleToCrew: boolean; kid: boolean }): boolean {
  return input.member && input.postVisibleToCrew && !input.kid;
}

// ---- 7. Trained together, with friends -----------------------------------------

export const TAG_MAX = 8;

// The friends a timed post may tag: accepted friends only, never the
// poster, never across a block, never a kid, each once, eight at most.
// Anything else is dropped, so a form can never tag a stranger.
export function cleanFriendTags(input: {
  raw: unknown;
  posterId: string;
  friends: ReadonlySet<string>;
  blocked: ReadonlySet<string>;
  kids?: ReadonlySet<string>;
}): string[] {
  const list = Array.isArray(input.raw) ? input.raw : typeof input.raw === "string" ? input.raw.split(",") : [];
  const out: string[] = [];
  for (const v of list) {
    const id = typeof v === "string" ? v.trim() : "";
    if (!id || id === input.posterId || out.includes(id)) continue;
    if (!input.friends.has(id) || input.blocked.has(id) || input.kids?.has(id)) continue;
    out.push(id);
    if (out.length === TAG_MAX) break;
  }
  return out;
}

// "with Marcus", "with Marcus and Diego", "with Marcus, Diego and 2 more".
export function withNames(firsts: string[]): string | null {
  const names = firsts.filter(Boolean);
  if (names.length === 0) return null;
  if (names.length === 1) return `with ${names[0]}`;
  if (names.length === 2) return `with ${names[0]} and ${names[1]}`;
  if (names.length === 3) return `with ${names[0]}, ${names[1]} and ${names[2]}`;
  return `with ${names[0]}, ${names[1]} and ${names.length - 2} more`;
}

export const TAG_WORDS = {
  row: "Trained with",
  rowEmpty: "Tag friends you trained with",
  pickTitle: "Who trained with you?",
  pickBody: `Tag up to ${TAG_MAX} friends. The post shows on each friend's profile too. The time counts for you.`,
  done: "Done",
  full: `You can tag ${TAG_MAX} friends.`,
  noFriends: "Add friends first. Then you can tag the ones you train with.",
  onProfile: "Trained together",
  leave: "Take me off this post",
  leaveAsk: "Take yourself off this post?",
  leaveBody: "It leaves your profile. The post stays up.",
  left: "You're off that post.",
  notReady: "Tagging isn't ready yet. Try again later.",
} as const;

// What a tagged friend's profile says over a post that is not theirs.
export function taggedOnLine(posterFirst: string): string {
  return `with ${posterFirst}`;
}
