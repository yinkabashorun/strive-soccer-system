import { appRoute } from "@/lib/elite/app-api";
import { publicBoardFor } from "@/lib/elite/discovery-server";
import { nyToday } from "@/lib/elite/time";

// THE PUBLIC BOARD, "Top players this week" (Coach Yinka, Dec 7 2026;
// lib/elite/discovery.ts publicBoard): every findable player ranked by timed
// training this week, gym never counted, top 50 and the caller's own place.
//   GET  { available, board: BoardRow[], hidden }
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "free-board", access: "free_app", limit: 60 }, async ({ viewer }) => publicBoardFor(viewer, nyToday()));
