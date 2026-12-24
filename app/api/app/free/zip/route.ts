import { appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { setZipFor, zipFor } from "@/lib/elite/suggestions-server";
import { ZIP_BAD, ZIP_SAVE_ERROR } from "@/lib/elite/suggestions";

// The player's own zip code (111): only for "Near you" suggestions, never
// shown to anyone. A player in the free app (Strive Pro on top of it too);
// never a coach.
//   GET                          { available, zip, due }  due: show the pop-up now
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
  return appJson({ ...res, error: res.error === "bad_zip" ? ZIP_BAD : ZIP_SAVE_ERROR }, res.error === "bad_zip" ? 400 : 503);
});
