import { appRoute } from "@/lib/elite/app-api";
import { searchPlayersFor } from "@/lib/elite/discovery-server";
import { nyToday } from "@/lib/elite/time";

// FIND ANYONE (Coach Yinka, Dec 7 2026; lib/elite/discovery.ts): every
// findable player in the free app by the start of a name or of the
// @username, the caller's friends first. Never the caller, a coach, a player
// either side of a block, or a player who switched discovery off (unless
// already a friend). Two characters at least; 20 back at most.
//   GET ?q=  { results: [{ id, name, initials, username, photo, weekMinutes, relation }], everyone }
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "free-search", access: "free_app", limit: 60 }, async ({ req, viewer }) =>
  searchPlayersFor(viewer, new URL(req.url).searchParams.get("q") ?? "", nyToday())
);
