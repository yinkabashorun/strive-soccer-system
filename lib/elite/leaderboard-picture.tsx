import { ImageResponse } from "next/og";
import { loadFonts, loadLogo } from "./og-picture";
import { timeLabel, weekLabel } from "./leaderboard-post";
import type { PostRow } from "./leaderboard-post-server";

// THE WEEKLY TOP-5 POST, 1080 x 1350 (Instagram's 4:5 feed size). Picture
// first (Coach Yinka, Dec 14 2026): each player's own profile photo, big,
// with their place, name, @username and training time. Number 1 across the
// top, 2 to 5 in two rows under it. Black and gold, Oswald and Inter, the
// app's own look.

const GOLD = "#c8a858";
const BONE = "#F2EFE8";
// the place and the time on a player's slide, brighter and lit so they pop
// over any photo (Coach Yinka, Dec 14 2026: "can their numbers pop more?")
const GOLD_BRIGHT = "#F4D27A";
const NUMBER_GLOW = "0 6px 28px rgba(0,0,0,0.95), 0 0 42px rgba(244,210,122,0.45)";
const GOLD_METAL = "linear-gradient(135deg, #f0dca0, #c8a858 55%, #8c6d2c)";

function Photo({ src, size, name }: { src: string | null; size: number; name: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} width={size} height={size} alt="" style={{ width: size, height: size, objectFit: "cover", borderRadius: 20 }} />;
  }
  const letters = name.split(/\s+/).map((w) => w[0] ?? "").join("").slice(0, 2).toUpperCase();
  return (
    <div style={{ width: size, height: size, borderRadius: 20, display: "flex", alignItems: "center", justifyContent: "center", background: "#1a1a1a", color: BONE, fontFamily: "Oswald", fontSize: size / 3 }}>
      {letters}
    </div>
  );
}

function Rank({ n, size }: { n: number; size: number }) {
  return (
    <div style={{ position: "absolute", left: 14, top: 14, width: size, height: size, borderRadius: size / 2, display: "flex", alignItems: "center", justifyContent: "center", background: GOLD_METAL, color: "#000", fontFamily: "Oswald", fontSize: size * 0.58 }}>
      {String(n)}
    </div>
  );
}

const FONTS = (oswald: Buffer, inter: Buffer) => [
  { name: "Oswald", data: oswald, weight: 700 as const, style: "normal" as const },
  { name: "Inter", data: inter, weight: 600 as const, style: "normal" as const },
];
const asPng = (img: ImageResponse) =>
  new Response(img.body, { status: 200, headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });

