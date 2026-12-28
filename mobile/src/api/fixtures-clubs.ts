import type {
  AppCrewInviteAnswer,
  AppCrewInviteList,
  AppCrewInviteView,
  AppClubAnswer,
  AppClubCoachView,
  AppCoachingCard,
  AppClubCard,
  AppClubNear,
  AppClubPage,
  AppClubTile,
  AppClubs,
  ClubMemberRow,
  MatchupView,
  PlanCard,
} from "@shared/app-contract";
import { cardRace, clubShareText, clubWeek, splitPlans } from "@shared/club-app";
import { matchupFromRace, raceView, topClubs, type RaceEntry, type RaceView } from "@shared/club-race";
import type { TopClubsBoards } from "@shared/app-contract";
import { CLUB_GAMES_IN_APP, clubPageForApp, waitingForApp } from "@shared/club-games";
import { matchupAheadLine, matchupCardLine, matchupRecordLine, matchupResultLine, MATCHUP_NONE_LINE } from "@shared/club-matchup-words";
import { gamesRecordLine, resultLine } from "@shared/club-teams";
import { fmtDuration } from "@shared/time-trained";
import { clubRequestSentLine, initialsOf } from "@shared/tracker";
import { COACH_VIEW_LINE, cleanPeriod, coachRows, coachesLine, type CoachLog } from "@shared/club-coaches";
import { CREW_JOIN_WORDS, crewStatLine, inviteRows } from "@shared/crew-invite";
import { MEDIA_BASE } from "@/config";
import { FIXTURE_TEAM_ID, fixtureTeamBits } from "./fixtures-official";
import { fixtureCrewHome, fixtureCrewPost } from "./fixtures-crew";

// The example clubs the Clubs screens are drawn with for review
// screenshots (EXPO_PUBLIC_FIXTURES=1), answered here in place of the
// server. Never the build that goes to TestFlight.
//
// Every club and every player is made up, and every picture is a still of
// one of our own drill clips standing in for a profile photo or a training
// photo. No real club, no real logo, no real person.
//
//   Renegados FC    Marcus is a member. A week under way, a matchup that
//                   is on, a session to say "I'm in" to, this week's
//                   photos, and a club
//                   photo its captain set (Marcus can report it).
//   Sunday Pickup   Marcus is the captain. A player asking to join, a game
//                   another club sent, a score to confirm, no matchup this
//                   week, and no club photo until he adds one in Manage.
//   Gainesville HS  opened by its own route only: a week that is decided
//                   ("Your club won the week."), and a club photo Marcus
//                   set as its captain.
//
// What is tapped is kept in memory until the app is closed.
const m = (file: string) => `${MEDIA_BASE}/drills/posters/${file}.jpg`;
const TODAY = "2026-11-24";

const PEOPLE = {
  diego: { id: "f-diego", name: "Diego R.", photo: m("weak-foot-pop-and-juggle") },
  nico: { id: "f-nico", name: "Nico A.", photo: m("two-touch-ball-mastery-v1") },
  jalen: { id: "f-jalen", name: "Jalen T.", photo: m("speed-kneel-and-drive") },
  kai: { id: "f-kai", name: "Kai M.", photo: m("plyo-broad-jumps") },
} as const;

// race: the example run asked for the weekly club race (?state=clubrace,
// 114); every other run keeps the one-on-one matchup it has always shown
// crewInvite: the example run asked for a crew invite waiting (?state=
// crewinvite, 120): Diego added Marcus to Catharpin Crew
// crew: the crew home's example (fixtures-crew.ts): its chat full, empty,
// before 121 is applied, or no crew at all
type Ctx = { mePhoto: string; posted: boolean; race?: boolean; crewInvite?: boolean; crew?: "full" | "empty" | "off" | "none" };

const live = {
  organizerOk: false,
  playerOk: false,
  ins: new Set<string>(),
  answered: new Set<string>(),
  started: null as { name: string; county: string | null } | null,
  // the club photo (094): the clubs whose captain added one in this run,
  // the ones it was taken off, and the ones Marcus reported
  photoSet: new Set<string>(),
  photoOff: new Set<string>(),
  photoReported: new Set<string>(),
  backdropSet: new Set<string>(),
  backdropOff: new Set<string>(),
  // crew invites (120): who Marcus invited in this run, and the invite he answered
  invited: new Set<string>(),
  inviteAnswered: null as null | "joined" | "declined",
};

