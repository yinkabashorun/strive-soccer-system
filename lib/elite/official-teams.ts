// CLUB ORGANIZATIONS AND TEAMS (Coach Yinka, Dec 7 2026). The pure rules
// and every word, shared by the server, the website and the iPhone app
// (@shared/official-teams).
//
// "it should be the club director giving the coaches an option to make
// teams, and they must make the team with an organization code, once two
// teams are made on an organization code, the teams can compete for
// average training a week per player. then the club always can easily
// send the link to the other coaches and say join in on this".
//
// THE SHAPE (migration 103):
//   ORGANIZATION  a real club. Any free account starts one and is its
//                 director. It has a code the director sends to the
//                 club's coaches. It works the moment it is made.
//   TEAM          a club (a club row, club_type 'team') made with
//                 an organization's code. The account that makes it is its
//                 coach (elite_club_coaches, 102), never a member: never in
//                 its race, its matchup or its roster. No captain.
//   THE CLUB'S COMPETITION  from 2 teams on, the organization's teams are
//                 ranked every week (Monday to Sunday, New York) by average
//                 TIMED training per player (countsOnBoards: never typed
//                 time, never gym).
//   VERIFIED      Strive staff verifying the organization (/coach/free)
//                 adds the verified mark and its partner code. Only then
//                 does a player who joins one of its teams join at once
//                 (otherwise the team's coach lets them in) and get 10% off
//                 Strive Elite as a member perk; the club is paid for each
//                 paid month. Before that: no mark, no money. This stops a
//                 made-up "Loudoun FC" from earning or looking official.
//   A PLAYER      is on ONE team and up to 3 crews (a crew is any club a
//                 player starts; the 3-club rule counts crews only).
import { CLUB_REFUSED, CLUBS_PER_PLAYER, cleanClubName, cleanReferralCode, clubAskLine, clubAskQuestion, clubLink, clubRequestSentLine, firstNameOf, weekOf } from "./tracker";
import { isOffensive, OFFENSIVE_MESSAGE } from "./text-filter";
import { countsOnBoards, type Proof } from "./training-clock";
import { fmtDuration } from "./time-trained";
import { CLUB_COMMISSION_CENTS, dollarsOf, type AppOrgDashboard, type AppOrgTeamRow, type Award } from "./club-offer";

// ---- The numbers ----------------------------------------------------------

export const TEAMS_PER_COACH = 6; // teams one account can make
export const TEAMS_PER_PLAYER = 1; // teams a player can be on (and 3 crews)
export const ORGS_PER_DIRECTOR = 3; // organizations one account can start
export const ORG_COMPETITION_MIN_TEAMS = 2; // the club's competition starts here
export const TEAM_MESSAGE_MAX = 280;
export const TEAM_MESSAGE_PREVIEW = 100; // what the one notification carries
export const AGE_GROUP_MAX = 20;
export const TEAM_TARGET_MAX_MINUTES = 100000;

export type ClubType = "crew" | "team";

// ---- Names, codes, links -----------------------------------------------------

export const cleanOrgName = (raw: unknown): string | null => cleanClubName(raw);
export const cleanTeamName = (raw: unknown): string | null => cleanClubName(raw);

// "U14", "2010 Boys", "08 Girls": optional, one short line.
export function cleanAgeGroup(raw: unknown): string | null | false {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string") return false;
  const s = raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (!s) return null;
  if (s.length > AGE_GROUP_MAX || /https?:|www\.|@\w/i.test(s) || isOffensive(s)) return false;
  return s;
}

// An organization code has the same shape as a club's code. Typed, or the
// whole coach link pasted (…/team?org=CODE).
export function orgCodeFrom(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const m = raw.match(/[?&]org=([A-Za-z0-9]+)/);
  return cleanReferralCode(m ? m[1] : raw.trim());
}

export const ORG_PATH = "/team";
export function orgCoachLink(appUrl: string, code: string): string {
  return `${appUrl.replace(/\/+$/, "")}${ORG_PATH}?org=${code}`;
}