// ONE PLAYER'S SLIDE (Coach Yinka, Dec 14 2026: "each player needs their
// own slide"): the player's own profile photo filling the frame, the place
// big in gold, the name, @username and the week's training time over a
// dark fall at the bottom.
export async function playerSlide(row: PostRow, week: { monday: string; sunday: string }, total: number): Promise<Response> {
  const [{ oswald, inter, icon }, photo] = await Promise.all([loadFonts(), loadLogo(row.photo)]);
  const fall = Array.from({ length: 72 }, (_, i) => i);
  const img = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#000", color: BONE, position: "relative" }}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} width={1080} height={1350} alt="" style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1350, objectFit: "cover" }} />
        ) : (
          <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1350, display: "flex", alignItems: "center", justifyContent: "center", background: "#141414", fontFamily: "Oswald", fontSize: 320, color: "rgba(242,239,232,0.25)" }}>
            {row.name.split(/\s+/).map((w) => w[0] ?? "").join("").slice(0, 2).toUpperCase()}
          </div>
        )}
        {/* a dark fall at the top for the eyebrow and at the bottom for the
            words: thin strips, since the renderer draws a gradient over an
            image unreliably */}
        {Array.from({ length: 140 }, (_, i) => (
          <div key={`t${i}`} style={{ position: "absolute", left: 0, top: i * 2, width: 1080, height: 2, display: "flex", backgroundColor: `rgba(0,0,0,${(0.82 * Math.pow(1 - i / 140, 1.2)).toFixed(3)})` }} />
        ))}
        {fall.map((i) => (
          <div key={`b${i}`} style={{ position: "absolute", left: 0, top: 560 + i * 11, width: 1080, height: 11, display: "flex", backgroundColor: `rgba(0,0,0,${(0.95 * Math.min(1, Math.pow(i / 46, 0.9))).toFixed(3)})` }} />
        ))}
                <div style={{ position: "absolute", left: 56, top: 52, right: 56, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", fontFamily: "Inter", fontSize: 24, letterSpacing: 6, color: GOLD, textShadow: "0 2px 8px rgba(0,0,0,0.9)" }}>{`${postHeadline(total)} · ${weekLabel(week).toUpperCase()}`}</div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={icon} width={84} height={84} alt="" style={{ borderRadius: 42, border: "2px solid rgba(242,239,232,0.85)" }} />
        </div>
        <div style={{ position: "absolute", left: 56, right: 56, bottom: 56, display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <div style={{ display: "flex", fontFamily: "Oswald", fontSize: 260, lineHeight: 0.95, color: GOLD_BRIGHT, textShadow: NUMBER_GLOW }}>{`#${row.rank}`}</div>
          </div>
          <div style={{ display: "flex", fontFamily: "Oswald", fontSize: row.name.length > 12 ? 96 : 120, lineHeight: 1.1, marginTop: 10 }}>{row.name.toUpperCase()}</div>
          {row.username ? <div style={{ display: "flex", fontFamily: "Inter", fontSize: 34, color: "rgba(242,239,232,0.8)", marginTop: 4 }}>{`@${row.username}`}</div> : null}
          {/* the time, then its label on its own line under it: the renderer
              does not line two sizes up on one baseline evenly (Coach Yinka,
              Dec 14 2026: "isn't even") */}
          <div style={{ display: "flex", flexDirection: "column", marginTop: 22 }}>
            <div style={{ display: "flex", fontFamily: "Oswald", fontSize: 140, lineHeight: 1.02, color: GOLD_BRIGHT, textShadow: NUMBER_GLOW }}>{timeLabel(row.minutes)}</div>
            <div style={{ display: "flex", fontFamily: "Inter", fontSize: 26, letterSpacing: 5, color: "rgba(242,239,232,0.75)", marginTop: 4 }}>OF TIMED TRAINING</div>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 26, fontFamily: "Inter", fontSize: 24 }}>
            <div style={{ display: "flex", color: "rgba(242,239,232,0.7)" }}>Train. Post it. Make the board.</div>
            <div style={{ display: "flex", color: GOLD }}>Strive Soccer on the App Store</div>
          </div>
        </div>
      </div>
    ),
    { width: 1080, height: 1350, fonts: FONTS(oswald, inter) }
  );
  return asPng(img);
}

// "TOP 5 OF THE WEEK", or with one featured player "PLAYER OF THE WEEK"
// (never "TOP 1").
export function postHeadline(n: number): string {
  return n === 1 ? "PLAYER OF THE WEEK" : `TOP ${n} OF THE WEEK`;
}

