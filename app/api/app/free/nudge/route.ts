import { UUID, appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { loadNudges, nudgeFriend } from "@/lib/elite/nudge-actions";
import { NUDGE_WORDS } from "@/lib/elite/nudge";

// Nudge a friend who hasn't trained today (lib/elite/nudge.ts).
//   GET                 the friends this player can nudge, and who was
//                       nudged already today
//   POST { to }         nudge one (one push to that friend's phone)
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "free-nudges", access: "free_app" }, async () => {
  const res = await loadNudges();
  return res.ok ? res : appJson(res, 400);
});

export const POST = appRoute({ name: "free-nudge", access: "free_app", limit: 30 }, async ({ req }) => {
  const body = await readJson(req);
  if (typeof body?.to !== "string" || !UUID.test(body.to)) return appJson({ ok: false, error: NUDGE_WORDS.notFriend }, 400);
  const res = await nudgeFriend(body.to);
  return res.ok ? { ok: true } : appJson(res, 400);
});
