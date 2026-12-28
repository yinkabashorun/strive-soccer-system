// THE SOCIAL BATCH (122), the server half. The pure rules and the words are
// in lib/elite/social-batch.ts. NOT server actions: every function here is
// handed the signed-in account's id by a route that took it from the
// session, never from the browser, and only then uses the service client.
//
// FAILS SOFT until 122 is applied: a missing table or column reads as no
// video, no pins, no shares and no friend tags, and writing one says the
// feature is not ready yet. Kid accounts (116) are left out of every read
// that names another player, and every route here is outside KID_ROUTES.
import { createServiceClient } from "./supabase/server";
import { everyRow } from "./supabase/every-row";
import { openPostsAmong } from "./discovery-read";
import {
  POST_COLUMNS,
  avatarsOf,
  blocksWith,
  clubmatesOf,
  friendIdsOf,
  kidIdsAmong,
  namesOf,
  reportedBy,
  signPhotos,
  type Admin,
} from "./tracker-server";
import {
  POST_BUCKET,
  POST_URL_SECONDS,
  audienceOf,
  blockedEitherWay,
  firstNameOf,
  initialsOf,
  mayViewProfilePhoto,
  reachesClubs,
  type Kind,
  type PhotoViewer,
  type PostRow,
} from "./tracker";
import { countsOnBoards, type Proof } from "./training-clock";
import {
  PINS_MAX,
  POST_VIDEO_MAX_BYTES,
  cleanFriendTags,
  isTrainingNow,
  mentionHandles,
  monthBounds,
  monthRecap,
  ownsPostVideoPath,
  postVideoPath,
  recapMonthFor,
  withNames,
  type MonthRecap,
} from "./social-batch";

type Admin_ = Admin;

// The table or column is not there yet (122 not applied).
export function missingSocialBatch(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    ["42P01", "42703", "PGRST205", "PGRST204", "PGRST200"].includes(error.code ?? "") ||
    /video_path|friend_tag|elite_(post_pins|crew_shared_posts)/i.test(error.message ?? "")
  );
}

// ---- 1. Training now ---------------------------------------------------------

// Which of these friends have a clock running right now (089): heard
// start, under the cap. Never a kid, never across a block (a block ends the
// friendship, and the caller passes friends only, but a block is read
// again here so a stale list can never show one).
export async function trainingNowAmong(admin: Admin_, viewerId: string, friendIds: readonly string[], nowMs = Date.now()): Promise<Set<string>> {
  const out = new Set<string>();
  const ids = [...new Set(friendIds)].filter((x) => x !== viewerId);
  if (ids.length === 0) return out;
  try {
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await admin
        .from("elite_training_clocks")
        .select("profile_id, seen_at, ago_seconds")
        .in("profile_id", ids.slice(i, i + 200));
      if (error) return new Set();
      for (const r of (data as { profile_id: string; seen_at: string; ago_seconds: number }[] | null) ?? []) {
        if (isTrainingNow(r, nowMs)) out.add(r.profile_id);
      }
    }
    if (out.size === 0) return out;
    const [blocks, kids] = await Promise.all([blocksWith(admin, viewerId, [...out]), kidIdsAmong(admin, [...out])]);
    for (const id of [...out]) if (blockedEitherWay(blocks, viewerId, id) || kids.has(id)) out.delete(id);
  } catch {
    return new Set();
  }
  return out;
}

// ---- 2. Video posts -------------------------------------------------------------

// The video column is there (122). Asked before an upload is handed out,
// so nobody films a clip the post could never keep.
export async function videoPostsReady(admin: Admin_): Promise<boolean> {
  const { error } = await admin.from("elite_training_logs").select("video_path").limit(1);
  return !error;
}

