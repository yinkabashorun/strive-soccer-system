// Clubs as the native iPhone app reads them (app/api/app/free/clubs/*):
// the website's own readers, shaped as lib/elite/app-contract.ts says.
//
// No rule is written a second time here. Who is on a club and whose photo
// a member may see: myClubsFor (tracker-server.ts). A club's sessions,
// games, record and county: clubTeamFor, nearYouFor, teamAsksFor
// (club-teams-server.ts), each of which checks every plan again with
// mayViewPlan. A training photo: the feed's own rule (buildFeed,
// mayViewPhoto), so a teammate's post is open the moment it is up (the
// lock came off Nov 30 2026). The weekly matchup: club-matchups-server.ts. The
// club's own images, its logo (094) and its backdrop (100):
// club-photo-server.ts clubOwnImagesFor, which reads the viewer's
// membership again before it signs anything.
//
// Runs inside an app request (lib/elite/app-api.ts), after its gate has
// established that the caller is a free account in the free app. A club
// is only ever read for one of its own members.
import { APP_URL } from "./app-url";
import { createServiceClient } from "./supabase/server";
import type { Viewer } from "./session";
import { fmtDuration } from "./time-trained";
import {
  clubByCode,
  clubIdsOf,
  clubRequestsFor,
  clubStartedAt,
  entriesOf,
  membersOf,
  myClubsFor,
  reportedBy,
  signPhotos,
  type Admin,
} from "./tracker-server";
import { clubTeamFor, nearYouFor, opponentsFor, planById, playAcceptancesOf, teamAsksFor, teamRowsOf, type TeamAsks } from "./club-teams-server";
import { setClubCounty } from "./club-teams-actions";
import { confirmClub, startClub } from "./tracker-actions";
import { clubAuraFor, clubCompetitionFor } from "./club-race-server";
import { clubAuraLevel } from "./club-race";
import { NEEDS_ORGANIZER_OK, PENDING_GAMES_MAX, PLAN_REFUSED, eventDay } from "./club-teams";
import { CLUB_CODE_MESSAGE, clubBoard, clubShareText, clubWeek, clubWeeks, clubWeeksSince, cardRace, nextLine, splitPlans, trainedToday } from "./club-app";
import {
  GRID_MAX,
  buildFeed,
  clubLink,
  clubRequestSentLine,
  mayStartClub,
  postedPhotoToday,
  weekOf,
  type MyClub,
  type OpenCard,
  type PhotoViewer,
} from "./tracker";
import type { AppClubNear, AppClubPage, AppClubTile, AppClubs, ClubMemberRow } from "./app-contract";
import { clubGamesInApp, clubPageForApp, planInApp, waitingForApp } from "./club-games";
import { clubOwnImagesFor, clubOwnPhotosFor } from "./club-photo-server";
import { clubsCoachedBy, coachesLineFor, coachingCardsFor } from "./club-coaches-server";
import { teamBitsFor, teamJoinLine } from "./official-teams-server";
import { relationsFor } from "./discovery-server";
import { crewUnreadFor } from "./crew-chat-server";

// What waits on a captain for one club: players asking to join, a game
// another club sent, and a score to enter or confirm.
// While games are out of the app (lib/elite/club-games.ts) only the players
// asking to join are counted: a captain is never told something waits that
// the app has no screen for.
function waitingFor(clubId: string, input: { requests: { clubId: string }[]; asks: TeamAsks | null; toEnter: number }): number {
  return waitingForApp({
    requests: input.requests.filter((r) => r.clubId === clubId).length,
    gameAsks: input.asks?.games.filter((g) => g.toId === clubId).length ?? 0,
    scores: (input.asks?.scores.filter((s) => s.toId === clubId).length ?? 0) + input.toEnter,
  });
}

const weekMinutesOf = (club: MyClub) => club.members.reduce((s, m) => s + (m.minutes ?? 0), 0);