// What the director sends the club's coaches (Coach Yinka: "the club
// always can easily send the link to the other coaches and say join in on
// this").
export function orgShareText(input: { name: string; code: string; appUrl: string }): string {
  return `Coaches, make your team on Strive Soccer with our organization code ${input.code}. Your players race each other and every team in ${input.name} competes on training. ${orgCoachLink(input.appUrl, input.code)}`;
}

// What a coach drops in the team chat.
export function teamShareText(input: { name: string; code: string; appUrl: string }): string {
  return `Join ${input.name} on Strive Soccer. Code ${input.code} ${clubLink(input.appUrl, input.code)}`;
}

// The offer to coaches, in Coach Yinka's words.
export const COACH_PITCH = "Free. Make your team, drop the link in the chat, and see who's putting in work outside practice.";

// ---- Who may do what ---------------------------------------------------------

export type StartTeam = "ok" | "no_org" | "org_ended" | "too_many";
export function startTeamDecision(input: { org: { archived: boolean } | null; teamsCoached: number }): StartTeam {
  if (!input.org) return "no_org";
  if (input.org.archived) return "org_ended";
  if (input.teamsCoached >= TEAMS_PER_COACH) return "too_many";
  return "ok";
}

export function mayStartOrg(orgsDirected: number): boolean {
  return orgsDirected < ORGS_PER_DIRECTOR;
}

// Joining a team: at once on a verified organization's team, otherwise the
// team's coach lets the player in.
export type TeamJoinMode = "instant" | "ask";
export function teamJoinMode(org: { verified: boolean } | null): TeamJoinMode {
  return org?.verified ? "instant" : "ask";
}

export type TeamJoin = "ok" | "already" | "on_a_team" | "full" | "archived" | "removed";
export function teamJoinDecision(input: { teamId: string; archived: boolean; memberCount: number; myTeamIds: readonly string[]; cap: number }): TeamJoin {
  if (input.myTeamIds.includes(input.teamId)) return "already";
  if (input.archived) return "archived";
  if (input.myTeamIds.length >= TEAMS_PER_PLAYER) return "on_a_team";
  if (input.memberCount >= input.cap) return "full";
  return "ok";
}

// The clubs that count toward a player's 3: crews only.
export function crewIdsOf(clubIds: readonly string[], teamIds: ReadonlySet<string>): string[] {
  return clubIds.filter((id) => !teamIds.has(id));
}

// ---- The money (verified organizations only) -----------------------------------

// The partner code a player who joins this organization's team gets, or
// null: only a verified organization with a partner code that is on.
export function orgDiscountCode(org: { verified: boolean; affiliateCode: string | null; affiliateActive: boolean } | null): string | null {
  if (!org || !org.verified || !org.affiliateCode || !org.affiliateActive) return null;
  return org.affiliateCode;
}

// A partner code made from the club's name ("Loudoun FC" -> "LOUDOUNFC"),
// the affiliate table's own shape (3 to 20 letters or numbers). `n` is the
// try: the second try adds 2, and so on.
export function orgPartnerCode(name: string, n = 1): string | null {
  const base = name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
  if (base.length < 3) return null;
  return n <= 1 ? base : `${base}${n}`;
}

// ---- The club's competition -------------------------------------------------------

export function competitionOn(teamCount: number): boolean {
  return teamCount >= ORG_COMPETITION_MIN_TEAMS;
}

export type OrgTeamWeek = { id: string; name: string; players: number; minutes: number };
export type OrgRankRow = OrgTeamWeek & { place: number; average: number; time: string; mine?: boolean };

// Every team of the organization, by average timed training per player this
// week. A team with no players is last, at 0. Ties share a place.
export function orgRanking(teams: readonly OrgTeamWeek[], mineId?: string | null): OrgRankRow[] {
  const rows = teams.map((t) => {
    const average = t.players > 0 ? Math.round(Math.max(0, t.minutes) / t.players) : 0;
    return { ...t, average, time: fmtDuration(average), place: 0, ...(mineId && t.id === mineId ? { mine: true } : {}) };
  });
  rows.sort((a, b) => b.average - a.average || a.name.localeCompare(b.name));
  rows.forEach((r, i) => (r.place = i > 0 && rows[i - 1].average === r.average ? rows[i - 1].place : i + 1));
  return rows;
}

