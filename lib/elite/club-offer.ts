// THE CLUB OFFER, VERSION 1 (Coach Yinka, Dec 27 2026: "Okay make 2
// options, for the club to pay and for your pick", "Okay we'll build it ...
// hidden as much as possible unless you sign up with an organization code.
// These ppl should have an extra tab for organization, and it should say
// teams instead of clubs", "Fix the club directors view to make more sense
// and more practical"). The pure rules and every word, shared by the
// server, the website and the iPhone app (@shared/club-offer).
//
//   CLUB PRICE  free for the club. Players on its teams see Strive Elite at
//               CLUB_PRICE_CENTS, no code; the club earns
//               CLUB_COMMISSION_CENTS a month on each paying family. It
//               rides on the organization's partner code (099, 103), so
//               only a club Strive has verified carries money.
//   CLUB PASS   the club pays by card: Core, Plus, Pro or Max (migration
//               118). Every player on its teams gets Strive Elite, never the
//               Sunday call ("The Sunday live needs to be seperate from the
//               clubs"). Paying verifies the club.
//
// $19 and $5 are MY numbers, not stamped. The tiers and their prices are
// his (Dec 27 2026, "I love this", names set 3).
import { fmtDuration } from "./time-trained";
import { countsOnBoards, type Proof } from "./training-clock";

// ---- The money ----------------------------------------------------------

export const CLUB_PRICE_CENTS = 1900; // what a family pays a month on a club's team
export const CLUB_COMMISSION_CENTS = 500; // what the club earns a paid month
export const CLUB_PASS_PLAN = "club_pass"; // the Stripe metadata plan of a Club Pass

// The one Stripe coupon a club's partner code carries: the price down to
// the club price, forever. Its id names the cents it takes off, so a
// change to either price is a new coupon, never an old one stretched.
export function clubCouponId(listCents: number): string {
  return `strive-club-${Math.max(0, listCents - CLUB_PRICE_CENTS)}`;
}
export function clubCouponOff(listCents: number): number {
  return Math.max(0, listCents - CLUB_PRICE_CENTS);
}

export function dollarsOf(cents: number): string {
  const d = cents / 100;
  return Number.isInteger(d) ? `$${d.toLocaleString("en-US")}` : `$${d.toFixed(2)}`;
}

// "$19 a month"
export function clubPriceLine(): string {
  return `${dollarsOf(CLUB_PRICE_CENTS)} a month`;
}

// ---- The tiers ----------------------------------------------------------

export type ClubPlan = "core" | "plus" | "pro" | "max";
export const CLUB_PLANS: readonly ClubPlan[] = ["core", "plus", "pro", "max"];

export type ClubPlanFacts = { id: ClubPlan; name: string; teams: number | null; cents: number };
export const CLUB_PLAN_FACTS: Record<ClubPlan, ClubPlanFacts> = {
  core: { id: "core", name: "Core", teams: 3, cents: 24900 },
  plus: { id: "plus", name: "Plus", teams: 8, cents: 49900 },
  pro: { id: "pro", name: "Pro", teams: 15, cents: 79900 },
  max: { id: "max", name: "Max", teams: null, cents: 119900 },
};

export function cleanPlan(raw: unknown): ClubPlan | null {
  return typeof raw === "string" && (CLUB_PLANS as readonly string[]).includes(raw) ? (raw as ClubPlan) : null;
}

// What each tier adds, and whether it is in the app yet. Nothing is sold
// that is not there: what is still to come says "Coming this spring".
export type PlanItem = { line: string; ready: boolean };
export const PLAN_ITEMS: Record<ClubPlan, readonly PlanItem[]> = {
  core: [
    { line: "Strive Elite for every player on your teams", ready: true },
    { line: "Coaches set the week's drills and see who did them", ready: true },
    { line: "Your teams race each other every week", ready: true },
    { line: "Monday awards for every team", ready: true },
  ],
  plus: [
    { line: "Everything in Core", ready: true },
    { line: "Coaches record their own drill videos", ready: false },
  ],
  pro: [
    { line: "Everything in Plus", ready: true },
    { line: "One board across all your teams", ready: false },
    { line: "Club MVP of the month", ready: false },
  ],
  max: [
    { line: "Everything in Pro", ready: true },
    { line: "Your club's own page in the app", ready: false },
    { line: "A setup call with Coach Yinka", ready: true },
  ],
};
export const COMING_SOON = "Coming this spring";

