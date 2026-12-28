import { UUID, appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { CREW_SHARE_WORDS } from "@/lib/elite/social-batch";
import { myCrewsFor, shareToCrew } from "@/lib/elite/social-batch-server";

// SHARE A POST TO YOUR CREW (122): the crews the caller is in (the picker),
// and sharing one post into one of them. Only a post every member could
// already open (social-batch-server.ts shareToCrew). The crew chat shows
// what was shared (crewSharedPostsFor).
//   GET                      -> { crews: [{ id, name }] }
//   POST { post, crew }      -> { ok, line } | { ok: false, error }
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "free-crew-share", access: "free_app" }, async ({ viewer, tracker }) => {
  if (!tracker || viewer.demo) return { crews: [] };
  return { crews: await myCrewsFor(viewer.profile.id) };
});

export const POST = appRoute({ name: "free-crew-share", access: "free_app", limit: 30 }, async ({ req, viewer, tracker }) => {
  if (!tracker || viewer.demo) return appJson({ ok: false, error: CREW_SHARE_WORDS.notReady }, 409);
  const body = await readJson(req);
  if (typeof body?.post !== "string" || !UUID.test(body.post) || typeof body?.crew !== "string" || !UUID.test(body.crew)) {
    return appJson({ ok: false, error: CREW_SHARE_WORDS.notThere }, 400);
  }
  const res = await shareToCrew(viewer.profile.id, body.post, body.crew);
  if (res.ok) return { ok: true, line: res.already ? CREW_SHARE_WORDS.already(res.crew) : CREW_SHARE_WORDS.done(res.crew) };
  const error =
    res.reason === "no_crew"
      ? CREW_SHARE_WORDS.noCrew
      : res.reason === "not_member"
        ? CREW_SHARE_WORDS.notYourCrew
        : res.reason === "not_there"
          ? CREW_SHARE_WORDS.notThere
          : CREW_SHARE_WORDS.notReady;
  return appJson({ ok: false, error }, 400);
});
