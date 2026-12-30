// THE CATALOGUE: every notification Strive Soccer can send, in one place.
//
// One event, one set of words. A notice is built here by one function and
// the SAME object is used by every channel: the row in the bell (the
// website) and the Inbox (the iPhone app), the push on a locked phone, and
// the subject of the email. Before Nov 24 2026 the words of one event were
// written in five places and disagreed ("Week 8 is ready", "week 8 just
// dropped", "Week 8 is live").
//
// Pure, and shared with the phone ("@shared/notices"): no server, no
// database, nothing from Next. The one sender is lib/elite/notify.ts;
// tests/push-texts.test.ts is THE LIST, every notice word for word, and a
// source check there refuses a push or a bell row written anywhere else.
//
// The rule every notice is held to (pushTextProblems, at the bottom): it
// tells the person something that happened, once; it never gives an order,
// never sells, never shouts, never counts what was missed.
//
// HOW TO ADD ONE: add its kind to KIND_TOPIC and CHANNELS, write its
// builder here, add it to the list in tests/push-texts.test.ts, and send it
// with notifyPlayer / notifyProfile. Nothing else.
import { isQuietTime } from "./free-notices";
import { CREW_INVITE_BODY, crewInviteTitle } from "./crew-invite";
import { crewChatPushTitle } from "./crew-chat-words";
import { fmtDuration } from "./time-trained";
import { champsBeatLine } from "./club-matchup-words";
import { pickLine } from "./voice";
import { ballBodies, hasBallTitle } from "./ball";
import { areaWords } from "./free-intake";
import { ATTRIBUTES } from "./quiz";

// The choice a notice belongs to (Account, Notifications), and the group it
// stacks under on an iPhone's lock screen.
export const NOTICE_TOPICS = ["week", "coach", "friends", "clubs"] as const;
export type NoticeTopic = (typeof NOTICE_TOPICS)[number];

export const NOTICE_KINDS = [
  "new_week",
  "coach_message",
  "checkin_feedback",
  "film_feedback",
  "film_room",
  "checkin_days",
  "coach_attending",
  "earned",
  "welcome",
  "reminder",
  "reminders_paused",
  "friend_post",
  "friend_passed",
  "ball_pass",
  "props",
  "comment",
  "mention",
  "training_now",
  "tagged",
  "squad_pass",
  "pro_month_end",
  "trial_end",
  "live_call",
  "live_question",
  "squad_clock",
  "club_plan",
  "club_champs",
  "team_message",
  "team_award",
  "crew_invite",
  "crew_chat",
] as const;
export type NoticeKind = (typeof NOTICE_KINDS)[number];
// A kind is a string in the database, and one this build does not know (a
// row written by a newer build) is shown as it was sent.
export type NoticeKindAll = NoticeKind | (string & {});

export const KIND_TOPIC: Record<NoticeKind, NoticeTopic> = {
  new_week: "week",
  reminder: "week",
  reminders_paused: "week",
  earned: "week",
  welcome: "week",
  coach_message: "coach",
  checkin_feedback: "coach",
  film_feedback: "coach",
  film_room: "coach",
  checkin_days: "coach",
  coach_attending: "coach",
  friend_post: "friends",
  friend_passed: "friends",
  ball_pass: "friends",
  props: "friends",
  comment: "friends",
  mention: "friends",
  training_now: "friends",
  tagged: "friends",
  squad_pass: "friends",
  pro_month_end: "week",
  trial_end: "week",
  live_call: "week",
  live_question: "week",
  squad_clock: "friends",
  club_plan: "clubs",
  club_champs: "clubs",
  team_message: "clubs",
  team_award: "clubs",
  crew_invite: "clubs",
  crew_chat: "clubs",
};