// THE COVER: all of them on one slide, the first slide of the carousel.
export async function leaderboardPicture(rows: readonly PostRow[], week: { monday: string; sunday: string }): Promise<Response> {
  const [{ oswald, inter, icon }, ...photos] = await Promise.all([loadFonts(), ...rows.map((r) => loadLogo(r.photo))]);
  const first = rows[0];
  const rest = rows.slice(1, 5);
  const SMALL = 484;
  const picture = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#000", color: BONE, padding: "56px 48px 44px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontFamily: "Inter", fontSize: 24, letterSpacing: 6, color: GOLD }}>{`STRIVE SOCCER · ${weekLabel(week).toUpperCase()}`}</div>
            <div style={{ display: "flex", fontFamily: "Oswald", fontSize: 92, lineHeight: 1.1, marginTop: 6 }}>{postHeadline(rows.length)}</div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={icon} width={96} height={96} alt="" style={{ borderRadius: 48, border: "2px solid rgba(242,239,232,0.85)" }} />
        </div>
        {first && rest.length === 0 ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 28 }}>
            <div style={{ display: "flex", position: "relative", padding: 8, borderRadius: 32, background: GOLD_METAL }}>
              <Photo src={photos[0] ?? null} size={500} name={first.name} />
              <Rank n={1} size={120} />
            </div>
            <div style={{ display: "flex", fontFamily: "Oswald", fontSize: 96, lineHeight: 1.1, marginTop: 22 }}>{first.name.toUpperCase()}</div>
            {first.username ? <div style={{ display: "flex", fontFamily: "Inter", fontSize: 32, color: "rgba(242,239,232,0.7)", marginTop: 2 }}>{`@${first.username}`}</div> : null}
            <div style={{ display: "flex", fontFamily: "Oswald", fontSize: 100, lineHeight: 1.1, marginTop: 8, color: GOLD }}>{timeLabel(first.minutes)}</div>
          </div>
        ) : first ? (
          <div style={{ display: "flex", marginTop: 28, alignItems: "center" }}>
            <div style={{ display: "flex", position: "relative", padding: 6, borderRadius: 26, background: GOLD_METAL }}>
              <Photo src={photos[0] ?? null} size={392} name={first.name} />
              <Rank n={1} size={92} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", marginLeft: 40, flex: 1 }}>
              <div style={{ display: "flex", fontFamily: "Inter", fontSize: 26, letterSpacing: 5, color: GOLD }}>MOST TRAINING</div>
              <div style={{ display: "flex", fontFamily: "Oswald", fontSize: 76, lineHeight: 1.1, marginTop: 8 }}>{first.name.toUpperCase()}</div>
              {first.username ? <div style={{ display: "flex", fontFamily: "Inter", fontSize: 30, color: "rgba(242,239,232,0.7)", marginTop: 4 }}>{`@${first.username}`}</div> : null}
              <div style={{ display: "flex", fontFamily: "Oswald", fontSize: 96, lineHeight: 1.1, marginTop: 18, color: GOLD }}>{timeLabel(first.minutes)}</div>
            </div>
          </div>
        ) : null}
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", marginTop: 44 }}>
          {rest.map((r, i) => (
            <div key={r.id} style={{ display: "flex", width: SMALL, alignItems: "center", marginBottom: 36 }}>
              <div style={{ display: "flex", position: "relative" }}>
                <Photo src={photos[i + 1] ?? null} size={222} name={r.name} />
                <Rank n={r.rank} size={52} />
              </div>
              <div style={{ display: "flex", flexDirection: "column", marginLeft: 20, width: SMALL - 242 }}>
                <div style={{ display: "flex", fontFamily: "Oswald", fontSize: r.name.length > 8 ? 40 : 46, lineHeight: 1.12 }}>{r.name.toUpperCase()}</div>
                {r.username ? <div style={{ display: "flex", fontFamily: "Inter", fontSize: 22, color: "rgba(242,239,232,0.65)", marginTop: 2 }}>{`@${r.username}`}</div> : null}
                <div style={{ display: "flex", fontFamily: "Oswald", fontSize: 52, lineHeight: 1.12, color: GOLD, marginTop: 8 }}>{timeLabel(r.minutes)}</div>
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", flex: 1 }} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", fontFamily: "Oswald", fontSize: 44, lineHeight: 1.15 }}>TRAIN. POST IT. MAKE THE BOARD.</div>
          <div style={{ display: "flex", fontFamily: "Inter", fontSize: 22, color: "rgba(242,239,232,0.6)" }}>Timed training only</div>
        </div>
        <div style={{ display: "flex", fontFamily: "Inter", fontSize: 24, color: GOLD, marginTop: 8 }}>Strive Soccer on the App Store</div>
      </div>
    ),
    {
      width: 1080,
      height: 1350,
      fonts: [
        { name: "Oswald", data: oswald, weight: 700, style: "normal" },
        { name: "Inter", data: inter, weight: 600, style: "normal" },
      ],
    }
  );
  return new Response(picture.body, {
    status: 200,
    headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}
