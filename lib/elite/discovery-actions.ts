"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "./session";
import { setDiscoveryFor } from "./discovery-server";
import { DISCOVERY_SAVE_ERROR } from "./discovery";

// The website's switch in the free app's Settings, "Show me in search and on
// the leaderboard" (101). The same saver the iPhone app's API calls
// (app/api/app/free/discovery). The account is the signed-in one, never one
// named by the browser.
export async function setDiscoverable(on: boolean): Promise<{ ok: true; on: boolean } | { ok: false; error: string }> {
  if (typeof on !== "boolean") return { ok: false, error: DISCOVERY_SAVE_ERROR };
  const viewer = await getViewer();
  if (!viewer || viewer.demo) return { ok: false, error: DISCOVERY_SAVE_ERROR };
  const saved = await setDiscoveryFor(viewer, { on });
  if (!saved) return { ok: false, error: DISCOVERY_SAVE_ERROR };
  revalidatePath("/log/settings");
  return { ok: true, on: saved.on };
}
