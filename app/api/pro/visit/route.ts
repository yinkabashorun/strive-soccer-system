import { NextResponse } from "next/server";
import { cleanAdTags } from "@/lib/elite/ad-visit";
import { recordVisit } from "@/lib/elite/ad-visit-server";
import { isNativeUserAgent } from "@/lib/elite/app-links";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The Strive Elite page and its sign-up say they were opened, with the ad's
// tags off the link (lib/elite/ad-visit.ts). Always the same empty answer:
// it tells a caller nothing and never gets in a visitor's way. The iPhone
// app is never counted.
//
// POST { step: "visit" | "signup", tags: { utm_source, utm_campaign, utm_content, ad_id } }
export async function POST(req: Request) {
  const ok = new NextResponse(null, { status: 204 });
  if (isNativeUserAgent(req.headers.get("user-agent"))) return ok;
  if (!rateLimit(`pro-visit:${clientIp(req)}`, 300, 10 * 60_000)) return ok;
  const body = (await req.json().catch(() => null)) as { step?: unknown; tags?: Record<string, unknown> } | null;
  if (body?.step !== "visit" && body?.step !== "signup") return ok;
  await recordVisit(body.step, cleanAdTags(body.tags)).catch(() => undefined);
  return ok;
}