// The example club photos: stills of our own drill clips standing in for
// a photo of the whole club. Renegados FC starts with one (Marcus is a
// member there, so he can report it) and so does Gainesville HS (Marcus is
// its captain, so Manage shows it with Change and Remove); any other club
// gets one when its captain adds it. A photo Marcus reported is not sent
// to him again, as on the real server.
const STARTING_PHOTOS: Record<string, string> = {
  "c-renegados": "push-pull-fake-roll",
  "c-gainesville": "speed-zigzag-sprint-and-backpedal",
};
const ADDED_PHOTO = "speed-15-yard-sprint";
function clubPhotoOf(id: string): string | null {
  if (live.photoReported.has(id) || live.photoOff.has(id)) return null;
  if (live.photoSet.has(id)) return m(ADDED_PHOTO);
  return STARTING_PHOTOS[id] ? m(STARTING_PHOTOS[id]) : null;
}

// The example backdrops (100): Gainesville HS (Marcus captains it) starts
// with one, so the Edit club screen shows Change and Remove; every other
// club is black until its captain adds one.
const STARTING_BACKDROPS: Record<string, string> = { "c-gainesville": "speed-the-cross" };
const ADDED_BACKDROP = "speed-sprint-around-the-cones";
function clubBackdropOf(id: string): string | null {
  if (live.photoReported.has(id) || live.backdropOff.has(id)) return null;
  if (live.backdropSet.has(id)) return m(ADDED_BACKDROP);
  return STARTING_BACKDROPS[id] ? m(STARTING_BACKDROPS[id]) : null;
}

type Seed = { key: keyof typeof PEOPLE | "me"; minutes: number; today?: boolean; captain?: boolean; starred?: boolean };

// The members as the server would rank them: most training first, one
// place each; a member with nothing yet this week after them, no place.
function members(seeds: Seed[], ctx: Ctx): ClubMemberRow[] {
  const rows = seeds.map((s) => {
    const me = s.key === "me";
    const p = me ? { id: "me", name: "Marcus B.", photo: ctx.mePhoto } : PEOPLE[s.key as keyof typeof PEOPLE];
    const minutes = s.minutes + (me && ctx.posted ? 45 : 0);
    return { ...p, me, minutes, today: me ? ctx.posted : Boolean(s.today), captain: Boolean(s.captain), starred: Boolean(s.starred) };
  });
  const ranked = rows.filter((r) => r.minutes > 0).sort((x, y) => y.minutes - x.minutes || x.name.localeCompare(y.name));
  const rest = rows.filter((r) => r.minutes === 0).sort((x, y) => x.name.localeCompare(y.name));
  return [...ranked, ...rest].map((r, i) => ({
    id: r.id,
    name: r.name,
    initials: initialsOf(r.name),
    photo: r.photo,
    you: r.me,
    captain: r.captain,
    starred: r.starred,
    place: r.minutes > 0 ? i + 1 : null,
    time: r.minutes > 0 ? fmtDuration(r.minutes) : null,
    today: r.today,
    // the example player's friends are Diego, Nico and Jalen; Kai is a
    // clubmate not added yet, so his row carries the Add button
    ...(r.me ? {} : { relation: r.id === "f-kai" ? ("add" as const) : ("friends" as const) }),
  }));
}

const totalOf = (seeds: Seed[], ctx: Ctx) => seeds.reduce((s, x) => s + x.minutes, 0) + (ctx.posted && seeds.some((x) => x.key === "me") ? 45 : 0);

function plan(over: Partial<PlanCard> & Pick<PlanCard, "id" | "organizer">): PlanCard {
  return {
    kind: "training",
    title: null,
    opponent: null,
    when: "Thu, Nov 26, 6:00 PM",
    minutes: 60,
    place: "Braemar Park, Bristow",
    status: "on",
    started: false,
    ins: 0,
    names: [],
    imIn: false,
    canJoin: true,
    canCancel: false,
    canAnswer: false,
    result: null,
    ...over,
  };
}

const RENEGADOS = { id: "c-renegados", name: "Renegados FC" };
const PICKUP = { id: "c-pickup", name: "Sunday Pickup" };
const GAINESVILLE = { id: "c-gainesville", name: "Gainesville HS" };
const HAYMARKET = { id: "n-haymarket", name: "Haymarket 08s" };
const CATHARPIN = { id: "n-catharpin", name: "Catharpin Crew" };
const BRISTOW = { id: "n-bristow", name: "Bristow Boys" };
const NORTHSIDE = { id: "n-northside", name: "North Side FC" };

