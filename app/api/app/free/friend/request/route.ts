import { appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { requestFriendFromApp } from "@/lib/elite/discovery-server";

// "Add" beside a player found in search or on a profile (Coach Yinka, Dec 7
// 2026). A friend REQUEST: the other player still accepts. Only for a player
// whose profile the caller may open (tracker.ts profileView), never across a
// block.
//   POST { id }  { ok: true, relation, line } | { ok: false, error }
export const dynamic = "force-dynamic";

export const POST = appRoute({ name: "free-friend-request", access: "free_app", limit: 20 }, async ({ req, viewer }) => {
  const body = await readJson(req);
  const res = await requestFriendFromApp(viewer, body?.id);
  return res.ok ? res : appJson(res, 400);
});
