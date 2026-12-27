// Nudge a friend: the server half (rules and words in nudge.ts). Who is
// acting always comes from the session (nudge-actions.ts); this file is
// handed the service client and the ids.
import type { SupabaseClient } from "@supabase/supabase-js";
import { notifyProfile, topicsOff } from "./notify";
import { nudgeNotice, topicIsOff } from "./notices";
import { isPushConfigured } from "./push";
import { isNativePushConfigured } from "./apns";
import { claimOutcome } from "./announce";
import { isQuietTime, noticeName, nyClock } from "./free-notices";
import { avatarsOf, blocksWith, friendIdsOf, namesOf, type Admin } from "./tracker-server";
import {
  NUDGE_REF_PREFIX,
  NUDGE_WORDS,
  nudgeAlreadyLine,
  nudgeFullLine,
  nudgeOffLine,
  nudgeRef,
  nudgeRefusal,
  nudgeable,
  type NudgeView,
} from "./nudge";

// Every account in `ids` that logged any training or gym today (a removed
// post does not count). On a failed read: everyone, so nobody is listed
// or nudged on a guess.
async function trainedToday(admin: Admin, ids: string[], today: string): Promise<Set<string> | null> {
  const out = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await admin
      .from("elite_training_logs")
      .select("profile_id")
      .in("profile_id", ids.slice(i, i + 200))
      .eq("trained_on", today)
      .is("removed_at", null)
      .limit(1000);
    if (error) return null;
    for (const r of (data as { profile_id: string }[] | null) ?? []) out.add(r.profile_id);
  }
  return out;
}

async function sentBy(admin: Admin, senderId: string, today: string): Promise<{ count: number; to: Set<string> }> {
  const { data } = await admin
    .from("elite_free_notices")
    .select("profile_id")
    .eq("kind", "friend_post")
    .eq("ny_date", today)
    .eq("ref", nudgeRef(senderId))
    .limit(500);
  const to = new Set(((data as { profile_id: string }[] | null) ?? []).map((r) => r.profile_id));
  return { count: to.size, to };
}

async function receivedBy(admin: Admin, profileId: string, today: string): Promise<number> {
  const { count } = await admin
    .from("elite_free_notices")
    .select("profile_id", { count: "exact", head: true })
    .eq("profile_id", profileId)
    .eq("kind", "friend_post")
    .eq("ny_date", today)
    .like("ref", `${NUDGE_REF_PREFIX}%`);
  return count ?? 0;
}

async function hasDevice(admin: Admin, profileId: string): Promise<boolean> {
  if (!isPushConfigured() && !isNativePushConfigured()) return false;
  const [{ count: web }, { count: phone }] = await Promise.all([
    admin.from("elite_push_subscriptions").select("profile_id", { count: "exact", head: true }).eq("profile_id", profileId),
    admin.from("elite_native_push_tokens").select("profile_id", { count: "exact", head: true }).eq("profile_id", profileId),
  ]);
  if ((web ?? 0) + (phone ?? 0) === 0) return false;
  return !topicIsOff(await topicsOff(admin as unknown as SupabaseClient, profileId), "friends");
}

// The friends this player can nudge right now, with who they already
// nudged today.
export async function nudgeViewFor(admin: Admin, me: string, today: string): Promise<NudgeView> {
  const friends = await friendIdsOf(admin, me);
  if (friends.length === 0) return { friends: [], sentToday: 0 };
  const [blocks, trained, sent] = await Promise.all([blocksWith(admin, me, friends), trainedToday(admin, friends, today), sentBy(admin, me, today)]);
  if (!trained) return { friends: [], sentToday: sent.count };
  const blocked = new Set(blocks.flatMap((b) => [b.blocker, b.blocked]).filter((id) => id !== me));
  const ids = nudgeable({ friends, blocked, trainedToday: trained });
  const [names, photos] = await Promise.all([namesOf(admin, ids), avatarsOf(admin, ids)]);
  const list = ids
    .map((id) => ({ id, name: names.get(id) ?? "", photo: photos.get(id) ?? null, nudged: sent.to.has(id) }))
    .filter((f) => f.name)
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  return { friends: list, sentToday: sent.count };
}

export type NudgeResult = { ok: true } | { ok: false; error: string };

export async function sendNudge(admin: Admin, me: string, to: string, today: string, now: Date = new Date()): Promise<NudgeResult> {
  const fail = (error: string): NudgeResult => ({ ok: false, error });
  try {
    const friends = await friendIdsOf(admin, me);
    const friend = friends.includes(to);
    const [blocks, trained, sent, received, device, names] = await Promise.all([
      friend ? blocksWith(admin, me, [to]) : Promise.resolve([]),
      friend ? trainedToday(admin, [to], today) : Promise.resolve(new Set<string>()),
      sentBy(admin, me, today),
      friend ? receivedBy(admin, to, today) : Promise.resolve(0),
      friend ? hasDevice(admin, to) : Promise.resolve(false),
      namesOf(admin, [me, to]),
    ]);
    const first = names.get(to) ? noticeName(names.get(to)!) : "Your friend";
    if (sent.to.has(to)) return fail(nudgeAlreadyLine(first));
    const why = nudgeRefusal({
      self: me === to,
      friend,
      blocked: blocks.length > 0,
      trained: trained === null || trained.has(to),
      night: isQuietTime(nyClock(now)),
      sentToday: sent.count,
      receivedToday: received,
      hasDevice: device,
    });
    if (why === "off") return fail(nudgeOffLine(first));
    if (why === "full") return fail(nudgeFullLine(first));
    if (why) return fail(NUDGE_WORDS[why]);
    const { error } = await admin
      .from("elite_free_notices")
      .insert({ profile_id: to, kind: "friend_post", ny_date: today, ref: nudgeRef(me), sent_on: today });
    const claimed = claimOutcome(error);
    if (claimed === "already") return fail(nudgeAlreadyLine(first));
    if (claimed !== "claimed") return fail(NUDGE_WORDS.failed);
    const res = await notifyProfile(to, nudgeNotice({ first: noticeName(names.get(me) ?? ""), fromId: me, nyDate: today, to }));
    if (res.pushed === 0) {
      // nothing reached a phone: give the nudge back so it can be sent again
      await admin.from("elite_free_notices").delete().eq("profile_id", to).eq("kind", "friend_post").eq("ny_date", today).eq("ref", nudgeRef(me));
      return fail(nudgeOffLine(first));
    }
    return { ok: true };
  } catch {
    return fail(NUDGE_WORDS.failed);
  }
}