const RENEGADOS_SEEDS: Seed[] = [
  { key: "diego", minutes: 195, today: true, captain: true, starred: true },
  { key: "nico", minutes: 150, today: true },
  { key: "me", minutes: 120 },
  { key: "jalen", minutes: 90 },
  { key: "kai", minutes: 0 },
];
const PICKUP_SEEDS: Seed[] = [
  { key: "me", minutes: 120, captain: true },
  { key: "jalen", minutes: 90 },
  { key: "nico", minutes: 150, today: true },
  { key: "kai", minutes: 0 },
];
const GAINESVILLE_SEEDS: Seed[] = [
  { key: "diego", minutes: 195, today: true },
  { key: "me", minutes: 120, captain: true },
  { key: "kai", minutes: 60 },
];

function matchupOn(mine: { id: string; name: string }, theirs: { id: string; name: string }, perMine: number, perTheirs: number, record: { wins: number; losses: number; draws: number }): MatchupView {
  return {
    state: "on",
    mine: { ...mine, minutes: perMine, time: fmtDuration(perMine) },
    theirs: { ...theirs, minutes: perTheirs, time: fmtDuration(perTheirs) },
    line: matchupAheadLine({ mine: perMine, theirs: perTheirs, other: theirs.name, club: mine.name, seed: `${mine.id}:example` }),
    last: matchupResultLine("win", CATHARPIN.name),
    cardLine: matchupCardLine(mine.name, theirs.name),
    recordLine: matchupRecordLine(record),
    // last week was won: the gold mark for this week
    champs: true,
  };
}

// THE WEEKLY CLUB RACE (114), made up: Renegados FC in a Gold race of 5,
// worked out by the real rules (club-race.ts raceView). Every club is made up.
const LOUDOUN = { id: "n-loudoun", name: "Loudoun Legends" };
const RACE_RIVALS: [{ id: string; name: string }, number][] = [
  [LOUDOUN, 132],
  [HAYMARKET, 99],
  [CATHARPIN, 70],
  [BRISTOW, 41],
];
function exampleRace(club: { id: string; name: string }, per: number, members: number): RaceView {
  const MON = "2026-11-23";
  const e = (id: string): RaceEntry => ({ week_monday: MON, club_id: id, race_id: "r-example", league: 3, roster: [`${id}-p`], aura: 4, minutes: null, players: null, place: null, move: null, decided_at: null });
  const all: [{ id: string; name: string }, number][] = [[club, per], ...RACE_RIVALS];
  const names = new Map(all.map(([c]) => [c.id, c.name]));
  return raceView({
    club: { ...club, members, league: 3 },
    today: TODAY,
    monday: MON,
    mine: [e(club.id)],
    races: all.map(([c]) => e(c.id)),
    nameOf: (id) => names.get(id) ?? "A crew",
    logs: all.map(([c, m]) => ({ profile_id: `${c.id}-p`, trained_on: TODAY, minutes: m, kind: "training" })),
  });
}
function withRace(p: AppClubPage, ctx: Ctx): AppClubPage {
  if (!ctx.race || p.id !== RENEGADOS.id) return p;
  const per = Math.round(p.week.minutes / p.membersCount);
  const race = exampleRace(RENEGADOS, per, p.membersCount);
  return { ...p, clubRace: race, aura: 4, matchup: matchupFromRace(race, p.matchup?.recordLine ?? "") };
}

// The Top 10 clubs this week, made up (?state=clubrace)
function exampleTop(): TopClubsBoards {
  const c = (id: string, name: string, league: number, minutes: number, players: number, state: string, aura: number) => ({ id, name, league, minutes, players, state, aura });
  const clubs = [
    c("t-1", "Fairfax Flyers", 5, 2900, 14, "VA", 6.2),
    c("t-2", "Bmore Ballers", 5, 2100, 11, "MD", 5.8),
    c(LOUDOUN.id, LOUDOUN.name, 4, 1980, 9, "VA", 5.1),
    c(RENEGADOS.id, RENEGADOS.name, 3, 555, 5, "VA", 4.2),
    c(HAYMARKET.id, HAYMARKET.name, 3, 600, 6, "VA", 3.9),
    c("t-6", "Dallas Diamonds", 4, 1200, 10, "TX", 4.8),
    c("t-7", "Brooklyn Bridge FC", 4, 900, 12, "NY", 4.4),
    c(CATHARPIN.id, CATHARPIN.name, 3, 280, 4, "VA", 3.6),
    c("t-9", "Silver Spring United", 2, 1500, 8, "MD", 3.3),
    c(BRISTOW.id, BRISTOW.name, 2, 400, 5, "VA", 3.1),
    c("t-11", "Ashburn Academy", 1, 2000, 7, "VA", 2.9),
  ];
  const mine = new Set([RENEGADOS.id]);
  return { available: true, state: "VA", worldwide: topClubs({ clubs, state: null, mine }), local: topClubs({ clubs, state: "VA", mine }) };
}

