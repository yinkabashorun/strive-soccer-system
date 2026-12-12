// WHO INVITED YOU? on the server (the rule and the words are in
// lib/elite/free-door.ts). A new player names the friend who brought them
// in, picked from search. It does exactly what joining with that friend's
// link does: a friend request (the search's own action, with its blocks,
// caps and refusals) and, once, referred_by, then the teammate count
// (squad-pass-server.ts countTeammate: it counts only once this player has
// a profile photo). Once only and only in a new account's first days, so
// nobody can move their credit around later.
import { createServiceClient } from "./supabase/server";
import type { Viewer } from "./session";
import { namesOf, type Tracker } from "./tracker-server";
import { requestFriendFromApp } from "./discovery-server";
import { countTeammate } from "./squad-pass-server";
import { INVITED_ALREADY, INVITED_LATE, invitedLine, referralOpen } from "./free-door";

export type InvitedAnswer = { ok: true; line: string } | { ok: false; error: string };

export async function nameInviter(input: { viewer: Viewer; tracker: Tracker; id: unknown; now?: number }): Promise<InvitedAnswer> {
  if (input.tracker.referred_by) return { ok: false, error: INVITED_ALREADY };
  if (!referralOpen(input.tracker.created_at, input.now ?? Date.now())) return { ok: false, error: INVITED_LATE };
  const asked = await requestFriendFromApp(input.viewer, input.id);
  if (!asked.ok) return asked;
  const admin = createServiceClient();
  if (!admin) return { ok: false, error: "That didn't go through. Try again." };
  const me = input.viewer.profile.id;
  const { data, error } = await admin
    .from("elite_trackers")
    .update({ referred_by: input.id as string })
    .eq("profile_id", me)
    .is("referred_by", null)
    .select("profile_id");
  if (error) return { ok: false, error: "That didn't go through. Try again." };
  if (!data || data.length === 0) return { ok: false, error: INVITED_ALREADY };
  await countTeammate(me).catch(() => undefined);
  const name = (await namesOf(admin, [input.id as string]).catch(() => new Map<string, string>())).get(input.id as string) ?? "Your friend";
  return { ok: true, line: invitedLine(name) };
}