// The Clubs tab: the player's own clubs (three at most), each with its
// week, who trained today, what is next and this week's matchup.
export async function appClubsFor(viewer: Viewer, today: string): Promise<AppClubs> {
  const admin = createServiceClient();
  // CREWS ONLY: a team (103) shows under Official, never here
  const clubs = (await myClubsFor(viewer, today)).filter((c) => !c.isTeam);
  const captains = clubs.some((c) => c.captain);
  const ids = clubs.map((c) => c.id);
  const [requests, asks, own, backdrops, coaching, unread] = await Promise.all([
    captains ? clubRequestsFor(viewer) : Promise.resolve([]),
    captains ? teamAsksFor(viewer, today) : Promise.resolve(null),
    // each club's own logo and backdrop, for this member only (094, 100)
    admin && clubs.length ? clubOwnPhotosFor(admin, viewer.profile.id, ids) : Promise.resolve(null),
    admin && clubs.length ? clubOwnImagesFor(admin, viewer.profile.id, ids, "backdrop") : Promise.resolve(null),
    // the clubs this account coaches (102): a card each, "You coach <club>"
    coachingCardsFor(viewer),
    // the crew chat's dot (121): none before it is applied
    admin && clubs.length && !viewer.demo ? crewUnreadFor(admin, viewer.profile.id, ids).catch(() => new Map<string, boolean>()) : Promise.resolve(new Map<string, boolean>()),
  ]);
  const cards = await Promise.all(
    clubs.map(async (c) => {
      const [team, competition] = await Promise.all([
        clubTeamFor(viewer, c.id, c.captain),
        admin && !c.ended ? clubCompetitionFor(admin, { id: c.id, name: c.name, members: c.members.length }, today) : Promise.resolve(null),
      ]);
      const matchup = competition?.matchup ?? null;
      const race = competition?.race ?? null;
      // the club aura only once the race is on (114)
      const aura = admin && race ? await clubAuraFor(admin, c.members.map((m) => m.id)).catch(() => null) : null;
      const plans = splitPlans(team.plans);
      const next = plans.next.find((p) => p.status === "on" && planInApp(p.kind)) ?? null;
      return {
        id: c.id,
        ...(unread.get(c.id) ? { unread: true } : {}),
        name: c.name,
        captain: c.captain,
        ended: c.ended,
        members: c.members.length,
        weekTime: fmtDuration(weekMinutesOf(c)),
        weekMinutes: weekMinutesOf(c),
        ...(c.kind === "coach" ? { byCoach: true } : {}),
        // a training photo is never the card's backdrop any more (Dec 5
        // 2026): black, or the backdrop the captain set. Kept null for the
        // builds that still read it.
        photo: null,
        ...(own?.urls.get(c.id) ? { clubPhoto: own.urls.get(c.id)! } : {}),
        ...(backdrops?.urls.get(c.id) ? { clubBackdrop: backdrops.urls.get(c.id)! } : {}),
        today: trainedToday(c.members, today),
        next: next ? nextLine(next, c.id) : null,
        matchup: matchup?.cardLine ?? null,
        ...(cardRace(matchup) ? { race: cardRace(matchup)! } : {}),
        ...(matchup?.champs ? { champs: true } : {}),
        // the race (114): not sent before it
        ...(race ? { clubRace: race, league: race.league, aura: clubAuraLevel(aura) } : {}),
        waiting: c.captain
          ? waitingFor(c.id, { requests, asks, toEnter: plans.results.filter((p) => p.result?.canEnter).length })
          : 0,
      };
    })
  );
  return {
    clubs: cards,
    canStart: mayStartClub(clubs.length),
    ...([...unread.values()].some(Boolean) ? { crewUnread: true } : {}),
    ...(coaching?.length ? { coaching } : {}),
  };
}

// This week's training photos from the club's members, by the feed's own
// rule: the posts that are for clubs (Friends and clubs, or Clubs only).
// The roster already leaves out anyone a block stands between.
async function clubPhotosFor(admin: Admin, viewer: Viewer, club: MyClub, today: string): Promise<AppClubTile[]> {
  const me = viewer.profile.id;
  const memberIds = club.members.map((m) => m.id);
  const { monday } = weekOf(today);
  const [rows, reported] = await Promise.all([
    entriesOf(admin, [...new Set([me, ...memberIds])], monday, today),
    reportedBy(admin, me),
  ]);
  const photoViewer: PhotoViewer = {
    id: me,
    staff: false,
    friendIds: new Set(),
    clubmateIds: new Set(memberIds.filter((id) => id !== me)),
    // any photo the viewer posted today opens today's, as on Friends
    unlocked: postedPhotoToday(rows, me, today),
    reported,
  };
  const names = new Map(club.members.map((m) => [m.id, m.name]));
  const avatar = new Map(club.members.map((m) => [m.id, m.photo ?? null]));
  const cards = buildFeed({ rows: rows.filter((r) => r.kind === "training"), viewer: photoViewer, names, today, feed: "clubs" }).slice(0, GRID_MAX);
  const urls = await signPhotos(
    admin,
    cards.filter((c): c is OpenCard => c.state === "open").map((c) => c.photoPath)
  );
  return cards.flatMap((c): AppClubTile[] => {
    const time = fmtDuration(c.minutes);
    if (c.state === "locked") {
      return [{ state: "locked", id: c.id, first: c.first, initials: c.initials, photo: avatar.get(c.ownerId) ?? null, time }];
    }
    const photoUrl = urls.get(c.photoPath);
    return photoUrl ? [{ state: "open", id: c.id, first: c.first, mine: c.mine, time, photoUrl }] : [];
  });
}

