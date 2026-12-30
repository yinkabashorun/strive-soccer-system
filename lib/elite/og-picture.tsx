import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// THE ONE PICTURE every shared link shows (lib/elite/link-preview.ts): 1200
// x 630, the size iMessage, Instagram and WhatsApp show. Drawn the way the
// app is: black, the eyebrow in gold, the headline in Oswald, one line, a
// gold code chip when there is a code, and a real drill still on the right
// fading into the black, with the Strive coin on it.

const FONT_DIR = join(process.cwd(), "lib", "elite", "fonts");
let fonts: Promise<{ oswald: Buffer; inter: Buffer; icon: string }> | null = null;
export function loadFonts() {
  fonts ??= Promise.all([
    readFile(join(FONT_DIR, "Oswald-Bold.ttf")),
    readFile(join(FONT_DIR, "Inter-SemiBold.ttf")),
    readFile(join(process.cwd(), "public", "icon-512.png")),
  ]).then(([oswald, inter, icon]) => ({ oswald, inter, icon: `data:image/png;base64,${icon.toString("base64")}` }));
  return fonts;
}
const stills = new Map<string, Promise<string | null>>();
function loadStill(name: string): Promise<string | null> {
  if (!/^[a-z0-9-]+$/.test(name)) return Promise.resolve(null);
  if (!stills.has(name)) {
    stills.set(
      name,
      // "og-" names are photos made for a link card (public/og), the rest
      // are drill stills (public/drills/posters)
      readFile(
        name.startsWith("og-")
          ? join(process.cwd(), "public", "og", `${name.slice(3)}.jpg`)
          : join(process.cwd(), "public", "drills", "posters", `${name}.jpg`)
      )
        .then((b) => `data:image/jpeg;base64,${b.toString("base64")}`)
        .catch(() => null)
    );
  }
  return stills.get(name)!;
}

const GOLD = "#c8a858";
const BONE = "#F2EFE8";

// A club's invite carries the club's own logo, big and round with a gold
// ring, in place of the drill still (Coach Yinka, Dec 6 2026: the cover
// should look like the club). No logo: the club's crest letters in its
// colours. Never a player's photo.
export type OgClubBadge = { logo: string | null; letters: string; from: string; to: string; ink: string };

export async function loadLogo(url: string | null): Promise<string | null> {
  if (url && /^data:image\/(jpeg|png|webp);base64,/.test(url)) return url;
  if (!url || !/^https:\/\//.test(url)) return null;
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "image/jpeg";
    if (!/^image\/(jpeg|png|webp)/.test(type)) return null;
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

export async function ogPicture(p: { eyebrow: string; head: string; description: string; code?: string | null; still: string; club?: OgClubBadge | null }): Promise<Response> {
  const [{ oswald, inter, icon }, stillImg, logo] = await Promise.all([loadFonts(), p.club ? Promise.resolve(null) : loadStill(p.still), loadLogo(p.club?.logo ?? null)]);
  const still = p.club ? null : stillImg;
  const size = p.head.length > 30 ? 64 : p.head.length > 20 ? 78 : 92;
  const picture = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#000000", color: BONE, position: "relative" }}>
        {still ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={still} width={520} height={630} alt="" style={{ position: "absolute", right: 0, top: 0, width: 520, height: 630, objectFit: "cover" }} />
        ) : null}
        {/* the still's left edge fades into the black: thin strips, since
            the picture renderer draws a gradient over an image unreliably */}
        {still
          ? Array.from({ length: 64 }, (_, i) => (
              <div
                key={i}
                style={{ position: "absolute", top: 0, left: 680 + i * 4, width: 4, height: 630, display: "flex", backgroundColor: `rgba(0,0,0,${Math.pow(1 - i / 64, 1.6).toFixed(3)})` }}
              />
            ))
          : null}
        {p.club ? (
          <div style={{ position: "absolute", right: 70, top: 105, width: 420, height: 420, borderRadius: 210, display: "flex", alignItems: "center", justifyContent: "center", background: `linear-gradient(135deg, #f0dca0, ${GOLD} 55%, #8c6d2c)` }}>
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} width={396} height={396} alt="" style={{ width: 396, height: 396, borderRadius: 198, objectFit: "cover" }} />
            ) : (
              <div style={{ width: 396, height: 396, borderRadius: 198, display: "flex", alignItems: "center", justifyContent: "center", background: `linear-gradient(160deg, ${p.club.from}, ${p.club.to})`, color: BONE, fontFamily: "Oswald", fontSize: 150 }}>
                {p.club.letters}
              </div>
            )}
          </div>
        ) : null}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={icon} width={84} height={84} alt="" style={{ position: "absolute", right: 40, bottom: 40, borderRadius: 42, border: "2px solid rgba(242,239,232,0.85)" }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 720, height: "100%", padding: "60px 0 60px 72px" }}>
          <div style={{ display: "flex", fontFamily: "Inter", fontSize: 26, letterSpacing: 8, color: GOLD }}>{p.eyebrow}</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontFamily: "Oswald", fontSize: size, lineHeight: 1.08, textTransform: "uppercase" }}>{p.head}</div>
            <div style={{ display: "flex", fontFamily: "Inter", fontSize: 28, lineHeight: 1.35, marginTop: 20, color: "rgba(242,239,232,0.8)" }}>{p.description}</div>
          </div>
          {p.code ? (
            <div style={{ display: "flex", alignItems: "center" }}>
              <div style={{ display: "flex", fontFamily: "Inter", fontSize: 28, color: GOLD, border: `2px solid ${GOLD}`, borderRadius: 999, padding: "8px 22px" }}>{`Code ${p.code}`}</div>
              {p.club ? <div style={{ display: "flex", fontFamily: "Inter", fontSize: 24, marginLeft: 22, color: "rgba(242,239,232,0.6)" }}>Free on the App Store</div> : null}
            </div>
          ) : (
            <div style={{ display: "flex", fontFamily: "Inter", fontSize: 24, color: "rgba(242,239,232,0.55)" }}>thestriveapp.com</div>
          )}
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
