import { appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { setZipFor, zipFor } from "@/lib/elite/suggestions-server";
import { ZIP_BAD, ZIP_SAVE_ERROR, ZIP_UNKNOWN } from "@/lib/elite/suggestions";

// The player's own zip code (111): only for "Near you" suggestions, never
// shown to anyone. A player in the free app (Strive Elite on top of it too);
// never a coach.
//   GET                          { available, zip, due, place }  due: show the pop-up now
//   (is a zip real, and where: GET /api/app/zip?zip=20155)
//   POST { zip } | { later } | { never } | { clear }   the same, after
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "free-zip", access: "free_app" }, async ({ viewer }) => zipFor(viewer));

export const POST = appRoute({ name: "free-zip", access: "free_app", limit: 20 }, async ({ req, viewer }) => {
  const body = await readJson(req);
  const res = await setZipFor(viewer, {
    zip: body?.zip,
    later: body?.later === true,
    never: body?.never === true,
    clear: body?.clear === true,
  });
  if (res.ok) return res;
  const words = res.error === "bad_zip" ? ZIP_BAD : res.error === "unknown_zip" ? ZIP_UNKNOWN : ZIP_SAVE_ERROR;
  return appJson({ ...res, error: words }, res.error === "bad_zip" || res.error === "unknown_zip" ? 400 : 503);
});
