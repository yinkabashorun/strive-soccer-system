import { appRoute } from "@/lib/elite/app-api";
import { APP_URL } from "@/lib/elite/app-url";
import { pastShowsFor } from "@/lib/elite/live-call-data";

// PAST SHOWS (110; Coach Yinka, Dec 24 2026): every Sunday Live a coach has
// published, newest first, for a member whose offer includes the call (the
// same gate as /api/app/live). Anyone else gets an empty list. A draft
// (a recording not published yet) is never in it. Each row carries the
// call's id; the screen opens it through /api/app/live/watch?call=<id>.
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "live-replays", access: "member" }, async ({ player }) => {
  const replays = player ? await pastShowsFor(player.tier, APP_URL).catch(() => []) : [];
  return { ok: true, replays };
});
