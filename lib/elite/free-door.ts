// THE DOOR (Coach Yinka, Nov 26 2026: "yes 1 is great", "clubs at the
// door"): the one screen a NEW free account in the iPhone app meets right
// after its photo, before anything else is asked.
//
//   "Have a code from a teammate or a club?"
//
// Why it exists: a link opens the website, not the app, so a player who
// was invited has nothing to tap inside the app. The invite carries a code
// to type instead (a teammate's own code, or a club's). And the free app
// is empty with no friends, so the player who was invited should reach
// their friends first and be asked about their game later.
//
//   a real code   asks the way the website's link does: a teammate gets a
//                 friend request to accept (072), a club's captain gets a
//                 request to let the player in (073). Then the player goes
//                 STRAIGHT to the free app.
//   no code       the same, since Dec 1 2026: every free account is in the
//                 free app the moment it exists (lib/elite/free-intake.ts
//                 freeStage), and the quiz and the offer wait behind the
//                 Train tab's Strive Elite cover (lib/elite/upgrade-card.ts).
//                 The door's screen is no longer on the way in; a code is
//                 typed from Friends (app/friend/code.tsx) or Clubs.
//
// The server decides who skips (migration 090: one mark on the free
// account's own row, written only in the same call that accepted a real
// code; lib/elite/free-door-server.ts). Until 090 is applied a code still
// asks, and nobody skips.
//
// Pure, and shared with the phone ("@shared/free-door").
import { cleanReferralCode } from "./tracker";
import { pickLine, seedDay } from "./voice";

export const DOOR_TITLE = "Have a code from a teammate or a club?";
export const DOOR_BODY = "Type the code and you go straight to your friends. It is in the invite your teammate or your captain sent you.";
export const DOOR_FIELD = "Code from a teammate or a club";
export const DOOR_PLACEHOLDER = "Code";
export const DOOR_USE = "Use my code";
export const DOOR_NO_CODE = "I don't have a code";
// after a code that asked: the small line over what it did, and where the
// one button goes
export const DOOR_WORKED = "Your code worked";
export const DOOR_TO_FRIENDS = "Go to my friends";
export const DOOR_KEEP_GOING = "Keep going";

export const DOOR_NOT_A_CODE = "That is not a code. A code is 8 letters and numbers, like the one in your invite.";
export const DOOR_NO_MATCH = "That code did not match a teammate or a club. Check it and try again.";
export const DOOR_OWN_CODE = "That is your own code. Send it to a teammate, and type the one a teammate sent you here.";

// What a typed or pasted code is. A pasted link (or the whole invite, link
// included) says which kind it is: ?ref= is a teammate's, ?club= a club's.
// A bare code says nothing, so the server tries both.
export type DoorCode = { code: string; kind: "friend" | "club" | null };

export function doorCodeFrom(raw: unknown): DoorCode | null {
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  if (!text || text.length > 600) return null;
  const club = cleanReferralCode(/[?&]club=([A-Za-z0-9]+)/.exec(text)?.[1]);
  if (club) return { code: club, kind: "club" };
  const ref = cleanReferralCode(/[?&]ref=([A-Za-z0-9]+)/.exec(text)?.[1]);
  if (ref) return { code: ref, kind: "friend" };
  // a whole invite pasted with no link in it: the code after "code:"
  const said = cleanReferralCode(/\bcode:\s*([A-Za-z0-9]+)/i.exec(text)?.[1]);
  if (said) return { code: said, kind: /\b(club|crew) code:/i.test(text) ? "club" : null };
  const bare = cleanReferralCode(text);
  return bare ? { code: bare, kind: null } : null;
}

// What a player sends a teammate: one line and the link (Dec 30 2026,
// Coach Yinka: a code in a friend invite "is weird"). The link carries the
// code (?ref=), so pasting the whole invite at the door still works, and a
// new player names who invited them on "Who invited you?". (A club's invite is clubShareText, lib/elite/club-app.ts,
// the same shape.)
//
// The first line is in the app's voice and rotates (the voice guide, moment
// 6), held still by the code and the New York day; the link never changes,
// because the door reads the code out of it (doorCodeFrom).
export const FRIEND_SHARE_FIRST_LINES: readonly string[] = [
  "Bet you can't outwork me this week. Get on Strive Soccer.",
  "Let's grind on Strive Soccer.",
  "I'm locked in on Strive Soccer. You in?",
];
export function friendShareText(input: { code: string; link: string; day?: string }): string {
  const first = pickLine(FRIEND_SHARE_FIRST_LINES, `invite:${input.code}:${input.day ?? seedDay()}`);
  return `${first}\n${input.link}`;
}

// What the door answers.
//   skipped   the server let this player past the quiz (090): the free app
//             is next. false: the code asked, and the quiz comes next as it
//             always did.
export type DoorAnswer =
  | { ok: true; kind: "friend" | "club"; line: string; skipped: boolean }
  | { ok: false; error: string };

// The target a player who skipped the quiz trains toward until they set
// their own: the in-season row of the coaches' own table (Coach Yinka,
// Nov 18 2026: "in season 4 extra hours a week"). Never a number made up
// here: the caller reads the table (recommendation(table, DOOR_SEASON)).
export const DOOR_SEASON = "in_season" as const;

// WHO BROUGHT THEM IN (Coach Yinka Dec 1 2026, "yes do the fix"). An iPhone
// does not carry a link through an install, so a friend who tapped the
// invite, installed the app and joined there arrives with nobody named as
// who sent them, and would never count toward the earned month. For a new
// account's first days a quiet row on Friends, "Got a code from a
// friend?", opens the code screen; the code there names who sent them,
// once. After that window a code only adds a friend.
export const REFERRAL_WINDOW_DAYS = 7;
export function referralOpen(createdAt: string | null | undefined, now: number): boolean {
  const t = createdAt ? new Date(createdAt).getTime() : NaN;
  return Number.isFinite(t) && now - t < REFERRAL_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}
export const CODE_ROW = "Got a code from a friend?";
export const CODE_ROW_NOT_NOW = "Not now";

// WHO INVITED YOU? (Coach Yinka, Dec 12 2026: "How can we make it so the
// players actually get credited", then "Yes I like it"). Of 183 accounts
// made in the week after launch only 33 named who brought them: an iPhone
// drops the invite link through the App Store install, and the quiet
// "Got a code from a friend?" row on Friends was easy to miss. So a new
// player is asked once, on its own screen, the first time Friends opens in
// their first days: search the friend by name or @username and tap them,
// or paste the code from the invite, or skip. Naming a friend is the same
// as joining with that friend's link: the friend gets a request and counts
// toward their 24-hour level once this player has a profile photo
// (squad-pass.ts). Once only, inside REFERRAL_WINDOW_DAYS, never yourself.
export const INVITED_TITLE = "Who invited you?";
export const INVITED_BODY = "Find the friend who sent you Strive Soccer. They get the credit for bringing you in.";
export const INVITED_PLACEHOLDER = "Search a name or @username";
export const INVITED_PICK = "Invited me";
export const INVITED_CODE = "Paste the code from my invite";
export const INVITED_SKIP = "Nobody invited me";
export const INVITED_SKIP_SHORT = "Skip";
export const INVITED_DONE = "Done";
export const INVITED_ALREADY = "You already named who invited you.";
export const INVITED_LATE = "It's been more than 7 days since you joined. Add your friend from search instead.";
export function invitedLine(name: string): string {
  return `${name} gets the credit for bringing you in.`;
}
