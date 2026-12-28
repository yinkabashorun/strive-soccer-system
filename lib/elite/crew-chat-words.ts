// Every word the crew home and the crew chat say (crew-chat.ts has the
// rules). Written to the voice guide (marketing/copy/voice-guide.md): every
// line motivates or instigates, one number a sentence, say the names, a
// jab needs a real name and a real number, one notch softer than a friend,
// no "bro", "boys", "dawg" or "king", no exclamation mark, no emoji. Each
// live moment has three or more lines and rotates (voice.ts pickLine), the
// pick seeded by the event's own key so a line never changes once said.
//
// Pure, shared with the phone (@shared/crew-chat-words).
import { pickLine } from "./voice";
import { fmtDuration } from "./time-trained";
import { CREW_MESSAGE_MAX } from "./crew-chat";

const time = (m: number) => fmtDuration(Math.max(0, Math.round(m)));

export const CREW_WORDS = {
  placeholder: "Message the crew",
  send: "Send",
  open: "Open the chat",
  empty: "No messages yet. Get the crew talking.",
  notReady: "The crew chat isn't switched on yet.",
  dayCap: "That's a lot of messages today. You can send more tomorrow.",
  tooLong: `A message can be ${CREW_MESSAGE_MAX} characters at most.`,
  empty_body: "Write something first.",
  ended: "This crew ended. The chat is read only.",
  notMember: "You're not in this crew.",
  offline: "We couldn't reach Strive. Check your connection and try again.",
  gone: "That message is not there any more.",
  delete: "Delete message",
  deleteAsk: "Delete this message?",
  deleteBody: "It's gone for everyone.",
  report: "Report message",
  reportAsk: "What's wrong with this message?",
  reported: "Thanks. A coach looks at every report within a day.",
  cancel: "Cancel",
  props: "Props",
  replies: "Reply",
  rollCall: "Who's training today?",
  rollCallDone: "Your roll call is out for today.",
  strive: "Strive",
  setGoal: "Set a goal",
  changeGoal: "Change the goal",
  goalAsk: "This week's crew goal",
  goalBody: "Your crew's timed training this week fills the bar. It starts fresh every Monday.",
  noGoal: "No goal",
  captainOnly: "Only the captain sets the crew goal.",
  badGoal: "Pick a goal between 1 and 100 hours.",
  rollOnce: "You already sent a roll call today.",
  invite: "Invite",
  edit: "Edit",
  crewsAndRace: "Top crews and the race",
  moreCrews: "Your other crews",
} as const;

// One message's validation answer, in words.
export function crewCleanError(why: "empty" | "too_long"): string {
  return why === "too_long" ? CREW_WORDS.tooLong : CREW_WORDS.empty_body;
}

// Under the faces. Counts the crew, never names who has not trained.
export function crewTodayLine(trained: number, total: number): string {
  if (total <= 1) return trained ? "You're locked in today. Bring the crew in." : "Bring the crew in. It hits different together.";
  if (trained === 0) return "Nobody's on the board today yet. First one in sets the tone.";
  if (trained >= total) return `All ${total} of us trained today. Locked in.`;
  return `${trained} of ${total} of us trained today.`;
}

// The gold bar.
export function crewGoalLine(weekMinutes: number, goalMinutes: number | null): string {
  if (!goalMinutes) return weekMinutes > 0 ? `${time(weekMinutes)} as a crew this week.` : "Nothing on the board this week yet. Let's work.";
  const hours = Math.round(goalMinutes / 60);
  if (weekMinutes >= goalMinutes) return `Goal hit: ${hours} hours as a crew.`;
  return `${time(weekMinutes)} this week. Goal: ${hours} hours.`;
}

export function goalChoiceLabel(hours: number): string {
  return `${hours} hours`;
}

// ---- A message, a training card, a roll call ------------------------------------

export function trainingTitle(name: string, minutes: number, mine: boolean): string {
  return `${mine ? "You" : name} trained ${time(minutes)}`;
}

// A post a member shared into the crew from its menu (122).
export function sharedTitle(sharer: string, owner: string, minutes: number, sharerIsMe: boolean, ownerIsMe: boolean): string {
  const who = sharerIsMe ? "You" : sharer;
  if (sharerIsMe && ownerIsMe) return `You shared your ${time(minutes)}`;
  if (sharer === owner && !sharerIsMe) return `${who} shared ${time(minutes)} of training`;
  return `${who} shared ${ownerIsMe ? "your" : `${owner}'s`} ${time(minutes)}`;
}

