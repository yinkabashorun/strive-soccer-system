// THE FACES OF SUNDAY LIVE (109): who is watching, who asked, and the photo
// on a question. One rule for all three, server only:
//   - never a member who blocked the viewer, or whom the viewer blocked
//   - a photo only of the viewer's own friends and of players who chose to
//     be findable (101: their photo is already on their public card); anyone
//     else shows their initials
//   - first names only on the lines ("Diego, Kai and 12 others")
//   - friends first
// Who the viewer's friends are and which signed photo goes with which account
// is kept for a minute per server, so a screen that reads the room every
// 5 seconds does not read them every time.
import type { Admin } from "./tracker-server";
import { commentBlockedAmong, friendIdsOf } from "./tracker-server";
import { avatarUrlsOf } from "./account-profile-server";
import { discoverableAmong } from "./discovery-read";
import { firstNameOf, initialsOf } from "./tracker";
import type { LiveFace } from "./sunday-live";

const KEEP_MS = 60_000;
const friendsKept = new Map<string, { at: number; ids: Set<string> }>();
const photosKept = new Map<string, { at: number; url: string | null }>();

async function friendsOf(admin: Admin, viewerId: string): Promise<Set<string>> {
  const kept = friendsKept.get(viewerId);
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.ids;
  const ids = new Set(await friendIdsOf(admin, viewerId).catch(() => [] as string[]));
  friendsKept.set(viewerId, { at: Date.now(), ids });
  if (friendsKept.size > 2000) friendsKept.clear();
  return ids;
}

async function photosOf(admin: Admin, ids: string[]): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  const need: string[] = [];
  for (const id of ids) {
    const kept = photosKept.get(id);
    if (kept && Date.now() - kept.at < 10 * KEEP_MS) out.set(id, kept.url);
    else need.push(id);
  }
  if (need.length) {
    const signed = await avatarUrlsOf(admin, need).catch(() => new Map<string, string>());
    for (const id of need) {
      const url = signed.get(id) ?? null;
      out.set(id, url);
      photosKept.set(id, { at: Date.now(), url });
    }
    if (photosKept.size > 5000) photosKept.clear();
  }
  return out;
}

export type LivePerson = { profileId: string; fullName: string };

// These people as the viewer may see them, in the order given, with the ones
// blocked either way left out. The viewer themselves is left out too.
export async function facesFor(admin: Admin, viewerId: string, people: readonly LivePerson[]): Promise<LiveFace[]> {
  const seen = new Set<string>();
  const list = people.filter((p) => p.profileId !== viewerId && !seen.has(p.profileId) && seen.add(p.profileId));
  if (list.length === 0) return [];
  const ids = list.map((p) => p.profileId);
  const [friends, blocked, findable] = await Promise.all([
    friendsOf(admin, viewerId),
    commentBlockedAmong(admin, viewerId, ids).catch(() => new Set<string>()),
    discoverableAmong(admin, ids).catch(() => ({ available: false, ids: new Set<string>() })),
  ]);
  const shown = list.filter((p) => !blocked.has(p.profileId));
  const photoIds = shown.filter((p) => friends.has(p.profileId) || findable.ids.has(p.profileId)).map((p) => p.profileId);
  const photos = await photosOf(admin, photoIds);
  return shown.map((p) => ({
    id: p.profileId,
    first: firstNameOf(p.fullName) || "A member",
    initials: initialsOf(p.fullName),
    photo: photos.get(p.profileId) ?? null,
    friend: friends.has(p.profileId),
  }));
}

// Just the people blocked either way, for a list of questions.
export async function blockedAmong(admin: Admin, viewerId: string, ids: string[]): Promise<Set<string>> {
  return commentBlockedAmong(admin, viewerId, ids).catch(() => new Set<string>());
}