export function teamsLine(p: ClubPlan): string {
  const t = CLUB_PLAN_FACTS[p].teams;
  return t === null ? "16 teams or more" : `Up to ${t} teams`;
}

// The smallest plan that holds this many teams.
export function planFor(teams: number): ClubPlan {
  for (const p of CLUB_PLANS) {
    const cap = CLUB_PLAN_FACTS[p].teams;
    if (cap === null || teams <= cap) return p;
  }
  return "max";
}

// May a club buy this plan? Never one smaller than the teams it has.
export function planFits(p: ClubPlan, teams: number): boolean {
  const cap = CLUB_PLAN_FACTS[p].teams;
  return cap === null || teams <= cap;
}

// The next plan up, or null from Max.
export function nextPlan(p: ClubPlan): ClubPlan | null {
  const i = CLUB_PLANS.indexOf(p);
  return i >= 0 && i < CLUB_PLANS.length - 1 ? CLUB_PLANS[i + 1] : null;
}

// Is the Club Pass on? A card Stripe is still retrying keeps it on (the
// rule Strive Elite has, lib/elite/pro.ts).
export type OrgPlanRow = { plan: string | null; plan_status: string | null; plan_renews_at?: string | null };
export function planOn(org: OrgPlanRow | null | undefined): ClubPlan | null {
  if (!org) return null;
  const p = cleanPlan(org.plan);
  if (!p) return null;
  return org.plan_status === "active" || org.plan_status === "trialing" || org.plan_status === "past_due" ? p : null;
}

// ---- The team limit -------------------------------------------------------

// A club on the Club Pass makes teams up to its plan. A free club has no
// limit: its teams are free, and the Club Price does not change with them.
export type TeamLimit = { ok: true } | { ok: false; line: string; next: ClubPlan | null };
export function teamLimit(plan: ClubPlan | null, teams: number): TeamLimit {
  if (!plan) return { ok: true };
  const cap = CLUB_PLAN_FACTS[plan].teams;
  if (cap === null || teams < cap) return { ok: true };
  const next = nextPlan(plan);
  const name = CLUB_PLAN_FACTS[plan].name;
  return {
    ok: false,
    next,
    line: next
      ? `Your club is on ${name}, up to ${cap} teams. Move up to ${CLUB_PLAN_FACTS[next].name} for ${CLUB_PLAN_FACTS[next].teams ?? "16 or more"}.`
      : `Your club is on ${name}, up to ${cap} teams.`,
  };
}

// ---- Who is in an organization (the tab) ----------------------------------

// "staff": directs an organization or coaches one of its teams. "player":
// on a team. null: neither, so the organization side is hidden entirely.
export type OrgRole = "staff" | "player" | null;
export function orgRoleOf(i: { directs: number; coaches: number; onTeam: boolean }): OrgRole {
  if (i.directs > 0 || i.coaches > 0) return "staff";
  return i.onTeam ? "player" : null;
}

// The fourth tab's name: Crews for everyone, Team for a team's player,
// Teams for a director or a coach ("Organization" does not fit an iPhone's
// five-tab bar; the page's own title is the organization's name). Never
// "Clubs".
export function orgTabLabel(role: OrgRole): string {
  return role === "staff" ? "Teams" : role === "player" ? "Team" : "Crews";
}

// The tab's page title: the organization's name for its staff, when the
// account is in one organization; else the tab's name.
export function orgPageTitle(role: OrgRole, orgNames: readonly string[]): string {
  const names = [...new Set(orgNames.map((n) => n.trim()).filter(Boolean))];
  return role === "staff" && names.length === 1 ? names[0] : orgTabLabel(role);
}

