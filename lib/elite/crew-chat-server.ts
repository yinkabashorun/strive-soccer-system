// THE CREW HOME AND THE CREW CHAT (121), the server half. Rules in
// crew-chat.ts, words in crew-chat-words.ts.
//
// NOT a server action: who is acting is resolved by the caller (the app's
// route, app/api/app/free/clubs/[id]/home, through appRoute and the
// session), and only then is the service client used here. A crew is only
// ever read for one of its own members (myClubsFor, which also takes out
// anyone a block stands between).
//
// FAILS SOFT until 121 is applied: the home still shows its top, its
// people and the week, the chat is empty and says it isn't switched on,
// and every write says the same. Nothing throws to a player.
import { APP_URL } from "./app-url";
import { createServiceClient } from "./supabase/server";
import type { Viewer } from "./session";
import { nyToday, shiftDay } from "./time";
import { isOffensive, OFFENSIVE_MESSAGE } from "./text-filter";
import { textCoaches } from "./coach-alerts";
import { notifyProfile } from "./notify";
import { crewChatNotice } from "./notices";
import { isPushConfigured } from "./push";
import { isNativePushConfigured } from "./apns";
import { claimOutcome, maySend } from "./announce";
import { teamInfoOf } from "./official-teams-db";
import { matchupMonday } from "./club-matchups";
import { clubCompetitionFor } from "./club-race-server";
import { crewSharedPostsFor } from "./social-batch-server";
import {
  avatarsOf,
  blocksWith,
  clubIdsOf,
  commentCountsFor,
  entriesOf,
  membersOf,
  myClubsFor,
  namesOf,
  reportedBy,
  signPhotos,
  type Admin,
} from "./tracker-server";
import { buildFeed, feedSince, initialsOf, onBoards, postedPhotoToday, weekOf, type MyClub, type OpenCard, type PhotoViewer, type PostRow } from "./tracker";
import {
  CREW_CHAT_DAYS,
  CREW_CHAT_SHOWN,
  CREW_HOME_SHOWN,
  CREW_MESSAGES_PER_DAY,
  champsKey,
  aheadOf,
  cleanCrewMessage,
  cleanGoalHours,
  crewPushHour,
  crewUnread,
  goalShare,
  liveEventsAfterTraining,
  mayDeleteCrewMessage,
  mayReportCrewMessage,
  maySendInCrew,
  mergeCrewChat,
  nextLiveSlot,
  raceEventFor,
  rollCallKey,
  trainedOn,
  visibleCrewMessages,
  type CrewChatItem,
  type CrewFace,
  type CrewHome,
  type CrewMessageRow,
  type CrewReportReason,
  type DayLog,
  type LiveEvent,
  type LiveKind,
  type ReportedCrewMessage,
} from "./crew-chat";
import {
  CREW_WORDS,
  ballChainLine,
  ballLine,
  crewCleanError,
  crewGoalLine,
  crewRaceLine,
  crewReportText,
  crewTodayLine,
  liveLine,
  rollCallLine,
  rollCallTitle,
  trainingTitle,
  sharedTitle,
} from "./crew-chat-words";

type Fail = { ok: false; error: string };
type Ok = { ok: true };
const fail = (error: string): Fail => ({ ok: false, error });

const MESSAGES = "elite_crew_messages";
const PROPS = "elite_crew_message_props";
const REPORTS = "elite_crew_message_reports";
const GOALS = "elite_crew_goals";
const EVENTS = "elite_crew_events";
const MARKS = "elite_crew_race_marks";
const READS = "elite_crew_reads";
const PUSHES = "elite_crew_push_claims";
const MESSAGE_COLUMNS = "id, club_id, profile_id, body, created_at, removed_at";
const EVENT_COLUMNS = "id, club_id, key, kind, ny_date, slot, line, data, created_at";

// The crew tables are not there yet (121 not applied).
export function missingCrewTables(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  // Only a table that is not there. A unique-key clash names the table too
  // ("elite_crew_events_club_id_key_key", a second roll call) and is NOT
  // a missing table (found Dec 29 2026: it said the chat wasn't switched on).
  if (["42P01", "PGRST205", "PGRST200"].includes(error.code ?? "")) return true;
  if (error.code === "23505" || error.code === "23503" || error.code === "23514") return false;
  return /(does not exist|could not find the table|schema cache)/i.test(error.message ?? "") && /elite_crew_/i.test(error.message ?? "");
}

type EventRow = {
  id: string;
  club_id: string;
  key: string;
  kind: LiveKind | "roll_call";
  ny_date: string;
  slot: number | null;
  line: string | null;
  data: Record<string, unknown> | null;
  created_at: string;
};

const asDay = (l: PostRow): DayLog => ({
  profile_id: l.profile_id,
  trained_on: l.trained_on,
  kind: l.kind,
  timed: onBoards(l),
  removed: Boolean(l.removed_at),
});

