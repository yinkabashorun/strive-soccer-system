import { orgBadgeForCode } from "@/lib/elite/official-teams-server";
import { cleanReferralCode, crestOf } from "@/lib/elite/tracker";
import { OFFICIAL_LINK_LINE } from "@/lib/elite/official-teams";
import { ogPicture } from "@/lib/elite/og-picture";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The picture under a club's coach link (/team?org=CODE, 103): the club's
// own crest (or its letters in its colours) and its name, the one shared
// card every link uses (lib/elite/og-picture.tsx). Never a drill still,
// never a player.
export async function GET(req: Request) {
  const code = cleanReferralCode(new URL(req.url).searchParams.get("code"));
  const org = code ? await orgBadgeForCode(code).catch(() => null) : null;
  const name = org?.name ?? "Your club";
  const c = crestOf({ id: org?.id ?? "club", name });
  return ogPicture({
    eyebrow: "STRIVE SOCCER",
    head: name,
    description: OFFICIAL_LINK_LINE,
    code: org?.code ?? null,
    still: "juggling-head-it-up",
    club: { logo: org?.crest ?? null, letters: c.letters, from: c.from, to: c.to, ink: c.ink },
  });
}
