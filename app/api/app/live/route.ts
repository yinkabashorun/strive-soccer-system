import { appRoute } from "@/lib/elite/app-api";
import { APP_URL } from "@/lib/elite/app-url";
import { liveCallCardFor } from "@/lib/elite/live-call-data";

// THE SUNDAY LIVE CALL, for a member (107; lib/elite/live-call.ts): this
// week's call as the card on Train and on the member Home. Members only
// (the gate), and only a membership whose offer includes the call
// (tiers.ts "liveCall"); anyone else gets { live: null }. The Zoom link is
// in the card only inside the join window, 15 minutes before the start to
// the end. A free player never reaches this route.
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "live", access: "member" }, async ({ player }) => ({
  live: player ? await liveCallCardFor(player.tier, APP_URL).catch(() => null) : null,
}));