// The viewer's own crew (never a team of an organization).
async function crewFor(viewer: Viewer, clubId: string, today: string): Promise<MyClub | null> {
  if (viewer.role !== "player") return null;
  const club = (await myClubsFor(viewer, today)).find((c) => c.id === clubId);
  return club && !club.isTeam ? club : null;
}

// Every member's timed training this week, the whole crew (a block between
// two members never changes the crew's own numbers).
async function crewWeek(admin: Admin, clubId: string, today: string): Promise<{ ids: string[]; minutes: Map<string, number> }> {
  const ids = (await membersOf(admin, clubId)).map((m) => m.profile_id);
  const { monday } = weekOf(today);
  const minutes = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const r of await entriesOf(admin, ids, monday, today)) {
    if (onBoards(r) && !r.removed_at) minutes.set(r.profile_id, (minutes.get(r.profile_id) ?? 0) + r.minutes);
  }
  return { ids, minutes };
}

async function goalOf(admin: Admin, clubId: string, monday: string): Promise<{ minutes: number | null; ready: boolean }> {
  const { data, error } = await admin.from(GOALS).select("minutes").eq("club_id", clubId).eq("week_monday", monday).maybeSingle();
  if (error) return { minutes: null, ready: !missingCrewTables(error) };
  return { minutes: (data as { minutes: number } | null)?.minutes ?? null, ready: true };
}

// ---- The crew home ------------------------------------------------------------