function photos(ctx: Ctx): AppClubTile[] {
  const open = (id: string, first: string, file: string, time: string, mine = false): AppClubTile => ({ state: "open", id, first, mine, time, photoUrl: m(file) });
  const today: AppClubTile[] = ctx.posted
    ? [open("t-me", "You", "weak-foot-tap-pull-push", "45m", true), open("t-diego", "Diego", "wall-pass-touch-stepover", "1h 15m"), open("t-nico", "Nico", "l-turn-roll-touch", "45m")]
    : [
        { state: "locked", id: "t-diego", first: "Diego", initials: "DR", photo: PEOPLE.diego.photo, time: "1h 15m" },
        { state: "locked", id: "t-nico", first: "Nico", initials: "NA", photo: PEOPLE.nico.photo, time: "45m" },
      ];
  return [
    ...today,
    open("t-jalen-y", "Jalen", "speed-zigzag-sprint", "1h"),
    open("t-diego-y", "Diego", "juggling-thighs-high", "1h"),
    open("t-me-y", "You", "two-touch-passing", "2h", true),
    open("t-nico-y", "Nico", "triangle-turning", "1h 45m"),
  ];
}

function page(id: string, ctx: Ctx): AppClubPage | null {
  const p = pageOf(id, ctx);
  return p ? withRace(p, ctx) : null;
}