// A place for one video in the player's own folder, and a one-time
// address the phone sends the file to. The bucket takes mp4 and mov (078).
export async function startVideoUpload(profileId: string, ext: "mp4" | "mov" = "mp4"): Promise<{ ok: true; path: string; url: string } | { ok: false; reason: "not_ready" | "error" }> {
  const admin = createServiceClient();
  if (!admin) return { ok: false, reason: "error" };
  if (!(await videoPostsReady(admin))) return { ok: false, reason: "not_ready" };
  const path = postVideoPath(profileId, crypto.randomUUID(), ext);
  if (!path) return { ok: false, reason: "error" };
  const { data, error } = await admin.storage.from(POST_BUCKET).createSignedUploadUrl(path);
  if (error || !data?.signedUrl) return { ok: false, reason: "error" };
  return { ok: true, path, url: data.signedUrl };
}

// The uploaded file is there, the player's own, and small enough.
export async function uploadedVideoOk(admin: Admin_, profileId: string, path: string): Promise<boolean> {
  if (!ownsPostVideoPath(path, profileId)) return false;
  const [folder, file] = path.split("/");
  const { data, error } = await admin.storage.from(POST_BUCKET).list(folder, { search: file, limit: 5 });
  if (error) return false;
  const hit = (data ?? []).find((o) => o.name === file);
  if (!hit) return false;
  const size = Number((hit.metadata as { size?: number } | null)?.size ?? 0);
  return size > 0 && size <= POST_VIDEO_MAX_BYTES;
}

// Put the video on the post the clock just wrote. The post stays a photo
// post if this cannot be done (122 not applied, a file that is not there).
export async function attachVideo(profileId: string, logId: string, path: string): Promise<boolean> {
  const admin = createServiceClient();
  if (!admin) return false;
  if (!(await uploadedVideoOk(admin, profileId, path))) return false;
  const { error } = await admin
    .from("elite_training_logs")
    .update({ video_path: path })
    .eq("id", logId)
    .eq("profile_id", profileId)
    .is("removed_at", null);
  return !error;
}

// Signed addresses of the videos on these posts (only posts the caller
// already decided this viewer may see). Nothing when 122 is not applied.
export async function videosOf(admin: Admin_, logIds: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const ids = [...new Set(logIds)];
  if (ids.length === 0) return out;
  try {
    const paths = new Map<string, string>();
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await admin.from("elite_training_logs").select("id, profile_id, video_path").in("id", ids.slice(i, i + 200)).not("video_path", "is", null);
      if (error) return out;
      for (const r of (data as { id: string; profile_id: string; video_path: string | null }[] | null) ?? []) {
        if (r.video_path && ownsPostVideoPath(r.video_path, r.profile_id)) paths.set(r.id, r.video_path);
      }
    }
    if (paths.size === 0) return out;
    const { data } = await admin.storage.from(POST_BUCKET).createSignedUrls([...paths.values()], POST_URL_SECONDS);
    const byPath = new Map((data ?? []).flatMap((r) => (r.path && r.signedUrl ? [[r.path, r.signedUrl] as const] : [])));
    for (const [id, p] of paths) {
      const url = byPath.get(p);
      if (url) out.set(id, url);
    }
  } catch {
    return new Map();
  }
  return out;
}

// ---- 3. @mentions -----------------------------------------------------------------

// The @handles in a comment that are real players this viewer may see a
// link to: never a kid, never across a block with the viewer. The same
// call reads them for the one who wrote it (to send the notices) and for
// anyone reading the comment (to draw the links).
export async function mentionLinksFor(admin: Admin_, viewerId: string, bodies: readonly string[]): Promise<Record<string, string>> {
  const handles = [...new Set(bodies.flatMap((b) => mentionHandles(b)))];
  if (handles.length === 0) return {};
  try {
    const found = new Map<string, string>();
    for (let i = 0; i < handles.length; i += 100) {
      const { data, error } = await admin.from("elite_profiles").select("id, username").in("username", handles.slice(i, i + 100)).eq("role", "player");
      if (error) return {};
      for (const r of (data as { id: string; username: string | null }[] | null) ?? []) if (r.username) found.set(r.username.toLowerCase(), r.id);
    }
    const ids = [...found.values()];
    if (ids.length === 0) return {};
    const [blocks, kids] = await Promise.all([blocksWith(admin, viewerId, ids.filter((x) => x !== viewerId)), kidIdsAmong(admin, ids)]);
    const out: Record<string, string> = {};
    for (const [h, id] of found) {
      if (kids.has(id)) continue;
      if (id !== viewerId && blockedEitherWay(blocks, viewerId, id)) continue;
      out[h] = id;
    }
    return out;
  } catch {
    return {};
  }
}