export async function crewHomeFor(viewer: Viewer, clubId: string, today: string = nyToday()): Promise<CrewHome | null> {
  const admin = createServiceClient();
  if (!admin) return null;
  const club = await crewFor(viewer, clubId, today);
  if (!club) return null;
  const me = viewer.profile.id;
  const memberIds = club.members.map((m) => m.id);
  const since = shiftDay(today, -(CREW_CHAT_DAYS - 1));
  const { monday } = weekOf(today);

  const [logs, reportedPosts, week, goal, competition] = await Promise.all([
    entriesOf(admin, memberIds, since, today),
    reportedBy(admin, me),
    crewWeek(admin, clubId, today),
    goalOf(admin, clubId, monday),
    club.ended ? Promise.resolve(null) : clubCompetitionFor(admin, { id: club.id, name: club.name, members: club.members.length }, today).catch(() => null),
  ]);
  const days = logs.map(asDay);

  const face = (m: MyClub["members"][number], day: string): CrewFace => ({
    id: m.id,
    name: m.you ? "You" : m.name,
    initials: initialsOf(m.name),
    photo: m.photo ?? null,
    you: m.you,
    trainedToday: trainedOn(days, day).has(m.id),
  });
  // trained today first, then the rest, each by name; you at the front of yours
  const people = club.members
    .map((m) => face(m, today))
    .sort((a, b) => Number(b.trainedToday) - Number(a.trainedToday) || Number(b.you) - Number(a.you) || a.name.localeCompare(b.name));

  const weekMinutes = [...week.minutes.values()].reduce((s, n) => s + n, 0);
  const goalView = {
    minutes: goal.minutes,
    weekMinutes,
    share: goalShare(weekMinutes, goal.minutes),
    line: crewGoalLine(weekMinutes, goal.minutes),
    hit: Boolean(goal.minutes && weekMinutes >= goal.minutes),
    canSet: club.captain && !club.ended && goal.ready,
  };
  const race = competition?.race ?? null;
  const raceLine = race && race.state !== "none" ? crewRaceLine(race.you?.place ?? null, race.leagueName) : null;

  const base: Omit<CrewHome, "available" | "items" | "canRollCall"> = {
    clubId,
    name: club.name,
    ended: club.ended,
    canSend: maySendInCrew({ member: true, ended: club.ended, kid: false, isTeam: false }),
    people,
    todayLine: crewTodayLine(people.filter((p) => p.trainedToday).length, people.length),
    goal: goalView,
    raceLine,
  };

  // the messages, the props on them, and what this viewer reported
  const msgs = await admin
    .from(MESSAGES)
    .select(MESSAGE_COLUMNS)
    .eq("club_id", clubId)
    .is("removed_at", null)
    .order("created_at", { ascending: false })
    .limit(CREW_CHAT_SHOWN);
  if (msgs.error) {
    return { ...base, available: false, canSend: false, items: await trainingAndBall(admin, viewer, club, logs, reportedPosts, today, days), canRollCall: false };
  }
  const rows = (msgs.data as CrewMessageRow[] | null) ?? [];
  const authors = [...new Set(rows.map((r) => r.profile_id))];
  const [blocks, myReports, propRows, events, outsiderNames, outsiderPhotos] = await Promise.all([
    blocksWith(admin, me, authors.filter((a) => a !== me)),
    admin.from(REPORTS).select("message_id").eq("reporter_id", me),
    rows.length ? admin.from(PROPS).select("message_id, profile_id").in("message_id", rows.map((r) => r.id)) : Promise.resolve({ data: [] }),
    admin.from(EVENTS).select(EVENT_COLUMNS).eq("club_id", clubId).gte("ny_date", since).order("created_at", { ascending: false }).limit(CREW_CHAT_SHOWN),
    namesOf(admin, authors.filter((a) => !memberIds.includes(a))),
    avatarsOf(admin, authors.filter((a) => !memberIds.includes(a))),
  ]);
  const blockedIds = new Set(blocks.flatMap((b) => [b.blocker, b.blocked]).filter((x) => x !== me));
  const reportedIds = new Set(((myReports.data as { message_id: string }[] | null) ?? []).map((r) => r.message_id));
  const props = new Map<string, { count: number; mine: boolean }>();
  for (const p of ((propRows as { data: unknown }).data as { message_id: string; profile_id: string }[] | null) ?? []) {
    const cur = props.get(p.message_id) ?? { count: 0, mine: false };
    props.set(p.message_id, { count: cur.count + 1, mine: cur.mine || p.profile_id === me });
  }
  const memberOf = new Map(club.members.map((m) => [m.id, m]));
  const realName = (id: string) => memberOf.get(id)?.name ?? outsiderNames.get(id) ?? "A teammate";
  const nameOf = (id: string) => (id === me ? "You" : realName(id));
  const photoOf = (id: string) => memberOf.get(id)?.photo ?? outsiderPhotos.get(id) ?? null;

  const items: CrewChatItem[] = visibleCrewMessages(rows, { blockedIds, reportedIds }).map((r) => ({
    type: "message",
    id: r.id,
    at: r.created_at,
    authorId: r.profile_id,
    name: nameOf(r.profile_id),
    initials: initialsOf(realName(r.profile_id)),
    photo: photoOf(r.profile_id),
    body: r.body,
    mine: r.profile_id === me,
    props: props.get(r.id)?.count ?? 0,
    propped: props.get(r.id)?.mine ?? false,
    canDelete: mayDeleteCrewMessage({ viewerId: me, authorId: r.profile_id }),
    canReport: mayReportCrewMessage({ viewerId: me, authorId: r.profile_id }),
  }));

  // live updates and roll calls
  const eventRows = events.error ? [] : ((events.data as EventRow[] | null) ?? []);
  const otherClubIds = [...new Set(eventRows.filter((e) => e.kind === "race").map((e) => String(e.data?.other ?? "")).filter(Boolean))];
  const clubNames = new Map<string, string>();
  if (otherClubIds.length) {
    const { data } = await admin.from("elite_tracker_clubs").select("id, name").in("id", otherClubIds);
    for (const c of (data as { id: string; name: string }[] | null) ?? []) clubNames.set(c.id, c.name);
  }
  const liveName = (id: string) => (id === me ? "You" : memberOf.get(id)?.name ?? "A teammate");
  let rolledToday = false;
  for (const e of eventRows) {
    if (e.kind === "roll_call") {
      const by = String(e.data?.by ?? "");
      if (by === me && e.ny_date === today) rolledToday = true;
      if (blockedIds.has(by)) continue;
      const faces = club.members.map((m) => face(m, e.ny_date));
      items.push({
        type: "roll_call",
        id: e.id,
        at: e.created_at,
        title: rollCallTitle((liveName(by).split(" ")[0] ?? liveName(by)), by === me),
        faces,
        line: rollCallLine(faces.filter((f) => f.trainedToday).length, faces.length),
      });
      continue;
    }
    // a live update never names someone blocked either way with the viewer
    const named = [e.data?.who, e.data?.passed].filter((x): x is string => typeof x === "string");
    if (named.some((id) => blockedIds.has(id))) continue;
    items.push({
      type: "live",
      id: e.id,
      at: e.created_at,
      kind: e.kind,
      line: e.line ?? liveLine({ key: e.key, kind: e.kind, data: e.data ?? {} }, { nameOf: liveName, crew: club.name, clubOf: (id) => clubNames.get(id) ?? "A crew" }),
      gold: e.kind === "champs" || e.kind === "goal",
    });
  }

  items.push(...(await trainingAndBall(admin, viewer, club, logs, reportedPosts, today, days)));
  items.push(...(await sharedPosts(admin, viewer, club.id)));
  return {
    ...base,
    available: true,
    items: mergeCrewChat(items, CREW_CHAT_SHOWN),
    canRollCall: !club.ended && !rolledToday,
  };
}

