import { appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { readMyAnswers, saveMyAnswer } from "@/lib/elite/my-answers-server";

// Your goals and answers (lib/elite/my-answers.ts): every answer from the
// quiz, and one answer changed at a time. A member or a free account, each
// their own answers only (the account comes from the session, never the body).
export const dynamic = "force-dynamic";

const whoOf = (viewer: { profile: { id: string }; playerId: string | null }, free: boolean) => ({
  profileId: viewer.profile.id,
  playerId: viewer.playerId,
  free,
});

export const GET = appRoute({ name: "answers", access: "person" }, async ({ viewer, state }) => {
  const out = await readMyAnswers(whoOf(viewer, state.kind === "free"));
  return out ?? appJson({ error: "unavailable" }, 409);
});

export const POST = appRoute({ name: "answers", access: "person", limit: 30 }, async ({ req, viewer, state }) => {
  const body = await readJson(req);
  const res = await saveMyAnswer(whoOf(viewer, state.kind === "free"), body?.step, body?.answers);
  if (res.ok) return res.answers;
  return appJson({ ok: false, error: res.error }, res.status);
});