// ---- 4. Pinned posts --------------------------------------------------------------

// A player's pins, oldest pin first. None when 122 is not applied.
export async function pinsOf(admin: Admin_, profileId: string): Promise<string[]> {
  try {
    const { data, error } = await admin.from("elite_post_pins").select("log_id, pinned_at").eq("profile_id", profileId).order("pinned_at");
    if (error) return [];
    return ((data as { log_id: string }[] | null) ?? []).map((r) => r.log_id).slice(0, PINS_MAX);
  } catch {
    return [];
  }
}

export type PinAnswer = { ok: true; pinned: boolean } | { ok: false; reason: "full" | "not_yours" | "not_ready" | "error" };

// Pin or unpin one of the player's OWN posts (the database holds that and
// the 3 again, 122).
export async function setPin(profileId: string, logId: string, on: boolean): Promise<PinAnswer> {
  const admin = createServiceClient();
  if (!admin) return { ok: false, reason: "error" };
  if (!on) {
    const { error } = await admin.from("elite_post_pins").delete().eq("profile_id", profileId).eq("log_id", logId);
    if (error) return { ok: false, reason: missingSocialBatch(error) ? "not_ready" : "error" };
    return { ok: true, pinned: false };
  }
  const { data: post } = await admin
    .from("elite_training_logs")
    .select("id")
    .eq("id", logId)
    .eq("profile_id", profileId)
    .not("photo_path", "is", null)
    .is("removed_at", null)
    .maybeSingle();
  if (!post) return { ok: false, reason: "not_yours" };
  const mine = await pinsOf(admin, profileId);
  if (mine.includes(logId)) return { ok: true, pinned: true };
  if (mine.length >= PINS_MAX) return { ok: false, reason: "full" };
  const { error } = await admin.from("elite_post_pins").insert({ profile_id: profileId, log_id: logId });
  if (error) {
    if (missingSocialBatch(error)) return { ok: false, reason: "not_ready" };
    if (/pins_full/.test(error.message ?? "")) return { ok: false, reason: "full" };
    if (/pin_not_yours/.test(error.message ?? "")) return { ok: false, reason: "not_yours" };
    if (String(error.code ?? "") === "23505") return { ok: true, pinned: true };
    return { ok: false, reason: "error" };
  }
  return { ok: true, pinned: true };
}

// ---- 5. The monthly recap ------------------------------------------------------------

type LogLite = { profile_id: string; trained_on: string; minutes: number; kind: Kind; proof?: Proof | null; removed_at: string | null };