function pageOf(id: string, ctx: Ctx): AppClubPage | null {
  const base = { today: TODAY, ended: false, byCoach: false, county: "va-prince-william", countyName: "Prince William County", accepted: { organizer: live.organizerOk, player: live.playerOk } };
  const share = (club: { name: string }, code: string) => ({ code, link: `https://thestriveapp.com/join?club=${code}`, text: clubShareText({ name: club.name, code, appUrl: "https://thestriveapp.com" }) });

  if (id === RENEGADOS.id) {
    const total = totalOf(RENEGADOS_SEEDS, ctx);
    const per = Math.round(total / RENEGADOS_SEEDS.length);
    const training = plan({
      id: "p-finishing",
      organizer: RENEGADOS,
      title: "Finishing night",
      ins: 3 + (live.ins.has("p-finishing") ? 1 : 0),
      names: [...(live.ins.has("p-finishing") ? ["You"] : []), "Diego R.", "Nico A.", "Jalen T."],
      imIn: live.ins.has("p-finishing"),
    });
    const game = plan({
      id: "p-game",
      kind: "game",
      organizer: RENEGADOS,
      opponent: CATHARPIN,
      when: "Sat, Nov 28, 10:00 AM",
      minutes: 90,
      place: "Long Park, Haymarket",
      ins: 7 + (live.ins.has("p-game") ? 1 : 0),
      names: [...(live.ins.has("p-game") ? ["You"] : []), "Diego R.", "Kai M."],
      imIn: live.ins.has("p-game"),
    });
    return {
      ...base,
      ...RENEGADOS,
      captain: false,
      open: true,
      record: "4-1",
      recordLine: gamesRecordLine({ wins: 4, losses: 1, draws: 0, played: 5 }),
      membersCount: RENEGADOS_SEEDS.length,
      week: clubWeek({ minutes: total, best: 1140 }),
      matchup: matchupOn(RENEGADOS, HAYMARKET, per, 99, { wins: 3, losses: 1, draws: 0 }),
      members: members(RENEGADOS_SEEDS, ctx),
      ...splitPlans([training, game]),
      photos: photos(ctx),
      clubPhoto: clubPhotoOf(RENEGADOS.id),
      clubBackdrop: clubBackdropOf(RENEGADOS.id),
      share: share(RENEGADOS, "RENE2345"),
      ...(RENEGADOS_COACHES ? { coachesLine: RENEGADOS_COACHES } : {}),
      manage: null,
    };
  }

  if (id === PICKUP.id) {
    const total = totalOf(PICKUP_SEEDS, ctx);
    const settled = live.answered.has("p-score");
    const toConfirm = plan({
      id: "p-score",
      kind: "game",
      organizer: HAYMARKET,
      opponent: PICKUP,
      when: "Sun, Nov 22, 4:00 PM",
      started: true,
      canJoin: false,
      ins: 11,
      names: ["You", "Jalen T.", "Nico A."],
      imIn: true,
      // the organizing club's score first: Haymarket 2, Sunday Pickup 3
      result: { state: settled ? "confirmed" : "waiting", score: [2, 3], line: resultLine(settled ? "confirmed" : "waiting", true), canEnter: false, canAnswer: !settled },
    });
    return {
      ...base,
      ...PICKUP,
      captain: true,
      open: true,
      record: "1-1",
      recordLine: gamesRecordLine({ wins: 1, losses: 1, draws: 0, played: 2 }),
      membersCount: PICKUP_SEEDS.length,
      week: clubWeek({ minutes: total, best: 300 }),
      matchup: { state: "none", mine: null, theirs: null, line: MATCHUP_NONE_LINE, last: matchupResultLine("draw", BRISTOW.name), cardLine: null, recordLine: matchupRecordLine({ wins: 1, losses: 1, draws: 1 }), champs: false },
      members: members(PICKUP_SEEDS, ctx),
      ...splitPlans([toConfirm]),
      photos: [],
      clubPhoto: clubPhotoOf(PICKUP.id),
      clubBackdrop: clubBackdropOf(PICKUP.id),
      share: share(PICKUP, "PKUP2345"),
      manage: {
        requests: live.answered.has("r-andre") ? [] : [{ id: "r-andre", name: "Andre S.", initials: "AS" }],
        games: live.answered.has("g-catharpin")
          ? []
          : [{ id: "g-catharpin", from: CATHARPIN.name, fromId: CATHARPIN.id, when: "Sun, Nov 29, 4:00 PM", minutes: 60, place: "Braemar Park, Bristow" }],
      },
    };
  }

  if (id === GAINESVILLE.id) {
    const total = totalOf(GAINESVILLE_SEEDS, ctx);
    return {
      ...base,
      ...GAINESVILLE,
      captain: true,
      open: false,
      record: "New",
      recordLine: gamesRecordLine({ wins: 0, losses: 0, draws: 0, played: 0 }),
      membersCount: GAINESVILLE_SEEDS.length,
      week: clubWeek({ minutes: total, best: null }),
      // a week that is decided, before the next one is matched
      matchup: {
        state: "over",
        mine: { ...GAINESVILLE, minutes: 125, time: fmtDuration(125) },
        theirs: { ...NORTHSIDE, minutes: 98, time: fmtDuration(98) },
        line: matchupResultLine("win", NORTHSIDE.name),
        last: null,
        cardLine: null,
        recordLine: matchupRecordLine({ wins: 1, losses: 0, draws: 0 }),
        champs: true,
      },
      members: members(GAINESVILLE_SEEDS, ctx),
      next: [],
      results: [],
      photos: [],
      clubPhoto: clubPhotoOf(GAINESVILLE.id),
      clubBackdrop: clubBackdropOf(GAINESVILLE.id),
      share: share(GAINESVILLE, "GVHS2345"),
      manage: { requests: [], games: [] },
    };
  }

  // the club the run just started
  if (id === "c-new" && live.started) {
    return {
      ...base,
      id,
      name: live.started.name,
      county: live.started.county,
      countyName: live.started.county ? "Prince William County" : null,
      captain: true,
      open: false,
      record: "New",
      recordLine: gamesRecordLine({ wins: 0, losses: 0, draws: 0, played: 0 }),
      membersCount: 1,
      week: clubWeek({ minutes: 0, best: null }),
      matchup: null,
      members: members([{ key: "me", minutes: 0, captain: true }], { ...ctx, posted: false }),
      next: [],
      results: [],
      photos: [],
      clubPhoto: clubPhotoOf(id),
      clubBackdrop: clubBackdropOf(id),
      share: share(live.started, "STRV2345"),
      manage: { requests: [], games: [] },
    };
  }
  return null;
}