// The minutes that count: timed training in this week, never gym, never typed.
export type OrgLog = { profile_id: string; trained_on: string; minutes: number; kind: string; proof?: Proof | null };
export function weekTimedMinutes(logs: readonly OrgLog[], ids: ReadonlySet<string>, today: string): number {
  const { monday, sunday } = weekOf(today);
  let sum = 0;
  for (const l of logs) {
    if (!ids.has(l.profile_id) || l.kind !== "training" || !countsOnBoards(l.proof ?? null)) continue;
    if (l.trained_on < monday || l.trained_on > sunday) continue;
    sum += Math.max(0, l.minutes);
  }
  return sum;
}

// ---- The Clubs tab: Official · Crews --------------------------------------------

export type ClubsSegment = "official" | "crews";
export const CLUBS_TABS: readonly { id: ClubsSegment; label: string }[] = [
  { id: "official", label: "Official" },
  { id: "crews", label: "Crews" },
];

// THE SWITCH AT THE TOP OF THE TEAM TAB (Coach Yinka, Dec 27 2026: "They
// should be able to click at the top for a team or crews tab"). A team's
// player reads "Team · Crews", a director or a coach "Teams · Crews"; the
// word "club" is never on it. Someone in no organization has no switch.
export function orgTabs(role: "staff" | "player"): readonly { id: ClubsSegment; label: string }[] {
  return [
    { id: "official", label: role === "staff" ? "Teams" : "Team" },
    { id: "crews", label: "Crews" },
  ];
}

// Whether the toggle shows, and which side opens (Coach Yinka: "without
// interrupting the user experience"). A player on no team, coaching no
// team and directing no club sees the Clubs tab exactly as before: no
// toggle (only one quiet row under Crews, "Coach or club director?", once
// 103 is applied). Hidden for everyone until 103 is applied. Opens on
// Official the first time; a choice the phone remembered wins after that.
export function clubsSegment(input: { available: boolean; onTeam: boolean; coaches: boolean; directs: boolean; stored?: unknown }): {
  show: boolean;
  open: ClubsSegment;
} {
  if (!input.available || !(input.onTeam || input.coaches || input.directs)) return { show: false, open: "crews" };
  if (input.stored === "official" || input.stored === "crews") return { show: true, open: input.stored };
  return { show: true, open: "official" };
}

// ---- The pinned message ---------------------------------------------------------

export function teamMessageWeek(today: string): string {
  return weekOf(today).monday;
}

export type CleanMessage = { ok: true; body: string; target: number | null } | { ok: false; error: string };
export function cleanTeamMessage(rawBody: unknown, rawTarget?: unknown): CleanMessage {
  if (typeof rawBody !== "string") return { ok: false, error: OFFICIAL_WORDS.messageEmpty };
  const body = rawBody.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!body) return { ok: false, error: OFFICIAL_WORDS.messageEmpty };
  if (body.length > TEAM_MESSAGE_MAX) return { ok: false, error: OFFICIAL_WORDS.messageLong };
  if (isOffensive(body)) return { ok: false, error: OFFENSIVE_MESSAGE };
  let target: number | null = null;
  if (rawTarget !== undefined && rawTarget !== null && rawTarget !== "") {
    const n = typeof rawTarget === "number" ? rawTarget : Number(rawTarget);
    if (!Number.isInteger(n) || n < 1 || n > TEAM_TARGET_MAX_MINUTES) return { ok: false, error: OFFICIAL_WORDS.targetBad };
    target = n;
  }
  return { ok: true, body, target };
}