// The posts members shared into the crew from a post's menu (122), as
// training cards with who shared them. The reader (social-batch-server.ts)
// already leaves out removed, reported and blocked posts. Until 122 is
// applied it reads nothing.
async function sharedPosts(admin: Admin, viewer: Viewer, clubId: string): Promise<CrewChatItem[]> {
  try {
    const me = viewer.profile.id;
    const shared = (await crewSharedPostsFor(me, clubId, { limit: 30 })) ?? [];
    if (shared.length === 0) return [];
    const ids = [...new Set(shared.map((x) => x.post.id))];
    const [comments, propRows] = await Promise.all([
      commentCountsFor(admin, me, ids).catch(() => new Map<string, number>()),
      admin.from("elite_log_props").select("log_id, profile_id").in("log_id", ids),
    ]);
    const props = new Map<string, { count: number; mine: boolean }>();
    for (const p of (propRows.data as { log_id: string; profile_id: string }[] | null) ?? []) {
      const cur = props.get(p.log_id) ?? { count: 0, mine: false };
      props.set(p.log_id, { count: cur.count + 1, mine: cur.mine || p.profile_id === me });
    }
    return shared.map((x) => ({
      type: "training" as const,
      id: `s-${x.id}`,
      postId: x.post.id,
      at: x.sharedAt,
      authorId: x.sharedBy.id,
      name: x.sharedBy.id === me ? "You" : x.sharedBy.name,
      initials: initialsOf(x.sharedBy.name),
      photo: x.sharedBy.photo,
      photoUrl: x.post.photoUrl,
      title: sharedTitle(x.sharedBy.first, x.post.ownerFirst, x.post.minutes, x.sharedBy.id === me, x.post.ownerId === me),
      line: x.post.caption,
      mine: x.sharedBy.id === me,
      props: props.get(x.post.id)?.count ?? 0,
      propped: props.get(x.post.id)?.mine ?? false,
      comments: comments.get(x.post.id) ?? 0,
    }));
  } catch {
    return [];
  }
}

// The home shows the newest of the chat; the chat screen shows it all.
export function homeSlice(home: CrewHome): CrewHome {
  return { ...home, items: home.items.slice(-CREW_HOME_SHOWN) };
}

// The training cards (from the posts themselves, by the feed's own rule for
// a crewmate) and today's Pass the ball within the crew.
async function trainingAndBall(
  admin: Admin,
  viewer: Viewer,
  club: MyClub,
  logs: PostRow[],
  reported: ReadonlySet<string>,
  today: string,
  days: DayLog[]
): Promise<CrewChatItem[]> {
  const me = viewer.profile.id;
  const memberIds = club.members.map((m) => m.id);
  const photoViewer: PhotoViewer = {
    id: me,
    staff: false,
    friendIds: new Set(),
    clubmateIds: new Set(memberIds.filter((id) => id !== me)),
    unlocked: postedPhotoToday(logs, me, today),
    reported,
  };
  const names = new Map(club.members.map((m) => [m.id, m.name]));
  const avatar = new Map(club.members.map((m) => [m.id, m.photo ?? null]));
  const cards = buildFeed({ rows: logs.filter((r) => r.kind === "training" && r.trained_on >= feedSince(today)), viewer: photoViewer, names, today, feed: "clubs" }).filter(
    (c): c is OpenCard => c.state === "open"
  );
  const out: CrewChatItem[] = [];
  if (cards.length) {
    const [urls, comments, propRows] = await Promise.all([
      signPhotos(admin, cards.map((c) => c.photoPath)),
      commentCountsFor(admin, me, cards.map((c) => c.id)).catch(() => new Map<string, number>()),
      admin.from("elite_log_props").select("log_id, profile_id").in("log_id", cards.map((c) => c.id)),
    ]);
    const props = new Map<string, { count: number; mine: boolean }>();
    for (const p of (propRows.data as { log_id: string; profile_id: string }[] | null) ?? []) {
      const cur = props.get(p.log_id) ?? { count: 0, mine: false };
      props.set(p.log_id, { count: cur.count + 1, mine: cur.mine || p.profile_id === me });
    }
    for (const c of cards) {
      const url = urls.get(c.photoPath);
      if (!url) continue;
      const name = names.get(c.ownerId) ?? "A teammate";
      out.push({
        type: "training",
        id: `t-${c.id}`,
        postId: c.id,
        at: c.createdAt,
        authorId: c.ownerId,
        name: c.mine ? "You" : name,
        initials: initialsOf(name),
        photo: avatar.get(c.ownerId) ?? null,
        photoUrl: url,
        title: trainingTitle(name.split(" ")[0] ?? name, c.minutes, c.mine),
        line: c.caption,
        mine: c.mine,
        props: props.get(c.id)?.count ?? 0,
        propped: props.get(c.id)?.mine ?? false,
        comments: comments.get(c.id) ?? 0,
      });
    }
  }
  // Pass the ball (ball-server.ts): today's passes that reached a member
  const { data } = await admin
    .from("elite_free_notices")
    .select("profile_id, ref, sent_at")
    .eq("kind", "friend_post")
    .eq("ny_date", today)
    .like("ref", "ball:%")
    .in("profile_id", memberIds)
    .order("sent_at")
    .limit(500);
  const passes = ((data as { profile_id: string; ref: string; sent_at: string }[] | null) ?? []).map((r) => ({
    receiver: r.profile_id,
    passer: r.ref.slice("ball:".length),
    at: r.sent_at,
  }));
  const member = new Map(club.members.map((m) => [m.id, m]));
  const inChain = new Set<string>();
  for (const p of passes) {
    inChain.add(p.receiver);
    if (member.has(p.passer)) inChain.add(p.passer);
    const r = member.get(p.receiver);
    if (!r) continue;
    const passer = member.get(p.passer);
    const label = (m: MyClub["members"][number]) => (m.you ? "You" : m.name.split(" ")[0] ?? m.name);
    const chain = ballChainLine(inChain.size);
    out.push({
      type: "ball",
      id: `b-${p.receiver}-${p.at}`,
      at: p.at,
      line: [ballLine({ receiver: label(r), passer: passer ? label(passer) : null }), chain].filter(Boolean).join(" "),
      faces: [passer, r]
        .filter((m): m is MyClub["members"][number] => Boolean(m))
        .map((m) => ({ id: m.id, name: m.you ? "You" : m.name, initials: initialsOf(m.name), photo: m.photo ?? null, you: m.you, trainedToday: trainedOn(days, today).has(m.id) })),
    });
  }
  return out;
}

