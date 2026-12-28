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
//   - Push only, under the Friends switch. Any hour: Coach Yinka, Dec 28
//     2026, on the same kind of night limit for crew invites, "why tf would
//     u say never at night, who gaf", so the 9:30 PM to 7 AM refusal is
//     gone (a push sent at night still arrives quietly, notify.ts).
//   - Only friends who can get the push are listed (a phone or browser on
//     file and the Friends switch on), so a tap never dead-ends.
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
  failed: "That pass didn't go through. Try again.",
  // the screen after every finished session and every post (Dec 27 2026,
  // Coach Yinka: "after every session completed you should be prompted to
  // pass the ball to a teammate")
  promptHead: "Who's next?",
  promptLine: "Pick one friend who hasn't trained yet. Your friend gets the ball and goes next.",
  notNow: "Not now",
  pickFirst: "Pick a friend",
  keepGoing: "Keep going",
  you: "You",
  // the card on Friends
  cardTurn: "Your turn",
  cardTurnLine: "Post a session, then pass it on.",
  startTraining: "Start training",
  cardPassTitle: "Your turn to pass",
  cardPassLine: "You trained today. Pick a friend who hasn't.",
  passButton: "Pass the ball",
  ballPassed: "Ball passed",
} as const;

// The big button once a face is picked.
export function passToLabel(first: string): string {
  return `Pass to ${first}`;
}
// The headline once the pass went through.
export function hasBallHead(first: string): string {
  return `${first} has the ball`;
}
// On the card when a friend passed you the ball and you already trained.
export function passedFromLine(first: string): string {
  return `${first} passed it to you. Keep it moving.`;
}

// Shown under the head once the pass went through, then the screen moves on.
export function hasItNowLine(first: string): string {
  return `${first} has the ball now.`;
}

export function hasBallTitle(first: string): string {
  return `${first} passed you the ball`;
}
export function passedToLine(first: string, holder?: string): string {
  return holder && holder !== first
    ? `You passed it to ${first}. ${first} passed it to ${holder}.`
    : `You passed the ball to ${first}.`;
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
// A player in today's chain, in order from the first passer to whoever has
// the ball now. `you` marks the signed-in player, `holder` the last one.
export type BallChainPerson = BallFriend & { you: boolean; holder: boolean };
// The most faces drawn in the chain strip (the count still covers them all).
export const CHAIN_SHOWN = 12;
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
  // the chain itself, first passer to holder (optional: older servers
  // never sent it, builds 28 to 31 never read it)
  chainPeople?: BallChainPerson[];
};

// Who can get the ball: friends, not blocked either way, no training today.
export function passable(input: { friends: readonly string[]; blocked: ReadonlySet<string>; trainedToday: ReadonlySet<string> }): string[] {
  return input.friends.filter((id) => !input.blocked.has(id) && !input.trainedToday.has(id));
}

export type BallRefusal = "notFriend" | "postFirst" | "already" | "trained" | "full" | "off";

// What a pass needs, in order. Returns the reason to refuse, or null.
export function passRefusal(f: {
  self: boolean;
  friend: boolean;
  blocked: boolean;
  iTrained: boolean;
  passedToday: number;
  theyTrained: boolean;
  receivedToday: number;
  hasDevice: boolean;
}): BallRefusal | null {
  if (f.self || !f.friend || f.blocked) return "notFriend";
  if (!f.iTrained) return "postFirst";
  if (f.passedToday >= PASSES_PER_DAY) return "already";
  if (f.theyTrained) return "trained";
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

// The chain as an ordered list of ids: walk back from `me` to the first
// passer, then forward to whoever has the ball now. Each player once, at
// most CHAIN_MAX steps each way.
export function chainOrder(me: string, back: ReadonlyMap<string, string>, forward: ReadonlyMap<string, string>): string[] {
  const seen = new Set([me]);
  const before: string[] = [];
  let at = me;
  for (let i = 0; i < CHAIN_MAX; i++) {
    const next = back.get(at);
    if (!next || seen.has(next)) break;
    seen.add(next);
    before.unshift(next);
    at = next;
  }
  const after: string[] = [];
  at = me;
  for (let i = 0; i < CHAIN_MAX; i++) {
    const next = forward.get(at);
    if (!next || seen.has(next)) break;
    seen.add(next);
    after.push(next);
    at = next;
  }
  return [...before, me, ...after];
}

// The faces drawn: at most `max`, always ending on the holder, and keeping
// `me` in view when the chain is longer than that.
export function chainWindow(ids: readonly string[], me: string, max = CHAIN_SHOWN): string[] {
  if (ids.length <= max) return [...ids];
  const i = ids.indexOf(me);
  if (i < 0 || ids.length - i <= max) return ids.slice(ids.length - max);
  return ids.slice(i, i + max);
}

// Marks who is who once the faces are known. A chain of one is no chain.
export function chainPeopleOf(ids: readonly string[], me: string, faces: ReadonlyMap<string, BallFriend>): BallChainPerson[] {
  if (ids.length < 2) return [];
  const holder = ids[ids.length - 1];
  return ids.flatMap((id) => {
    const f = faces.get(id);
    return f ? [{ ...f, you: id === me, holder: id === holder }] : [];
  });
}

// After a pass on the phone, before the server is read again: the new
// holder joins the end of the chain.
export function chainAfterPass(people: readonly BallChainPerson[], me: BallFriend, to: BallFriend): BallChainPerson[] {
  const base = people.length ? people.map((p) => ({ ...p, holder: false })) : [{ ...me, you: true, holder: false }];
  return [...base.filter((p) => p.id !== to.id), { ...to, you: false, holder: true }];
}
