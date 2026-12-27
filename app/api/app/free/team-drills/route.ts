import { UUID, appJson, appRoute, readJson } from "@/lib/elite/app-api";
import { markTeamDrillDone, setTeamDrills, teamDrillsBank, teamDrillsForCoach, teamDrillsForPlayer } from "@/lib/elite/team-drills-server";
import { nyToday } from "@/lib/elite/time";

// TEAM DRILLS (117, lib/elite/team-drills.ts): drills a team's coach picked
// from the drill bank for this week. Official teams only.
//   GET                    the player's "From Coach" card ({ drills: null }
//                          with no team, no drills this week, or before 117)
//   GET ?team=ID           the coach's week: the drills and who finished them
//   GET ?team=ID&bank=1    the drills the coach may pick from
//   POST { do: "done", id, seconds, clock }   a player finished one drill
//   POST { do: "set", team, drillIds }         the coach saves this week's drills
// A kid account never reaches this (it is not in KID_ROUTES). No
// notification is sent by any of it.
export const dynamic = "force-dynamic";

const NOT_FOUND = { error: "not_found" } as const;

export const GET = appRoute({ name: "free-team-drills", access: "free_app" }, async ({ req, viewer }) => {
  const url = new URL(req.url);
  const team = url.searchParams.get("team");
  if (team === null) return { drills: await teamDrillsForPlayer(viewer, nyToday()) };
  if (!UUID.test(team)) return appJson(NOT_FOUND, 404);
  if (url.searchParams.get("bank") === "1") {
    const bank = await teamDrillsBank(viewer, team);
    return bank ? { bank } : appJson(NOT_FOUND, 404);
  }
  const ans = await teamDrillsForCoach(viewer, team, nyToday());
  return ans.ok ? { coach: ans.view } : appJson({ error: ans.error }, ans.status);
});

export const POST = appRoute({ name: "free-team-drills", access: "free_app", limit: 90 }, async ({ req, viewer }) => {
  const b = (await readJson(req)) ?? {};
  if (b.do === "done") {
    const ans = await markTeamDrillDone(viewer, { id: b.id, seconds: b.seconds, clock: b.clock }, nyToday());
    return ans.ok ? ans : appJson(ans, ans.status);
  }
  if (b.do === "set") {
    if (typeof b.team !== "string" || !UUID.test(b.team)) return appJson({ ok: false, error: "That team is not there any more." }, 404);
    const ans = await setTeamDrills(viewer, b.team, b.drillIds, nyToday());
    return ans.ok ? ans : appJson(ans, ans.status);
  }
  return appJson({ ok: false, error: "bad_request" }, 400);
});
