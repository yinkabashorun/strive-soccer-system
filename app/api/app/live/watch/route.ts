import { appJson, appRoute } from "@/lib/elite/app-api";
import { APP_URL } from "@/lib/elite/app-url";
import { mayUseQuestions } from "@/lib/elite/live-questions-server";
import { heartbeat, watchViewFor } from "@/lib/elite/sunday-live-server";
import { SUNDAY_LIVE_WORDS } from "@/lib/elite/sunday-live";
import { REPLAY_WORDS } from "@/lib/elite/live-call";

// SUNDAY LIVE IN THE APP (109, lib/elite/sunday-live.ts). Members whose offer
// includes the call, with the membership on; who is watching comes from the
// session, never from the phone.
//   GET    the screen: the mode, a signed playback address (only while live
//          or for the replay), who is watching, the question on the call
//          now, the jump points, the fire count. Read every 5 seconds live.
//   POST   "still watching" (every 30 seconds while the screen is open)
// A free player never reaches it (the gate) and is never sent a playback
// address.
//   ?call=<id> (110): a past show from the library. Only a call with a
//          PUBLISHED replay; any other answers 404 and nothing is signed.
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "live-watch", access: "member", limit: 40 }, async ({ req, viewer, player }) => {
  if (!player || !mayUseQuestions(player)) return appJson({ ok: false, error: SUNDAY_LIVE_WORDS.notMember }, 403);
  const callId = new URL(req.url).searchParams.get("call");
  const view = await watchViewFor({ playerId: player.id, profileId: viewer.profile.id }, APP_URL, Date.now(), callId);
  if (!view) return appJson({ ok: false, error: REPLAY_WORDS.gone }, 404);
  return { ok: true, view };
});

export const POST = appRoute({ name: "live-here", access: "member", limit: 10 }, async ({ viewer, player }) => {
  if (!player || !mayUseQuestions(player)) return appJson({ ok: false, error: SUNDAY_LIVE_WORDS.notMember }, 403);
  return await heartbeat({ playerId: player.id, profileId: viewer.profile.id });
});