// ---- What a member does -----------------------------------------------------------

async function memberCrew(viewer: Viewer, clubId: string): Promise<{ admin: Admin; club: MyClub } | Fail> {
  const admin = createServiceClient();
  if (!admin) return fail(CREW_WORDS.offline);
  const club = await crewFor(viewer, clubId, nyToday());
  if (!club) return fail(CREW_WORDS.notMember);
  return { admin, club };
}

export async function sendCrewMessage(viewer: Viewer, clubId: string, raw: unknown): Promise<{ ok: true; id: string } | Fail> {
  const cleaned = cleanCrewMessage(raw);
  if (!cleaned.ok) return fail(crewCleanError(cleaned.why));
  if (isOffensive(cleaned.body)) return fail(OFFENSIVE_MESSAGE);
  const got = await memberCrew(viewer, clubId);
  if ("ok" in got) return got;
  const { admin, club } = got;
  if (!maySendInCrew({ member: true, ended: club.ended, kid: false, isTeam: Boolean(club.isTeam) })) return fail(CREW_WORDS.ended);
  const me = viewer.profile.id;
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await admin.from(MESSAGES).select("id", { count: "exact", head: true }).eq("profile_id", me).gte("created_at", since);
  if (countError) return fail(missingCrewTables(countError) ? CREW_WORDS.notReady : CREW_WORDS.offline);
  if ((count ?? 0) >= CREW_MESSAGES_PER_DAY) return fail(CREW_WORDS.dayCap);
  const { data, error } = await admin.from(MESSAGES).insert({ club_id: clubId, profile_id: me, body: cleaned.body }).select("id, created_at").single();
  if (error || !data) return fail(missingCrewTables(error) ? CREW_WORDS.notReady : CREW_WORDS.offline);
  // writing is reading: the writer's own dot stays off
  await admin.from(READS).upsert({ club_id: clubId, profile_id: me, read_at: (data as { created_at: string }).created_at }, { onConflict: "club_id,profile_id" });
  // the hour's one push; never holds up the message
  await pushCrewMessage(admin, club, me, cleaned.body).catch(() => 0);
  return { ok: true, id: (data as { id: string }).id };
}

async function messageInCrew(admin: Admin, clubId: string, messageId: string): Promise<CrewMessageRow | "missing" | null> {
  const { data, error } = await admin.from(MESSAGES).select(MESSAGE_COLUMNS).eq("id", messageId).eq("club_id", clubId).maybeSingle();
  if (error) return missingCrewTables(error) ? "missing" : null;
  const row = data as CrewMessageRow | null;
  return row && !row.removed_at ? row : null;
}

export async function deleteCrewMessage(viewer: Viewer, clubId: string, messageId: string): Promise<Ok | Fail> {
  const got = await memberCrew(viewer, clubId);
  if ("ok" in got) return got;
  const row = await messageInCrew(got.admin, clubId, messageId);
  if (row === "missing") return fail(CREW_WORDS.notReady);
  if (!row) return fail(CREW_WORDS.gone);
  if (!mayDeleteCrewMessage({ viewerId: viewer.profile.id, authorId: row.profile_id })) return fail(CREW_WORDS.gone);
  const { error } = await got.admin.from(MESSAGES).update({ removed_at: new Date().toISOString(), removed_by: viewer.profile.id }).eq("id", messageId).is("removed_at", null);
  return error ? fail(CREW_WORDS.offline) : { ok: true };
}

