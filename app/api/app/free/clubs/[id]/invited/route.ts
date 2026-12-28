import { UUID, appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { answerCrewInvite, crewInviteFor } from "@/lib/elite/crew-invite-server";

// CREW INVITES (120, lib/elite/crew-invite.ts), the invited friend's side.
// What a push or the Clubs tab opens: the crew, its faces, its week, who
// invited this player, and ONE button.
//   GET                 ->  { ok, available, crew, from, state, line }
//                           state "join": the invite stands, Join is instant
//                           state "gone": no invite (or it no longer stands)
//                           state "joined": already in the crew
//   POST { join: true }  ->  join now, through joinClub (caps, removals, kids)
//   POST { join: false } ->  Not now: the invite is taken back
// Without an invite nothing here joins anyone: a crew's code still asks
// the captain (the door's own route).
export const dynamic = "force-dynamic";

const NOT_FOUND = { error: "not_found" } as const;
type Ctx = { params?: { id?: string } };

export function GET(req: Request, ctx?: Ctx): Promise<Response> {
  const id = ctx?.params?.id;
  return appRoute({ name: "free-club-invited", access: "free_app" }, async ({ viewer }) => {
    if (typeof id !== "string" || !UUID.test(id)) return appJson(NOT_FOUND, 404);
    const view = await crewInviteFor(viewer, id);
    return view ? { ok: true, ...view } : appJson(NOT_FOUND, 404);
  })(req);
}

export function POST(req: Request, ctx?: Ctx): Promise<Response> {
  const id = ctx?.params?.id;
  return appRoute({ name: "free-club-invited", access: "free_app", limit: 20 }, async ({ req: r, viewer }) => {
    if (typeof id !== "string" || !UUID.test(id)) return appJson(NOT_FOUND, 404);
    const body = await readJson(r);
    if (typeof body?.join !== "boolean") return appJson({ ok: false, error: "That didn't go through. Try again." }, 400);
    const res = await answerCrewInvite(viewer, id, body.join);
    return res.ok ? res : appJson(res, 400);
  })(req);
}
