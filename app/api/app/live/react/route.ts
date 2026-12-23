import { appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { mayUseQuestions } from "@/lib/elite/live-questions-server";
import { react } from "@/lib/elite/sunday-live-server";
import { SUNDAY_LIVE_WORDS } from "@/lib/elite/sunday-live";

// THE FIRE BUTTON ON SUNDAY LIVE (109): POST { n } sends the taps made since
// the last send, 20 at most, only while the call is live. Counted per call
// per 10 seconds; nothing about who tapped is kept.
export const dynamic = "force-dynamic";

export const POST = appRoute({ name: "live-react", access: "member", limit: 40 }, async ({ req, viewer, player }) => {
  if (!player || !mayUseQuestions(player)) return appJson({ ok: false, error: SUNDAY_LIVE_WORDS.notMember }, 403);
  const body = await readJson(req);
  return await react({ playerId: player.id, profileId: viewer.profile.id }, body?.n);
});