// The Add / Requested / Friends beside each clubmate. A coach sees none, and
// a read that fails leaves the rows as they were (the profile still has it).
async function withRelations(admin: NonNullable<ReturnType<typeof createServiceClient>>, viewer: Viewer, rows: ClubMemberRow[]): Promise<ClubMemberRow[]> {
  if (viewer.role !== "player" || viewer.demo) return rows;
  const rel = await relationsFor(admin, viewer.profile.id, rows.filter((r) => !r.you).map((r) => r.id)).catch(() => null);
  if (!rel) return rows;
  return rows.map((r) => (r.you ? r : { ...r, relation: rel.get(r.id) ?? "add" }));
}

// One club's page, for one of its members. Anyone else gets nothing back.
export async function appClubPageFor(viewer: Viewer, clubId: string, today: string): Promise<AppClubPage | null> {
  const admin = createServiceClient();
  if (!admin) return null;
  const club = (await myClubsFor(viewer, today)).find((c) => c.id === clubId);
  if (!club) return null;
  const teamBits = club.isTeam ? await teamBitsFor(clubId, today) : null;
  const visible = new Set(club.members.map((m) => m.id));
  const [team, joined, startedAt, requests, asks, competition, photos, own, backdrop, coachesLine, coachOf] = await Promise.all([
    clubTeamFor(viewer, clubId, club.captain),
    membersOf(admin, clubId),
    clubStartedAt(admin, clubId),
    club.captain ? clubRequestsFor(viewer) : Promise.resolve([]),
    club.captain ? teamAsksFor(viewer, today) : Promise.resolve(null),
    club.ended ? Promise.resolve(null) : clubCompetitionFor(admin, { id: club.id, name: club.name, members: club.members.length }, today),
    clubPhotosFor(admin, viewer, club, today),
    // the club's own logo and backdrop, for this member only (094, 100)
    clubOwnPhotosFor(admin, viewer.profile.id, [clubId]),
    clubOwnImagesFor(admin, viewer.profile.id, [clubId], "backdrop"),
    // its coaches (102), told to its members; and whether this member
    // coaches it too
    coachesLineFor(admin, clubId),
    clubsCoachedBy(admin, viewer.profile.id),
  ]);
  const matchup = competition?.matchup ?? null;
  const race = competition?.race ?? null;
  const aura = race ? await clubAuraFor(admin, club.members.map((m) => m.id)).catch(() => null) : null;
  // the club's weeks, from its start: this week next to its best
  const since = clubWeeksSince(startedAt ? eventDay(startedAt) : today);
  const logs = await entriesOf(admin, [...visible], since, today);
  const weeks = clubWeeks({
    logs,
    members: joined.filter((m) => visible.has(m.profile_id)).map((m) => ({ id: m.profile_id, joinedOn: eventDay(m.joined_at) })),
    today,
  });
  const plans = splitPlans(team.plans);
  // clubPageForApp: nothing of games reaches the app while they are out
  // of it (lib/elite/club-games.ts)
  return clubPageForApp<AppClubPage>({
    id: club.id,
    name: club.name,
    today,
    captain: club.captain,
    ended: club.ended,
    byCoach: club.kind === "coach",
    county: team.county,
    countyName: team.countyName,
    open: team.open,
    record: team.record,
    recordLine: team.recordLine,
    membersCount: club.members.length,
    week: clubWeek(weeks),
    matchup,
    // the race (114) and the club's aura: not sent before it
    ...(race ? { clubRace: race, aura: clubAuraLevel(aura) } : {}),
    members: await withRelations(admin, viewer, clubBoard(club.members, today)),
    next: plans.next,
    results: plans.results,
    accepted: team.accepted,
    photos,
    // not sent at all until the server can keep one (094 applied)
    ...(own.available ? { clubPhoto: own.urls.get(clubId) ?? null } : {}),
    ...(backdrop.available ? { clubBackdrop: backdrop.urls.get(clubId) ?? null } : {}),
    share: club.ended
      ? null
      : { code: club.code, link: clubLink(APP_URL, club.code), text: clubShareText({ name: club.name, code: club.code, appUrl: APP_URL }) },
    ...(coachesLine ? { coachesLine } : {}),
    ...(coachOf.ids.includes(clubId) ? { coaching: true } : {}),
    // a team (103): its club and this week's pinned message
    ...(teamBits ? { team: teamBits } : {}),
    manage: club.captain
      ? {
          requests: requests.filter((r) => r.clubId === clubId).map((r) => ({ id: r.id, name: r.name, initials: r.initials })),
          games: (asks?.games ?? [])
            .filter((g) => g.toId === clubId)
            .map((g) => ({ id: g.id, from: g.from, fromId: g.fromId, when: g.when, minutes: g.minutes, place: g.place })),
        }
      : null,
  });
}