export async function reportCrewMessage(viewer: Viewer, clubId: string, messageId: string, reason: CrewReportReason): Promise<Ok | Fail> {
  const got = await memberCrew(viewer, clubId);
  if ("ok" in got) return got;
  const { admin, club } = got;
  const row = await messageInCrew(admin, clubId, messageId);
  if (row === "missing") return fail(CREW_WORDS.notReady);
  if (!row || !mayReportCrewMessage({ viewerId: viewer.profile.id, authorId: row.profile_id })) return fail(CREW_WORDS.gone);
  const { count } = await admin.from(REPORTS).select("id", { count: "exact", head: true }).eq("message_id", messageId);
  const { error } = await admin
    .from(REPORTS)
    .upsert({ message_id: messageId, reporter_id: viewer.profile.id, reason }, { onConflict: "message_id,reporter_id", ignoreDuplicates: true });
  if (error) return fail(CREW_WORDS.offline);
  if (!count) {
    // the coaches are texted once per reported message
    const names = await namesOf(admin, [row.profile_id]);
    await textCoaches(crewReportText(names.get(row.profile_id) ?? "A player", club.name, `${APP_URL}/coach/free`)).catch(() => 0);
  }
  return { ok: true };
}

export async function propsCrewMessage(viewer: Viewer, clubId: string, messageId: string, on: boolean): Promise<{ ok: true; propped: boolean } | Fail> {
  const got = await memberCrew(viewer, clubId);
  if ("ok" in got) return got;
  const row = await messageInCrew(got.admin, clubId, messageId);
  if (row === "missing") return fail(CREW_WORDS.notReady);
  if (!row) return fail(CREW_WORDS.gone);
  const me = viewer.profile.id;
  const { error } = on
    ? await got.admin.from(PROPS).upsert({ message_id: messageId, profile_id: me }, { onConflict: "message_id,profile_id", ignoreDuplicates: true })
    : await got.admin.from(PROPS).delete().eq("message_id", messageId).eq("profile_id", me);
  return error ? fail(CREW_WORDS.offline) : { ok: true, propped: on };
}

// "Who's training today?": once a player a day, by its key.
export async function rollCall(viewer: Viewer, clubId: string): Promise<Ok | Fail> {
  const got = await memberCrew(viewer, clubId);
  if ("ok" in got) return got;
  if (got.club.ended) return fail(CREW_WORDS.ended);
  const today = nyToday();
  const { error } = await got.admin
    .from(EVENTS)
    .insert({ club_id: clubId, key: rollCallKey(today, viewer.profile.id), kind: "roll_call", ny_date: today, data: { by: viewer.profile.id } });
  if (!error) return { ok: true };
  if (missingCrewTables(error)) return fail(CREW_WORDS.notReady);
  return fail(error.code === "23505" ? CREW_WORDS.rollOnce : CREW_WORDS.offline);
}

// The captain's goal for this week, in whole hours; null takes it off.
export async function setCrewGoal(viewer: Viewer, clubId: string, hours: unknown): Promise<Ok | Fail> {
  const minutes = cleanGoalHours(hours);
  if (minutes === undefined) return fail(CREW_WORDS.badGoal);
  const got = await memberCrew(viewer, clubId);
  if ("ok" in got) return got;
  if (!got.club.captain) return fail(CREW_WORDS.captainOnly);
  const { monday } = weekOf(nyToday());
  const { error } =
    minutes === null
      ? await got.admin.from(GOALS).delete().eq("club_id", clubId).eq("week_monday", monday)
      : await got.admin.from(GOALS).upsert({ club_id: clubId, week_monday: monday, minutes, set_by: viewer.profile.id, set_at: new Date().toISOString() }, { onConflict: "club_id,week_monday" });
  if (error) return fail(missingCrewTables(error) ? CREW_WORDS.notReady : CREW_WORDS.offline);
  return { ok: true };
}

// Opening the chat: the dot on the Crews tab goes away.
export async function markCrewRead(viewer: Viewer, clubId: string): Promise<Ok | Fail> {
  const got = await memberCrew(viewer, clubId);
  if ("ok" in got) return got;
  const { error } = await got.admin.from(READS).upsert({ club_id: clubId, profile_id: viewer.profile.id, read_at: new Date().toISOString() }, { onConflict: "club_id,profile_id" });
  return error && !missingCrewTables(error) ? fail(CREW_WORDS.offline) : { ok: true };
}

// ---- The dot on the Crews tab ---------------------------------------------------------

// For each of these crews: a message from someone else since the member
// last opened the chat. Unreadable (121 not applied): none.
export async function crewUnreadFor(admin: Admin, profileId: string, clubIds: readonly string[]): Promise<Map<string, boolean>> {
  const out = new Map<string, boolean>();
  if (!clubIds.length) return out;
  const [reads, latest] = await Promise.all([
    admin.from(READS).select("club_id, read_at").eq("profile_id", profileId).in("club_id", [...clubIds]),
    Promise.all(
      clubIds.map(async (id) => {
        const { data, error } = await admin.from(MESSAGES).select("created_at").eq("club_id", id).neq("profile_id", profileId).is("removed_at", null).order("created_at", { ascending: false }).limit(1);
        return [id, error ? null : ((data as { created_at: string }[] | null) ?? [])[0]?.created_at ?? null] as const;
      })
    ),
  ]);
  if (reads.error) return out;
  const readAt = new Map(((reads.data as { club_id: string; read_at: string }[] | null) ?? []).map((r) => [r.club_id, r.read_at]));
  for (const [id, at] of latest) out.set(id, crewUnread({ latestByOthers: at, readAt: readAt.get(id) ?? null }));
  return out;
}

