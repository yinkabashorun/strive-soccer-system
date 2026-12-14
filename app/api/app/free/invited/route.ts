import { appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { nameInviter } from "@/lib/elite/invited-by-server";

// WHO INVITED YOU? (lib/elite/free-door.ts, Dec 12 2026). A new player
// names the friend who brought them in, picked from search: a friend
// request, and once, in the first days, the credit (referred_by).
//   POST { id }  ->  { ok: true, line } | { ok: false, error }
export const dynamic = "force-dynamic";

export const POST = appRoute({ name: "free-invited", access: "free_app", limit: 10, windowMs: 10 * 60_000 }, async ({ req, viewer, tracker }) => {
  if (!tracker) return appJson({ ok: false, error: "unavailable" }, 409);
  const body = await readJson(req);
  const res = await nameInviter({ viewer, tracker, id: body?.id });
  return res.ok ? res : appJson(res, 400);
});