// The example answers as the real server does: nothing of games reaches
// the app while they are out of it (lib/elite/club-games.ts).
function card(id: string, ctx: Ctx): AppClubCard {
  const p = clubPageForApp(page(id, ctx)!);
  const next = p.next.find((x) => x.status === "on");
  return {
    id: p.id,
    name: p.name,
    captain: p.captain,
    ended: p.ended,
    members: p.membersCount,
    weekTime: p.week.time,
    weekMinutes: p.week.minutes,
    ...(p.byCoach ? { byCoach: true } : {}),
    // a training photo is never the card's backdrop (Dec 5 2026)
    photo: null,
    ...(p.clubPhoto ? { clubPhoto: p.clubPhoto } : {}),
    ...(p.clubBackdrop ? { clubBackdrop: p.clubBackdrop } : {}),
    today: p.members.filter((x) => x.today).map((x) => ({ id: x.id, first: x.you ? "You" : x.name.split(" ")[0], initials: x.initials, photo: x.photo, you: x.you })),
    next: next ? `${next.kind === "training" ? next.title ?? "Crew training" : `Game against ${(next.opponent ?? next.organizer).name}`} · ${next.when}` : null,
    matchup: p.matchup?.cardLine ?? null,
    ...(cardRace(p.matchup) ? { race: cardRace(p.matchup)! } : {}),
    ...(p.matchup?.champs ? { champs: true } : {}),
    ...(p.clubRace ? { clubRace: p.clubRace, league: p.clubRace.league, aura: p.aura ?? undefined } : {}),
    waiting: p.manage
      ? waitingForApp({
          requests: p.manage.requests.length,
          gameAsks: p.manage.games.length,
          scores: p.results.filter((x) => x.result?.canAnswer || x.result?.canEnter).length,
        })
      : 0,
  };
}

const NEAR: AppClubNear = {
  club: { id: PICKUP.id, name: PICKUP.name, county: "va-prince-william", countyName: "Prince William County", open: true },
  fullLine: null,
  rows: [
    { ...HAYMARKET, record: "3-1", members: 9, refusal: null, played: false },
    { ...CATHARPIN, record: "2-0", members: 7, refusal: null, played: false },
    { ...BRISTOW, record: "New", members: 4, refusal: null, played: false },
  ],
};

// THE COACH VIEW (102). Marcus coaches Cedar Run 09s, a made-up club he
// is not a member of: the Clubs tab shows "You coach Cedar Run 09s" under
// his own clubs, and a tap opens its players' timed training. Renegados FC
// has a made-up coach, Dana, so its page shows the line its players read.
const CEDAR = { id: "c-cedar", name: "Cedar Run 09s" };
const COACHING: AppCoachingCard[] = [{ ...CEDAR, members: 8 }];
const RENEGADOS_COACHES = coachesLine(["Dana Reyes"]);
const CEDAR_PLAYERS = [
  { id: "k-1", fullName: "Diego Ruiz", photo: PEOPLE.diego.photo },
  { id: "k-2", fullName: "Nico Alvarez", photo: PEOPLE.nico.photo },
  { id: "k-3", fullName: "Jalen Tate", photo: PEOPLE.jalen.photo },
  { id: "k-4", fullName: "Kai Moore", photo: PEOPLE.kai.photo },
  { id: "k-5", fullName: "Theo Walsh", photo: null },
  { id: "k-6", fullName: "Sam Kerr", photo: null },
  { id: "k-7", fullName: "Andre Lyle", photo: null },
  { id: "k-8", fullName: "Eli Park", photo: null },
];
// [player, day, minutes]: this week is Mon Nov 23 to Sun Nov 29 (TODAY is
// Tue Nov 24); the three weeks before it are the rest of Last 4 weeks.
// Eli has no timed training at all; Andre trained, but not in a month.
const CEDAR_LOGS: [string, string, number][] = [
  ["k-1", "2026-11-23", 55], ["k-1", "2026-11-24", 40], ["k-1", "2026-11-17", 60], ["k-1", "2026-11-10", 45], ["k-1", "2026-11-03", 50],
  ["k-2", "2026-11-23", 45], ["k-2", "2026-11-19", 30], ["k-2", "2026-11-12", 35],
  ["k-3", "2026-11-24", 30], ["k-3", "2026-11-06", 40],
  ["k-4", "2026-11-18", 50], ["k-4", "2026-11-15", 45],
  ["k-5", "2026-11-23", 20],
  ["k-6", "2026-11-04", 30],
  ["k-7", "2026-10-14", 25],
];
function coachView(period: unknown): AppClubCoachView {
  const p = cleanPeriod(period);
  const logs: CoachLog[] = CEDAR_LOGS.map(([profile_id, trained_on, minutes]) => ({ profile_id, trained_on, minutes, kind: "training", proof: "clock" }));
  const lastDay = new Map<string, string>();
  for (const l of logs) if ((lastDay.get(l.profile_id) ?? "") < l.trained_on) lastDay.set(l.profile_id, l.trained_on);
  const { rows, totals } = coachRows({ members: CEDAR_PLAYERS, logs, lastDay, period: p, today: TODAY });
  return { ...CEDAR, period: p, line: COACH_VIEW_LINE, totals, rows };
}