// Which channels a kind uses. The bell row is the record; the push is the
// tap on the shoulder. A reminder is a tap on the shoulder and nothing
// else. A free account has no bell, so its four are push only.
//
// A film breakdown stays bell only (with the email it always had): it never
// pushed before, and a new push is more volume, which needs Coach Yinka's
// word first (docs/product-principles.md, "Protect the channel"). Turning
// it on is this one line.
const CHANNELS: Record<NoticeKind, { push: boolean; bell: boolean }> = {
  new_week: { push: true, bell: true },
  coach_message: { push: true, bell: true },
  checkin_feedback: { push: true, bell: true },
  film_feedback: { push: false, bell: true },
  film_room: { push: true, bell: true },
  checkin_days: { push: true, bell: true },
  coach_attending: { push: false, bell: true },
  earned: { push: false, bell: true },
  welcome: { push: false, bell: true },
  reminder: { push: true, bell: false },
  reminders_paused: { push: true, bell: false },
  friend_post: { push: true, bell: false },
  friend_passed: { push: true, bell: false },
  // a friend passed you the ball (Coach Yinka, Dec 27 2026): one pass a
  // player a day, three balls a day at most (ball.ts, ball-server.ts)
  ball_pass: { push: true, bell: false },
  props: { push: true, bell: false },
  // Coach Yinka Dec 11 2026 ("add every single thing"): a comment on your
  // post, one push per post per New York day (free-notices-server.ts).
  comment: { push: true, bell: false },
  // the social batch (Dec 28 2026): a friend @mentioned you in a comment,
  // once per comment; a friend tagged you on a timed post, once per post
  mention: { push: true, bell: false },
  // a friend started the training clock (Coach Yinka, Dec 28 2026: "You
  // should get notis when a friend is training"): once per friend a day,
  // 3 a day at most (free-notices-server.ts noticeTrainingNow)
  training_now: { push: true, bell: false },
  tagged: { push: true, bell: false },
  squad_pass: { push: true, bell: false },
  // Coach Yinka Dec 1 2026: when the free month ends, ask once if they want
  // to keep it. One push per earned month, never more.
  pro_month_end: { push: true, bell: false },
  // the 3 free days end tomorrow (Dec 12 2026, his pick: "one reminder the
  // day before it charges"). The bell row is the claim: once per trial.
  trial_end: { push: true, bell: true },
  // the Sunday live call starts in an hour (107, Dec 22 2026). The bell
  // row is the claim: once per call for each member.
  live_call: { push: true, bell: true },
  // a member's question was asked on the live call (108, Dec 22 2026): once
  // per question, whatever the coach toggles after
  live_question: { push: true, bell: true },
  squad_clock: { push: true, bell: false },
  club_plan: { push: true, bell: false },
  club_champs: { push: true, bell: false },
  // a team coach's pinned message (103): one push the first time a week's
  // message is posted, never for an edit (elite_team_messages.notified_at)
  team_message: { push: true, bell: false },
  // THE MONDAY AWARDS (club-offer.ts): one push a winner a week, claimed in
  // elite_champs_notices with the team, so a team's champions who also win
  // an award still hear once
  team_award: { push: true, bell: false },
  // A FRIEND ADDED YOU TO A CREW (120, Dec 28 2026): one push per invite,
  // claimed by the invite's own row (elite_club_invites, unique crew and
  // player), so a second tap on Invite sends nothing
  crew_invite: { push: true, bell: false },
  // THE CREW CHAT (121, Dec 28 2026): one push per crew per hour for new
  // messages, claimed in elite_crew_push_claims; live updates never push
  crew_chat: { push: true, bell: false },
};

// The kinds that always arrive quietly (in the list, no sound, no screen
// lighting up), whatever the hour.
const ALWAYS_QUIET: ReadonlySet<string> = new Set(["props"]);

// The kinds that arrive the ordinary way at ANY hour: never held back or
// made quiet at night. One, by Coach Yinka's own word (Dec 28 2026, on a
// friend adding you to a crew: no quiet-hours limit for this one, "who
// gaf"). tests/crew-invite.test.ts holds this set to exactly that kind.
// The crew chat's push follows it (his word on the crew home, Dec 28 2026:
// "No quiet hours for crew pushes").
export const NEVER_QUIET: ReadonlySet<string> = new Set(["crew_invite", "crew_chat"]);

export type Notice = {
  kind: NoticeKindAll;
  topic: NoticeTopic;
  // The SAME words in the bell, the push and the email subject.
  title: string;
  body: string;
  // Where it opens on the website: a path on our own site.
  path: string;
  // One bell row and one push per key per person, ever. Null only for a
  // coach's message or reply: each of those is its own event.
  key: string | null;
  push: boolean;
  bell: boolean;
  // A later notice with the same collapse id replaces the earlier one on
  // the lock screen, where that is right (yesterday's reminder, last
  // week's "week is here").
  collapse?: string;
};

function make(
  kind: NoticeKind,
  n: { title: string; body: string; path: string; key: string | null; collapse?: string }
): Notice {
  return { kind, topic: KIND_TOPIC[kind], ...CHANNELS[kind], ...n };
}

export function topicOfKind(kind: string | null | undefined): NoticeTopic | null {
  return (KIND_TOPIC as Record<string, NoticeTopic>)[kind ?? ""] ?? null;
}

// A path on our own site and nothing else: one leading slash, no "//", no
// scheme, no backslash, nothing a browser could read as another address.
// The same shape the database checks (migration 088, elite_notifications.url).
export const NOTICE_PATH = /^\/(?!\/)[A-Za-z0-9\-._~/?#=&%+@]*$/;
export const FRONT_DOOR = "/";

export function cleanNoticePath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const p = raw.trim();
  if (!p || p.length > 300) return null;
  if (!NOTICE_PATH.test(p) || p.includes("//") || p.includes("\\")) return null;
  return p;
}

// How a push arrives. "active": the ordinary way. "passive": straight to
// the list, no sound, the screen stays dark. Between 9:30 PM and 7:00 AM
// New York time every notice is passive: nothing is dropped, nothing wakes
// anyone (a new week is announced from 4:00 PM, announce.ts). Never "time-sensitive":
// nothing Strive sends is worth breaking through a Focus.
export type Interruption = "active" | "passive";

export function interruptionFor(kind: string, clock: { hour: number; minute: number }): Interruption {
  if (ALWAYS_QUIET.has(kind)) return "passive";
  if (NEVER_QUIET.has(kind)) return "active";
  return isQuietTime(clock) ? "passive" : "active";
}

// ---------------------------------------------------------------------
// The words
// ---------------------------------------------------------------------

// How much of a coach's own words rides on a notice.
export const NOTICE_PREVIEW = 140;
const preview = (s: string) => (s ?? "").trim().slice(0, NOTICE_PREVIEW);
const firstNameOf = (s: string | null | undefined) => (s ?? "").trim().split(/\s+/)[0] ?? "";

// The coach's name as it is stored on their profile, short enough for a
// title, or "Your coach".
export function coachNameFor(stored: string | null | undefined): string {
  const name = (stored ?? "").replace(/\s+/g, " ").trim().slice(0, 30).trim();
  return name || "Your coach";
}

