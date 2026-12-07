"use server";

// The Club coaches card on /coach/free: Strive staff add and remove a club's
// coaches. Staff only (role coach or admin), checked here from the session
// and again in club-coaches-server.ts. A club's captain can never add one.
import { revalidatePath } from "next/cache";
import { getViewer } from "./session";
import { COACH_ADD_REFUSED } from "./club-coaches";
import { addClubCoach, removeClubCoach } from "./club-coaches-server";

type Answer = { ok: true; line?: string } | { ok: false; error: string };

export async function addClubCoachAction(clubId: string, handle: string): Promise<Answer> {
  const viewer = await getViewer();
  if (!viewer || viewer.role === "player") return { ok: false, error: COACH_ADD_REFUSED.not_staff };
  if (viewer.demo) return { ok: true };
  if (typeof clubId !== "string" || !clubId) return { ok: false, error: "Pick a club." };
  const res = await addClubCoach(viewer, clubId, handle);
  if (!res.ok) return res;
  revalidatePath("/coach/free");
  return { ok: true, line: `${res.name || "The coach"} now sees this club's training time.` };
}

export async function removeClubCoachAction(clubId: string, profileId: string): Promise<Answer> {
  const viewer = await getViewer();
  if (!viewer || viewer.role === "player") return { ok: false, error: COACH_ADD_REFUSED.not_staff };
  if (viewer.demo) return { ok: true };
  if (typeof clubId !== "string" || typeof profileId !== "string") return { ok: false, error: "Pick a coach." };
  const res = await removeClubCoach(viewer, clubId, profileId);
  if (res.ok) revalidatePath("/coach/free");
  return res;
}
