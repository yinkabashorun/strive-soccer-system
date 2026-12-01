import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { inviteLandingFor } from "@/lib/elite/tracker-server";
import { cleanClubCode, cleanReferralCode } from "@/lib/elite/tracker";
import { invitePreview } from "@/lib/elite/invite-preview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The picture under an invite link (lib/elite/invite-preview.ts): 1200 x
// 630, the size iMessage, Instagram and WhatsApp show. Black, STRIVE SOCCER
// in gold, who sent it in the headline face, the line, and the code. Public:
// it says only a first name or a club's name, as the /join page does.

const FONT_DIR = join(process.cwd(), "lib", "elite", "fonts");
let assets: Promise<{ oswald: Buffer; inter: Buffer; icon: string }> | null = null;
function loadAssets() {
  assets ??= Promise.all([
    readFile(join(FONT_DIR, "Oswald-Bold.ttf")),
    readFile(join(FONT_DIR, "Inter-SemiBold.ttf")),
    readFile(join(process.cwd(), "public", "icon-512.png")),
  ]).then(([oswald, inter, icon]) => ({ oswald, inter, icon: `data:image/png;base64,${icon.toString("base64")}` }));
  return assets;
}

const GOLD = "#c8a858";
const BONE = "#F2EFE8";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const ref = cleanReferralCode(url.searchParams.get("ref"));
  const club = cleanClubCode(url.searchParams.get("club"));
  const landing = await inviteLandingFor(ref, club).catch(() => null);
  const p = invitePreview(
    landing?.kind === "friend" ? { kind: "friend", first: landing.first } : landing?.kind === "club" ? { kind: "club", name: landing.name } : null,
    club ?? ref
  );
  const { oswald, inter, icon } = await loadAssets();
  const picture = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#000000", color: BONE, padding: "64px 72px" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1 }}>
          <div style={{ display: "flex", fontFamily: "Inter", fontSize: 28, letterSpacing: 8, color: GOLD }}>STRIVE SOCCER</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontFamily: "Oswald", fontSize: p.head.length > 22 ? 76 : 96, lineHeight: 1.05, textTransform: "uppercase" }}>{p.head}</div>
            <div style={{ display: "flex", fontFamily: "Inter", fontSize: 32, marginTop: 20, color: "rgba(242,239,232,0.8)" }}>{p.description}</div>
          </div>
          {p.code ? (
            <div style={{ display: "flex", fontFamily: "Inter", fontSize: 30, color: GOLD }}>{`Code ${p.code}`}</div>
          ) : (
            <div style={{ display: "flex" }} />
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", marginLeft: 40 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={icon} width={220} height={220} alt="" />
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Oswald", data: oswald, weight: 700, style: "normal" },
        { name: "Inter", data: inter, weight: 600, style: "normal" },
      ],
    }
  );
  // a name can change; an hour is plenty for a link preview
  return new Response(picture.body, {
    status: 200,
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" },
  });
}