// A new week is live: published live at once, or held on Sunday and
// unlocked Monday morning. One builder for both senders, and the same
// words as the app's own "Your week is here." screen.
export function newWeekNotice(input: {
  first?: string | null;
  week: number;
  firstWeek?: boolean;
  focus?: string | null;
}): Notice {
  const first = firstNameOf(input.first);
  const what = input.firstWeek ? "Your first week is here" : `Week ${input.week} is here`;
  return make("new_week", {
    title: first ? `${what}, ${first}` : what,
    body: (input.focus ?? "").trim() || "Your new training week is ready.",
    path: "/dashboard",
    key: `new_week:${input.week}`,
    collapse: "new_week",
  });
}

// The coach wrote to the player. The title is who; the body is their words.
export function coachMessageNotice(input: { coach?: string | null; message: string }): Notice {
  return make("coach_message", {
    title: coachNameFor(input.coach),
    body: preview(input.message),
    path: "/messages",
    key: null,
  });
}

// The coach answered the weekly check-in. The reply is read here, in the
// note itself.
export function checkinFeedbackNotice(input: { coach?: string | null; feedback: string }): Notice {
  return make("checkin_feedback", {
    title: `${coachNameFor(input.coach)} replied to your check-in`,
    body: preview(input.feedback),
    path: "/dashboard",
    key: null,
  });
}

export function filmFeedbackNotice(input: { filmId: string; summary: string }): Notice {
  return make("film_feedback", {
    title: "Your film breakdown is in",
    body: preview(input.summary),
    path: "/film",
    key: `film_feedback:${input.filmId}`,
  });
}

// `when` and `due` come formatted from film-room.ts fmtWhen
// ("Sunday, Nov 29 at 7:00 PM ET").
export function filmRoomNotice(input: { roomId: string; when: string; due: string }): Notice {
  return make("film_room", {
    title: `Film Room is ${input.when}`,
    body: `Clips are open until ${input.due}.`,
    path: "/film",
    key: `film_room:${input.roomId}`,
    collapse: `film_room:${input.roomId}`,
  });
}

// `window` comes formatted from film-room.ts fmtDayWindow
// ("Sunday, Nov 15, 9 AM to 12 PM ET").
export function checkinDaysNotice(input: { dayId: string; window: string }): Notice {
  return make("checkin_days", {
    title: "Check-in calls are open",
    body: `${input.window}. Times are on your Home screen.`,
    path: "/dashboard",
    key: `checkin_days:${input.dayId}`,
  });
}

export function coachAttendingNotice(input: { gameId: string; gameDate?: string | null }): Notice {
  return make("coach_attending", {
    title: "Coach is coming to your game",
    body: input.gameDate ? `See you out there on ${input.gameDate}. Play brave.` : "See you out there. Play brave.",
    path: "/dashboard",
    key: `coach_attending:${input.gameId}`,
  });
}

// A badge was earned: its own name and its own line (achievement-rules.ts).
// The finish screen already celebrates it, so the bell keeps the record
// and the phone stays quiet.
export function earnedNotice(input: { title: string; detail: string }): Notice {
  return make("earned", {
    title: input.title,
    body: input.detail,
    path: "/you",
    key: `earned:${input.title}`,
  });
}

export function welcomeNotice(): Notice {
  return make("welcome", {
    title: "You're in",
    body: "Your first week gets built around your answers.",
    path: FRONT_DOOR,
    key: "welcome",
  });
}

// The reminder at the player's own time (lib/elite/reminders.ts decides
// when, and works out these facts from the week). It says what is waiting,
// in the session card's own figures. Never a count of anything missed.
export type ReminderFacts = {
  // the next plan session with work left, as its card names it
  session: number;
  drills: number;
  drillsLeft: number;
  minutes: number;
  // it is the last plan session of the week with work left
  lastOpen: boolean;
  // the player's weakest area, a label of the quiz's own list (quiz.ts
  // ATTRIBUTES, elite_players.weaknesses[0]); absent when not known
  area?: string | null;
};

const drillsWord = (n: number) => (n === 1 ? "1 drill" : `${n} drills`);
const minutesWord = (n: number) => (n === 1 ? "about 1 minute" : `about ${n} minutes`);
const plainMinutes = (n: number) => (n === 1 ? "1 minute" : `${n} minutes`);

// The weakest area in the player's own words ("weak foot"), only when it is
// one of the quiz's own areas: a free-typed old answer is never put in a
// title.
export function reminderArea(label: string | null | undefined): string | null {
  const known = ATTRIBUTES.find((a) => a.label === (label ?? "").trim());
  return known ? areaWords(known.label) : null;
}

// The ordinary day's titles, a mix (marketing/copy/voice-guide.md, moment
// 9): each only when it is true. With the session's own name in the title
// the body is the session card's figures; otherwise the body names the
// session and its minutes.
export function reminderReadyLines(f: ReminderFacts): { title: string; body: string }[] {
  const plain = `Session ${f.session} is ready`;
  const named = `Session ${f.session} is ready. ${plainMinutes(f.minutes)}.`;
  const lines = [{ title: plain, body: `${drillsWord(f.drills)}, ${minutesWord(f.minutes)}.` }];
  if (f.minutes > 0) lines.push({ title: `${plainMinutes(f.minutes)} today. That's it.`, body: named });
  const area = reminderArea(f.area);
  if (area) lines.push({ title: `Your ${area} won't work on itself`, body: named });
  return lines;
}

