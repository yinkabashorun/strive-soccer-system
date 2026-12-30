import { ogPicture } from "@/lib/elite/og-picture";
import { linkPreview, type LinkKind } from "@/lib/elite/link-preview";
import { cleanParentCode } from "@/lib/elite/parent-link";
import { ownerOf } from "@/lib/elite/parent-link-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The picture under every shared link that is not an invite
// (lib/elite/link-preview.ts): the app, Strive Elite, and the link a player
// sends a parent (which names the player by first name, as its page does).
// Public. Anything it cannot read falls back to the app's own card.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const asked = url.searchParams.get("kind");
  const kind: LinkKind = asked === "pro" || asked === "parent" || asked === "partners" ? asked : "app";
  let first: string | null = null;
  if (kind === "parent") {
    const code = cleanParentCode(url.searchParams.get("code"));
    const owner = code ? await ownerOf(code).catch(() => null) : null;
    first = owner ? owner.fullName.trim().split(/\s+/)[0] || null : null;
  }
  const p = linkPreview(kind, first);
  return ogPicture({ eyebrow: p.eyebrow, head: p.head, description: p.description, still: p.still });
}
