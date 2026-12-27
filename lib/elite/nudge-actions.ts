"use server";

import { createServiceClient } from "./supabase/server";
import { getViewer } from "./session";
import { nyToday } from "./time";
import { getTracker } from "./tracker-server";
import { NUDGE_WORDS, type NudgeView } from "./nudge";
import { nudgeViewFor, sendNudge, type NudgeResult } from "./nudge-server";

// Nudge a friend (nudge.ts). Who is acting comes from the session, never
// from the request; only then is the service client used. The example
// account answers ok and sends nothing.

type Me = { kind: "no" } | { kind: "demo" } | { kind: "ok"; id: string };

async function me(): Promise<Me> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "player") return { kind: "no" };
  if (viewer.demo) return { kind: "demo" };
  if (!(await getTracker(viewer.profile.id))) return { kind: "no" };
  return { kind: "ok", id: viewer.profile.id };
}

export async function loadNudges(): Promise<({ ok: true } & NudgeView) | { ok: false; error: string }> {
  const m = await me();
  if (m.kind === "no") return { ok: false, error: "Sign in first." };
  if (m.kind === "demo") return { ok: true, friends: [], sentToday: 0 };
  const admin = createServiceClient();
  if (!admin) return { ok: true, friends: [], sentToday: 0 };
  return { ok: true, ...(await nudgeViewFor(admin, m.id, nyToday())) };
}

export async function nudgeFriend(to: string): Promise<NudgeResult> {
  if (typeof to !== "string" || to.length === 0 || to.length > 64) return { ok: false, error: NUDGE_WORDS.notFriend };
  const m = await me();
  if (m.kind === "no") return { ok: false, error: "Sign in first." };
  if (m.kind === "demo") return { ok: true };
  const admin = createServiceClient();
  if (!admin) return { ok: false, error: NUDGE_WORDS.failed };
  return sendNudge(admin, m.id, to, nyToday());
}
