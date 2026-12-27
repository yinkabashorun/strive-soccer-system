// The weekly top-5 post's data (lib/elite/leaderboard-post.ts has the
// rules). Read with the service client for the coaches' hidden graphic
// link only (app/api/og/leaderboard). Never for a player's screen.
import { createServiceClient } from "./supabase/server";
import { everyRow } from "./supabase/every-row";
import { avatarUrlsOf, usernamesOf } from "./account-profile-server";
import { kidIdsAmong } from "./tracker-server";
import { TYPED } from "./training-clock";
import { rankAll, postRows, LEADERBOARD_CHECK_SIZE, type LeaderboardEntry, type LeaderboardRow } from "./leaderboard-post";

type Admin = NonNullable<ReturnType<typeof createServiceClient>>;

export type PostRow = LeaderboardRow & { photo: string | null };
export type LeaderboardPostData = { rows: PostRow[]; check: LeaderboardRow[] };

async function entriesFor(admin: Admin, week: { monday: string; sunday: string }): Promise<LeaderboardEntry[]> {
  // every timed training entry of the week, not removed, across every
  // player: past 1,000 rows, so a page at a time in an order that never ties
  const logs = await everyRow<{ profile_id: string; minutes: number }>((from, to) =>
    admin
      .from("elite_training_logs")
      .select("id, profile_id, minutes")
      .eq("kind", "training")
      .neq("proof", TYPED)
      .is("removed_at", null)
      .gte("trained_on", week.monday)
      .lte("trained_on", week.sunday)
      .order("id")
      .range(from, to)
  );
  const totals = new Map<string, number>();
  for (const r of logs) totals.set(r.profile_id, (totals.get(r.profile_id) ?? 0) + r.minutes);
  // a kid account (116) is never on the board, featured or not: not on the
  // graphic and not on the coaches' list of who to ask
  const kids = await kidIdsAmong(admin, [...totals.keys()]);
  const ids = [...totals.keys()].filter((id) => !kids.has(id));
  const people = new Map<string, { fullName: string; role: string; featured: boolean }>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await admin.from("elite_profiles").select("id, full_name, role, feature_instagram").in("id", ids.slice(i, i + 200));
    // fail closed: a failed read (106 not applied) features nobody
    const rows = error
      ? (((await admin.from("elite_profiles").select("id, full_name, role").in("id", ids.slice(i, i + 200))).data ?? []) as { id: string; full_name: string | null; role: string }[]).map((r) => ({ ...r, feature_instagram: false }))
      : ((data ?? []) as { id: string; full_name: string | null; role: string; feature_instagram: boolean | null }[]);
    for (const r of rows) people.set(r.id, { fullName: r.full_name ?? "", role: r.role, featured: r.feature_instagram === true });
  }
  const usernames = await usernamesOf(admin, ids);
  return ids.map((id) => ({
    id,
    fullName: people.get(id)?.fullName ?? "",
    username: usernames.get(id) ?? null,
    minutes: totals.get(id) ?? 0,
    role: people.get(id)?.role ?? "",
    featured: people.get(id)?.featured ?? false,
  }));
}

export async function leaderboardPostData(week: { monday: string; sunday: string }): Promise<LeaderboardPostData | null> {
  const admin = createServiceClient();
  if (!admin) return null;
  const entries = await entriesFor(admin, week);
  const rows = postRows(entries);
  const photos = await avatarUrlsOf(admin, rows.map((r) => r.id));
  return {
    rows: rows.map((r) => ({ ...r, photo: photos.get(r.id) ?? null })),
    check: rankAll(entries).slice(0, LEADERBOARD_CHECK_SIZE),
  };
}
