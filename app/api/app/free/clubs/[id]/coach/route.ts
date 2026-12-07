import { UUID, appJson, appRoute } from "@/lib/elite/app-api";
import { clubCoachViewFor } from "@/lib/elite/club-coaches-server";
import { cleanPeriod } from "@/lib/elite/club-coaches";
import { nyToday } from "@/lib/elite/time";

// THE COACH VIEW of one club (migration 102, lib/elite/club-coaches.ts):
// every member of the club with their timed training in the period and the
// last day they trained. Never a training photo, a post, a note or props.
//   GET ?period=week|four   { coach: AppClubCoachView }
// A club's coach is an ordinary free account in the app, so this is a free
// app route like the rest of the club routes; only one of the club's listed
// coaches gets an answer. Anyone else, a member of the club and its captain
// included, gets 403. Strive staff read the same view on the website
// (/coach/free/club/[id]). Until 102 is applied nobody is a club coach (fail
// closed).
export const dynamic = "force-dynamic";

const NOT_FOUND = { error: "not_found" } as const;
const FORBIDDEN = { error: "forbidden" } as const;

export function GET(req: Request, ctx?: { params?: { id?: string } }): Promise<Response> {
  const id = ctx?.params?.id;
  return appRoute({ name: "free-club-coach", access: "free_app", limit: 60 }, async ({ viewer }) => {
    if (typeof id !== "string" || !UUID.test(id)) return appJson(NOT_FOUND, 404);
    const period = cleanPeriod(new URL(req.url).searchParams.get("period"));
    const view = await clubCoachViewFor(viewer, id, period, nyToday());
    if (view === "forbidden") return appJson(FORBIDDEN, 403);
    if (view === "missing") return appJson(NOT_FOUND, 404);
    return { coach: view };
  })(req);
}
