// Pass the ball: the server half (rules and words in ball.ts). Who is
// acting always comes from the session (ball-actions.ts); this file is
// handed the service client and the ids.
import { notifyProfile } from "./notify";
import { ballPassNotice, topicIsOff } from "./notices";
import { isPushConfigured } from "./push";
import { isNativePushConfigured } from "./apns";
import { claimOutcome } from "./announce";
import { noticeName } from "./free-notices";
import { avatarsOf, blocksWith, friendIdsOf, namesOf, type Admin } from "./tracker-server";
import {
  BALL_REF_PREFIX,
  BALL_WORDS,
  ballFullLine,
  ballOffLine,
  ballRef,
  chainOrder,
  chainPeopleOf,
  chainSize,
  chainWindow,
  passRefusal,
  passable,
  passerOfRef,
  type BallFriend,
  type BallView,
} from "./ball";

type Pass = { passer: string; receiver: string; at: string };

// Every account in `ids` that logged training or gym today (a removed post
// does not count). Null on a failed read, so nobody is listed on a guess.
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

// Every pass made today, oldest first.
async function passesToday(admin: Admin, today: string): Promise<Pass[]> {
  const { data } = await admin
    .from("elite_free_notices")
    .select("profile_id, ref, sent_at")
    .eq("kind", "friend_post")
    .eq("ny_date", today)
    .like("ref", `${BALL_REF_PREFIX}%`)
    .order("sent_at")
    .limit(5000);
  const out: Pass[] = [];
  for (const r of (data as { profile_id: string; ref: string; sent_at: string }[] | null) ?? []) {
    const passer = passerOfRef(r.ref);
    if (passer) out.push({ passer, receiver: r.profile_id, at: r.sent_at });
  }
  return out;
}

// Of `ids`, the accounts a ball can reach: a browser or a phone on file and
// the Friends switch on. Three reads for the whole list, never one per
// friend. Null on a failed read (nobody is listed on a guess).
export async function reachable(admin: Admin, ids: string[]): Promise<Set<string> | null> {
  const out = new Set<string>();
  if (!ids.length || (!isPushConfigured() && !isNativePushConfigured())) return out;
  const withDevice = new Set<string>();
  const off = new Map<string, unknown>();
  for (let i = 0; i < ids.length; i += 200) {
    const part = ids.slice(i, i + 200);
    const [web, phone, prof] = await Promise.all([
      admin.from("elite_push_subscriptions").select("profile_id").in("profile_id", part).limit(5000),
      admin.from("elite_native_push_tokens").select("profile_id").in("profile_id", part).limit(5000),
      admin.from("elite_profiles").select("id, notify_off").in("id", part),
    ]);
    if (web.error || phone.error || prof.error) return null;
    for (const r of [...((web.data as { profile_id: string }[] | null) ?? []), ...((phone.data as { profile_id: string }[] | null) ?? [])]) withDevice.add(r.profile_id);
    for (const r of (prof.data as { id: string; notify_off: unknown }[] | null) ?? []) off.set(r.id, r.notify_off);
  }
  for (const id of ids) {
    const o = off.get(id);
    if (withDevice.has(id) && !topicIsOff(Array.isArray(o) ? (o as string[]) : [], "friends")) out.add(id);
  }
  return out;
}

async function faces(admin: Admin, ids: string[]): Promise<Map<string, BallFriend>> {
  const [names, photos] = await Promise.all([namesOf(admin, ids), avatarsOf(admin, ids)]);
  const out = new Map<string, BallFriend>();
  for (const id of ids) {
    const name = names.get(id);
    if (name) out.set(id, { id, name, photo: photos.get(id) ?? null });
  }
  return out;
}

