import { createServiceClient } from "./supabase/server";

// The live numbers on the Strive Pro sales page (lib/elite/start-page.ts):
// filmed drills switched on, the courses switched on (by name, in order),
// and how many player accounts there are (every account but the coaches'). Counted, never typed.
// A read that fails shows the page without that number, never a guess.
export async function startPageCounts(): Promise<{ drills: number; courses: string[]; players: number }> {
  const admin = createServiceClient();
  if (!admin) return { drills: 0, courses: [], players: 0 };
  const [d, c, p] = await Promise.all([
    admin.from("elite_drills").select("id", { count: "exact", head: true }).eq("active", true).not("video_url", "is", null),
    admin.from("elite_courses").select("name").eq("active", true).order("sort"),
    admin.from("elite_profiles").select("id", { count: "exact", head: true }).not("role", "in", "(admin,coach)"),
  ]);
  return {
    drills: d.error ? 0 : d.count ?? 0,
    courses: c.error ? [] : ((c.data ?? []) as { name: string }[]).map((r) => r.name),
    players: p.error ? 0 : p.count ?? 0,
  };
}
