import { inviteLandingFor } from "@/lib/elite/tracker-server";
import { cleanClubCode, cleanReferralCode } from "@/lib/elite/tracker";
import { invitePreview } from "@/lib/elite/invite-preview";
import { ogPicture } from "@/lib/elite/og-picture";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The picture under an invite link (lib/elite/invite-preview.ts), drawn by
// the one shared card (lib/elite/og-picture.tsx) like every link we share:
// who sent it, the line, and the code to type. Public: it says only a
// first name or a club's name, as the /join page does.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const ref = cleanReferralCode(url.searchParams.get("ref"));
  const club = cleanClubCode(url.searchParams.get("club"));
  const landing = await inviteLandingFor(ref, club).catch(() => null);
  const p = invitePreview(
    landing?.kind === "friend" ? { kind: "friend", first: landing.first } : landing?.kind === "club" ? { kind: "club", name: landing.name } : null,
    club ?? ref
  );
  return ogPicture({
    eyebrow: "STRIVE SOCCER",
    head: p.head,
    description: p.description,
    code: p.code,
    still: landing?.kind === "club" ? "speed-sprint-around-the-cones" : "juggling-head-it-up",
  });
}