// A message is this week's, or there is none: a new week has none until
// the coach posts.
export function messageForWeek<T extends { week_monday: string; removed_at?: string | null }>(row: T | null, today: string): T | null {
  return row && !row.removed_at && row.week_monday === teamMessageWeek(today) ? row : null;
}

export function messageHeader(coachFullName: string): string {
  const first = firstNameOf(coachFullName);
  return first ? `Coach ${first}'s message this week` : "Your coach's message this week";
}

export function messagePreview(body: string): string {
  const flat = body.replace(/\s+/g, " ").trim();
  if (flat.length <= TEAM_MESSAGE_PREVIEW) return flat;
  const cut = flat.slice(0, TEAM_MESSAGE_PREVIEW - 3);
  const at = cut.lastIndexOf(" ");
  return `${(at > 60 ? cut.slice(0, at) : cut).trimEnd()}...`;
}

// The team's timed minutes this week against the coach's target.
export function targetProgress(totalMinutes: number, target: number | null): { share: number; line: string } | null {
  if (!target) return null;
  const share = Math.max(0, Math.min(1, totalMinutes / target));
  return { share, line: `${fmtDuration(Math.max(0, totalMinutes))} of ${fmtDuration(target)} as a team` };
}

// ---- Every word -------------------------------------------------------------------

export const OFFICIAL_WORDS = {
  official: "Official",
  crews: "Crews",
  // the empty Official side
  emptyTitle: "Your organization, official",
  emptyBody: "Your director starts the organization. Each coach makes a team with the organization code.",
  startOrg: "Start your organization",
  // the quiet row under Crews for a coach or a director (no toggle until they have one)
  forCoaches: "Coach or director? Start your organization or a team.",
  officialLine: "Your team and your organization, in one place.",
  startTeam: "Start a team",
  // the organization
  orgStartTitle: "Start your organization",
  orgStartBody: "Make your organization's page. Each coach uses your organization code to add a team.",
  orgNameLabel: "Organization name",
  orgNamePlaceholder: "Loudoun FC",
  orgMade: "Your organization is ready. Send the code to your coaches.",
  orgReady: "Your organization is ready",
  addCrest: "Add your crest",
  changeCrest: "Change the crest",
  openClub: "Open my organization",
  next: "Next",
  sendCoaches: "Send to my coaches",
  newCode: "Make a new code",
  newCodeAsk: "The old code and link stop working. Teams already made stay.",
  orgCodeLabel: "Organization code",
  orgCodeNeeded: "Type your organization's code. Your director has it.",
  orgCodeNone: "We couldn't find an organization with that code. Check it with your director.",
  orgEnded: "That organization has ended.",
  orgTooMany: `One account can start ${ORGS_PER_DIRECTOR} organizations.`,
  removeTeam: "Remove the team",
  removeTeamAsk: "The team ends. Every player keeps all of the training already done.",
  // the team
  teamStartTitle: "Start a team",
  teamStartBody: "Type your organization code, name your team, and send your players the link.",
  teamNameLabel: "Team name",
  teamNamePlaceholder: "Loudoun FC 08 Boys",
  ageLabel: "Age group (optional)",
  agePlaceholder: "U14",
  ageBad: `An age group is up to ${AGE_GROUP_MAX} letters, like U14 or 2010 Boys.`,
  teamMade: "Your team is ready. Drop the link in the team chat.",
  teamCodeTitle: "Your organization code",
  teamCodeLine: "Type the organization code your director sent you.",
  teamNameTitle: "Name your team",
  teamNameLine: "Your players see this name on the team.",
  teamReady: "Your team is ready",
  teamLinkTitle: "Your team link",
  openTeam: "Open my team",
  coachView: "See who's training",
  shareTeam: "Share the team link",
  teamTooMany: `One account can make ${TEAMS_PER_COACH} teams.`,
  coachNotMember: "You coach this team. Your own training never counts for the team.",
  // joining a team
  onATeam: CLUB_REFUSED.on_a_team,
  teamFull: "That team is full. A team holds 30 players.",
  teamEnded: "That team has ended.",
  teamRemoved: "The coach took you off this team, so its link no longer works for you.",
  teamAskSent: (team: string) => `Request sent. You're on ${team} once your coach lets you in.`,
  teamJoined: (team: string) => `You're on ${team}.`,
  // the competition
  competitionTitle: "Your organization this week",
  competitionLine: "Every team in your organization races on training. Most time per player each week wins.",
  competitionWaiting: "Your organization's race starts when a second team joins. Send the coach link.",
  // the pinned message
  pinTitle: "Pin a message",
  pinBody: "Your players see this at the top of the team all week.",
  pinPlaceholder: "Get 3 sessions in before Saturday. Weak foot every time.",
  targetLabel: "Team target this week, in minutes (optional)",
  pinPost: "Pin it",
  pinRepost: "Post last week's message again",
  pinSaved: "Pinned. Your players see it at the top of the team.",
  pinReplaced: "Updated. Your players already had the notification for this week.",
  messageSet: "Your message is pinned this week.",
  messageNone: "No message this week yet.",
  messageEmpty: "Write your message first.",
  messageLong: `A message is up to ${TEAM_MESSAGE_MAX} letters.`,
  targetBad: "Make the target a number of minutes.",
  reportMessage: "Report the coach's message",
  reported: "Thanks. Strive staff look at it within a day.",
  // the verified mark
  verified: "Verified",
  orgCodeLine: "Send this code to your coaches. Each coach adds a team with it.",
  orgNotVerified: "Strive checks every organization. Until then yours has no verified mark.",
  noTeamsYet: "No teams yet. Send the organization code to your coaches.",
  notReady: "Teams are not switched on yet.",
} as const;

