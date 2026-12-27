// NUDGE A FRIEND (Coach Yinka, Dec 27 2026: "players need to be able to
// nudge other ppl who arent training"). Pure rules and words; the server is
// nudge-server.ts.
//
// The defaults, his to change (each one constant):
//   - Only an accepted friend can be nudged, never across a block.
//   - Only a friend with no training logged today (New York day). A friend
//     who trained today is never listed and never nudged.
//   - One nudge a day from one friend to another.
//   - A player hears at most NUDGES_RECEIVED_PER_DAY nudges a day, whoever
//     sends them; a player sends at most NUDGES_SENT_PER_DAY a day.
//   - Push only, under the Friends switch, never between 9:30 PM and 7 AM
//     New York (a nudge then is refused, not held, and the player is told).
//   - The words never say what the friend did not do.

export const NUDGES_SENT_PER_DAY = 20;
export const NUDGES_RECEIVED_PER_DAY = 3;
// Claimed in the free app's ledger (078) under kind friend_post, the same
// family as "just passed you" (free-notices.ts passedKey): one row per
// receiver, NY day and sender. No migration.
export const NUDGE_REF_PREFIX = "nudge:";
export function nudgeRef(senderId: string): string {
  return `${NUDGE_REF_PREFIX}${senderId}`;
}

export const NUDGE_WORDS = {
  title: "Nudge your friends",
  line: "Friends who haven't posted training today. One tap sends a nudge.",
  button: "Nudge",
  sent: "Nudged",
  empty: "Every friend trained today.",
  notFriend: "You can only nudge your friends.",
  trained: "Already trained today.",
  night: "Nudges go out from 7 AM to 9:30 PM.",
  tooMany: "That's a lot of nudges for one day. Try again tomorrow.",
  failed: "That nudge didn't go through. Try again.",
} as const;

export function nudgeOffLine(first: string): string {
  return `${first} has notifications off.`;
}
export function nudgeAlreadyLine(first: string): string {
  return `You already nudged ${first} today.`;
}
export function nudgeFullLine(first: string): string {
  return `${first} has had enough nudges for today.`;
}

// The push. "Diego nudged you" / one of three lines, held still by who it
// is for and the day (lib/elite/voice.ts). Never "you haven't trained".
export function nudgeBodies(first: string): string[] {
  return ["Get a session in today.", `${first} wants to see you train today.`, "Time to put some work in today."];
}

export type NudgeFriend = { id: string; name: string; photo: string | null; nudged: boolean };
export type NudgeView = { friends: NudgeFriend[]; sentToday: number };

// Who can be nudged: friends, not blocked either way, no training today.
// Ordered by name so the list holds still.
export function nudgeable(input: {
  friends: readonly string[];
  blocked: ReadonlySet<string>;
  trainedToday: ReadonlySet<string>;
}): string[] {
  return input.friends.filter((id) => !input.blocked.has(id) && !input.trainedToday.has(id));
}

export type NudgeRefusal = "notFriend" | "trained" | "night" | "tooMany" | "full" | "off";

// What a send needs, in order. Returns the reason to refuse, or null.
export function nudgeRefusal(f: {
  self: boolean;
  friend: boolean;
  blocked: boolean;
  trained: boolean;
  night: boolean;
  sentToday: number;
  receivedToday: number;
  hasDevice: boolean;
}): NudgeRefusal | null {
  if (f.self || !f.friend || f.blocked) return "notFriend";
  if (f.trained) return "trained";
  if (f.night) return "night";
  if (f.sentToday >= NUDGES_SENT_PER_DAY) return "tooMany";
  if (f.receivedToday >= NUDGES_RECEIVED_PER_DAY) return "full";
  if (!f.hasDevice) return "off";
  return null;
}