// Clubs near you, for the club's captain only: the clubs in its county
// that chose to be open to games, and any club it already played.
export async function appClubNearFor(viewer: Viewer, clubId: string): Promise<AppClubNear | null> {
  // clubs near you exist to send a game: nothing while games are out of the app
  if (!clubGamesInApp()) return null;
  const near = await nearYouFor(viewer, clubId);
  if (!near) return null;
  const listed = new Set(near.rows.map((r) => r.id));
  const again = (await opponentsFor(viewer, clubId)).filter((o) => o.played && !listed.has(o.id));
  const full = near.pending >= PENDING_GAMES_MAX;
  return {
    club: near.club,
    fullLine: full ? PLAN_REFUSED.too_many : null,
    rows: [
      ...near.rows.map((r) => ({
        id: r.id,
        name: r.name,
        record: r.record,
        members: r.members,
        refusal: r.refusal ? PLAN_REFUSED[r.refusal] : null,
        played: false,
      })),
      // a club already played can be sent another game whatever its switch
      // says now; its record and size are not read for it
      ...again.map((o) => ({ id: o.id, name: o.name, record: "", members: 0, refusal: null, played: true })),
    ],
  };
}

// ---- Games out of the app (lib/elite/club-games.ts) ---------------------------

// What kind of plan this is ("training" or "game"), or null when it is not
// there: the app's plan route asks before it acts, so a game made on the
// website can never be joined, answered or scored from the app while games
// are out of it.
export async function planKindFor(planId: string): Promise<string | null> {
  const admin = createServiceClient();
  if (!admin) return null;
  return (await planById(admin, planId).catch(() => null))?.kind ?? null;
}

// The captain sets the club's county from the app. "Open to games" is the
// app's to change only while games are in it; otherwise the county is
// saved and the switch stays as the website left it (off with no county,
// as the database requires).
export async function setClubCountyFromApp(clubId: string, county: string | null, open: boolean) {
  if (clubGamesInApp()) return setClubCounty(clubId, county, open);
  const admin = createServiceClient();
  const stored = admin ? (await teamRowsOf(admin, [clubId]).catch(() => []))[0]?.open_to_games === true : false;
  return setClubCounty(clubId, county, county !== null && stored);
}

// ---- Two writes the app makes in one step -------------------------------------

const OFFLINE = "We could not reach the server. Try again in a minute.";
type Step = { ok: true; id?: string; code?: string; line?: string } | { ok: false; error: string; needs?: "organizer" };

// Start a club from the app: the captain's one-time organizer acceptance
// first (recorded exactly as before a first plan, acceptPlayTerms), then
// the name (the website's own rule and word filter). No county: a club is
// any group of friends, from anywhere (Dec 1 2026).
export async function startClubInApp(viewer: Viewer, name: string): Promise<Step> {
  const admin = createServiceClient();
  if (!admin) return { ok: false, error: OFFLINE };
  if (!(await playAcceptancesOf(admin, viewer.profile.id)).organizer) {
    return { ok: false, error: NEEDS_ORGANIZER_OK, needs: "organizer" };
  }
  const started = await startClub(name);
  if (!started.ok) return started;
  return { ok: true, id: started.id, code: started.code };
}

// "Have a club code?": ask to join the club behind a code. The captain
// lets the player in (073); nothing here puts anyone on a club.
export async function askToJoinByCode(viewer: Viewer, code: string): Promise<Step> {
  const admin = createServiceClient();
  if (!admin) return { ok: false, error: OFFLINE };
  const club = await clubByCode(admin, code);
  if (!club) return { ok: false, error: CLUB_CODE_MESSAGE };
  if ((await clubIdsOf(admin, viewer.profile.id)).includes(club.id)) {
    return { ok: true, id: club.id, line: `You are already in ${club.name}.` };
  }
  const asked = await confirmClub(code);
  if (!asked.ok) return asked;
  // a team (103): on it now (a verified club's team), or asked its coach
  const teamLine = await teamJoinLine(viewer.profile.id, club.id, club.name);
  return { ok: true, line: teamLine ?? clubRequestSentLine(club.name, club.kind === "coach") };
}
