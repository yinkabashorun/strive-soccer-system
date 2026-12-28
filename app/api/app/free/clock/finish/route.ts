import { revalidatePath } from "next/cache";
import { cleanQuoteLook } from "@/lib/elite/session-card";
import { cleanCorner, cleanLead } from "@/lib/elite/photo-corner";
import { appJson, appRoute } from "@/lib/elite/app-api";
import { noticeFriendPassed, noticeFriendPost } from "@/lib/elite/free-notices-server";
import { crewLiveAfterTraining } from "@/lib/elite/crew-chat-server";
import { countTeammate } from "@/lib/elite/squad-pass-server";
import { OFFENSIVE_MESSAGE, isOffensive } from "@/lib/elite/text-filter";
import {
  DAY_CAP_MESSAGE,
  FREE_HOME,
  FREE_WEEK,
  GYM_REFUSED_MESSAGE,
  POST_REFUSED_PHOTO,
  cleanAudience,
  cleanCaption,
  cleanJpeg,
  cleanKind,
  mayLog,
} from "@/lib/elite/tracker";
import { CLOCK_PHOTO_MAX_BYTES, CLOCK_WORDS, cleanClockTimes, cleanLess } from "@/lib/elite/training-clock";
import { nyDayOf, saveClockPost } from "@/lib/elite/training-clock-server";
import { noticeTagged } from "@/lib/elite/free-notices-server";
import { attachVideo, tagFriendsOnPost } from "@/lib/elite/social-batch-server";
import { ownsPostVideoPath } from "@/lib/elite/social-batch";

// A training clock finished (training-clock.ts): the start photo, the
// finish photo, and the phone's own times for both. The server works out
// how long it counts; no length is ever sent. The account, the day and
// both paths come from the server, never from the form.
//   POST multipart { start, finish, started, ended, sent, kind, caption?, less?, audience?, video?, with? }
// THE SOCIAL BATCH (122): `video` is the path of a finish video the phone
// already sent to the player's own folder (app/api/app/free/video); `finish`
// is then that video's still. `with` is the friends who trained with them
// (ids, comma separated, eight at most, friends only). Neither for a kid
// account (116): a kid's post stays photos and stays theirs.
//     -> { ok, id, minutes } | { ok: false, error, reason? }
// Both photos are checked the way a post's photo is: a whole JPEG of a real
// size, with where and when it was taken removed.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const no = (error: string, status: number, reason?: string) => appJson({ ok: false, error, ...(reason ? { reason } : {}) }, status);
const NOT_SAVED = "Your training wasn't saved. Check your connection and try again.";

async function jpegOf(part: FormDataEntryValue | null): Promise<Uint8Array | null | "big"> {
  if (!(part instanceof Blob) || part.size === 0) return null;
  if (part.size > CLOCK_PHOTO_MAX_BYTES) return "big";
  return cleanJpeg(new Uint8Array(await part.arrayBuffer()));
}

export const POST = appRoute({ name: "free-clock-finish", access: "free_app", limit: 20, windowMs: 10 * 60_000 }, async ({ req, viewer, tracker }) => {
  if (!tracker) return no("Sign in first.", 403);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return no("We could not read that. Try again.", 400);
  }
  const times = cleanClockTimes({ started: form.get("started"), ended: form.get("ended"), sent: form.get("sent") });
  const kind = cleanKind(form.get("kind"));
  // minutes the player took off, because the clock ran on after training
  const less = cleanLess(form.get("less"));
  if (!times || kind === null || less === null) return no("That clock could not be read.", 400);
  if (!mayLog(kind, tracker.grade)) return no(GYM_REFUSED_MESSAGE, 403);
  if (isOffensive(form.get("caption"))) return no(OFFENSIVE_MESSAGE, 400);
  const caption = cleanCaption(form.get("caption"));
  // who sees it (096): absent (an older build) is Friends and clubs
  const audience = cleanAudience(form.get("audience"));
  if (audience === null) return no("That clock could not be read.", 400);

  const [startPhoto, finishPhoto] = await Promise.all([jpegOf(form.get("start")), jpegOf(form.get("finish"))]);
  if (startPhoto === "big" || finishPhoto === "big") return no("That photo is too big. Take another one.", 413);
  if (!startPhoto || !finishPhoto) return no(POST_REFUSED_PHOTO, 400);

  const saved = await saveClockPost({
    profileId: viewer.profile.id,
    kind,
    caption,
    audience,
    // where the small photo sat on the card, and which photo was big (115);
    // an older build sends neither: top right, the finish photo big
    corner: cleanCorner(form.get("corner")),
    lead: cleanLead(form.get("lead")),
    // the quote on its card (115): a quote that is not on the list is dropped
    look: cleanQuoteLook(form.get("quote"), form.get("quoteStyle")),
    startPhoto,
    finishPhoto,
    times,
    less,
    weekTarget: tracker.target_minutes,
  });
  if (!saved.ok) {
    if (saved.reason === "short") return no(CLOCK_WORDS.short, 400, "short");
    if (saved.reason === "expired") return no(CLOCK_WORDS.expiredBody, 400, "expired");
    if (saved.reason === "overlap") return no(CLOCK_WORDS.overlap, 409, "overlap");
    if (saved.reason === "day_cap") return no(DAY_CAP_MESSAGE, 400, "day_cap");
    if (saved.reason === "bad") return no("That clock could not be read.", 400, "bad");
    return no(NOT_SAVED, 502);
  }
  // said once: only the write that made the entry tells friends and counts
  // a teammate (the same finish sent again changes nothing)
  // the video goes on the post the clock wrote (a retry puts it on too); a
  // video that is not there leaves the post a photo post
  const videoPath = form.get("video");
  if (!tracker.kid && typeof videoPath === "string" && ownsPostVideoPath(videoPath, viewer.profile.id)) {
    await attachVideo(viewer.profile.id, saved.id, videoPath).catch(() => false);
  }
  const withField = form.get("with");
  if (saved.fresh && !tracker.kid && typeof withField === "string" && withField.trim()) {
    // the friends who trained with them: on their profile too, one push each
    const tagged = await tagFriendsOnPost({ posterId: viewer.profile.id, logId: saved.id, raw: withField }).catch(() => [] as string[]);
    if (tagged.length) {
      await noticeTagged({ posterId: viewer.profile.id, postId: saved.id, minutes: saved.minutes, tagged, today: nyDayOf(Date.now()) }).catch(() => []);
    }
  }
  if (saved.fresh) {
    const today = nyDayOf(Date.now());
    // a friend this training just put them in front of hears "just passed
    // you", and only that. Training only: gym is on no board.
    const passed = kind === "training" ? await noticeFriendPassed({ posterId: viewer.profile.id, entryId: saved.id, today }).catch(() => []) : [];
    await noticeFriendPost(viewer.profile.id, today, passed, { kind, minutes: saved.minutes, timed: true, audience }).catch(() => 0);
    // the poster's crews hear it in their chat (121); timed training only
    if (kind === "training") await crewLiveAfterTraining({ posterId: viewer.profile.id, entryId: saved.id, today }).catch(() => 0);
    await countTeammate(viewer.profile.id).catch(() => undefined);
  }
  revalidatePath(FREE_HOME);
  revalidatePath(FREE_WEEK);
  return { ok: true, id: saved.id, minutes: saved.minutes };
});