// Last month, on the 1st to the 7th (New York). Timed training only; the
// top friend is the friend with the most timed training that month (named
// only when one trained); the crew place is the player's place in their
// first crew by timed training that month. Null on any other day, or with
// nothing timed.
export async function monthRecapFor(profileId: string, today: string, opts: { seed?: string } = {}): Promise<MonthRecap | null> {
  const month = recapMonthFor(today);
  if (!month) return null;
  const admin = createServiceClient();
  if (!admin) return null;
  try {
    const { first, last } = monthBounds(month);
    const read = (ids: string[]) =>
      everyRow<LogLite>((from, to) =>
        admin
          .from("elite_training_logs")
          .select("profile_id, trained_on, minutes, kind, proof, removed_at")
          .in("profile_id", ids)
          .gte("trained_on", first)
          .lte("trained_on", last)
          .is("removed_at", null)
          .order("id")
          .range(from, to)
      );
    const mine = await read([profileId]);
    const entries = mine.map((l) => ({ day: l.trained_on, minutes: l.minutes, kind: l.kind, timed: countsOnBoards(l.proof) }));
    const timedSum = (rows: LogLite[]) => {
      const m = new Map<string, number>();
      for (const r of rows) if (r.kind === "training" && countsOnBoards(r.proof)) m.set(r.profile_id, (m.get(r.profile_id) ?? 0) + r.minutes);
      return m;
    };
    const [friends, mates] = await Promise.all([friendIdsOf(admin, profileId), clubmatesOf(admin, profileId)]);
    let topFriend: { first: string; minutes: number } | null = null;
    if (friends.length) {
      const sums = timedSum(await read(friends.slice(0, 500)));
      const best = [...sums.entries()].sort((a, b) => b[1] - a[1])[0];
      if (best && best[1] > 0) topFriend = { first: firstNameOf((await namesOf(admin, [best[0]])).get(best[0]) ?? ""), minutes: best[1] };
    }
    let crew: { name: string; place: number } | null = null;
    const firstCrew = mates.clubs[0];
    if (firstCrew) {
      const { data } = await admin.from("elite_tracker_club_members").select("profile_id").eq("club_id", firstCrew.id);
      const members = ((data as { profile_id: string }[] | null) ?? []).map((r) => r.profile_id);
      if (members.length >= 2) {
        const sums = timedSum(await read(members.slice(0, 500)));
        const myMinutes = sums.get(profileId) ?? 0;
        if (myMinutes > 0) crew = { name: firstCrew.name, place: 1 + [...sums.values()].filter((v) => v > myMinutes).length };
      }
    }
    return monthRecap({ month, entries, topFriend, crew, seed: opts.seed ?? profileId });
  } catch {
    return null;
  }
}

// ---- 6. Share a post to your crew -------------------------------------------------------

export type CrewChoice = { id: string; name: string };

// The crews this player is in (not ended), in the order they joined.
export async function myCrewsFor(profileId: string): Promise<CrewChoice[]> {
  const admin = createServiceClient();
  if (!admin) return [];
  return (await clubmatesOf(admin, profileId)).clubs;
}

export type ShareAnswer =
  | { ok: true; crew: string; already: boolean }
  | { ok: false; reason: "no_crew" | "not_member" | "not_there" | "not_ready" | "error" };

// Share one post into one of the sharer's crews. Allowed only when every
// member of the crew could already open the post: the sharer's own post
// or a crewmate's when it reaches crews, or any open post (a findable,
// not private owner). Never a removed post, never a kid, never across a
// block between the sharer and the owner.
export async function shareToCrew(profileId: string, logId: string, clubId: string): Promise<ShareAnswer> {
  const admin = createServiceClient();
  if (!admin) return { ok: false, reason: "error" };
  const mates = await clubmatesOf(admin, profileId);
  if (mates.clubs.length === 0) return { ok: false, reason: "no_crew" };
  const crew = mates.clubs.find((c) => c.id === clubId);
  if (!crew) return { ok: false, reason: "not_member" };
  if ((await kidIdsAmong(admin, [profileId])).size > 0) return { ok: false, reason: "not_member" };
  const { data } = await admin.from("elite_training_logs").select(POST_COLUMNS).eq("id", logId).maybeSingle();
  const post = data as PostRow | null;
  if (!post || post.removed_at || !post.photo_path) return { ok: false, reason: "not_there" };
  const ownerId = post.profile_id;
  if (ownerId !== profileId) {
    const blocks = await blocksWith(admin, profileId, [ownerId]);
    if (blockedEitherWay(blocks, profileId, ownerId)) return { ok: false, reason: "not_there" };
  }
  const { data: members } = await admin.from("elite_tracker_club_members").select("profile_id").eq("club_id", clubId);
  const inCrew = new Set(((members as { profile_id: string }[] | null) ?? []).map((m) => m.profile_id));
  const open = (await openPostsAmong(admin, [ownerId])).has(ownerId);
  const reachesCrew = inCrew.has(ownerId) && reachesClubs(audienceOf(post));
  if (!open && !reachesCrew) return { ok: false, reason: "not_there" };
  const { error } = await admin.from("elite_crew_shared_posts").insert({ club_id: clubId, log_id: logId, profile_id: profileId });
  if (error) {
    if (String(error.code ?? "") === "23505") return { ok: true, crew: crew.name, already: true };
    return { ok: false, reason: missingSocialBatch(error) ? "not_ready" : "error" };
  }
  return { ok: true, crew: crew.name, already: false };
}