const notFound = () => Object.assign(new Error("not_found"), { status: 404 });
const needs = (kind: "organizer" | "player"): AppClubAnswer => ({ ok: false, needs: kind });

// Every clubs call (app/api/app/free/clubs, /plans, /play-terms), answered
// from the example and moved on by what was tapped.
export function fixtureClubs(at: string, method: string, body: unknown, ctx: Ctx): unknown {
  const b = (body ?? {}) as Record<string, unknown>;
  if (at === "play-terms") {
    if (b.kind === "organizer") live.organizerOk = true;
    if (b.kind === "player") live.playerOk = true;
    return { ok: true } satisfies AppClubAnswer;
  }
  if (at === "clubs") {
    if (method === "GET") {
      const ids = ctx.crew === "none" ? [] : [RENEGADOS.id, PICKUP.id, ...(live.started ? ["c-new"] : [])];
      const invites = ctx.crewInvite && live.inviteAnswered === null ? [WAITING_INVITE] : [];
      // something new in Sunday Pickup's chat (121): the dot on the tab and on its crew
      const unread = ctx.crew !== "off" && ids.includes(PICKUP.id);
      return {
        clubs: ids.map((id) => ({ ...card(id, ctx), ...(unread && id === PICKUP.id ? { unread: true } : {}) })),
        canStart: ids.length < 3,
        coaching: COACHING,
        ...(unread ? { crewUnread: true } : {}),
        ...(invites.length ? { invites } : {}),
      } satisfies AppClubs;
    }
    if (!live.organizerOk) return needs("organizer");
    live.started = { name: String(b.name ?? "").trim().replace(/\s+/g, " "), county: typeof b.county === "string" ? b.county : null };
    return { ok: true, id: "c-new", code: "STRV2345" } satisfies AppClubAnswer;
  }
  if (at === "clubs/top") return ctx.race ? exampleTop() : ({ available: false, state: null, worldwide: [], local: null } satisfies TopClubsBoards);
  if (at === "clubs/join") return { ok: true, line: clubRequestSentLine(CATHARPIN.name, false) } satisfies AppClubAnswer;
  if (at === "plans") return live.organizerOk ? ({ ok: true, id: "p-new" } satisfies AppClubAnswer) : needs("organizer");
  if (at.startsWith("plans/")) {
    const id = at.slice("plans/".length);
    if (b.do === "in") {
      if (!live.playerOk) return needs("player");
      live.ins.add(id);
    } else if (b.do === "out") live.ins.delete(id);
    else if (b.do === "accept" && !live.organizerOk) return needs("organizer");
    else live.answered.add(id);
    return { ok: true } satisfies AppClubAnswer;
  }
  if (at.startsWith("clubs/")) {
    const [id, rest] = at.slice("clubs/".length).split("/");
    const [more, query] = (rest ?? "").split("?");
    // the club backdrop (100): the captain adds one, or takes it off
    if (more === "photo" && /(^|&)slot=backdrop(&|$)/.test(query ?? "")) {
      if (method === "DELETE") {
        live.backdropSet.delete(id);
        live.backdropOff.add(id);
      } else {
        live.backdropOff.delete(id);
        live.photoReported.delete(id);
        live.backdropSet.add(id);
      }
      return { ok: true } satisfies AppClubAnswer;
    }
    // the club logo: the captain adds one, or takes it off
    if (more === "photo") {
      if (method === "DELETE") {
        live.photoSet.delete(id);
        live.photoOff.add(id);
      } else {
        live.photoOff.delete(id);
        live.photoReported.delete(id);
        live.photoSet.add(id);
      }
      return { ok: true } satisfies AppClubAnswer;
    }
    // the crew home and the crew chat (121)
    if (more === "home") {
      if (method !== "GET") return fixtureCrewPost(b);
      const crew = [RENEGADOS, PICKUP, GAINESVILLE].find((k) => k.id === id);
      if (!crew) throw notFound();
      return { home: fixtureCrewHome(id, crew.name, { mePhoto: ctx.mePhoto, captain: id !== RENEGADOS.id, state: ctx.crew === "empty" ? "empty" : ctx.crew === "off" ? "off" : "full", all: /(^|&)all=1(&|$)/.test(query ?? "") }) };
    }
    // crew invites (120): the inviter's friends, and the invited friend's view
    if (more === "invite") return method === "GET" ? inviteList(id) : inviteOne(String(b.id ?? ""));
    if (more === "invited") return method === "GET" ? invitedView(id) : answerInvite(id, b.join === true);
    if (more === "coach") {
      if (id !== CEDAR.id) throw Object.assign(new Error("forbidden"), { status: 403 });
      return { coach: coachView(/(^|&)period=four(&|$)/.test(query ?? "") ? "four" : "week") };
    }
        if (more === "near") {
      if (!CLUB_GAMES_IN_APP || id !== PICKUP.id) throw notFound();
      return { near: NEAR };
    }
    // the example team (103, fixtures-official.ts): Renegados FC's page
    // dressed as Cedar Run 08 Boys, with its club and pinned message
    if (method === "GET" && id === FIXTURE_TEAM_ID) {
      const base = page(RENEGADOS.id, ctx);
      if (!base) throw notFound();
      return { club: clubPageForApp({ ...base, id, name: "Cedar Run 08 Boys", captain: false, byCoach: true, manage: null, coachesLine: undefined, team: fixtureTeamBits() }) };
    }
    if (method === "GET") {
      const raw = page(id, ctx);
      if (!raw) throw notFound();
      return { club: clubPageForApp(raw) };
    }
    if (b.do === "request" && typeof b.player === "string") live.answered.add(b.player);
    if (b.do === "report_photo") live.photoReported.add(id);
    return { ok: true, ...(b.do === "link" ? { code: "NEWC2345" } : {}) } satisfies AppClubAnswer;
  }
  return { ok: true };
}

