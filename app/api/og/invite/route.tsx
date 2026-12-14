import { inviteLandingFor } from "@/lib/elite/tracker-server";
import { cleanClubCode, cleanReferralCode, crestOf } from "@/lib/elite/tracker";
import { invitePreview } from "@/lib/elite/invite-preview";
import { ogPicture } from "@/lib/elite/og-picture";
import { teamOrgBadge } from "@/lib/elite/official-teams-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The picture under an invite link (lib/elite/invite-preview.ts), drawn by
// the one shared card (lib/elite/og-picture.tsx) like every link we share:
// who sent it, the line, and the code to type. Public: it says only a
// first name or a club's name, as the /join page does; a club's card
// carries the club's logo, as the /join page does since Dec 5 2026.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const ref = cleanReferralCode(url.searchParams.get("ref"));
  const club = cleanClubCode(url.searchParams.get("club"));
  const landing = await inviteLandingFor(ref, club).catch(() => null);
  // a team's link (103) carries its club's crest and letters
  const org = landing?.kind === "club" ? await teamOrgBadge(landing.clubId).catch(() => null) : null;
  const p = invitePreview(
    landing?.kind === "friend" ? { kind: "friend", first: landing.first } : landing?.kind === "club" ? { kind: "club", name: landing.name, players: landing.players } : null,
    club ?? ref
  );
  return ogPicture({
    eyebrow: "STRIVE SOCCER",
    head: p.head,
    description: p.description,
    code: p.code,
    still: "juggling-head-it-up",
    // a club's invite shows the club's own logo (or its crest), never a player
    club:
      landing?.kind === "club"
        ? (() => {
            const c = crestOf(org ? { id: org.id, name: org.name } : { id: landing.clubId, name: landing.name });
            return { logo: org ? org.crest : landing.photo, letters: c.letters, from: c.from, to: c.to, ink: c.ink };
          })()
        : null,
  });
}
