import { publicAppRoute } from "@/lib/elite/app-api";
import { isFreeSignupOpen } from "@/lib/elite/tracker-server";
import { intakeColumnsReady } from "@/lib/elite/free-intake-server";
import { zipColumnsReady } from "@/lib/elite/suggestions-server";
import { kidModeReady } from "@/lib/elite/kid-server";

// Is free sign-up open right now? The same switch the website's /join
// reads (the coaches' switch at /coach/free). The app shows "Join free" on
// its sign-in screen only while this says yes. It also says no while the
// database cannot yet store a free account's quiz (migration 082): an
// account made then would have nowhere to go inside the app.
export const dynamic = "force-dynamic";

// zip: the sign-up asks for a zip code once it can be stored (111).
export const GET = publicAppRoute({ name: "free-open" }, async () => ({
  open: (await isFreeSignupOpen()) && (await intakeColumnsReady()),
  zip: await zipColumnsReady(),
  // kid mode (116): a player under 13 is sent to a parent to finish
  kids: await kidModeReady(),
}));
