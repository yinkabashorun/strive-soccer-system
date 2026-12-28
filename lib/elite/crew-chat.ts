// THE CREW HOME AND THE CREW CHAT (Coach Yinka, Dec 28 2026: the Crews tab
// "should be like a home / sanctuary", the emphasis on YOUR crew, and make
// it a group chat, "more cool / sticky"; plus "internal notifications on
// who is training the most in the crew appear in the chat like live
// updates on who's beating who and running the gc").
//
// The pure rules, shared by the server and the iPhone app (no server, no
// database; the phone reads it as @shared/crew-chat). Every word a player
// reads is in crew-chat-words.ts.
//
// THE RULES, in one place:
//   - Crews only, members only. A kid account is never on a crew (116) and
//     every chat route is outside kid mode's list (kid-mode.ts KID_ROUTES).
//   - A message is 1 to 300 characters, through the word filter on the
//     server; 200 a day per player. The writer deletes their own; a coach
//     removes one from the queue at /coach/free.
//   - A block hides each from the other, both ways, messages included; a
//     message the viewer reported is hidden from them at once.
//   - Training lands in the chat from the posts themselves (never a second
//     copy): a member's post the viewer may see as a crewmate.
//   - Live updates are Strive's lines in the chat when the crew's week
//     changes: someone takes 1st, someone passes someone, the race, the
//     goal, champs of the week. Timed training only (training-clock.ts
//     countsOnBoards), never gym or typed time, never naming who did not
//     train. Each ONCE by its key; six a crew a day at most.
//   - Roll call: one a player a day; its faces turn gold from the day's
//     timed training, read live, never stored.
//   - One message push per crew per hour, to the members who have not
//     opened the chat since. Live updates never push.

export const CREW_MESSAGE_MAX = 300;
export const CREW_MESSAGES_PER_DAY = 200;
// Strive's own lines in one crew's chat, a New York day
export const CREW_LIVE_PER_DAY = 6;
// the newest items the chat shows
export const CREW_CHAT_SHOWN = 80;
// the newest items the crew home shows above the message box
export const CREW_HOME_SHOWN = 30;
// how far back training cards, roll calls and live updates reach
export const CREW_CHAT_DAYS = 7;
// one message push per crew per this many minutes
export const CREW_PUSH_EVERY_MINUTES = 60;
// the goal, whole hours
export const CREW_GOAL_HOURS_MIN = 1;
export const CREW_GOAL_HOURS_MAX = 100;
// the goals the captain is offered (any whole hour in range is accepted)
export const CREW_GOAL_CHOICES = [5, 10, 15, 20, 30, 50] as const;
// the faces in the people row before "and N more"
export const CREW_FACES_SHOWN = 12;

export const CREW_REPORT_REASONS = [
  { id: "inappropriate", label: "It is inappropriate" },
  { id: "bullying", label: "It is bullying" },
  { id: "spam", label: "It is spam" },
  { id: "other", label: "Something else" },
] as const;
export type CrewReportReason = (typeof CREW_REPORT_REASONS)[number]["id"];

export function cleanCrewReason(raw: unknown): CrewReportReason | null {
  return CREW_REPORT_REASONS.some((r) => r.id === raw) ? (raw as CrewReportReason) : null;
}

export function crewReasonLabel(id: string): string {
  return CREW_REPORT_REASONS.find((r) => r.id === id)?.label ?? "Something else";
}

// ---- Messages -------------------------------------------------------------

export type CleanError = "empty" | "too_long";

// A message as stored: trimmed, each run of spaces or line breaks one space.
export function cleanCrewMessage(raw: unknown): { ok: true; body: string } | { ok: false; why: CleanError } {
  if (typeof raw !== "string") return { ok: false, why: "empty" };
  const body = raw.replace(/\s+/g, " ").trim();
  if (!body) return { ok: false, why: "empty" };
  if ([...body].length > CREW_MESSAGE_MAX) return { ok: false, why: "too_long" };
  return { ok: true, body };
}

// The writer deletes their own. Nobody else (a coach removes from the queue).
export function mayDeleteCrewMessage(i: { viewerId: string; authorId: string }): boolean {
  return i.viewerId === i.authorId;
}

// Report: never your own.
export function mayReportCrewMessage(i: { viewerId: string; authorId: string }): boolean {
  return i.viewerId !== i.authorId;
}

// Who may write in a crew's chat: a member of a crew that has not ended,
// never a kid account, never a team of an organization.
export function maySendInCrew(i: { member: boolean; ended: boolean; kid: boolean; isTeam: boolean }): boolean {
  return i.member && !i.ended && !i.kid && !i.isTeam;
}

