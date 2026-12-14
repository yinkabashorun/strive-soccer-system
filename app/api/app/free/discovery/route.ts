import { appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { discoveryFor, setDiscoveryFor } from "@/lib/elite/discovery-server";
import { DISCOVERY_SAVE_ERROR } from "@/lib/elite/discovery";

// The caller's own switch, "Show me in search and on the leaderboard" (101).
//   GET            { available, on }   available false: the switch is not shown
//   POST { on }    { available, on, privateAvailable, private }
//   POST { private }  the "Private account" switch (104)
//   POST { feature }  "Feature me on Strive's Instagram" (106)
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "free-discovery", access: "free_app" }, async ({ viewer }) => discoveryFor(viewer));

export const POST = appRoute({ name: "free-discovery", access: "free_app", limit: 20 }, async ({ req, viewer }) => {
  const body = await readJson(req);
  const on = typeof body?.on === "boolean" ? body.on : undefined;
  const priv = typeof body?.private === "boolean" ? body.private : undefined;
  const feature = typeof body?.feature === "boolean" ? body.feature : undefined;
  if (on === undefined && priv === undefined && feature === undefined) return appJson({ error: DISCOVERY_SAVE_ERROR }, 400);
  const saved = await setDiscoveryFor(viewer, { on, private: priv, feature });
  return saved ?? appJson({ error: DISCOVERY_SAVE_ERROR }, 503);
});