// ONE POST SHARED INTO A CREW, as the crew chat shows it.
export type CrewSharedPost = {
  id: string; // the share
  sharedAt: string;
  sharedBy: { id: string; first: string; name: string; photo: string | null };
  post: {
    id: string;
    ownerId: string;
    ownerName: string;
    ownerFirst: string;
    ownerInitials: string;
    ownerPhoto: string | null;
    day: string;
    minutes: number;
    kind: Kind;
    caption: string | null;
    photoUrl: string;
    startPhotoUrl: string | null;
    videoUrl: string | null;
  };
};

// THE ONE READER THE CREW CHAT CALLS for the posts shared into a crew:
// newest first, `limit` (50 at most) before `before` (an ISO time, for the
// next page). Only for a current member of the crew. Leaves out a removed
// post, a post this viewer reported, and anything from or by a player
// blocked either way with the viewer. The photos and videos are short
// signed addresses (15 minutes). null: not a member (or no database).
export async function crewSharedPostsFor(viewerId: string, clubId: string, opts: { limit?: number; before?: string } = {}): Promise<CrewSharedPost[] | null> {
  const admin = createServiceClient();
  if (!admin) return null;
  const { data: me } = await admin.from("elite_tracker_club_members").select("profile_id").eq("club_id", clubId).eq("profile_id", viewerId).maybeSingle();
  if (!me) return null;
  const limit = Math.max(1, Math.min(50, opts.limit ?? 30));
  let q = admin.from("elite_crew_shared_posts").select("id, log_id, profile_id, created_at").eq("club_id", clubId).order("created_at", { ascending: false }).limit(limit);
  if (opts.before) q = q.lt("created_at", opts.before);
  const { data: shares, error } = await q;
  if (error) return [];
  const rows = (shares as { id: string; log_id: string; profile_id: string; created_at: string }[] | null) ?? [];
  if (rows.length === 0) return [];
  const { data: postData } = await admin.from("elite_training_logs").select(POST_COLUMNS).in("id", [...new Set(rows.map((r) => r.log_id))]);
  const posts = new Map(((postData as PostRow[] | null) ?? []).filter((p) => !p.removed_at && p.photo_path).map((p) => [p.id, p] as const));
  const people = [...new Set([...rows.map((r) => r.profile_id), ...[...posts.values()].map((p) => p.profile_id)])];
  const [blocks, reported, names, photos] = await Promise.all([blocksWith(admin, viewerId, people.filter((x) => x !== viewerId)), reportedBy(admin, viewerId), namesOf(admin, people), avatarsOf(admin, people)]);
  const shown = rows.filter((r) => {
    const p = posts.get(r.log_id);
    if (!p || reported.has(p.id)) return false;
    return !blockedEitherWay(blocks, viewerId, r.profile_id) && !blockedEitherWay(blocks, viewerId, p.profile_id);
  });
  const paths = shown.flatMap((r) => {
    const p = posts.get(r.log_id)!;
    return p.start_photo_path ? [p.photo_path as string, p.start_photo_path] : [p.photo_path as string];
  });
  const [urls, videos] = await Promise.all([signPhotos(admin, [...new Set(paths)]), videosOf(admin, shown.map((r) => r.log_id))]);
  return shown.flatMap((r) => {
    const p = posts.get(r.log_id)!;
    const photoUrl = urls.get(p.photo_path as string);
    if (!photoUrl) return [];
    const owner = names.get(p.profile_id) ?? "A teammate";
    const by = names.get(r.profile_id) ?? "A teammate";
    return [
      {
        id: r.id,
        sharedAt: r.created_at,
        sharedBy: { id: r.profile_id, first: firstNameOf(by), name: by, photo: photos.get(r.profile_id) ?? null },
        post: {
          id: p.id,
          ownerId: p.profile_id,
          ownerName: owner,
          ownerFirst: firstNameOf(owner),
          ownerInitials: initialsOf(owner),
          ownerPhoto: photos.get(p.profile_id) ?? null,
          day: p.trained_on,
          minutes: p.minutes,
          kind: p.kind,
          caption: p.caption,
          photoUrl,
          startPhotoUrl: p.start_photo_path ? urls.get(p.start_photo_path) ?? null : null,
          videoUrl: videos.get(p.id) ?? null,
        },
      },
    ];
  });
}