// ---- The push: one per crew per hour -----------------------------------------------

async function pushCrewMessage(admin: Admin, club: MyClub, fromId: string, body: string): Promise<number> {
  if (!isPushConfigured() && !isNativePushConfigured()) return 0;
  const hour = crewPushHour();
  const { error } = await admin.from(PUSHES).insert({ club_id: club.id, hour_key: hour });
  if (!maySend(claimOutcome(error))) return 0;
  const receivers = (await membersOf(admin, club.id)).map((m) => m.profile_id).filter((id) => id !== fromId);
  if (!receivers.length) return 0;
  // never across a block with the writer
  const blocks = await blocksWith(admin, fromId, receivers);
  const blocked = new Set(blocks.flatMap((b) => [b.blocker, b.blocked]));
  const [reads, names] = await Promise.all([
    admin.from(READS).select("profile_id, read_at").eq("club_id", club.id).in("profile_id", receivers),
    namesOf(admin, [fromId]),
  ]);
  const readAt = new Map(((reads.data as { profile_id: string; read_at: string }[] | null) ?? []).map((r) => [r.profile_id, r.read_at]));
  const from = (names.get(fromId) ?? "A teammate").split(" ")[0] ?? "A teammate";
  let sent = 0;
  for (const id of receivers) {
    if (blocked.has(id)) continue;
    const since = readAt.get(id) ?? new Date(Date.now() - 7 * 86_400_000).toISOString();
    const { count } = await admin.from(MESSAGES).select("id", { count: "exact", head: true }).eq("club_id", club.id).neq("profile_id", id).is("removed_at", null).gt("created_at", since);
    const res = await notifyProfile(id, crewChatNotice({ crew: club.name, count: Math.max(1, count ?? 1), clubId: club.id, hour, from, body }));
    if (res.pushed > 0) sent++;
  }
  return sent;
}

// ---- Live updates -------------------------------------------------------------------

// Post one live update: once by its key, in a free slot of the day (six at
// most). Returns whether it went in.
async function postLive(admin: Admin, clubId: string, e: LiveEvent, today: string): Promise<boolean> {
  const { data, error } = await admin.from(EVENTS).select("slot, key").eq("club_id", clubId).eq("ny_date", today).not("slot", "is", null);
  if (error) return false;
  const used = ((data as { slot: number; key: string }[] | null) ?? []);
  if (used.some((u) => u.key === e.key)) return false;
  for (let tries = 0; tries < 3; tries++) {
    const slot = nextLiveSlot(used.map((u) => u.slot));
    if (slot === null) return false;
    const { error: insertError } = await admin.from(EVENTS).insert({ club_id: clubId, key: e.key, kind: e.kind, ny_date: today, slot, data: e.data });
    if (!insertError) return true;
    if (insertError.code !== "23505") return false;
    // the key was taken (said already) or the slot was: read again
    const again = await admin.from(EVENTS).select("slot, key").eq("club_id", clubId).eq("ny_date", today).not("slot", "is", null);
    const now = ((again.data as { slot: number; key: string }[] | null) ?? []);
    if (now.some((u) => u.key === e.key)) return false;
    used.splice(0, used.length, ...now);
  }
  return false;
}

// After timed training is written (the clock's finish, a finished session,
// a team's drills): what it did to each of the poster's crews. Never
// throws; never for gym or typed time; nothing until 121 is applied.
export async function crewLiveAfterTraining(input: { posterId: string; entryId: string; today: string }): Promise<number> {
  try {
    const admin = createServiceClient();
    if (!admin) return 0;
    const { data: entryRow } = await admin.from("elite_training_logs").select("id, profile_id, kind, minutes, proof, removed_at, trained_on").eq("id", input.entryId).maybeSingle();
    const entry = entryRow as (PostRow & { proof?: string | null }) | null;
    if (!entry || entry.profile_id !== input.posterId || entry.removed_at || !onBoards(entry as PostRow)) return 0;
    const { monday } = weekOf(input.today);
    if (entry.trained_on < monday) return 0;
    const ids = await clubIdsOf(admin, input.posterId);
    if (!ids.length) return 0;
    const teams = new Set((await teamInfoOf(admin, ids)).byId.keys());
    let posted = 0;
    for (const clubId of ids.filter((id) => !teams.has(id))) {
      const [week, goal] = await Promise.all([crewWeek(admin, clubId, input.today), goalOf(admin, clubId, monday)]);
      if (!goal.ready) return posted;
      const events = liveEventsAfterTraining({
        week: monday,
        posterId: input.posterId,
        entryMinutes: entry.minutes,
        members: week.ids.map((id) => ({ id, minutes: week.minutes.get(id) ?? 0 })),
        goalMinutes: goal.minutes,
      });
      for (const e of events) if (await postLive(admin, clubId, e, input.today)) posted++;
    }
    return posted;
  } catch {
    return 0;
  }
}

