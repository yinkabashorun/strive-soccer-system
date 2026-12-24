import { createServiceClient } from "@/lib/elite/supabase/server";
import { GUEST_BUCKET, guestStorageKey } from "@/lib/elite/live-guest-photo";

// A Sunday Live guest photo, at /live-guests/<id>.jpg on our own site
// (live-guest-photo.ts). Only a file name the upload makes can be named.
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { file: string } }) {
  const key = guestStorageKey(params.file);
  const db = key ? createServiceClient() : null;
  if (!key || !db) return new Response("Not found", { status: 404 });
  const { data, error } = await db.storage.from(GUEST_BUCKET).download(key);
  if (error || !data) return new Response("Not found", { status: 404 });
  return new Response(data, {
    headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, immutable" },
  });
}
