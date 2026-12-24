import { appRoute } from "@/lib/elite/app-api";
import { contactSuggestionsFor } from "@/lib/elite/suggestions-server";
import { CONTACT_HASHES_MAX } from "@/lib/elite/suggestions";

// CONTACTS ALREADY ON THE APP (111): the phone sends SHA-256 of each
// contact's number and email (lib/elite/suggestions.ts contactHashes). The
// server compares them with its own players' in memory and answers with the
// players who match. NOTHING the phone sent is stored or logged.
//   POST { hashes: string[] }   { items }
// Held tight: 6 reads a quarter of an hour per player. The body may carry
// up to CONTACT_HASHES_MAX scrambled entries (68 bytes each), more than the
// app API's usual 64 KB, so it is read here with its own cap.
export const dynamic = "force-dynamic";

const MAX_BYTES = CONTACT_HASHES_MAX * 68 + 1024;

export const POST = appRoute({ name: "free-suggestions-contacts", access: "free_app", limit: 6, windowMs: 15 * 60_000 }, async ({ req, viewer }) => {
  const text = await req.text().catch(() => "");
  let hashes: unknown = null;
  if (text && text.length <= MAX_BYTES) {
    try {
      hashes = (JSON.parse(text) as { hashes?: unknown } | null)?.hashes ?? null;
    } catch {
      hashes = null;
    }
  }
  return contactSuggestionsFor(viewer, hashes);
});
