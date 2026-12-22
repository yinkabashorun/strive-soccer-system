import { NextResponse } from "next/server";
import { verifyMuxSignature } from "@/lib/elite/mux";
import { applyMuxEvent } from "@/lib/elite/sunday-live-server";

// MUX'S WEBHOOK FOR SUNDAY LIVE (109). Mux calls it when the stream goes
// live (video.live_stream.active), goes idle (video.live_stream.idle) and
// when the recording is ready (video.asset.ready). FAILS CLOSED: no
// MUX_WEBHOOK_SECRET, or a Mux-Signature that does not match the raw body,
// and nothing is read or written. Events for any other stream are ignored.
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export async function POST(req: Request) {
  const secret = process.env.MUX_WEBHOOK_SECRET?.trim();
  if (!secret) return NextResponse.json({ ok: false }, { status: 404 });
  const raw = await req.text();
  if (raw.length > 200_000 || !verifyMuxSignature(raw, req.headers.get("mux-signature"), secret)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  let event: unknown = null;
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const result = await applyMuxEvent(event).catch(() => "ignored" as const);
  return NextResponse.json({ ok: true, result });
}