// For the director and staff only (never a player or a parent): what a
// verified club earns.
export const ORG_EARNS_LINE = `Once Strive checks your organization, it earns ${dollarsOf(CLUB_COMMISSION_CENTS)} every month for each family that pays.`;

// The coach link's page and preview (/team?org=CODE).
export const OFFICIAL_LINK_LINE = "Coaches: make your team with this organization code.";
export const OFFICIAL_LINK_STEPS = [
  "Get Strive Soccer free on the App Store.",
  "Open this link again on your iPhone. Start a team opens with the code typed in.",
  "Or in the app, open Start a team and type this organization code.",
  "Name your team and send your players the link.",
] as const;

// With the organization's name when there is one: "Every team in Cedar
// Run FC races on training." An account in an organization never reads
// the word club (Coach Yinka, Dec 27 2026).
export function orgCompetitionLine(teamCount: number, orgName?: string): string {
  const name = orgName?.trim();
  if (!competitionOn(teamCount)) return name ? `${name}'s race starts when a second team joins. Send the coach link.` : OFFICIAL_WORDS.competitionWaiting;
  return name ? `Every team in ${name} races on training. Most time per player each week wins.` : OFFICIAL_WORDS.competitionLine;
}

// "Cedar Run FC this week"
export function orgWeekTitle(orgName?: string): string {
  return orgName?.trim() ? `${orgName.trim()} this week` : OFFICIAL_WORDS.competitionTitle;
}

export const CLUBS_PER_PLAYER_CREWS = CLUBS_PER_PLAYER;
export const firstOf = firstNameOf;

// ---- What the app is sent (app/api/app/free/official) ---------------------------

export type OfficialShare = { code: string; link: string; text: string };
export type OfficialCompetition = { on: boolean; line: string; rows: OrgRankRow[] };
export type OfficialMessage = {
  id: string;
  header: string; // "Coach Mike's message this week"
  body: string;
  progress: { share: number; line: string } | null;
};
export type OfficialOrgFace = { id: string; name: string; verified: boolean; crest: string | null };

// A player's own team, under Official.
export type AppTeamCard = {
  id: string;
  name: string;
  ageGroup: string | null;
  org: OfficialOrgFace;
  message: OfficialMessage | null;
  players: number;
  weekTime: string; // the team's timed training this week
  place: string | null; // "You're 3rd of 14 on your team this week."
  // last week's Monday awards on the team (club-offer.ts), optional
  awards?: Award[];
};

