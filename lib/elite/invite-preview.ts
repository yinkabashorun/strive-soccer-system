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
  | { kind: "club"; name: string }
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
export const CLUB_INVITE_LINE = "Your club trains together here.";

export function invitePreview(who: InvitePreviewFor, code: string | null): InvitePreview {
  if (who?.kind === "friend") {
    return { title: `${who.first} invited you to Strive Soccer`, head: `${who.first} invited you`, description: INVITE_LINE, code };
  }
  if (who?.kind === "club") {
    return { title: `Join ${who.name} on Strive Soccer`, head: `Join ${who.name}`, description: CLUB_INVITE_LINE, code };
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
