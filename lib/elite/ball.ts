// PASS THE BALL (Coach Yinka, Dec 27 2026: players should get friends who
// aren't training moving, "a better more creative way" than a nudge; his
// pick). Pure rules and words; the server is ball-server.ts.
//
// THE GAME: once you have posted training today, you pass the ball to ONE
// friend who hasn't trained today. That friend hears "Diego passed you the
// ball / Your turn". They post, then pass it on. The app counts how many
// friends the ball has gone through today. It starts over every day.
//
// The defaults, his to change (each one constant):
//   - One pass a player a day, only after their own training post today.
//   - Only to an accepted friend, never across a block, never to a friend
//     who already trained today.
//   - A player gets the ball at most BALLS_RECEIVED_PER_DAY times a day.
//   - Push only, under the Friends switch, never 9:30 PM to 7 AM New York
//     (a pass then is refused and the player is told).
//   - The push never says what the friend did not do.

export const PASSES_PER_DAY = 1;
export const BALLS_RECEIVED_PER_DAY = 3;
// The longest chain counted, both ways from a player.
export const CHAIN_MAX = 50;
// Claimed in the free app's ledger (078) under kind friend_post, the family
// of "just passed you" (free-notices.ts passedKey): one row per receiver,
// NY day and passer. No migration.
export const BALL_REF_PREFIX = "ball:";
export function ballRef(passerId: string): string {
  return `${BALL_REF_PREFIX}${passerId}`;
}
export function passerOfRef(ref: string): string | null {
  return ref.startsWith(BALL_REF_PREFIX) ? ref.slice(BALL_REF_PREFIX.length) || null : null;
}

export const BALL_WORDS = {
  passTitle: "Pass the ball",
  passLine: "You trained today. Pass it to one friend who hasn't trained yet.",
  button: "Pass",
  noOne: "Every friend trained today. Nobody to pass to.",
  yourTurn: "Your turn. Post a session, then pass it to a friend.",
  notFriend: "You can only pass the ball to your friends.",
  trained: "Already trained today. Pick a friend who hasn't.",
  postFirst: "Post your training first, then pass the ball.",
  already: "You already passed the ball today. It goes to one friend a day.",
  night: "The ball can be passed from 7 AM to 9:30 PM.",
  failed: "That pass didn't go through. Try again.",
  // the screen after every finished session and every post (Dec 27 2026,
  // Coach Yinka: "after every session completed you should be prompted to
  // pass the ball to a teammate")
  promptHead: "Who's next?",
  promptLine: "You trained today. Pass the ball to one friend who hasn't trained yet. Your friend gets a notification to train next.",
  notNow: "Not now",
} as const;

// Shown under the head once the pass went through, then the screen moves on.
export function hasItNowLine(first: string): string {
  return `${first} has the ball now.`;
}

export function hasBallTitle(first: string): string {
  return `${first} passed you the ball`;
}
export function passedToLine(first: string): string {
  return `You passed the ball to ${first}.`;
}
export function ballFullLine(first: string): string {
  return `${first} already has the ball today. Pick another friend.`;
}
export function ballOffLine(first: string): string {
  return `${first} has notifications off. Pick another friend.`;
}
// How far the ball has traveled today, counting every player in the chain.
export function chainLine(players: number): string | null {
  if (players < 3) return null;
  return `The ball has gone through ${players} friends today.`;
}

// The push. "Diego passed you the ball" / one of three lines, held still by
// who it is for and the day (lib/elite/voice.ts).
export function ballBodies(): string[] {
  return ["It's your turn now. Post a session and pass it on.", "Your turn to train. Then pass it to a friend.", "It's your turn today. Keep it moving."];
}

export type BallFriend = { id: string; name: string; photo: string | null };
export type BallView = {
  // who passed you the ball today (the first one), when you have it
  from: BallFriend | null;
  // you trained today and have not passed yet
  canPass: boolean;
  // who you passed it to today
  passedTo: BallFriend | null;
  // friends you can pass to (only while canPass)
  friends: BallFriend[];
  // players in today's chain you are part of (1 when you are in none)
  chain: number;
};

// Who can get the ball: friends, not blocked either way, no training today.
export function passable(input: { friends: readonly string[]; blocked: ReadonlySet<string>; trainedToday: ReadonlySet<string> }): string[] {
  return input.friends.filter((id) => !input.blocked.has(id) && !input.trainedToday.has(id));
}

export type BallRefusal = "notFriend" | "postFirst" | "already" | "trained" | "night" | "full" | "off";

// What a pass needs, in order. Returns the reason to refuse, or null.
export function passRefusal(f: {
  self: boolean;
  friend: boolean;
  blocked: boolean;
  iTrained: boolean;
  passedToday: number;
  theyTrained: boolean;
  night: boolean;
  receivedToday: number;
  hasDevice: boolean;
}): BallRefusal | null {
  if (f.self || !f.friend || f.blocked) return "notFriend";
  if (!f.iTrained) return "postFirst";
  if (f.passedToday >= PASSES_PER_DAY) return "already";
  if (f.theyTrained) return "trained";
  if (f.night) return "night";
  if (f.receivedToday >= BALLS_RECEIVED_PER_DAY) return "full";
  if (!f.hasDevice) return "off";
  return null;
}

// The chain: `back` is who passed to whom going backward from a player
// (receiver to passer), `forward` passer to receiver. Counts players, each
// once, both ways from `me`, at most CHAIN_MAX steps each way.
export function chainSize(me: string, back: ReadonlyMap<string, string>, forward: ReadonlyMap<string, string>): number {
  const seen = new Set([me]);
  for (const map of [back, forward]) {
    let at = me;
    for (let i = 0; i < CHAIN_MAX; i++) {
      const next = map.get(at);
      if (!next || seen.has(next)) break;
      seen.add(next);
      at = next;
    }
  }
  return seen.size;
}
