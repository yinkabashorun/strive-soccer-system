// THE INVITE'S PREVIEW: what iMessage, Instagram and WhatsApp show under a
// player's invite link (Coach Yinka, Nov 30 2026, with a screenshot of his
// own invite: the link showed the website's old "Premium Player
// Development" card). The link now previews as the invite itself: who sent
// it, or which club, and the code. Pure, so the page's metadata and the
// picture say the same words (app/(join)/join/page.tsx, app/api/og/invite).
//
// Only a first name is ever said (the same the /join page already shows to
// anyone with the link), never a photo or a last name.

export type InvitePreviewFor =
  | { kind: "friend"; first: string }
  | { kind: "club"; name: string; players?: number }
  | null;

export type InvitePreview = {
  // the link's title, and the big words on the picture
  title: string;
  head: string;
  // the line under it
  description: string;
  // the code to type at the door, when there is one
  code: string | null;
};

export const INVITE_LINE = "Train, post it, and see who puts in more work.";
// A club's line (Coach Yinka, Dec 6 2026: "either join new club or ... show
// that 4+ players"): with 4 players or more it says how many are on it; with
// fewer it is a new club, so it never shows a weak "1 player".
export const CLUB_PLAYERS_SHOWN_FROM = 4;
export const CLUB_INVITE_LINE = "New club. Be one of the first in.";
export function clubInviteLine(players: number | undefined): string {
  return players !== undefined && players >= CLUB_PLAYERS_SHOWN_FROM ? `${players} players are already on it.` : CLUB_INVITE_LINE;
}

export function invitePreview(who: InvitePreviewFor, code: string | null): InvitePreview {
  if (who?.kind === "friend") {
    return { title: `${who.first} invited you to Strive Soccer`, head: `${who.first} invited you`, description: INVITE_LINE, code: null };
  }
  if (who?.kind === "club") {
    return { title: `Join ${who.name} on Strive Soccer`, head: `Join ${who.name}`, description: clubInviteLine(who.players), code };
  }
  return { title: "Join your friends on Strive Soccer", head: "Join your friends", description: INVITE_LINE, code: null };
}

// The picture's address: the same code the link carries, nothing else.
export function invitePreviewImage(input: { ref: string | null; club: string | null }): string {
  const q = new URLSearchParams();
  if (input.club) q.set("club", input.club);
  else if (input.ref) q.set("ref", input.ref);
  const s = q.toString();
  return `/api/og/invite${s ? `?${s}` : ""}`;
}