// The hourly job: the race (a crew that passes or is passed) and champs of
// the week, for every crew in a race. Never throws.
export async function runCrewRaceUpdates(opts: { today?: string } = {}): Promise<{ posted: number }> {
  const today = opts.today ?? nyToday();
  let posted = 0;
  try {
    const admin = createServiceClient();
    if (!admin) return { posted };
    const probe = await admin.from(MARKS).select("club_id").limit(1);
    if (probe.error) return { posted };
    const monday = matchupMonday(today);
    const { data } = await admin.from("elite_tracker_clubs").select("id, name").is("archived_at", null).limit(2000);
    const clubs = (data as { id: string; name: string }[] | null) ?? [];
    const teams = new Set((await teamInfoOf(admin, clubs.map((c) => c.id))).byId.keys());
    for (const c of clubs.filter((x) => !teams.has(x.id))) {
      const members = (await membersOf(admin, c.id)).length;
      const comp = await clubCompetitionFor(admin, { id: c.id, name: c.name, members }, today).catch(() => null);
      const race = comp?.race;
      if (!race) continue;
      // champs of the week: last week's winner, once
      if (race.champs || comp?.matchup?.champs) {
        if (await postLive(admin, c.id, { key: champsKey(shiftDay(monday, -7)), kind: "champs", data: {} }, today)) posted++;
      }
      if (race.state !== "on" || !race.rows.length) continue;
      const rows = race.rows.map((r) => ({ id: r.id, place: r.place, minutes: r.minutes }));
      const mine = rows.find((r) => r.id === c.id);
      if (!mine) continue;
      const { data: mark } = await admin.from(MARKS).select("place, ahead_id").eq("club_id", c.id).eq("week_monday", monday).maybeSingle();
      const before = mark ? { place: (mark as { place: number }).place, aheadId: (mark as { ahead_id: string | null }).ahead_id } : null;
      // a crew that has trained nothing this week is never said to be passed
      const e = mine.minutes > 0 || (before && before.place < mine.place) ? raceEventFor({ week: monday, clubId: c.id, before, rows }) : null;
      if (e && (await postLive(admin, c.id, e, today))) posted++;
      await admin.from(MARKS).upsert({ club_id: c.id, week_monday: monday, place: mine.place, ahead_id: aheadOf(rows, c.id), updated_at: new Date().toISOString() }, { onConflict: "club_id,week_monday" });
    }
  } catch {
    return { posted };
  }
  return { posted };
}

// ---- The coaches' queue (/coach/free) ------------------------------------------------

type ReportRow = { message_id: string; reporter_id: string; reason: string; created_at: string };

export async function reportedCrewMessagesForCoach(admin: Admin): Promise<ReportedCrewMessage[]> {
  const { data, error } = await admin.from(REPORTS).select("message_id, reporter_id, reason, created_at").is("resolved_at", null).order("created_at", { ascending: true }).limit(500);
  if (error) return [];
  const reports = (data as ReportRow[] | null) ?? [];
  const ids = [...new Set(reports.map((r) => r.message_id))];
  if (!ids.length) return [];
  const messages: CrewMessageRow[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data: rows } = await admin.from(MESSAGES).select(MESSAGE_COLUMNS).in("id", ids.slice(i, i + 200)).is("removed_at", null);
    messages.push(...((rows as CrewMessageRow[] | null) ?? []));
  }
  const clubIds = [...new Set(messages.map((m) => m.club_id))];
  const crews = new Map<string, string>();
  if (clubIds.length) {
    const { data: rows } = await admin.from("elite_tracker_clubs").select("id, name").in("id", clubIds);
    for (const c of (rows as { id: string; name: string }[] | null) ?? []) crews.set(c.id, c.name);
  }
  const names = await namesOf(admin, [...new Set([...messages.map((m) => m.profile_id), ...reports.map((r) => r.reporter_id)])]);
  const name = (id: string) => names.get(id) ?? "A player";
  return messages.map((m) => ({
    id: m.id,
    author: name(m.profile_id),
    crew: crews.get(m.club_id) ?? "A crew",
    body: m.body,
    at: m.created_at,
    reports: reports.filter((r) => r.message_id === m.id).map((r) => ({ reporter: name(r.reporter_id), reason: r.reason, at: r.created_at })),
  }));
}

export async function resolveCrewMessageReportsAs(admin: Admin, coachId: string, messageId: string, remove: boolean): Promise<boolean> {
  const now = new Date().toISOString();
  if (remove) {
    const { error } = await admin.from(MESSAGES).update({ removed_at: now, removed_by: coachId }).eq("id", messageId);
    if (error) return false;
  }
  const { error } = await admin.from(REPORTS).update({ resolved_at: now, resolved_by: coachId, action: remove ? "removed" : "none" }).eq("message_id", messageId).is("resolved_at", null);
  return !error;
}
