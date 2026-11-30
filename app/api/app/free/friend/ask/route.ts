import { appJson, appRoute } from "@/lib/elite/app-api";
import { ADD_BY_LINK } from "@/lib/elite/friend-add";

// RETIRED Nov 30 2026 (Coach Yinka: "you can only find new people by
// link"). This route once looked up a typed @username and sent that player
// a friend request. It now refuses every call and looks nobody up; an older
// build's "Add a friend" screen shows the line, which says how a friend is
// added now (the link, or the QR code that carries it). Kept so an older
// build gets a plain answer rather than a missing page.
//   POST  ->  410 { ok: false, error }
export const dynamic = "force-dynamic";

export const POST = appRoute({ name: "free-friend-ask", access: "free_app", limit: 10 }, async () =>
  appJson({ ok: false, error: ADD_BY_LINK }, 410)
);
