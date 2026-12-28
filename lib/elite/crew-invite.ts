// CREW INVITES (120, Dec 28 2026). Coach Yinka: "make it 100x more
// aesthetic and Instagram level and simple, less friction to invite people
// to your crew." His calls, final:
//   * ANY member of a crew can invite their ACCEPTED FRIENDS.
//   * An invited friend joins with ONE TAP: no captain approval.
//   * Anyone else (a stranger with the code or the link) still asks the
//     captain, as before (tracker-server.ts requestClub, 073).
//   * Crews only: an official team (103) never takes an invite.
//   * The invited friend hears once: "<First> added you to <Crew>".
//
// Pure: the rules and the words, shared with the phone ("@shared/crew-
// invite"). The reads and writes are crew-invite-server.ts.
import { fmtDuration } from "./time-trained";

// ---- Who may invite whom ----------------------------------------------------

export type InviteRefusal =
  | "not_a_crew" // an official team, or no such crew
  | "ended"
  | "not_member" // only a member of the crew invites to it
  | "not_friend" // only an accepted friend can be invited
  | "blocked" // a block either way
  | "kid" // a kid account (116) is never in a crew
  | "in_crew" // already on it
  | "too_many" // the friend is on 3 crews
  | "full" // the crew holds 30
  | "removed" // the captain took the friend off this crew (071)
  | "on_a_team";

export function inviteRefusal(input: {
  crew: boolean;
  ended: boolean;
  inviterMember: boolean;
  friends: boolean;
  blocked: boolean;
  kid: boolean;
  inviteeMember: boolean;
  join: "ok" | "already" | "too_many" | "full" | "archived" | "removed" | "on_a_team";
}): InviteRefusal | null {
  if (!input.crew) return "not_a_crew";
  if (input.ended || input.join === "archived") return "ended";
  if (!input.inviterMember) return "not_member";
  if (input.kid) return "kid";
  if (input.blocked) return "blocked";
  if (!input.friends) return "not_friend";
  if (input.inviteeMember || input.join === "already") return "in_crew";
  if (input.join !== "ok") return input.join;
  return null;
}

// What the inviter reads when a friend cannot be invited. The friend is
// named; nothing says why a block is there.
export function inviteRefusedLine(r: InviteRefusal, first: string): string {
  switch (r) {
    case "in_crew":
      return `${first} is already in the crew.`;
    case "too_many":
      return `${first} is in 3 crews already.`;
    case "full":
      return "Your crew is full. A crew holds 30 players.";
    case "on_a_team":
      return `${first} can't join a crew right now.`;
    case "ended":
      return "This crew has ended.";
    case "not_member":
      return "Only players in the crew can invite to it.";
    case "not_a_crew":
      return "Teams don't take invites. Send the team's code instead.";
    default:
      return `You can't invite ${first} to this crew.`;
  }
}

// ---- Joining from an invite -------------------------------------------------

// The one tap is a join only while the invite still stands: the crew has
// not ended, the friend who invited is still in it, and nothing was
// already done with it. Anything else is not an instant join (the screen
// says so, and the crew's code can still ask the captain).
export type InviteJoin = "join" | "gone" | "joined";
export function inviteJoinState(input: { exists: boolean; accepted: boolean; ended: boolean; inviterStillIn: boolean; blocked: boolean }): InviteJoin {
  if (!input.exists) return "gone";
  if (input.accepted) return "joined";
  if (input.ended || !input.inviterStillIn || input.blocked) return "gone";
  return "join";
}

// ---- The inviter's list -----------------------------------------------------

export type InviteRowState = "invite" | "invited" | "in";
export type InviteFriendRow = { id: string; name: string; initials: string; photo: string | null; state: InviteRowState };

// Friends first who can still be invited, then the ones invited, then the
// ones already in the crew; each group by name.
export function inviteRows(friends: readonly Omit<InviteFriendRow, "state">[], members: ReadonlySet<string>, invited: ReadonlySet<string>): InviteFriendRow[] {
  const order: Record<InviteRowState, number> = { invite: 0, invited: 1, in: 2 };
  return friends
    .map((f) => ({ ...f, state: (members.has(f.id) ? "in" : invited.has(f.id) ? "invited" : "invite") as InviteRowState }))
    .sort((a, b) => order[a.state] - order[b.state] || a.name.localeCompare(b.name));
}

// The search box shows once the list is long enough to need one.
export const INVITE_SEARCH_FROM = 8;
export function matchesSearch(name: string, q: string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return name.toLowerCase().split(/\s+/).some((w) => w.startsWith(s)) || name.toLowerCase().includes(s);
}

// ---- The crew, as an invite shows it ---------------------------------------

export const INVITE_FACES_MAX = 6;

// "12 players · 14h 20m this week" (nothing about time when the crew has
// trained nothing yet this week: a number that is only ever there, never
// a zero).
export function crewStatLine(players: number, weekMinutes: number): string {
  const p = players === 1 ? "1 player" : `${Math.max(0, players)} players`;
  return weekMinutes > 0 ? `${p} · ${fmtDuration(weekMinutes)} this week` : p;
}

// ---- The words --------------------------------------------------------------

export const CREW_INVITE_WORDS = {
  button: "Invite",
  title: "Invite to the crew",
  friendsEyebrow: "Your friends",
  friendsNone: "Add friends first. Once a friend accepts your request, your friend shows up here.",
  friendsAllIn: "Every friend you have is already in the crew.",
  search: "Search your friends",
  invite: "Invite",
  invited: "Invited",
  inCrew: "In the crew",
  storyEyebrow: "Share to your story",
  story: "Share to Instagram story",
  save: "Save to Photos",
  saved: "Saved to Photos.",
  linkEyebrow: "Send a link",
  link: "Send the crew's link",
  linkLine: "Anyone with the link asks your captain to join. Friends you invite join with one tap.",
  notReady: "Crew invites aren't switched on yet. Send the crew's link instead.",
} as const;

export const CREW_JOIN_WORDS = {
  eyebrow: "You're invited",
  invitedBy: (first: string) => `${first} added you to the crew.`,
  join: (crew: string) => `Join ${crew}`,
  notNow: "Not now",
  joined: (crew: string) => `You're in ${crew}.`,
  open: "Open the crew",
  gone: "This invite isn't there anymore. Ask for the crew's link to join.",
} as const;

// The card a player shares to a story: the crew's own words.
export function storyHeadline(crew: string): string {
  return `Join ${crew} on Strive Soccer`;
}

// The push to the invited friend (lib/elite/notices.ts crewInviteNotice).
export function crewInviteTitle(first: string, crew: string): string {
  return `${first} added you to ${crew}`;
}
export const CREW_INVITE_BODY = "One tap and you're in the crew.";
