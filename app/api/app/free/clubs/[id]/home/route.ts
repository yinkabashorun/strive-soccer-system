import { UUID, appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { cleanCrewReason } from "@/lib/elite/crew-chat";
import { CREW_WORDS } from "@/lib/elite/crew-chat-words";
import {
  crewHomeFor,
  deleteCrewMessage,
  homeSlice,
  markCrewRead,
  propsCrewMessage,
  reportCrewMessage,
  rollCall,
  sendCrewMessage,
  setCrewGoal,
} from "@/lib/elite/crew-chat-server";
import { nyToday } from "@/lib/elite/time";

// THE CREW HOME AND THE CREW CHAT (121), for one of the crew's members.
// Kid accounts never reach it (kid-mode.ts KID_ROUTES does not name these
// routes, so appRoute refuses them by default).
//   GET  ?all=1    the crew home; with all=1 the whole chat, else its newest
//   POST { do: "send", body }              write a message (1 to 300, 200 a day)
//        { do: "delete", id }              delete your own
//        { do: "report", id, reason }      report one (never your own)
//        { do: "props", id, on }           props on a message, or take them back
//        { do: "roll_call" }               "Who's training today?", once a day
//        { do: "goal", hours }             the captain's goal, whole hours or null
//        { do: "read" }                    the chat was opened (the tab's dot)
export const dynamic = "force-dynamic";

type Ctx = { params?: { id?: string } };
const NOT_FOUND = { error: "not_found" } as const;

export function GET(req: Request, ctx?: Ctx): Promise<Response> {
  const id = ctx?.params?.id;
  return appRoute({ name: "crew-home", access: "free_app" }, async ({ viewer, req: r }) => {
    if (typeof id !== "string" || !UUID.test(id)) return appJson(NOT_FOUND, 404);
    const home = await crewHomeFor(viewer, id, nyToday());
    if (!home) return appJson(NOT_FOUND, 404);
    const all = new URL(r.url).searchParams.get("all") === "1";
    return { home: all ? home : homeSlice(home) };
  })(req);
}

export function POST(req: Request, ctx?: Ctx): Promise<Response> {
  const id = ctx?.params?.id;
  return appRoute({ name: "crew-chat", access: "free_app", limit: 60 }, async ({ viewer, req: r }) => {
    const body = await readJson(r);
    const bad = (error: string) => appJson({ ok: false, error }, 400);
    if (typeof id !== "string" || !UUID.test(id)) return bad(CREW_WORDS.notMember);
    const msg = typeof body?.id === "string" && UUID.test(body.id) ? body.id : null;
    const answer = (res: { ok: true } | { ok: false; error: string }) => (res.ok ? res : bad(res.error));
    switch (body?.do) {
      case "send":
        return answer(await sendCrewMessage(viewer, id, body.body));
      case "delete":
        return msg ? answer(await deleteCrewMessage(viewer, id, msg)) : bad(CREW_WORDS.gone);
      case "report": {
        const reason = cleanCrewReason(body.reason);
        if (!msg || !reason) return bad("Pick what is wrong with it.");
        return answer(await reportCrewMessage(viewer, id, msg, reason));
      }
      case "props":
        if (!msg || typeof body.on !== "boolean") return bad(CREW_WORDS.gone);
        return answer(await propsCrewMessage(viewer, id, msg, body.on));
      case "roll_call":
        return answer(await rollCall(viewer, id));
      case "goal":
        return answer(await setCrewGoal(viewer, id, body.hours ?? null));
      case "read":
        return answer(await markCrewRead(viewer, id));
      default:
        return bad("That didn't go through. Try again.");
    }
  })(req);
}