// ---- 7. Trained together, with friends ------------------------------------------------------

// Tag friends on a timed post the poster just wrote. Friends only, never
// across a block, never a kid, eight at most (cleanFriendTags; the 077
// trigger holds eight too). Returns the ids tagged now (a retry tags
// nobody twice). Nothing when 122 is not applied.
export async function tagFriendsOnPost(input: { posterId: string; logId: string; raw: unknown }): Promise<string[]> {
  const admin = createServiceClient();
  if (!admin) return [];
  try {
    const friends = await friendIdsOf(admin, input.posterId);
    if (friends.length === 0) return [];
    const asked = cleanFriendTags({ raw: input.raw, posterId: input.posterId, friends: new Set(friends), blocked: new Set() });
    if (asked.length === 0) return [];
    const [blocks, kids] = await Promise.all([blocksWith(admin, input.posterId, asked), kidIdsAmong(admin, asked)]);
    const ids = cleanFriendTags({
      raw: asked,
      posterId: input.posterId,
      friends: new Set(friends),
      blocked: new Set(asked.filter((x) => blockedEitherWay(blocks, input.posterId, x))),
      kids,
    });
    if (ids.length === 0) return [];
    const { data: had } = await admin.from("elite_trained_together").select("tagged").eq("log_id", input.logId);
    const already = new Set(((had as { tagged: string }[] | null) ?? []).map((r) => r.tagged));
    const fresh = ids.filter((x) => !already.has(x));
    if (fresh.length === 0) return [];
    const { error } = await admin
      .from("elite_trained_together")
      .insert(fresh.map((tagged) => ({ log_id: input.logId, tagged, tagger: input.posterId, friend_tag: true })));
    return error ? [] : fresh;
  } catch {
    return [];
  }
}

// A tagged friend takes themselves off the post: it leaves their profile.
export async function leaveTag(profileId: string, logId: string): Promise<{ ok: true } | { ok: false; reason: "not_there" | "not_ready" | "error" }> {
  const admin = createServiceClient();
  if (!admin) return { ok: false, reason: "error" };
  const { data, error } = await admin
    .from("elite_trained_together")
    .update({ answer: "declined", answered_at: new Date().toISOString() })
    .eq("log_id", logId)
    .eq("tagged", profileId)
    .eq("friend_tag", true)
    .select("log_id");
  if (error) return { ok: false, reason: missingSocialBatch(error) ? "not_ready" : "error" };
  return ((data as unknown[] | null) ?? []).length ? { ok: true } : { ok: false, reason: "not_there" };
}

// The friends still tagged on these posts (friend_tag, not taken off).
export async function friendTagsOf(admin: Admin_, logIds: readonly string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  try {
    for (let i = 0; i < logIds.length; i += 200) {
      const { data, error } = await admin
        .from("elite_trained_together")
        .select("log_id, tagged")
        .in("log_id", logIds.slice(i, i + 200))
        .eq("friend_tag", true)
        .is("answer", null);
      if (error) return new Map();
      for (const r of (data as { log_id: string; tagged: string }[] | null) ?? []) out.set(r.log_id, [...(out.get(r.log_id) ?? []), r.tagged]);
    }
  } catch {
    return new Map();
  }
  return out;
}

// A post someone else made that this player is tagged on, as their
// profile shows it ("with Marcus").
export type TaggedPostView = {
  id: string;
  ownerId: string;
  ownerFirst: string;
  ownerName: string;
  day: string;
  at: string;
  minutes: number;
  kind: Kind;
  photoUrl: string;
  videoUrl?: string | null;
  withLine: string; // "with Marcus"
  youTagged: boolean; // the viewer is the one tagged: "Take me off this post"
};