export function reminderNotice(f: ReminderFacts & { nyDate: string; to?: string }): Notice {
  const at = { path: "/dashboard", key: `reminder:${f.nyDate}`, collapse: "reminder" };
  if (f.lastOpen) {
    return make("reminder", {
      title: "One more session completes your week",
      body: `Session ${f.session}, ${minutesWord(f.minutes)}.`,
      ...at,
    });
  }
  if (f.drillsLeft < f.drills) {
    return make("reminder", {
      title: `Session ${f.session} is where you left it`,
      body: `${drillsWord(f.drillsLeft)} to go.`,
      ...at,
    });
  }
  return make("reminder", { ...pickLine(reminderReadyLines(f), `reminder:${f.to ?? ""}:${f.nyDate}`), ...at });
}

// The last word after five reminders nobody answered: then silence, until
// the player trains again.
export function remindersPausedNotice(input: { nyDate: string }): Notice {
  return make("reminders_paused", {
    title: "Reminders are paused",
    body: "Your week is here whenever you're ready.",
    path: "/dashboard",
    key: `reminders_paused:${input.nyDate}`,
    collapse: "reminder",
  });
}

// The free app's own (free-notices.ts and squad-pass.ts decide when).
// `first` is the friend's first name.
//
// A FRIEND POSTED (the copy quiz, moment 5, Nov 28 2026): the number is the
// hook. `minutes` is what the post is worth: the poster's board-counted
// training today for a timed training post, the post's own length
// otherwise. `to` (the receiver) seeds the pick.
//
// NO JAB HERE (Coach Yinka, Nov 29 2026: "nobody has a problem if their
// friend trains, the only problem would be when their friend passes
// them"): a friend training is good news, said with the number and a
// rally. No question at the reader ("You training today?") and no
// "outworking you today". The only competitive notice is the one below,
// when a friend actually passes you on the board. `mine` is still taken
// so callers do not change, and is not used for the words.
export function friendPostLines(input: { first: string; kind?: "training" | "gym"; minutes: number; mine?: number | null }): { title: string; body: string }[] {
  // a length that could not be read is never said as a number
  if (!(input.minutes > 0)) return [{ title: `${input.first}'s getting work in`, body: "Let's work." }];
  const t = fmtDuration(Math.max(1, Math.round(input.minutes)));
  if (input.kind === "gym") return [{ title: `${input.first}'s getting work in`, body: `${t} in the gym today. Let's work.` }];
  return [
    { title: `${input.first}'s getting work in`, body: `${t} today. Let's work.` },
    { title: `${input.first} is on the come up`, body: `${t} today. Let's go.` },
  ];
}

export function friendPostNotice(input: {
  first: string;
  nyDate: string;
  kind?: "training" | "gym";
  minutes: number;
  mine?: number | null;
  to?: string;
}): Notice {
  return make("friend_post", {
    ...pickLine(friendPostLines(input), `friend_post:${input.to ?? ""}:${input.nyDate}`),
    path: "/log",
    key: `friend_post:${input.nyDate}`,
    collapse: "friend_post",
  });
}

// A FRIEND JUST PASSED YOU on the friends board (Coach Yinka's yes, Nov 27
// 2026, to go with the line "You're 1 session away from beating Nico.").
// Sent to a friend the poster's own timed training just put them in front
// of, once a day at most per person (free-notices.ts passedKey), never at
// night.
//
// THE WORDS: the plain fact of the pass, which is the only thing that
// stings (Coach Yinka, Nov 29 2026: the question "Trained 45m just now.
// You good with that?" is "cringe and starting a weird culture. nobody has
// a problem if their friend trains, the only problem would be when their
// friend passes them"). So every body is about the PASS: the friend is in
// front of you on this week's board, with the training that did it. No
// question at the reader, no order, no cold slogan ("Your move."). What it
// takes to get the place back is the line the app opens on ("You're 1
// session away from beating Nico."). `minutes` is the training the friend
// just did, the entry that did the passing.
//
// A mix (marketing/copy/voice-guide.md, rule 9): three bodies, the pick
// held still by who it is for and the day (lib/elite/voice.ts).
export function passedBodies(minutes: number, first: string): string[] {
  const t = fmtDuration(Math.max(1, Math.round(minutes)));
  return [
    `${t} today put ${first} ahead of you this week.`,
    `${first} is in front of you on this week's board now.`,
    `${first} moved past you this week with ${t} today.`,
  ];
}
export function passedBody(minutes: number, first: string, seed = ""): string {
  return pickLine(passedBodies(minutes, first), `friend_passed:${seed}`);
}

export function friendPassedNotice(input: { first: string; minutes: number; nyDate: string; to?: string }): Notice {
  return make("friend_passed", {
    title: `${input.first} just passed you`,
    body: passedBody(input.minutes, input.first, `${input.to ?? ""}:${input.nyDate}`),
    path: "/log",
    key: `friend_passed:${input.nyDate}`,
    collapse: "friend_passed",
  });
}

// A friend passed you the ball (ball.ts). Opens Friends, where the ball
// card and Start training are at the top. Never says what the reader did
// not do.
export function ballPassNotice(input: { first: string; fromId: string; nyDate: string; to?: string }): Notice {
  return make("ball_pass", {
    title: hasBallTitle(input.first),
    body: pickLine(ballBodies(), `ball:${input.to ?? ""}:${input.nyDate}`),
    path: "/log",
    key: `ball:${input.fromId}:${input.nyDate}`,
    collapse: "ball_pass",
  });
}

