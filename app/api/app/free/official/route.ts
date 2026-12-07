import { UUID, appJson, appRoute, readJson } from "@/lib/elite/app-api";
import {
  answerTeamRequest,
  appOfficialFor,
  createOrg,
  endTeam,
  newOrgCode,
  newTeamCode,
  orgForCode,
  postTeamMessage,
  removeOrgTeam,
  removeTeamPlayer,
  renameOrg,
  renameTeam,
  reportTeamMessage,
  startTeam,
  teamManageFor,
} from "@/lib/elite/official-teams-server";
import { OFFICIAL_WORDS, orgCodeFrom } from "@/lib/elite/official-teams";
import { nyToday } from "@/lib/elite/time";

// CLUBS AND TEAMS (103, lib/elite/official-teams.ts).
//   GET                    the Official side of the Clubs tab ({ available: false } before 103)
//   GET ?team=ID           the coach's own screen for one team (404 for anyone else)
//   POST { do, ... }       what was tapped; each one checks who is asking:
//     { do: "org", name }                    start a club (you are its director)
//     { do: "org_rename", id, name }         the director
//     { do: "org_code", id }                 the director: a new club code
//     { do: "org_remove_team", id, team }    the director ends one of its teams
//     { do: "lookup", code }                 Start a team, step 1: the club behind a code
//     { do: "team", code, name, age }        start a team with a club code (you are its coach)
//     { do: "team_rename", id, name }        the team's coach
//     { do: "team_code", id }                the team's coach: a new team link
//     { do: "team_end", id }                 the team's coach
//     { do: "team_remove", id, player }      the team's coach takes a player off
//     { do: "team_request", id, player, accept }  the team's coach lets a player in, or not
//     { do: "pin", id, body, target }        the team's coach pins this week's message
//     { do: "report_message", id }           a player reports the coach's message
export const dynamic = "force-dynamic";

const NOT_FOUND = { error: "not_found" } as const;
const id = (v: unknown): string | null => (typeof v === "string" && UUID.test(v) ? v : null);

export const GET = appRoute({ name: "free-official", access: "free_app" }, async ({ req, viewer }) => {
  const team = new URL(req.url).searchParams.get("team");
  if (team !== null) {
    const t = id(team) ? await teamManageFor(viewer, team, nyToday()) : null;
    return t ? { team: t } : appJson(NOT_FOUND, 404);
  }
  return { official: await appOfficialFor(viewer, nyToday()) };
});

export const POST = appRoute({ name: "free-official", access: "free_app", limit: 30 }, async ({ req, viewer }) => {
  const b = (await readJson(req)) ?? {};
  const bad = (error: string) => appJson({ ok: false, error }, 400);
  const answer = (res: { ok: boolean; error?: string }) => (res.ok ? res : appJson(res, 400));
  switch (b.do) {
    case "org":
      return answer(await createOrg(viewer, b.name));
    case "lookup": {
      const code = orgCodeFrom(b.code);
      return code ? answer(await orgForCode(code)) : bad(OFFICIAL_WORDS.orgCodeNeeded);
    }
    case "team": {
      const code = orgCodeFrom(b.code);
      return code ? answer(await startTeam(viewer, { code, name: b.name, age: b.age })) : bad(OFFICIAL_WORDS.orgCodeNeeded);
    }
  }
  const target = id(b.id);
  if (!target) return bad("That is not there any more.");
  switch (b.do) {
    case "org_rename":
      return answer(await renameOrg(viewer, target, b.name));
    case "org_code":
      return answer(await newOrgCode(viewer, target));
    case "org_remove_team":
      return id(b.team) ? answer(await removeOrgTeam(viewer, target, b.team as string)) : bad("That team is not in your club.");
    case "team_rename":
      return answer(await renameTeam(viewer, target, b.name));
    case "team_code":
      return answer(await newTeamCode(viewer, target));
    case "team_end":
      return answer(await endTeam(viewer, target));
    case "team_remove":
      return id(b.player) ? answer(await removeTeamPlayer(viewer, target, b.player as string)) : bad("That player is not on the team.");
    case "team_request":
      return id(b.player) ? answer(await answerTeamRequest(viewer, target, b.player as string, b.accept === true)) : bad("That request is gone.");
    case "pin":
      return answer(await postTeamMessage(viewer, target, b.body, b.target, nyToday()));
    case "report_message":
      return answer(await reportTeamMessage(viewer, target));
  }
  return bad("That didn't go through. Try again.");
});
