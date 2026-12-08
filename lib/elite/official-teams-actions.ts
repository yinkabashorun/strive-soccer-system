"use server";

// Clubs and teams on the website (103): the free app's own Start your club
// and Start a team forms (/log/clubs), and Strive staff's card on
// /coach/free. Who is asking comes from the session, and each write is
// checked again in official-teams-server.ts.
import { revalidatePath } from "next/cache";
import { getViewer } from "./session";
import { trackerFor } from "./tracker-server";
import { createOrg, removeOrg, removeTeamMessage, startTeam, unverifyOrg, verifyOrg } from "./official-teams-server";
import { OFFICIAL_WORDS, orgCodeFrom } from "./official-teams";

type Answer = { ok: true; line?: string; code?: string } | { ok: false; error: string };
const SIGN_IN = "Sign in first.";

async function player() {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "player" || viewer.demo) return null;
  return (await trackerFor(viewer)) ? viewer : null;
}

export async function startOrgOnWeb(name: string): Promise<Answer> {
  const viewer = await player();
  if (!viewer) return { ok: false, error: SIGN_IN };
  const res = await createOrg(viewer, name);
  if (!res.ok) return { ok: false, error: res.error ?? "That didn't go through. Try again." };
  revalidatePath("/log/clubs");
  return { ok: true, code: res.code, line: OFFICIAL_WORDS.orgMade };
}

export async function startTeamOnWeb(code: string, name: string, age: string): Promise<Answer> {
  const viewer = await player();
  if (!viewer) return { ok: false, error: SIGN_IN };
  const org = orgCodeFrom(code);
  if (!org) return { ok: false, error: OFFICIAL_WORDS.orgCodeNeeded };
  const res = await startTeam(viewer, { code: org, name, age });
  if (!res.ok) return { ok: false, error: res.error ?? "That didn't go through. Try again." };
  revalidatePath("/log/clubs");
  return { ok: true, code: res.code, line: OFFICIAL_WORDS.teamMade };
}

async function staff() {
  const viewer = await getViewer();
  return viewer && viewer.role !== "player" && !viewer.demo ? viewer : null;
}

export async function verifyOrgAction(orgId: string, on: boolean): Promise<Answer> {
  const viewer = await staff();
  if (!viewer) return { ok: false, error: "Only Strive staff can do that." };
  const res = on ? await verifyOrg(viewer, orgId) : await unverifyOrg(viewer, orgId);
  if (!res.ok) return { ok: false, error: res.error ?? "That didn't go through. Try again." };
  revalidatePath("/coach/free");
  return { ok: true, line: res.line ?? (on ? `Verified. Partner code ${res.code ?? ""}.` : "No longer verified.") };
}

export async function removeOrgAction(orgId: string): Promise<Answer> {
  const viewer = await staff();
  if (!viewer) return { ok: false, error: "Only Strive staff can do that." };
  const res = await removeOrg(viewer, orgId);
  if (!res.ok) return { ok: false, error: res.error ?? "That didn't go through. Try again." };
  revalidatePath("/coach/free");
  return { ok: true, line: "Removed. Its teams have ended." };
}

export async function closeMessageReportAction(messageId: string, remove: boolean): Promise<Answer> {
  const viewer = await staff();
  if (!viewer) return { ok: false, error: "Only Strive staff can do that." };
  const res = await removeTeamMessage(viewer, messageId, remove);
  if (!res.ok) return { ok: false, error: res.error ?? "That didn't go through. Try again." };
  revalidatePath("/coach/free");
  return { ok: true };
}