export function propsNotice(input: { first: string; postId: string }): Notice {
  return make("props", {
    title: `${input.first} gave you props`,
    body: "On your training post.",
    path: "/log",
    key: `props:${input.postId}`,
    collapse: `props:${input.postId}`,
  });
}

// A comment on your post. The comment itself rides on the notice (it has
// already passed the word filter), cut to fit a lock screen.
export const COMMENT_NOTICE_PREVIEW = 100;
export function commentNotice(input: { first: string; postId: string; body: string }): Notice {
  // A member wrote it: a lock screen still never shouts or carries a long
  // dash or an emoji, whatever was typed.
  const text = (input.body ?? "")
    .replace(/!+/g, ".")
    .replace(/[—–]/g, ",")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  const cut = text.length > COMMENT_NOTICE_PREVIEW ? `${text.slice(0, COMMENT_NOTICE_PREVIEW - 3).trimEnd()}...` : text;
  return make("comment", {
    title: `${input.first} commented on your post`,
    body: cut || "On your training post.",
    path: "/log",
    key: `comment:${input.postId}`,
    collapse: `comment:${input.postId}`,
  });
}

// A friend @mentioned you in a comment (122). The comment rides on the
// notice the way a comment on your post does; one per comment per player.
export function mentionNotice(input: { first: string; postId: string; commentId: string; body: string }): Notice {
  const text = (input.body ?? "")
    .replace(/!+/g, ".")
    .replace(/[—–]/g, ",")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  const cut = text.length > COMMENT_NOTICE_PREVIEW ? `${text.slice(0, COMMENT_NOTICE_PREVIEW - 3).trimEnd()}...` : text;
  return make("mention", {
    title: `${input.first} mentioned you`,
    body: cut || "In a comment on a training post.",
    path: "/log",
    key: `mention:${input.commentId}`,
    collapse: `mention:${input.postId}`,
  });
}

