import { appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { hideSuggestionFor, suggestionsFor } from "@/lib/elite/suggestions-server";
import { nyToday } from "@/lib/elite/time";

// SUGGESTED FOR YOU (111, lib/elite/suggestions.ts): who to add, ranked.
//   GET ?offset=&day=&hide=ID,ID   { available, items, next, day }
//     day: the day the first page was ranked on, sent back with later pages
//     hide: ids this phone hid while the x could not be stored (before 111)
//   POST { hide: ID }          the x: never suggested to this player again
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "free-suggestions", access: "free_app", limit: 60 }, async ({ req, viewer }) => {
  const q = new URL(req.url).searchParams;
  const hidden = (q.get("hide") ?? "").split(",").filter(Boolean).slice(0, 100);
  return suggestionsFor(viewer, nyToday(), q.get("offset"), hidden, q.get("day"));
});

export const POST = appRoute({ name: "free-suggestions-hide", access: "free_app", limit: 60 }, async ({ req, viewer }) => {
  const body = await readJson(req);
  const res = await hideSuggestionFor(viewer, body?.hide);
  return res.ok ? res : appJson({ error: "That didn't go through. Try again." }, 400);
});
