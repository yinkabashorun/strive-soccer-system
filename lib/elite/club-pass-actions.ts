"use server";

// The Club Pass on the website (/clubs): the director's checkout and
// "Manage plan". Who is asking comes from the session; every check is in
// club-pass-server.ts.
import { redirect } from "next/navigation";
import { getViewer } from "./session";
import { clubPassPortal, openClubPassCheckout } from "./club-pass-server";

export async function choosePlanAction(form: FormData): Promise<void> {
  const viewer = await getViewer();
  const orgId = String(form.get("org") ?? "");
  if (!viewer || viewer.role !== "player") redirect(`/login?next=${encodeURIComponent(`/clubs?org=${orgId}`)}`);
  const res = await openClubPassCheckout(viewer, orgId, form.get("plan"));
  if (!res.ok) redirect(`/clubs?org=${encodeURIComponent(orgId)}&error=${encodeURIComponent(res.error)}`);
  redirect(res.url);
}

export async function managePlanAction(form: FormData): Promise<void> {
  const viewer = await getViewer();
  const orgId = String(form.get("org") ?? "");
  if (!viewer || viewer.role !== "player") redirect(`/login?next=${encodeURIComponent(`/clubs?org=${orgId}`)}`);
  const res = await clubPassPortal(viewer, orgId);
  if (!res.ok) redirect(`/clubs?org=${encodeURIComponent(orgId)}&error=${encodeURIComponent(res.error)}`);
  redirect(res.url);
}
