import { appJson, appRoute } from "@/lib/elite/app-api";
import { kidHomeFor } from "@/lib/elite/kid-server";
import { nyToday } from "@/lib/elite/time";

// KID MODE (116, lib/elite/kid-mode.ts): a kid account's own Train, Week
// and You in one read: this week, the days, all time and the photos they
// took, seen by this account alone. Refused for anyone who is not a kid
// account (every other player has their own Week and You).
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "free-kid", access: "free" }, async ({ viewer, state, tracker }) => {
  if (!tracker || tracker.kid !== true) return appJson({ error: "not_kid" }, 403);
  const pro = state.kind === "ok";
  return kidHomeFor(viewer, tracker, nyToday(), pro);
});