// A friend started the training clock. His words (Coach Yinka, Dec 28
// 2026: "It should say there name, then say don't get out worked").
export const TRAINING_NOW_BODIES: readonly string[] = ["Don't get outworked."];
export function trainingNowNotice(input: { first: string; starterId: string; seed?: string }): Notice {
  const i = Math.abs([...(input.seed ?? input.starterId)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) % TRAINING_NOW_BODIES.length;
  return make("training_now", {
    title: `${input.first} is training now`,
    body: TRAINING_NOW_BODIES[i].replace("{first}", input.first),
    path: "/log",
    key: `training_now:${input.starterId}`,
    collapse: `training_now:${input.starterId}`,
  });
}

// A friend tagged you on their timed training (122): the post is on your
// profile too. The time counts for them, and the words say so plainly.
export function taggedNotice(input: { first: string; postId: string; minutes: number; seed?: string }): Notice {
  const time = input.minutes > 0 ? fmtDuration(input.minutes) : null;
  const body = time
    ? pickLine([`${time} together. It's on your profile now.`, `${time} on the clock together. It's on your profile.`], `${input.seed ?? ""}:tagged:${input.postId}`)
    : "It's on your profile now.";
  return make("tagged", {
    title: `${input.first} trained with you`,
    body,
    path: "/log",
    key: `tagged:${input.postId}`,
    collapse: `tagged:${input.postId}`,
  });
}

// Bring your squad: sent once, by the insert that made the months.
export function squadPassNotice(input: { number: number; months: number; need: number }): Notice {
  return make("squad_pass", {
    title: input.months === 1 ? "You earned a month of Strive Elite" : `You earned ${input.months} months of Strive Elite`,
    body: `${input.need} friends joined in 24 hours. Start it when you're ready.`,
    path: "/log",
    key: `squad_pass:${input.number}`,
  });
}

const prizeWords = (i: { paying: boolean; months: number; one: boolean }) =>
  i.paying
    ? `${i.one ? "makes" : "make"} your next ${i.months === 1 ? "month" : `${i.months} months`} free`
    : `${i.one ? "earns" : "earn"} you ${i.months === 1 ? "a month" : `${i.months} months`} of Strive Elite`;

// THE 24 HOURS ARE RUNNING OUT (Dec 5 2026). One per round, 3 hours out,
// only while the player is still short (squad-pass-server.ts
// remindSquadRounds). It says where they stand and what is left to get,
// never what they missed. A player who pays hears "your next month free".
export function squadClockNotice(input: {
  clock: string; // "2 hours left", from squadClockLine
  got: number;
  need: number; // the level's number of friends
  months: number;
  paying: boolean;
  roundStart: string;
  stage: "day" | "last";
}): Notice {
  const left = Math.max(1, input.need - input.got);
  const one = left === 1;
  const more = one ? "1 more friend who joins" : `${left} more friends who join`;
  return make("squad_clock", {
    title: `${input.clock.charAt(0).toUpperCase()}${input.clock.slice(1)} on your 24 hours`,
    body: `You're at ${input.got} of ${input.need}. ${more.charAt(0).toUpperCase()}${more.slice(1)} ${prizeWords({ paying: input.paying, months: input.months, one })}.`,
    path: "/log",
    key: `squad_clock:${input.roundStart}:${input.stage}`,
    collapse: "squad_clock",
  });
}

// THE 24 HOURS STARTED: the first friend of a round to join (and add a
// photo) starts the clock, so the player is told the moment it starts,
// with the deadline in words. Once per round (the friend's count is written
// once, ever). Filed with the reminder.
export function squadStartNotice(input: { first: string; endsWords: string; paying: boolean; roundStart: string; need: number; months: number }): Notice {
  const left = input.need - 1;
  return make("squad_clock", {
    title: "Your 24 hours started",
    body: `${input.first} joined with your link. That's 1 of ${input.need}. ${left} more friends by ${input.endsWords} ${prizeWords({ paying: input.paying, months: input.months, one: false })}.`,
    path: "/log",
    key: `squad_clock:${input.roundStart}:start`,
    collapse: "squad_clock",
  });
}

// An earned month of Strive Elite ended and the account is free again
// (squad-pass-server.ts endDuePasses). Sent once per month, by the run that
// switched it off. It asks once; the card on Week asks the same, and both
// are put away for good with "Not now".
// The price is never on a lock screen (pushTextProblems): it is on the
// card the push opens, on Week.
export function proMonthEndNotice(input: { number: number }): Notice {
  return make("pro_month_end", {
    title: "Your free month of Strive Elite ended",
    body: "Your friends and crews are all still here. Want to keep your weeks built around you?",
    path: "/log/week",
    key: `pro_month_end:${input.number}`,
  });
}

// THE ONE NUDGE BEFORE THE CARD IS CHARGED (Coach Yinka, Dec 12 2026: card
// up front, one reminder the day before; then "how do we not prompt them to
// cancel just like have it in settings but prompt them to buy"). It points
// at the week they already have and opens Train, never Manage Strive Elite;
// cancelling stays in Settings. From the hourly job, once per trial (the
// bell row's key is the subscription), only to a trial still set to go on.
// No price on a lock screen (pushTextProblems).
export function trialEndNotice(input: { subscriptionId: string; days: number }): Notice {
  return make("trial_end", {
    title: "Your week is built around your game",
    body: "Strive Elite builds you a new one every Monday, around what holds you back.",
    path: "/dashboard",
    key: `trial_end:${input.subscriptionId}`,
  });
}

// THE SUNDAY LIVE CALL, AN HOUR BEFORE (107; Coach Yinka, Dec 22 2026).
// To members whose offer includes the call (tiers.ts "liveCall"), from the
// hourly job, once per call (the bell row's key is the call), never at
// night. NEVER the Zoom link: a tap opens the app, where the card has it.
// `at` is "7" or "7:30" (New York); `guest` is the guest's name, or Coach
// Yinka on a call with no guest written yet.
export function liveCallNotice(input: { callId: string; at: string; guest: string }): Notice {
  const guest = (input.guest ?? "").replace(/\s+/g, " ").trim().slice(0, 40) || "Coach Yinka";
  return make("live_call", {
    title: `Live at ${input.at} with ${guest}`,
    body: "Your Sunday call starts in an hour.",
    path: "/dashboard",
    key: `live_call:${input.callId}`,
    collapse: "live_call",
  });
}

// A MEMBER'S QUESTION WAS ASKED ON THE LIVE CALL (108; Coach Yinka, Dec 22
// 2026). When a coach marks a question asked on the coach page, its writer
// hears once: the key is the question, so marking it asked again after
// taking the mark off sends nothing more. The question itself is the body,
// cut short for a lock screen.
export const LIVE_QUESTION_PREVIEW = 100;
export function liveQuestionNotice(input: { questionId: string; body: string }): Notice {
  // A member wrote it: a lock screen still never shouts or carries a long
  // dash or an emoji, whatever was typed.
  const text = (input.body ?? "")
    .replace(/!+/g, ".")
    .replace(/[—–]/g, ",")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  const body = text.length > LIVE_QUESTION_PREVIEW ? `${text.slice(0, LIVE_QUESTION_PREVIEW - 1).trimEnd()}…` : text;
  return make("live_question", {
    title: "Your question was asked on the call",
    body: body || "Your question for the Sunday call.",
    path: "/dashboard",
    key: `live_question:${input.questionId}`,
  });
}

// The only notice about clubs: a club's training session is planned, or a
// game between two clubs is on. Once per plan for each member
// (free-notices.ts decides who; claimed in elite_plan_notices, 087). `what`
// is "Club training" (or the session's own title) or "Game against <the
// other club>"; `when` is "Tue, Nov 24 at 6:00 PM", New York time. The
// place is never on a lock screen: it is shown inside the app.
export function clubPlanNotice(input: { planId: string; club: string; clubId: string; what: string; when: string }): Notice {
  return make("club_plan", {
    title: input.club,
    body: `${input.what} ${input.when}.`,
    path: `/log/club/${input.clubId}`,
    key: `club_plan:${input.planId}`,
    collapse: `club_plan:${input.planId}`,
  });
}

// CHAMPS OF THE WEEK. Coach Yinka's own words for it, Nov 26 2026: "your
// club won the week need to be hype like. (CLUB NAME IS STRIVE CHAMPS OF
// THE WEEK)". Sent once to each player counted in a matchup their club
// WON (never for a draw or a loss), on Monday evening, claimed first in
// elite_champs_notices (090). The body is the true margin, in the matchup
// card's own words.
//
// It is the ONE notice whose title is in capitals (CAPITALS_ALLOWED,
// below): that is the hype he asked for, for a thing a club earned. A
// club name so long that the line would not fit a lock screen goes in the
// body instead, and the title is the mark alone.
// A TEAM COACH'S PINNED MESSAGE (103): one push to the team's players the
// first time a week's message is posted (claimed in elite_team_messages.
// notified_at); replacing it sends nothing. Under the Clubs switch, quiet at
// night like every free-app push. The body is the start of the message.
export function teamMessageNotice(input: { coachFirst: string; teamId: string; messageId: string; preview: string }): Notice {
  const who = input.coachFirst ? `Coach ${input.coachFirst}` : "Your coach";
  return make("team_message", {
    title: `${who} pinned a message`,
    // the coach's own words, in quotation marks, so they read as the coach's
    body: `\u201c${input.preview}\u201d`,
    path: `/log/club/${input.teamId}`,
    key: `team_message:${input.messageId}`,
    collapse: `team_message:${input.teamId}`,
  });
}

export function teamAwardNotice(input: { team: string; teamId: string; award: string; line: string; weekMonday: string; profileId: string }): Notice {
  return make("team_award", {
    title: `${input.award} on ${input.team}`,
    body: `${input.line}. Keep it going this week.`,
    path: `/log/club/${input.teamId}`,
    key: `team_award:${input.teamId}:${input.weekMonday}:${input.profileId}`,
    collapse: `team_award:${input.teamId}`,
  });
}

// A FRIEND ADDED YOU TO A CREW (120, lib/elite/crew-invite.ts). His words
// for the title. One per invite (the key is the invite row's own id, and
// the row is the claim); under the Clubs switch; it opens the invite.
// NEVER_QUIET above: it is not held back at night.
export function crewInviteNotice(input: { first: string; crew: string; clubId: string; inviteId: string }): Notice {
  const title = crewInviteTitle(input.first, input.crew);
  return make("crew_invite", {
    // a crew name that would run past a lock screen keeps the friend's name
    title: title.length <= 60 ? title : `${input.first} added you to a crew`,
    body: title.length <= 60 ? CREW_INVITE_BODY : `${input.crew}. ${CREW_INVITE_BODY}`,
    path: `/log/clubs?invite=${input.clubId}`,
    key: `crew_invite:${input.inviteId}`,
    collapse: `crew_invite:${input.clubId}`,
  });
}

// NEW MESSAGES IN A CREW (121): at most one push per crew per hour, to a
// member who has not opened the chat since; the latest message under it.
export function crewChatNotice(input: { crew: string; count: number; clubId: string; hour: string; from: string; body: string }): Notice {
  const text = (input.body ?? "")
    .replace(/!+/g, ".")
    .replace(/[—–]/g, ",")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  const cut = text.length > COMMENT_NOTICE_PREVIEW ? `${text.slice(0, COMMENT_NOTICE_PREVIEW - 3).trimEnd()}...` : text;
  return make("crew_chat", {
    title: crewChatPushTitle(input.count, input.crew),
    body: cut ? `${input.from}: ${cut}` : `${input.from} wrote in the crew chat.`,
    path: `/log/club/${input.clubId}`,
    key: `crew_chat:${input.clubId}:${input.hour}`,
    collapse: `crew_chat:${input.clubId}`,
  });
}

export const CHAMPS_TITLE_TAIL = "IS STRIVE CHAMPS OF THE WEEK";
export const CHAMPS_TITLE_ALONE = "STRIVE CHAMPS OF THE WEEK";
const TITLE_MAX = 60;

export function clubChampsNotice(input: { club: string; clubId: string; other: string; gap: number; weekMonday: string }): Notice {
  const full = `${input.club.toUpperCase()} ${CHAMPS_TITLE_TAIL}`;
  const fits = full.length <= TITLE_MAX;
  return make("club_champs", {
    title: fits ? full : CHAMPS_TITLE_ALONE,
    body: champsBeatLine({ who: fits ? "You" : input.club, other: input.other, gap: input.gap }),
    path: `/log/club/${input.clubId}`,
    key: `club_champs:${input.clubId}:${input.weekMonday}`,
    collapse: `club_champs:${input.clubId}`,
  });
}

// ---------------------------------------------------------------------
// The choices (Account, Notifications)
// ---------------------------------------------------------------------

export const TOPIC_CHOICE: Record<NoticeTopic, { label: string; detail: string }> = {
  week: { label: "Your week", detail: "A new week, and one reminder at your usual time." },
  coach: { label: "Your coach", detail: "Messages, Film Room and check-in calls." },
  friends: { label: "Friends", detail: "A friend posted or passed you, props, your earned month." },
  clubs: { label: "Crews", detail: "Your crew's sessions and games, and a week your crew wins." },
};

// The topics an account is offered a switch for. A member: the week, and
// the coach when the membership includes the coach's time (Strive Coaching
// and Complete). A free account: friends, and clubs. A topic no notice
// uses yet is not offered: a switch for something that never arrives is
// noise.
export function topicsFor(who: { member: boolean; free: boolean; coachTime: boolean }): NoticeTopic[] {
  const used = new Set<NoticeTopic>(Object.values(KIND_TOPIC));
  const mine: NoticeTopic[] = [];
  if (who.member) {
    mine.push("week");
    if (who.coachTime) mine.push("coach");
  }
  if (who.free) mine.push("friends", "clubs");
  return mine.filter((t) => used.has(t));
}

// WHY we ask to send notifications (the finish screen's one ask) and WHAT
// arrives (the row in Settings): only what this person will really get.
// A Strive Elite player has no coach chat and no Film Room, so neither is
// named to them; a player with friends in the app is told about friends.
// One place, so the website and the iPhone app can never promise more.
export type NoticeWho = { coachTime: boolean; friends: boolean };

export function whyNotifications(who: NoticeWho): string {
  if (who.coachTime) return "So you know the moment your new week is here, your coach messages you, or a Film Room is announced. Nothing else.";
  if (who.friends) return "So you know when your new week is here, when a friend posts, and what your crew plans. Nothing else.";
  return "So you know the moment your new week is here, and when today's session is ready. Nothing else.";
}

export function whatNotifications(who: NoticeWho): string {
  if (who.coachTime) return "Your new week, your coach, a Film Room. Nothing else.";
  if (who.friends) return "Your new week, a friend's post or props, and what your crew plans. Nothing else.";
  return "Your new week, and one reminder on a day you have a session left. Nothing else.";
}

// What is stored (elite_profiles.notify_off): only topics we know, once
// each. Anything else in the request is dropped.
export function cleanTopicsOff(raw: unknown): NoticeTopic[] {
  if (!Array.isArray(raw)) return [];
  return NOTICE_TOPICS.filter((t) => raw.includes(t));
}

export function topicIsOff(off: readonly string[] | null | undefined, topic: NoticeTopic): boolean {
  return Array.isArray(off) && off.includes(topic);
}

// "2h ago", for a row in the Inbox. `now` is passed in so it can be tested.
export function agoLabel(iso: string, now: number): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const m = Math.max(0, Math.floor((now - t) / 60_000));
  if (m < 1) return "Just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
}