// ---- The director's view ----------------------------------------------------

export function planHeaderLine(plan: ClubPlan | null, teams: number, verified: boolean): string {
  if (!plan) return verified ? `Free · Players pay ${dollarsOf(CLUB_PRICE_CENTS)}` : "Free";
  const cap = CLUB_PLAN_FACTS[plan].teams;
  return cap === null ? `${CLUB_PLAN_FACTS[plan].name} · ${teams} ${teams === 1 ? "team" : "teams"}` : `${CLUB_PLAN_FACTS[plan].name} · ${teams} of ${cap} teams`;
}

export type OrgTeamFacts = {
  id: string;
  name: string;
  coach: string | null; // the coach's first name, or null with no coach yet
  players: number;
  trained: number; // players with timed training this week
  drillsSet: number; // coach's drills set for this week
  drillsDone: number; // drills finished by the team's players this week
  allDrills: number; // players who did every drill
  minutes: number; // the team's timed minutes this week
};

export type OrgWeek = { trained: number; players: number; minutes: number; time: string; drillsTeams: number; teams: number };
export function orgWeek(teams: readonly OrgTeamFacts[]): OrgWeek {
  const players = teams.reduce((s, t) => s + t.players, 0);
  const trained = teams.reduce((s, t) => s + Math.min(t.trained, t.players), 0);
  const minutes = teams.reduce((s, t) => s + Math.max(0, t.minutes), 0);
  return { trained, players, minutes, time: fmtDuration(minutes), drillsTeams: teams.filter((t) => t.drillsSet > 0).length, teams: teams.length };
}

// "Needs you": three rows at most, each one tap to fix. Never a player's
// name: only teams, and what to do for them.
export type NeedRow = { key: string; line: string; action: "coach_link" | "drills" | "plan"; teamId?: string };
export function needsYou(i: { teams: readonly OrgTeamFacts[]; limit: TeamLimit }): NeedRow[] {
  const out: NeedRow[] = [];
  if (!i.limit.ok) out.push({ key: "limit", line: i.limit.line, action: "plan" });
  for (const t of i.teams) if (!t.coach) out.push({ key: `coach-${t.id}`, line: `${t.name} has no coach yet. Send the coach link.`, action: "coach_link", teamId: t.id });
  for (const t of i.teams) if (t.coach && t.drillsSet === 0) out.push({ key: `drills-${t.id}`, line: `Coach ${t.coach} hasn't set ${possessiveOf(t.name)} drills this week.`, action: "drills", teamId: t.id });
  return out.slice(0, 3);
}

// "Cedar Run 09 Boys'" and "Loudoun FC's"
export function possessiveOf(name: string): string {
  return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}

export function teamRowLine(t: OrgTeamFacts): string {
  const who = t.coach ? `Coach ${t.coach}` : "No coach yet";
  const players = `${t.players} ${t.players === 1 ? "player" : "players"}`;
  return `${who} · ${players}`;
}
export function trainedLine(trained: number, players: number): string {
  return `${Math.min(trained, players)} of ${players} trained`;
}
export function drillsDoneLine(t: Pick<OrgTeamFacts, "drillsSet" | "allDrills" | "players">): string {
  if (!t.drillsSet) return "No drills set this week";
  return `${t.allDrills} of ${t.players} did all the drills`;
}

// "$40 this month from 8 families"
export function earnedLine(families: number, cents: number): string {
  if (!families) return "No families paying yet.";
  return `${dollarsOf(cents)} this month from ${families} ${families === 1 ? "family" : "families"}`;
}
export function renewsLine(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `Next payment ${d.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/New_York" })}`;
}

// ---- The Monday awards ----------------------------------------------------

