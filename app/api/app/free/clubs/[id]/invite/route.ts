import { UUID, appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { inviteListFor, sendCrewInvite } from "@/lib/elite/crew-invite-server";

// CREW INVITES (120, lib/elite/crew-invite.ts), the inviter's side. Any
// member of a crew invites their ACCEPTED FRIENDS; the friend joins with
// one tap (Coach Yinka, Dec 28 2026). Crews only: a team (103) answers 404.
//   GET                ->  { available, crew, friends: [{ id, name, initials, photo, state }] }
//   POST { id }        ->  { ok, state: "invited" } | { ok: false, error }
// A kid account (116) never reaches this route (lib/elite/kid-mode.ts
// KID_ROUTES does not name it).
export const dynamic = "force-dynamic";

const NOT_FOUND = { error: "not_found" } as const;
type Ctx = { params?: { id?: string } };

export function GET(req: Request, ctx?: Ctx): Promise<Response> {
  const id = ctx?.params?.id;
  return appRoute({ name: "free-club-invite", access: "free_app" }, async ({ viewer }) => {
    if (typeof id !== "string" || !UUID.test(id)) return appJson(NOT_FOUND, 404);
    const list = await inviteListFor(viewer, id);
    return list ? { ok: true, ...list } : appJson(NOT_FOUND, 404);
  })(req);
}

export function POST(req: Request, ctx?: Ctx): Promise<Response> {
  const id = ctx?.params?.id;
  return appRoute({ name: "free-club-invite", access: "free_app", limit: 60, windowMs: 10 * 60_000 }, async ({ req: r, viewer }) => {
    if (typeof id !== "string" || !UUID.test(id)) return appJson(NOT_FOUND, 404);
    const body = await readJson(r);
    const who = body?.id;
    if (typeof who !== "string" || !UUID.test(who) || who === viewer.profile.id) return appJson({ ok: false, error: "Pick a friend to invite." }, 400);
    const res = await sendCrewInvite(viewer, id, who);
    return res.ok ? res : appJson(res, 400);
  })(req);
}