// ---------------------------------------------------------------------
// The rule, as a check a test (or anything else) can run on a notice's
// words. Returns what is wrong, or an empty list.
// ---------------------------------------------------------------------
// ("Check-in calls are open" names a thing; "Check your week" is an order.)
const ORDERS =
  /^(go|do|don'?t|hurry|open|tap|click|check(?!-in\b)|buy|join|upgrade|get|grab|train|start|finish|log|come|act|claim|unlock|renew|pay|subscribe|sign|download|watch|remember|post|upload|pick|send|add|make sure|you need|you must|you should|time to|last chance|only \d|still haven'?t|you (have )?missed)\b/i;
// A price, however it is written ("$29", "29 a month"), or the words of a
// sale. "You earned a month of Strive Elite" is not a price: a length of
// time with no amount in front of it is left alone.
const SELLING =
  /\$\s?\d|\b\d+\s?% off\b|\b\d[\d.,]*\s*(dollars?\s+)?(a|per|each|every)\s+(month|week|year)\b|\b(price|pricing|discount|sale|offer|deal|upgrade|membership fee|per month|\/mo|free trial|limited time|spots? left|renew|subscribe|buy)\b/i;
const GUILT = /\b(streak|missed|behind|falling behind|slacking|lazy|disappoint\w*|last chance|don'?t lose)\b/i;

// The kinds whose TITLE may be in capitals. One, by Coach Yinka's own
// word (see clubChampsNotice). The body is still held to the rule, and
// tests/push-texts.test.ts holds this set to exactly that one kind.
export const CAPITALS_ALLOWED: ReadonlySet<string> = new Set(["club_champs"]);

// The kinds whose BODY may be his own call to action. One, by Coach
// Yinka's own word (Dec 28 2026, a friend training now: "say there name,
// then say don't get out worked"). The title is still held to the rule;
// tests/push-texts.test.ts holds this set to exactly that kind.
export const ORDER_ALLOWED: ReadonlySet<string> = new Set(["training_now"]);

export function pushTextProblems(text: { title: string; body: string }, opts: { titleInCapitals?: boolean; bodyMayOrder?: boolean } = {}): string[] {
  const problems: string[] = [];
  const title = text.title.trim();
  const body = text.body.trim();
  if (!title) problems.push("no title");
  if (!body) problems.push("no body");
  if (title.length > 60) problems.push("title over 60 characters");
  for (const [name, value] of [
    ["title", title],
    ["body", body],
  ] as const) {
    if (ORDERS.test(value) && !(name === "body" && opts.bodyMayOrder)) problems.push(`${name} opens with an order`);
    if (SELLING.test(value)) problems.push(`${name} sells`);
    if (GUILT.test(value)) problems.push(`${name} counts what was missed`);
    if (/!/.test(value)) problems.push(`${name} shouts (exclamation mark)`);
    if (/[—–]/.test(value)) problems.push(`${name} has a long dash`);
    if (/\p{Extended_Pictographic}/u.test(value)) problems.push(`${name} has an emoji`);
    if (/\b(AI|automated|algorithm)\b/.test(value)) problems.push(`${name} names the machinery`);
    if (!(name === "title" && opts.titleInCapitals) && /\b[A-Z]{4,}\b/.test(value.replace(/\b(ET|PM|AM|ECNL|MLS|NEXT)\b/g, ""))) {
      problems.push(`${name} is in capitals`);
    }
  }
  return problems;
}

// A notice as a whole: its words, where it opens, and what it is filed
// under. Used by the list test and by the sender (a notice that fails is
// never sent with a bad address).
export function noticeProblems(n: Notice): string[] {
  const problems = pushTextProblems(n, { titleInCapitals: CAPITALS_ALLOWED.has(n.kind), bodyMayOrder: ORDER_ALLOWED.has(n.kind) });
  if (!cleanNoticePath(n.path)) problems.push("path is not a page of ours");
  if (!NOTICE_TOPICS.includes(n.topic)) problems.push("unknown topic");
  if (n.key !== null && (!n.key || n.key.length > 120)) problems.push("bad key");
  if (n.collapse !== undefined && (!n.collapse || n.collapse.length > 64)) problems.push("collapse id over 64 bytes");
  if (!n.push && !n.bell) problems.push("uses no channel");
  return problems;
}