// Three, counted by the app for last week (Monday to Sunday, New York), for
// a team's players only, never its coach: the most timed training, the
// most days trained, and every player who finished every drill the coach
// set. A tie shares the award. Nobody with nothing earns one.
export type AwardPlayer = { id: string; name: string; minutes: number; days: number; allDrills: boolean };
export type AwardKind = "mvp" | "days" | "drills";
export type Award = { kind: AwardKind; title: string; winners: { id: string; name: string }[]; line: string };

export const AWARD_TITLES: Record<AwardKind, string> = {
  mvp: "MVP of the week",
  days: "Most days",
  drills: "Did all the drills",
};

export function mondayAwards(players: readonly AwardPlayer[], drillsSet: boolean): Award[] {
  const out: Award[] = [];
  const pick = (score: (p: AwardPlayer) => number) => {
    const top = Math.max(0, ...players.map(score));
    return top > 0 ? players.filter((p) => score(p) === top) : [];
  };
  const mvp = pick((p) => p.minutes);
  if (mvp.length) out.push({ kind: "mvp", title: AWARD_TITLES.mvp, winners: mvp.map(face), line: `${fmtDuration(mvp[0].minutes)} of timed training` });
  const days = pick((p) => p.days);
  if (days.length) out.push({ kind: "days", title: AWARD_TITLES.days, winners: days.map(face), line: `${days[0].days} ${days[0].days === 1 ? "day" : "days"} trained` });
  if (drillsSet) {
    const all = players.filter((p) => p.allDrills);
    if (all.length) out.push({ kind: "drills", title: AWARD_TITLES.drills, winners: all.map(face), line: "Every drill the coach set" });
  }
  return out;
}
function face(p: AwardPlayer) {
  return { id: p.id, name: p.name };
}

// The award facts for each player of a team, from last week's entries
// (timed training only, never gym or a typed length) and the coach's
// drills that week. `monday`/`sunday` are last week's.
export type AwardLog = { profile_id: string; trained_on: string; minutes: number; kind: string; proof?: Proof | null };
export function awardPlayersFrom(i: {
  logs: readonly AwardLog[];
  members: readonly string[];
  names: ReadonlyMap<string, string>;
  monday: string;
  sunday: string;
  drillCount: number;
  doneBy: ReadonlyMap<string, number>;
}): AwardPlayer[] {
  return i.members.map((id) => {
    let minutes = 0;
    const days = new Set<string>();
    for (const l of i.logs) {
      if (l.profile_id !== id || l.kind !== "training" || !countsOnBoards(l.proof ?? null)) continue;
      if (l.trained_on < i.monday || l.trained_on > i.sunday) continue;
      minutes += Math.max(0, l.minutes);
      if (l.minutes > 0) days.add(l.trained_on);
    }
    return { id, name: i.names.get(id) ?? "", minutes, days: days.size, allDrills: i.drillCount > 0 && (i.doneBy.get(id) ?? 0) >= i.drillCount };
  });
}

// The one notification a winner gets (notices.ts teamAwardNotice).
export function awardWords(team: string, award: Award): string {
  return `${award.title} on ${team}. ${award.line}.`;
}

// ---- Every word ---------------------------------------------------------------

