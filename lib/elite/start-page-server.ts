import { createServiceClient } from "./supabase/server";

// The live numbers on the Strive Elite sales page (lib/elite/start-page.ts):
// filmed drills switched on, the courses switched on (by name, in order),
// and how many player accounts there are (every account but the coaches'). Counted, never typed.
// A read that fails shows the page without that number, never a guess.
export async function startPageCounts(): Promise<{ drills: number; courses: string[]; players: number; lessons: number }> {
  const admin = createServiceClient();
  if (!admin) return { drills: 0, courses: [], players: 0, lessons: 0 };
  const [d, c, p, l] = await Promise.all([
    admin.from("elite_drills").select("id", { count: "exact", head: true }).eq("active", true).not("video_url", "is", null),
    admin.from("elite_courses").select("name").eq("active", true).order("sort"),
    admin.from("elite_profiles").select("id", { count: "exact", head: true }).not("role", "in", "(admin,coach)"),
    // written lesson pages in the courses that are switched on
    admin.from("elite_course_steps").select("id, elite_courses!inner(active)", { count: "exact", head: true }).is("drill_id", null).eq("elite_courses.active", true),
  ]);
  return {
    drills: d.error ? 0 : d.count ?? 0,
    courses: c.error ? [] : ((c.data ?? []) as { name: string }[]).map((r) => r.name),
    players: p.error ? 0 : p.count ?? 0,
    lessons: l.error ? 0 : l.count ?? 0,
  };
}
