import { appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { attachAffiliate } from "@/lib/elite/affiliate-server";

// THE BOX BESIDE JOIN (lib/elite/affiliate.ts): an affiliate's code onto
// this account. One code per account, set once and never changed (the
// database holds it, migration 099); only before the account's first
// Strive Elite payment; never the affiliate's own code. Who it is for comes
// from the session, never the body. Held tight: a code is a short word.
//   POST { code } -> { ok: true, affiliate } | { ok: false, error }
export const dynamic = "force-dynamic";

export const POST = appRoute({ name: "affiliate-code", access: "free", limit: 10, windowMs: 10 * 60_000 }, async ({ req, viewer }) => {
  const body = await readJson(req);
  const res = await attachAffiliate(viewer.profile.id, body?.code, "typed", viewer.profile.email);
  return res.ok ? { ok: true, affiliate: res.view } : appJson({ ok: false, error: res.error }, 400);
});
