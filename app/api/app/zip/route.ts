import { appJson, publicAppRoute } from "@/lib/elite/app-api";
import { lookupZip } from "@/lib/elite/suggestions-server";
import { ZIP_BAD } from "@/lib/elite/suggestions";

// Is it a real US zip code, and where? (Coach Yinka, Dec 25 2026: "it
// should show there city and state ... where they cant make up a random
// one or make a mistake".) Open to anyone, because sign-up asks the zip
// before the account exists. It answers only a town for a zip, the same
// thing any map or post office answers; nothing about any player.
//   GET ?zip=20155   { zip: "20155", place: "Gainesville, VA" }
//   GET ?zip=00000   { zip: "00000", place: null }   not a real zip
export const dynamic = "force-dynamic";

export const GET = publicAppRoute({ name: "zip-lookup", limit: 300 }, async (req) => {
  return lookupZip(new URL(req.url).searchParams.get("zip")) ?? appJson({ error: ZIP_BAD }, 400);
});