// ---- Crew invites (120) ---------------------------------------------------
// Marcus's friends who are not in his clubs, beside the four who are. Every
// name is made up; every photo a still of one of our own drill clips.
const MORE_FRIENDS = [
  { id: "f-theo", name: "Theo W.", photo: m("juggling-thighs-high") },
  { id: "f-sam", name: "Sam K.", photo: m("la-croqueta") },
  { id: "f-luca", name: "Luca P.", photo: m("elastico") },
  { id: "f-ari", name: "Ari J.", photo: m("speed-side-bounds") },
  { id: "f-omar", name: "Omar S.", photo: null },
];
const WAITING_INVITE = { clubId: CATHARPIN.id, crew: CATHARPIN.name, from: "Diego", photo: PEOPLE.diego.photo, initials: "DR" };

function inviteList(id: string): AppCrewInviteList {
  const seeds = id === RENEGADOS.id ? RENEGADOS_SEEDS : id === PICKUP.id ? PICKUP_SEEDS : id === GAINESVILLE.id ? GAINESVILLE_SEEDS : null;
  const crew = [RENEGADOS, PICKUP, GAINESVILLE].find((c) => c.id === id) ?? null;
  if (!seeds || !crew) throw notFound();
  const inCrew = new Set(seeds.map((x) => (x.key === "me" ? "me" : PEOPLE[x.key].id)));
  const friends = [...Object.values(PEOPLE), ...MORE_FRIENDS].map((f) => ({ id: f.id, name: f.name, initials: initialsOf(f.name), photo: f.photo }));
  // Theo was invited before this run began
  return { ok: true, available: true, crew, friends: inviteRows(friends, inCrew, new Set(["f-theo", ...live.invited])) };
}

function inviteOne(friend: string): AppCrewInviteAnswer {
  live.invited.add(friend);
  return { ok: true, state: "invited" };
}

function invitedView(id: string): AppCrewInviteView {
  if (id !== CATHARPIN.id) throw notFound();
  const faces = [PEOPLE.diego, PEOPLE.jalen, ...MORE_FRIENDS.slice(0, 4)].map((f) => ({ id: f.id, initials: initialsOf(f.name), photo: f.photo }));
  const state = live.inviteAnswered === "joined" ? "joined" : live.inviteAnswered === "declined" ? "gone" : "join";
  return {
    ok: true,
    available: true,
    crew: { id, name: CATHARPIN.name, photo: m("speed-the-cross"), players: 14, stat: crewStatLine(14, 860), faces },
    from: state === "gone" ? null : { first: "Diego", initials: "DR", photo: PEOPLE.diego.photo },
    state,
    line: state === "joined" ? CREW_JOIN_WORDS.joined(CATHARPIN.name) : state === "gone" ? CREW_JOIN_WORDS.gone : CREW_JOIN_WORDS.invitedBy("Diego"),
  };
}

function answerInvite(id: string, join: boolean): AppCrewInviteAnswer {
  if (id !== CATHARPIN.id) throw notFound();
  live.inviteAnswered = join ? "joined" : "declined";
  return { ok: true, joined: join, line: join ? CREW_JOIN_WORDS.joined(CATHARPIN.name) : "" };
}
