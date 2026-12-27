"use server";

import { createServiceClient } from "./supabase/server";
import { getViewer } from "./session";
import { nyToday } from "./time";
import { getTracker } from "./tracker-server";
import { BALL_WORDS, type BallView } from "./ball";
import { ballViewFor, passBall, type PassResult } from "./ball-server";

// Pass the ball (ball.ts). Who is acting comes from the session, never
// from the request; only then is the service client used. The example
// account answers ok and sends nothing.

type Me = { kind: "no" } | { kind: "demo" } | { kind: "ok"; id: string };
const EMPTY: BallView = { from: null, canPass: false, passedTo: null, friends: [], chain: 1 };

async function me(): Promise<Me> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "player") return { kind: "no" };
  if (viewer.demo) return { kind: "demo" };
  if (!(await getTracker(viewer.profile.id))) return { kind: "no" };
  return { kind: "ok", id: viewer.profile.id };
}

export async function loadBall(): Promise<({ ok: true } & BallView) | { ok: false; error: string }> {
  const m = await me();
  if (m.kind === "no") return { ok: false, error: "Sign in first." };
  if (m.kind === "demo") return { ok: true, ...EMPTY };
  const admin = createServiceClient();
  if (!admin) return { ok: true, ...EMPTY };
  return { ok: true, ...(await ballViewFor(admin, m.id, nyToday())) };
}

export async function passTheBall(to: string): Promise<PassResult> {
  if (typeof to !== "string" || to.length === 0 || to.length > 64) return { ok: false, error: BALL_WORDS.notFriend };
  const m = await me();
  if (m.kind === "no") return { ok: false, error: "Sign in first." };
  if (m.kind === "demo") return { ok: true };
  const admin = createServiceClient();
  if (!admin) return { ok: false, error: BALL_WORDS.failed };
  return passBall(admin, m.id, to, nyToday());
}