export const CLUB_OFFER_WORDS = {
  giveEveryone: "Give everyone Elite",
  managePlan: "Manage plan",
  plan: "Your plan",
  thisWeek: "This week",
  playersTrained: "players trained",
  hoursTrained: "trained",
  drillsSet: "teams with drills",
  needsYou: "Needs you",
  teams: "Teams",
  addTeam: "Add a team",
  addTeamLine: "Send the coach link. Your coach makes the team with this code.",
  orgCode: "Organization code",
  shareCode: "Share",
  awards: "Monday awards",
  awardsLine: "Last week's winners on each team.",
  money: "Money",
  clubPriceLine: (price: string, org = "Your organization") => `Your players see Strive Elite at ${price}. ${org} earns ${dollarsOf(CLUB_COMMISSION_CENTS)} every month for each family that pays.`,
  notVerified: (org = "your organization") => `Once Strive checks ${org}, your players see Strive Elite at ${clubPriceLine()}.`,
  yourCrews: "Your crews",
  noTeams: "No teams yet. Send the coach link to your first coach.",
  safari: "Finish in Safari, then come back here.",
  // the /clubs page
  pageTitle: "Strive for clubs",
  pageLine: "Your players train between practices. You see who's putting in the work.",
  optionOne: "Club Price",
  optionOneLine: "Free for your club. Your players get Strive Elite at a club discount, and your club earns every month.",
  optionTwo: "Club Pass",
  optionTwoLine: "Your club pays. Every player on your teams gets Strive Elite.",
  freeForClub: "Free for your club",
  startClub: "Start your club",
  signIn: "Sign in to start",
  choose: (name: string) => `Choose ${name}`,
  current: "Your plan",
  tooSmall: (n: number) => `Your club has ${n} teams.`,
  sundayOut: "Strive Elite on a club's teams does not include the Sunday live call.",
  season: "Paying for a season? Email us for 3 months for the price of 2.",
  founding: "The first 10 clubs lock their price for life. Ask us for a founding code.",
  paid: "Your Club Pass is on. Every player on your teams has Strive Elite.",
  canceled: "Your Club Pass ended. Your teams, your coaches and every player's training are all still here.",
} as const;

// ---- What the app is sent: the director's view -----------------------------

export type AppOrgTeamRow = OrgTeamFacts & { line: string; trainedLine: string; drillsLine: string };
export type AppOrgDashboard = {
  plan: ClubPlan | null;
  planLine: string; // "Free · Club Price", "Core · 2 of 3 teams"
  button: { label: string; action: "upgrade" | "manage" } | null; // the director only
  week: OrgWeek & { trainedLine: string; drillsLine: string };
  needs: NeedRow[];
  teams: AppOrgTeamRow[];
  awards: { teamId: string; team: string; awards: Award[] }[];
  money: { line: string; detail: string | null } | null; // the director only
  upgradeUrl: string | null; // /clubs?org=ID, opened in Safari
};

export function orgDashboardOf(i: {
  name?: string;
  director: boolean;
  plan: ClubPlan | null;
  verified: boolean;
  renewsAt: string | null;
  teams: readonly OrgTeamFacts[];
  awards: { teamId: string; team: string; awards: Award[] }[];
  families: number;
  earnedCents: number;
  upgradeUrl: string;
}): AppOrgDashboard {
  const week = orgWeek(i.teams);
  const limit = teamLimit(i.plan, i.teams.length);
  return {
    plan: i.plan,
    planLine: planHeaderLine(i.plan, i.teams.length, i.verified),
    button: i.director ? (i.plan ? { label: CLUB_OFFER_WORDS.managePlan, action: "manage" } : { label: CLUB_OFFER_WORDS.giveEveryone, action: "upgrade" }) : null,
    week: { ...week, trainedLine: `${week.trained} of ${week.players}`, drillsLine: `${week.drillsTeams} of ${week.teams}` },
    needs: needsYou({ teams: i.teams, limit }).filter((n) => i.director || n.action !== "plan"),
    teams: i.teams.map((t) => ({ ...t, line: teamRowLine(t), trainedLine: trainedLine(t.trained, t.players), drillsLine: drillsDoneLine(t) })),
    awards: i.awards.filter((a) => a.awards.length),
    money: !i.director
      ? null
      : i.plan
        ? { line: `${CLUB_PLAN_FACTS[i.plan].name}, ${dollarsOf(CLUB_PLAN_FACTS[i.plan].cents)} a month`, detail: renewsLine(i.renewsAt) }
        : i.verified
          ? { line: earnedLine(i.families, i.earnedCents), detail: CLUB_OFFER_WORDS.clubPriceLine(clubPriceLine(), i.name) }
          : { line: "Free", detail: CLUB_OFFER_WORDS.notVerified(i.name) },
    upgradeUrl: i.director ? i.upgradeUrl : null,
  };
}
