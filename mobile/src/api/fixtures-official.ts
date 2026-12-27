import {
  ORG_EARNS_LINE,
  OFFICIAL_WORDS,
  messageHeader,
  orgCompetitionLine,
  orgRanking,
  orgShareText,
  orgCoachLink,
  placeLine,
  targetProgress,
  teamShareText,
  competitionOn,
  type AppOfficial,
  type AppOfficialAnswer,
  type AppTeamBits,
  type AppTeamManage,
  type OfficialOrgFace,
} from "@shared/official-teams";
import { clubLink } from "@shared/tracker";
import { mondayAwards, orgDashboardOf, type OrgTeamFacts } from "@shared/club-offer";

// CLUBS AND TEAMS (103) in the example build. A made-up verified club,
// Cedar Run FC, with three made-up teams and a pinned message from a
// made-up coach. Nothing is sent anywhere.
//   ?state=official       Marcus plays for Cedar Run 08 Boys
//   ?state=officialcoach  Marcus coaches Cedar Run 08 Boys and directs Cedar Run FC
//   any other state       the server is ready, Marcus is on no team: the
//                         Clubs tab shows only the quiet "Coach or club director?" row
const APP = "https://thestriveapp.com";
const ORG = { id: "o-cedar", name: "Cedar Run FC", code: "CEDAR234" };
const FACE: OfficialOrgFace = { id: ORG.id, name: ORG.name, verified: true, crest: null };
export const FIXTURE_TEAM_ID = "c-cedar-08";
const TEAMS = [
  { id: FIXTURE_TEAM_ID, name: "Cedar Run 08 Boys", ageGroup: "U18", players: 14, minutes: 14 * 72, code: "CR08TEAM" },
  { id: "c-cedar-09", name: "Cedar Run 09 Boys", ageGroup: "U17", players: 16, minutes: 16 * 61, code: "CR09TEAM" },
  { id: "c-cedar-10", name: "Cedar Run 10 Girls", ageGroup: "U16", players: 12, minutes: 12 * 80, code: "CR10TEAM" },
];
const MESSAGE = { body: "Three sessions before Saturday. Weak foot in every one.", target: 1200 };

const live = { pinned: MESSAGE as { body: string; target: number | null } | null, orgMade: null as string | null, teamMade: null as string | null, requests: true };

const share = (t: { name: string; code: string }) => ({ code: t.code, link: clubLink(APP, t.code), text: teamShareText({ name: t.name, code: t.code, appUrl: APP }) });
const orgShare = { code: ORG.code, link: orgCoachLink(APP, ORG.code), text: orgShareText({ name: ORG.name, code: ORG.code, appUrl: APP }) };
const mine = TEAMS[0];
function message() {
  if (!live.pinned) return null;
  return { id: "m-1", header: messageHeader("Dana Reyes"), body: live.pinned.body, progress: targetProgress(mine.minutes, live.pinned.target) };
}
// the director's view (club-offer.ts): made-up numbers, nobody real
const FACTS: OrgTeamFacts[] = [
  { id: TEAMS[0].id, name: TEAMS[0].name, coach: "Dana", players: 14, trained: 11, drillsSet: 4, drillsDone: 38, allDrills: 7, minutes: TEAMS[0].minutes },
  { id: TEAMS[1].id, name: TEAMS[1].name, coach: "Luis", players: 16, trained: 9, drillsSet: 0, drillsDone: 0, allDrills: 0, minutes: TEAMS[1].minutes },
  { id: TEAMS[2].id, name: TEAMS[2].name, coach: null, players: 12, trained: 8, drillsSet: 0, drillsDone: 0, allDrills: 0, minutes: TEAMS[2].minutes },
];
const AWARDS = mondayAwards(
  [
    { id: "k-1", name: "Diego R.", minutes: 312, days: 5, allDrills: true },
    { id: "k-2", name: "Nico A.", minutes: 240, days: 6, allDrills: true },
    { id: "k-3", name: "Jalen T.", minutes: 95, days: 2, allDrills: false },
  ],
  true
);
const DASHBOARD = orgDashboardOf({
  name: ORG.name,
  director: true,
  plan: null,
  verified: true,
  renewsAt: null,
  teams: FACTS,
  awards: [{ teamId: TEAMS[0].id, team: TEAMS[0].name, awards: AWARDS }],
  families: 8,
  earnedCents: 4000,
  upgradeUrl: `${APP}/clubs?org=${ORG.id}`,
});
const competition = (mineId?: string) => ({ on: competitionOn(TEAMS.length), line: orgCompetitionLine(TEAMS.length, "Cedar Run FC"), rows: orgRanking(TEAMS, mineId) });