export async function ballViewFor(admin: Admin, me: string, today: string): Promise<BallView> {
  const [friends, passes] = await Promise.all([friendIdsOf(admin, me), passesToday(admin, today)]);
  const back = new Map<string, string>();
  const forward = new Map<string, string>();
  for (const p of passes) {
    if (!back.has(p.receiver)) back.set(p.receiver, p.passer); // the first ball each got
    if (!forward.has(p.passer)) forward.set(p.passer, p.receiver);
  }
  const fromId = back.get(me) ?? null;
  const toId = forward.get(me) ?? null;
  const trained = friends.length ? await trainedToday(admin, [me, ...friends], today) : await trainedToday(admin, [me], today);
  const iTrained = trained?.has(me) ?? false;
  const canPass = iTrained && !toId;
  let list: string[] = [];
  if (canPass && trained && friends.length) {
    const blocks = await blocksWith(admin, me, friends);
    const blocked = new Set(blocks.flatMap((b) => [b.blocker, b.blocked]).filter((id) => id !== me));
    const open = passable({ friends, blocked, trainedToday: trained });
    const reach = await reachable(admin, open);
    list = reach ? open.filter((id) => reach.has(id)) : [];
  }
  // today's chain, first passer to holder; anyone blocked either way with
  // me is left out of the faces (still counted)
  let chainIds = chainWindow(chainOrder(me, back, forward), me);
  if (chainIds.length > 1) {
    const others = chainIds.filter((id) => id !== me);
    const blocks = await blocksWith(admin, me, others);
    const hidden = new Set(blocks.flatMap((b) => [b.blocker, b.blocked]).filter((id) => id !== me));
    chainIds = chainIds.filter((id) => !hidden.has(id));
  }
  const known = await faces(admin, [...new Set([...list, ...chainIds, ...(fromId ? [fromId] : []), ...(toId ? [toId] : [])])]);
  return {
    from: fromId ? known.get(fromId) ?? null : null,
    canPass,
    passedTo: toId ? known.get(toId) ?? null : null,
    friends: list
      .map((id) => known.get(id))
      .filter((f): f is BallFriend => Boolean(f))
      .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
    chain: chainSize(me, back, forward),
    chainPeople: chainPeopleOf(chainIds, me, known),
  };
}

export type PassResult = { ok: true } | { ok: false; error: string };

export async function passBall(admin: Admin, me: string, to: string, today: string): Promise<PassResult> {
  const fail = (error: string): PassResult => ({ ok: false, error });
  try {
    const friends = await friendIdsOf(admin, me);
    const friend = friends.includes(to) && me !== to;
    const [blocks, trained, passes, device, names] = await Promise.all([
      friend ? blocksWith(admin, me, [to]) : Promise.resolve([]),
      trainedToday(admin, friend ? [me, to] : [me], today),
      passesToday(admin, today),
      friend ? reachable(admin, [to]).then((r) => r?.has(to) ?? false) : Promise.resolve(false),
      namesOf(admin, [me, to]),
    ]);
    const first = names.get(to) ? noticeName(names.get(to)!) : "Your friend";
    const why = passRefusal({
      self: me === to,
      friend,
      blocked: blocks.length > 0,
      iTrained: trained?.has(me) ?? false,
      passedToday: passes.filter((p) => p.passer === me).length,
      theyTrained: trained === null || trained.has(to),
      receivedToday: passes.filter((p) => p.receiver === to).length,
      hasDevice: device,
    });
    if (why === "off") return fail(ballOffLine(first));
    if (why === "full") return fail(ballFullLine(first));
    if (why) return fail(BALL_WORDS[why]);
    const { error } = await admin
      .from("elite_free_notices")
      .insert({ profile_id: to, kind: "friend_post", ny_date: today, ref: ballRef(me), sent_on: today });
    const claimed = claimOutcome(error);
    if (claimed === "already") return fail(BALL_WORDS.already);
    if (claimed !== "claimed") return fail(BALL_WORDS.failed);
    const res = await notifyProfile(to, ballPassNotice({ first: noticeName(names.get(me) ?? ""), fromId: me, nyDate: today, to }));
    if (res.pushed === 0) {
      // nothing reached a phone: take the pass back so another friend can get it
      await admin.from("elite_free_notices").delete().eq("profile_id", to).eq("kind", "friend_post").eq("ny_date", today).eq("ref", ballRef(me));
      return fail(ballOffLine(first));
    }
    return { ok: true };
  } catch {
    return fail(BALL_WORDS.failed);
  }
}