// Who may read it: a member of a crew (an ended crew stays readable).
export function mayReadCrew(i: { member: boolean; kid: boolean; isTeam: boolean }): boolean {
  return i.member && !i.kid && !i.isTeam;
}

export type CrewMessageRow = {
  id: string;
  club_id: string;
  profile_id: string;
  body: string;
  created_at: string;
  removed_at: string | null;
};

// What one viewer sees: never a removed message, never one by someone
// blocked either way, never one the viewer reported.
export function visibleCrewMessages<T extends CrewMessageRow>(
  rows: readonly T[],
  viewer: { blockedIds: ReadonlySet<string>; reportedIds: ReadonlySet<string> }
): T[] {
  return rows.filter((r) => !r.removed_at && !viewer.blockedIds.has(r.profile_id) && !viewer.reportedIds.has(r.id));
}

// ---- The chat as one stream ----------------------------------------------

export type CrewFace = {
  id: string;
  name: string; // first name and last initial, or "You"
  initials: string;
  photo: string | null;
  you: boolean;
  trainedToday: boolean;
};

type Base = { id: string; at: string };

export type CrewChatItem =
  | (Base & {
      type: "message";
      authorId: string;
      name: string;
      initials: string;
      photo: string | null;
      body: string;
      mine: boolean;
      props: number;
      propped: boolean;
      canDelete: boolean;
      canReport: boolean;
    })
  | (Base & {
      type: "training";
      postId: string;
      authorId: string;
      name: string;
      initials: string;
      photo: string | null; // the poster's profile photo
      photoUrl: string; // the training photo
      title: string; // "Kai trained 45m"
      line: string | null; // what they worked on
      mine: boolean;
      props: number;
      propped: boolean;
      comments: number;
    })
  | (Base & { type: "roll_call"; title: string; faces: CrewFace[]; line: string })
  | (Base & { type: "ball"; line: string; faces: CrewFace[] })
  | (Base & { type: "live"; kind: LiveKind; line: string; gold: boolean });

export type LiveKind = "lead" | "pass" | "race" | "goal" | "champs";

// The stream, oldest first so the newest is at the bottom by the box, the
// newest `max` kept. Ties by id, so two reads agree.
export function mergeCrewChat(items: readonly CrewChatItem[], max = CREW_CHAT_SHOWN): CrewChatItem[] {
  return [...items].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id)).slice(-max);
}

// ---- Who trained today ----------------------------------------------------

export type DayLog = { profile_id: string; trained_on: string; kind: string; timed: boolean; removed: boolean };

// The members with timed training on a day: never gym, never typed time,
// never a post a coach took down.
export function trainedOn(logs: readonly DayLog[], day: string): Set<string> {
  const out = new Set<string>();
  for (const l of logs) if (l.trained_on === day && l.kind === "training" && l.timed && !l.removed) out.add(l.profile_id);
  return out;
}

// ---- The crew goal -------------------------------------------------------

// The captain's goal, in whole hours, as minutes; null for "No goal".
// Anything else is refused (undefined).
export function cleanGoalHours(raw: unknown): number | null | undefined {
  if (raw === null) return null;
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() ? Number(raw) : NaN;
  if (!Number.isInteger(n) || n < CREW_GOAL_HOURS_MIN || n > CREW_GOAL_HOURS_MAX) return undefined;
  return n * 60;
}

// How full the gold bar is: 0 to 1.
export function goalShare(weekMinutes: number, goalMinutes: number | null): number {
  if (!goalMinutes || goalMinutes <= 0) return 0;
  return Math.max(0, Math.min(1, weekMinutes / goalMinutes));
}

// ---- Live updates -----------------------------------------------------------

export type LiveEvent = { key: string; kind: LiveKind; data: Record<string, string | number | null> };

