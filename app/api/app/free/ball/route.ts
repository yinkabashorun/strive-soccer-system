import { UUID, appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { loadBall, passTheBall } from "@/lib/elite/ball-actions";
import { BALL_WORDS } from "@/lib/elite/ball";

// Pass the ball (lib/elite/ball.ts).
//   GET            who passed you the ball today, who you can pass it to,
//                  who you passed it to, and how far it has gone
//   POST { to }    pass it (one push to that friend)
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "free-ball", access: "free_app" }, async () => {
  const res = await loadBall();
  return res.ok ? res : appJson(res, 400);
});

export const POST = appRoute({ name: "free-ball-pass", access: "free_app", limit: 20 }, async ({ req }) => {
  const body = await readJson(req);
  if (typeof body?.to !== "string" || !UUID.test(body.to)) return appJson({ ok: false, error: BALL_WORDS.notFriend }, 400);
  const res = await passTheBall(body.to);
  return res.ok ? { ok: true } : appJson(res, 400);
});
