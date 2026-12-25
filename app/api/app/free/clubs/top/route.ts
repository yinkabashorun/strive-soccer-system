import { appRoute } from "@/lib/elite/app-api";
import { topClubsFor } from "@/lib/elite/club-race-server";

// TOP CLUBS THIS WEEK (114, Coach Yinka Dec 25 2026: "the clubs need a
// leaderboard for the race and then for every top ten club"): the Top 10
// clubs worldwide and in the viewer's own state (from their own zip; none
// without one). Ranked by league, then this week's time per player. A club
// shows only its name, league, club aura, players and time per player:
// never a member, never its logo. Answers { available: false } until 114 is
// applied.
//   GET     the two boards
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "free-clubs-top", access: "free_app" }, async ({ viewer }) => topClubsFor(viewer.profile.id));
