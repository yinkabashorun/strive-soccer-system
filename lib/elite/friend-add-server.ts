// WHO AN INVITE LINK IS FROM, on the server (the rule and the words:
// lib/elite/friend-add.ts and lib/elite/friend-link.ts). New friends come
// in by link only (Nov 30 2026): the typed @username lookup that lived
// here is gone.
//
// Nothing here makes anyone a friend, and nothing here sends a request:
// it only reads who a link is from. Called only by the GET of
// app/api/app/free/code, after its gate and its rate limit.
import { createServiceClient } from "./supabase/server";
import { clubByCode, inviteLandingFor, type Tracker } from "./tracker-server";
import { clubInvitePhoto } from "./club-photo-server";
import { friendRequestLine } from "./tracker";
import { clubAskWords, clubEntryOf } from "./official-teams";
import { teamEntryFor } from "./official-teams-server";
import { ADD_OFFLINE } from "./friend-add";
import { DOOR_OWN_CODE } from "./free-door";
import { INVITE_NOT_ONE, type AppInvite, type AskedInvite } from "./friend-link";

// What an invite link is, for the one screen that asks before anything is
// sent (mobile/app/friend/link.tsx): a teammate by first name and initials,
// exactly what the website shows a visitor on that link and no more (never
// a photo, never a last name), or a club by its name. Read only: the
// request itself is the door's own route, on the tap.
export async function inviteFor(tracker: Tracker, asked: AskedInvite): Promise<AppInvite> {
  if (asked.code === tracker.referral_code) return { ok: false, error: DOOR_OWN_CODE };
  const admin = createServiceClient();
  if (!admin) return { ok: false, error: ADD_OFFLINE };
  // as the door does for a typed code: a club's first, unless the link
  // said it is a teammate's
  if (asked.kind !== "friend") {
    const club = await clubByCode(admin, asked.code);
    if (club && !club.archived_at) {
      const photo = await clubInvitePhoto(admin, club.id).catch(() => null);
      const words = clubAskWords((await teamEntryFor(club.id).catch(() => null)) ?? clubEntryOf(club.kind === "coach"), club.name);
      return { ok: true, kind: "club", code: asked.code, id: club.id, name: club.name, body: words.line, button: words.button, photo };
    }
  }
  if (asked.kind !== "club") {
    const who = await inviteLandingFor(asked.code, null);
    if (who?.kind === "friend") {
      return { ok: true, kind: "friend", code: asked.code, first: who.first, initials: who.initials, body: friendRequestLine(who.first), photo: who.photo };
    }
  }
  return { ok: false, error: INVITE_NOT_ONE };
}
