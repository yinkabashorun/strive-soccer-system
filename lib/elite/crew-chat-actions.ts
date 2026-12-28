"use server";

import { revalidatePath } from "next/cache";
import { createServiceClient } from "./supabase/server";
import { getViewer } from "./session";
import { resolveCrewMessageReportsAs } from "./crew-chat-server";
import { CREW_WORDS } from "./crew-chat-words";

// THE CREW CHAT (121): what a coach does from the queue at /coach/free.
// Who is acting comes from the session, never the browser; the example
// account answers ok and saves nothing.
type Result = { ok: true } | { ok: false; error: string };

export async function resolveCrewMessageReport(messageId: string, remove: boolean): Promise<Result> {
  const viewer = await getViewer();
  if (!viewer || viewer.role === "player") return { ok: false, error: "Only a coach can do this." };
  if (viewer.demo) return { ok: true };
  const admin = createServiceClient();
  if (!admin) return { ok: true };
  if (typeof messageId !== "string" || !messageId || messageId.length > 64) return { ok: false, error: CREW_WORDS.gone };
  if (!(await resolveCrewMessageReportsAs(admin, viewer.profile.id, messageId, remove === true))) return { ok: false, error: CREW_WORDS.offline };
  revalidatePath("/coach/free");
  return { ok: true };
}