export function rollCallTitle(name: string, mine: boolean): string {
  return mine ? "You asked: who's training today?" : `${name} asked: who's training today?`;
}

export function rollCallLine(trained: number, total: number): string {
  if (trained === 0) return "Nobody's in yet. First face to go gold sets the tone.";
  if (trained >= total) return `All ${total} of us went gold. Locked in.`;
  return `${trained} of ${total} trained today. Let's get the rest gold.`;
}

// ---- Pass the ball ---------------------------------------------------------------

export function ballLine(input: { receiver: string; passer: string | null }): string {
  return input.passer ? `${input.passer} passed ${input.receiver} the ball.` : `${input.receiver} has the ball.`;
}

export function ballChainLine(people: number): string | null {
  return people >= 3 ? `The ball has gone through ${people} of us today.` : null;
}

// ---- Live updates, Strive's lines ------------------------------------------------

export function leadLines(name: string, minutes: number): string[] {
  const t = time(minutes);
  return [
    `${name} is running the crew this week. ${t}.`,
    `New name at the top. ${name} leads the crew with ${t}.`,
    `${name} took 1st in the crew. ${t} this week.`,
  ];
}

export function passLines(name: string, passed: string, gap: number): string[] {
  const g = time(gap);
  return [
    `${name} just passed ${passed}. ${g} in it.`,
    `${name} moved past ${passed} this week. ${g} ahead.`,
    `${name} is on the come up. Just passed ${passed} by ${g}.`,
  ];
}

export function raceUpLines(other: string, gap: number): string[] {
  const g = time(gap);
  return [
    `We just passed ${other} in the race. ${g} a player ahead.`,
    `We're in front of ${other} now. ${g} a player in it.`,
    `${other} just got passed. We're up ${g} a player.`,
  ];
}

export function raceDownLines(other: string, gap: number): string[] {
  const g = time(gap);
  return [
    `${other} went ahead of us by ${g} a player.`,
    `${other} just passed us in the race. ${g} a player in it.`,
    `We're getting outworked by ${other}. ${g} a player. Let's go.`,
  ];
}

export function goalLines(hours: number): string[] {
  return [
    `We hit ${hours} hours as a crew. Locked in.`,
    `Crew goal done: ${hours} hours. Excellent work.`,
    `${hours} hours as a crew this week. Goal hit. Keep outworking the competition.`,
  ];
}

export function champsLines(crew: string): string[] {
  return [
    `${crew} is Strive champs of the week. Earned it.`,
    `Champs of the week: ${crew}. Run it back.`,
    `We're Strive champs of the week. Just the beginning.`,
  ];
}

// The line one stored live update says. The pick is seeded by its key, so
// a line said once is said the same way on every phone, every time.
export function liveLine(
  e: { key: string; kind: "lead" | "pass" | "race" | "goal" | "champs"; data: Record<string, unknown> },
  names: { nameOf: (id: string) => string; crew: string; clubOf: (id: string) => string }
): string {
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const s = (v: unknown) => (typeof v === "string" ? v : "");
  switch (e.kind) {
    case "lead":
      return pickLine(leadLines(names.nameOf(s(e.data.who)), n(e.data.minutes)), e.key);
    case "pass":
      return pickLine(passLines(names.nameOf(s(e.data.who)), names.nameOf(s(e.data.passed)), n(e.data.gap)), e.key);
    case "race":
      return pickLine(n(e.data.up) ? raceUpLines(names.clubOf(s(e.data.other)), n(e.data.gap)) : raceDownLines(names.clubOf(s(e.data.other)), n(e.data.gap)), e.key);
    case "goal":
      return pickLine(goalLines(Math.round(n(e.data.minutes) / 60)), e.key);
    case "champs":
      return pickLine(champsLines(names.crew), e.key);
  }
}

// ---- The race row ------------------------------------------------------------------

const ORD = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${s}`;
};

export function crewRaceLine(place: number | null, leagueName: string): string {
  return place ? `${ORD(place)} in the ${leagueName} race. Tap to see the board.` : `In the ${leagueName} race. Tap to see the board.`;
}

// ---- The push ------------------------------------------------------------------------

export function crewChatPushTitle(count: number, crew: string): string {
  const t = count <= 1 ? `New message in ${crew}` : `${count} new messages in ${crew}`;
  return t.length <= 60 ? t : count <= 1 ? "New message in your crew" : `${count} new messages in your crew`;
}

// The coaches' one text, the first time a message is reported.
export function crewReportText(author: string, crew: string, url: string): string {
  return `A message ${author} wrote in the ${crew} crew chat was reported. Look at it here: ${url}`;
}