// The posts `targetId` is tagged on, that this viewer may see (the feed's
// and the profile's own rule for the poster's photo), newest first, nine at
// most. Never across a block with the viewer, never a kid's.
export async function taggedPostsFor(viewerId: string, targetId: string, today: string): Promise<TaggedPostView[]> {
  const admin = createServiceClient();
  if (!admin) return [];
  try {
    const { data, error } = await admin
      .from("elite_trained_together")
      .select("log_id, tagger")
      .eq("tagged", targetId)
      .eq("friend_tag", true)
      .is("answer", null)
      .order("created_at", { ascending: false })
      .limit(40);
    if (error) return [];
    const tags = (data as { log_id: string; tagger: string }[] | null) ?? [];
    if (tags.length === 0) return [];
    const { data: postData } = await admin.from("elite_training_logs").select(POST_COLUMNS).in("id", tags.map((t) => t.log_id)).is("removed_at", null);
    const posts = ((postData as PostRow[] | null) ?? []).filter((p) => p.photo_path);
    const owners = [...new Set(posts.map((p) => p.profile_id))];
    const [friendIds, mates, reported, blocks, open, kids] = await Promise.all([
      friendIdsOf(admin, viewerId),
      clubmatesOf(admin, viewerId),
      reportedBy(admin, viewerId),
      blocksWith(admin, viewerId, [...new Set([...owners, targetId])].filter((x) => x !== viewerId)),
      openPostsAmong(admin, owners),
      kidIdsAmong(admin, owners),
    ]);
    if (targetId !== viewerId && blockedEitherWay(blocks, viewerId, targetId)) return [];
    const viewer: PhotoViewer = { id: viewerId, staff: false, friendIds: new Set(friendIds), clubmateIds: mates.ids, unlocked: true, reported, openOwnerIds: open };
    const seen = posts
      .filter((p) => !kids.has(p.profile_id) && !blockedEitherWay(blocks, viewerId, p.profile_id) && mayViewProfilePhoto(p, viewer, today))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 9);
    if (seen.length === 0) return [];
    const [urls, videos, names] = await Promise.all([signPhotos(admin, seen.map((p) => p.photo_path as string)), videosOf(admin, seen.map((p) => p.id)), namesOf(admin, seen.map((p) => p.profile_id))]);
    return seen.flatMap((p) => {
      const photoUrl = urls.get(p.photo_path as string);
      if (!photoUrl) return [];
      const ownerName = names.get(p.profile_id) ?? "A teammate";
      const ownerFirst = p.profile_id === viewerId ? "you" : firstNameOf(ownerName);
      return [
        {
          id: p.id,
          ownerId: p.profile_id,
          ownerFirst,
          ownerName,
          day: p.trained_on,
          at: p.created_at,
          minutes: p.minutes,
          kind: p.kind,
          photoUrl,
          videoUrl: videos.get(p.id) ?? null,
          withLine: withNames([ownerFirst]) ?? "",
          youTagged: targetId === viewerId,
        },
      ];
    });
  } catch {
    return [];
  }
}

// The names a friend tag adds to a post's "with" line, for the feed
// (tracker-server.ts togetherOf reads clubmates who added the time; these
// are the friends tagged by the poster).
export async function friendTagNamesFor(admin: Admin_, viewerId: string, logIds: readonly string[]): Promise<Map<string, string>> {
  const tags = await friendTagsOf(admin, logIds);
  const out = new Map<string, string>();
  const people = [...new Set([...tags.values()].flat())];
  if (people.length === 0) return out;
  const names = await namesOf(admin, people);
  for (const [logId, ids] of tags) {
    const line = withNames(ids.map((x) => (x === viewerId ? "you" : firstNameOf(names.get(x) ?? ""))).filter(Boolean));
    if (line) out.set(logId, line);
  }
  return out;
}
