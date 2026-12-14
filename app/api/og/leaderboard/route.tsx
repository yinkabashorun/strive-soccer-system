import { timingSafeEqual } from "node:crypto";
import { leaderboardPicture, playerSlide } from "@/lib/elite/leaderboard-picture";
import { leaderboardPostData } from "@/lib/elite/leaderboard-post-server";
import { postWeek, timeLabel } from "@/lib/elite/leaderboard-post";
import { nyToday } from "@/lib/elite/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// THE WEEKLY TOP-5 POST for Strive's Instagram (lib/elite/leaderboard-post.ts).
// HIDDEN, for the coaches only: it answers only with ?key= matching
// LEADERBOARD_POST_KEY in Vercel, and a missing key is a 404 for everyone
// (fail closed). It shows players who turned on "Feature me on Strive's
// Instagram" (106) and nobody else.
//   ?week=current       this week so far (default: last full week)
//   ?week=YYYY-MM-DD    the week that day is in
//   ?slide=1 to 5       one player's own slide (Coach Yinka, Dec 14 2026:
//                       "each player needs their own slide"); no slide: the
//                       cover with all of them
//   ?format=json        the top 10 by time, with who is featured: who to ask
//   ?format=base64      the same picture as base64 text, for tools that can
//                       only read text back (the image itself is unchanged)
//   ?slide=N&format=photo  that player's own profile photo, as base64 text,
//                       so a coach can reframe a slide by hand (Coach Yinka,
//                       Dec 14 2026: "crop it better so his whole body is
//                       more visible")
function keyMatches(given: string | null): boolean {
  const want = process.env.LEADERBOARD_POST_KEY ?? "";
  if (want.length < 16 || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!keyMatches(url.searchParams.get("key"))) return notFound();
  const week = postWeek(nyToday(), url.searchParams.get("week"));
  const data = await leaderboardPostData(week);
  if (!data) return new Response("Unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  if (url.searchParams.get("format") === "json") {
    return Response.json(
      { week, featured: data.rows.map((r) => ({ rank: r.rank, name: r.name, username: r.username, time: timeLabel(r.minutes), photo: Boolean(r.photo) })), top: data.check.map((r) => ({ rank: r.rank, name: r.name, username: r.username, time: timeLabel(r.minutes), featured: r.featured })) },
      { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } }
    );
  }
  if (data.rows.length === 0) return Response.json({ error: "Nobody on the top of the board has turned on Feature me on Strive's Instagram yet." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const slide = url.searchParams.get("slide");
  let picture: Response;
  if (slide) {
    const row = /^[1-9]$/.test(slide) ? data.rows[Number(slide) - 1] : undefined;
    if (!row) return notFound();
    if (url.searchParams.get("format") === "photo") {
      const loadLogo = row.photo ? (await import("@/lib/elite/og-picture")).loadLogo : null;
      const m = row.photo && loadLogo ? /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec((await loadLogo(row.photo)) ?? "") : null;
      if (!m) return notFound();
      return new Response(m[2], { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
    }
    picture = await playerSlide(row, week, data.rows.length);
  } else {
    picture = await leaderboardPicture(data.rows, week);
  }
  if (url.searchParams.get("format") !== "base64") return picture;
  const bytes = Buffer.from(await picture.arrayBuffer());
  return new Response(bytes.toString("base64"), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
