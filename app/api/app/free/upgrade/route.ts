import { appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { startProFromFree } from "@/lib/elite/free-upgrade-server";
import { storySpots } from "@/lib/elite/pro-story";

// "Start" on the offer: this free account's own member row is made (once)
// and the card checkout is opened for it (lib/elite/free-upgrade-server.ts).
// Who it is for is the signed-in account; the request carries only what the player picked to work on.
// Answers with the checkout's address, which the app opens in a sheet.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = appRoute({ name: "free-upgrade", access: "free_only", limit: 10, windowMs: 10 * 60_000 }, async ({ req, viewer }) => {
  // quizFirst: a build that can open the quiz before the 3 free days says
  // so; older builds keep starting straight away (the quiz after paying)
  const body = await readJson(req).catch(() => null);
  const quizFirst = Boolean(body && (body as { quizFirst?: unknown }).quizFirst === true);
  // what the player picked to work on (build 33 and newer): only our own six
  const spots = storySpots((body as { spots?: unknown } | null)?.spots);
  const res = await startProFromFree(viewer, req.headers.get("user-agent"), { quizFirst, spots });
  if (res.ok) return { ok: true, url: res.url, trial: res.trial };
  // the quiz comes first (the 3 free days, Dec 12 2026): the app opens it
  if (res.needsQuiz) return { ok: false, needsQuiz: true, error: res.error };
  return appJson({ ok: false, error: res.error }, res.status);
});