// What a member's new timed training does to the crew's week. `members`
// carries every member's timed minutes this week AFTER the entry (the
// poster's included). At most one standing line per entry: taking 1st wins
// over passing someone; passing names the highest member passed. The goal
// line is its own. Each key is once ever, so a lead that swaps back and
// forth is said once per player per week.
export function liveEventsAfterTraining(input: {
  week: string; // this week's Monday
  posterId: string;
  entryMinutes: number;
  members: readonly { id: string; minutes: number }[];
  goalMinutes: number | null;
}): LiveEvent[] {
  const out: LiveEvent[] = [];
  const entry = Math.max(0, Math.round(input.entryMinutes));
  if (entry <= 0) return out;
  const me = input.members.find((m) => m.id === input.posterId);
  if (!me) return out;
  const after = me.minutes;
  const before = after - entry;
  const others = input.members.filter((m) => m.id !== input.posterId);
  if (others.length > 0) {
    const topOther = Math.max(...others.map((m) => m.minutes));
    if (after > topOther && before <= topOther) {
      out.push({ key: `lead:${input.week}:${input.posterId}`, kind: "lead", data: { who: input.posterId, minutes: after } });
    } else {
      // friends who were at or above the poster before and are below now
      const passed = others.filter((m) => m.minutes >= before && m.minutes < after && m.minutes > 0).sort((a, b) => b.minutes - a.minutes || a.id.localeCompare(b.id));
      const top = passed[0];
      if (top) {
        out.push({
          key: `pass:${input.week}:${input.posterId}:${top.id}`,
          kind: "pass",
          data: { who: input.posterId, passed: top.id, gap: after - top.minutes },
        });
      }
    }
  }
  if (input.goalMinutes && input.goalMinutes > 0) {
    const total = input.members.reduce((s, m) => s + m.minutes, 0);
    if (total >= input.goalMinutes && total - entry < input.goalMinutes) {
      out.push({ key: `goal:${input.week}`, kind: "goal", data: { minutes: input.goalMinutes } });
    }
  }
  return out;
}

// The race: where the crew stood last time against where it stands now.
// A crew that moved up names the crew it passed; one that moved down names
// the crew that passed it. The first look of a week only marks the place.
export function raceEventFor(input: {
  week: string;
  clubId: string;
  before: { place: number; aheadId: string | null } | null;
  rows: readonly { id: string; place: number; minutes: number }[]; // time per player
}): LiveEvent | null {
  const mine = input.rows.find((r) => r.id === input.clubId);
  if (!mine || !input.before || mine.place === input.before.place) return null;
  if (mine.place < input.before.place) {
    // the crew now right behind us is the one we passed
    const passed = input.rows.find((r) => r.place === mine.place + 1 && r.id !== input.clubId);
    if (!passed) return null;
    return { key: `race:${input.week}:up:${passed.id}`, kind: "race", data: { other: passed.id, up: 1, gap: Math.max(0, Math.round(mine.minutes - passed.minutes)) } };
  }
  const ahead = input.rows.find((r) => r.place === mine.place - 1 && r.id !== input.clubId);
  if (!ahead) return null;
  return { key: `race:${input.week}:down:${ahead.id}`, kind: "race", data: { other: ahead.id, up: 0, gap: Math.max(0, Math.round(ahead.minutes - mine.minutes)) } };
}

// The crew right ahead in the race, for the mark.
export function aheadOf(rows: readonly { id: string; place: number }[], clubId: string): string | null {
  const mine = rows.find((r) => r.id === clubId);
  if (!mine) return null;
  return rows.find((r) => r.place === mine.place - 1)?.id ?? null;
}

export function champsKey(lastMonday: string): string {
  return `champs:${lastMonday}`;
}

// The slot a new live update takes, given the slots already used today;
// null once six are used. The database holds each slot to one row, so two
// servers racing for the same slot cannot both post.
export function nextLiveSlot(used: readonly number[]): number | null {
  const taken = new Set(used);
  for (let s = 1; s <= CREW_LIVE_PER_DAY; s++) if (!taken.has(s)) return s;
  return null;
}

// ---- Roll call ----------------------------------------------------------------

export function rollCallKey(day: string, profileId: string): string {
  return `roll:${day}:${profileId}`;
}

// ---- Unread and the push -----------------------------------------------------

// The dot on the Crews tab: something new in the chat since the member last
// opened it, written by someone else. Never a count.
export function crewUnread(input: { latestByOthers: string | null; readAt: string | null }): boolean {
  if (!input.latestByOthers) return false;
  if (!input.readAt) return true;
  return input.latestByOthers > input.readAt;
}

// The hour a message push belongs to (UTC): one push per crew per hour.
export function crewPushHour(at: Date = new Date()): string {
  return at.toISOString().slice(0, 13);
}

// ---- The screens ---------------------------------------------------------------

export type CrewGoalView = {
  minutes: number | null; // the goal, or none
  weekMinutes: number; // the crew's timed training this week
  share: number; // 0 to 1
  line: string;
  hit: boolean;
  canSet: boolean; // the captain
};

export type CrewHome = {
  // false until 121 is applied: the chat says it isn't switched on yet
  available: boolean;
  clubId: string;
  name: string;
  ended: boolean;
  canSend: boolean;
  people: CrewFace[];
  todayLine: string;
  goal: CrewGoalView;
  items: CrewChatItem[];
  canRollCall: boolean;
  // the race, one line, when the crew is in one
  raceLine: string | null;
};

// One reported message, waiting for a coach.
export type ReportedCrewMessage = {
  id: string;
  author: string;
  crew: string;
  body: string;
  at: string;
  reports: { reporter: string; reason: string; at: string }[];
};