// The club board: every team of the player's club this week.
export type AppClubBoard = OfficialOrgFace & { competition: OfficialCompetition; coachShare: OfficialShare };

// A team this account coaches.
export type AppCoachTeam = {
  id: string;
  name: string;
  ageGroup: string | null;
  org: OfficialOrgFace;
  players: number;
  waiting: number; // players asking to join
  messageSet: boolean;
  share: OfficialShare;
  // this week on the team (club-offer.ts): who trained, the drills
  facts?: AppOrgTeamRow;
};

// A club this account directs.
export type AppDirectedOrg = OfficialOrgFace & {
  code: string;
  share: OfficialShare;
  teams: { id: string; name: string; ageGroup: string | null; players: number }[];
  competition: OfficialCompetition;
  earnsLine: string; // the director sees what a verified club earns
  // the director's view (club-offer.ts, Dec 27 2026): optional, so a
  // build before it reads the old shape
  dashboard?: AppOrgDashboard;
};

export type AppOfficial = {
  available: boolean;
  team: AppTeamCard | null;
  club: AppClubBoard | null;
  coaching: AppCoachTeam[];
  directing: AppDirectedOrg[];
  canStartOrg: boolean;
  canStartTeam: boolean;
};

// The coach's own screen for one team.
export type AppTeamManage = {
  id: string;
  name: string;
  ageGroup: string | null;
  org: OfficialOrgFace;
  share: OfficialShare;
  players: { id: string; name: string; initials: string; photo: string | null }[];
  requests: { id: string; name: string; initials: string }[];
  message: { body: string; target: number | null } | null;
  lastWeek: { body: string; target: number | null } | null;
};

// What the team page (a team is a club) adds for its players.
export type AppTeamBits = { org: OfficialOrgFace; ageGroup: string | null; message: OfficialMessage | null };

export type AppOfficialAnswer = {
  ok: boolean;
  error?: string;
  id?: string;
  code?: string;
  line?: string;
  first?: boolean; // a pinned message: the first this week (its one notification went)
  org?: OfficialOrgFace; // the club behind a typed code (Start a team, step 1)
  share?: OfficialShare;
};

export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th";
  return `${n}${s}`;
}

// Said only with time on the board: a place is never a count of what was
// missed.
export function placeLine(place: number, of: number): string {
  return `You're ${ordinal(place)} of ${of} on your team this week.`;
}

// WHO LETS A PLAYER IN, so the sheet before the tap says what really
// happens (Dec 8 2026: the sheet said "The coaches let you in" on a team a
// player joins at once). A crew: its captain, or the coaches for a club a
// coach made. A team (103): at once on a verified club's team, otherwise
// the team's coach.
export type ClubEntry = "captain" | "coaches" | "team_instant" | "team_coach";
export const clubEntryOf = (byCoach: boolean): ClubEntry => (byCoach ? "coaches" : "captain");

export type ClubAskWords = { question: string; line: string; button: string; sentTitle: string; sent: string };
export function clubAskWords(entry: ClubEntry, name: string): ClubAskWords {
  const team = "Then you race your teammates on training every week, and the team shows on your profile.";
  switch (entry) {
    case "team_instant":
      return { question: `Join ${name}?`, line: `You're on the team as soon as you tap Join. ${team}`, button: `Join ${name}`, sentTitle: "You're in", sent: `You're on ${name}.` };
    case "team_coach":
      return { question: clubAskQuestion(name), line: `Your coach lets you in. ${team}`, button: `Ask to join ${name}`, sentTitle: "Request sent", sent: `Request sent. You're on ${name} once your coach lets you in.` };
    default:
      return { question: clubAskQuestion(name), line: clubAskLine(entry === "coaches"), button: `Ask to join ${name}`, sentTitle: "Request sent", sent: clubRequestSentLine(name, entry === "coaches") };
  }
}