export function fixtureTeamBits(): AppTeamBits {
  return { org: FACE, ageGroup: mine.ageGroup, message: message() };
}

export function fixtureOfficial(state: string, query: string, method: string, body: unknown): unknown {
  const b = (body ?? {}) as Record<string, unknown>;
  if (method === "GET" && /(^|&)team=/.test(query)) {
    const t: AppTeamManage = {
      id: mine.id,
      name: mine.name,
      ageGroup: mine.ageGroup,
      org: FACE,
      share: share(mine),
      players: [
        { id: "k-1", name: "Diego R.", initials: "DR", photo: null },
        { id: "k-2", name: "Nico A.", initials: "NA", photo: null },
        { id: "k-3", name: "Jalen T.", initials: "JT", photo: null },
      ],
      requests: live.requests ? [{ id: "k-9", name: "Theo W.", initials: "TW" }] : [],
      message: live.pinned,
      lastWeek: { body: "Two sessions this week. Wall work first.", target: null },
    };
    return { team: t };
  }
  if (method === "GET") {
    const playing = state === "official";
    const coaching = state === "officialcoach";
    const official: AppOfficial = {
      available: true,
      team: playing
        ? { id: mine.id, name: mine.name, ageGroup: mine.ageGroup, org: FACE, message: message(), players: mine.players, weekTime: "16h 48m", place: placeLine(3, mine.players), awards: AWARDS }
        : null,
      club: playing ? { ...FACE, competition: competition(mine.id), coachShare: orgShare } : null,
      coaching: coaching
        ? [{ id: mine.id, name: mine.name, ageGroup: mine.ageGroup, org: FACE, players: mine.players, waiting: live.requests ? 1 : 0, messageSet: Boolean(live.pinned), share: share(mine) }]
        : [],
      directing: coaching
        ? [
            {
              ...FACE,
              code: ORG.code,
              share: orgShare,
              teams: TEAMS.map((t) => ({ id: t.id, name: t.name, ageGroup: t.ageGroup, players: t.players })),
              competition: competition(),
              earnsLine: ORG_EARNS_LINE,
              dashboard: DASHBOARD,
            },
          ]
        : [],
      canStartOrg: true,
      canStartTeam: true,
    };
    return { official };
  }
  const answer = (a: AppOfficialAnswer) => a;
  switch (b.do) {
    case "org":
      live.orgMade = String(b.name ?? "").trim();
      return answer({ ok: true, id: "o-new", code: "NEWC2345", org: { id: "o-new", name: live.orgMade, verified: false, crest: null }, share: { code: "NEWC2345", link: orgCoachLink(APP, "NEWC2345"), text: orgShareText({ name: live.orgMade, code: "NEWC2345", appUrl: APP }) } });
    case "lookup":
      return String(b.code ?? "").toUpperCase() === ORG.code ? answer({ ok: true, org: FACE }) : answer({ ok: false, error: OFFICIAL_WORDS.orgCodeNone });
    case "team":
      live.teamMade = String(b.name ?? "").trim();
      return answer({ ok: true, id: FIXTURE_TEAM_ID, code: "NEWT2345", org: FACE, share: share({ name: live.teamMade, code: "NEWT2345" }) });
    case "pin":
      live.pinned = { body: String(b.body ?? ""), target: typeof b.target === "number" ? b.target : null };
      return answer({ ok: true, first: false, line: OFFICIAL_WORDS.pinReplaced });
    case "team_request":
      live.requests = false;
      return answer({ ok: true });
    case "report_message":
      return answer({ ok: true, line: OFFICIAL_WORDS.reported });
  }
  return answer({ ok: true });
}
