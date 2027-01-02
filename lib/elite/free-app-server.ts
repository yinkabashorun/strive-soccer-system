// The free app as the native iPhone app reads it (app/api/app/free/*): the
// website's own readers (lib/elite/tracker-server.ts) and pure rules
// (lib/elite/tracker.ts), shaped as lib/elite/app-contract.ts says. No rule
// is written a second time here: who may see a photo, what a locked post
// carries, what counts toward a week and how a board is ordered are all
// decided where the website decides them.
//
// Runs inside an app request (lib/elite/app-api.ts), after its gate has
// established that the caller is a free account.
import { PRO_PRICE_LINE, TRIAL_BUTTON, trialLine } from "./pro";
import { proTrialEligible } from "./pro-server";
import { APP_URL } from "./app-url";
import { createServiceClient } from "./supabase/server";
import { getDrillBank } from "./data";
import { weekPreview } from "./bank-conform";
import { drillPoster } from "./drill-poster";
import { cardName } from "./experience";
import { attributesWeakestFirst, TEAM_TRAINING } from "./quiz";
import { sessionsFor } from "./training";
import type { FreeAnswers, FreeStage } from "./free-intake";
import {
  OFFER_CARD_TIER,
  OFFER_DRILLS_LABEL,
  OFFER_DRILL_LOCKED,
  OFFER_GETS,
  OFFER_LATER,
  OFFER_LATER_FIRST,
  OFFER_START,
  offerHeadline,
  offerPriceWith,
  offerTermsWith,
  offerTrial,
} from "./offer";
import {
  auraLogsOf,
  avatarsOf,
  feedFor,
  friendIdsOf,
  namesOf,
  firstDaysFacts,
  friendRequestsFor,
  friendsWeekFor,
  getTargetTable,
  getWeekLogs,
  myPhotoFor,
  blockedFor,
  weekCardFor,
  weekRecapFor,
  clubIdsOf,
  profileFor,
  type Tracker,
} from "./tracker-server";
import {
  allTimeMinutes,
  auraLabel,
  auraLevel,
  auraNextLine,
  auraPoints,
  dayLabel,
  firstNameOf,
  friendsBoard,
  initialsOf,
  gymThisWeekLine,
  joinLink,
  longDayLabel,
  recommendLine,
  recommendation,
  shortName,
  splitLine,
  todayLine,
  tracksGym,
  weekLabel,
  weekProgress,
  boardMinutes,
  weekStrip,
  type Season,
} from "./tracker";
import type { AppBlocked, AppFeedCard, AppFreeFeed, AppFreePlan, AppFreeWeek, AppFreeYou, AppFriends, AppOffer, AppProfile } from "./app-contract";
import { usernamesOf } from "./account-profile-server";
import { demoFriends } from "./tracker-demo";
import { hasWeekToShare, weekCard, type WeekCard } from "./week-card";
import { shareText } from "./share-link";
import { shareLinkFor } from "./share-link-server";
import type { Viewer } from "./session";
import { squadFor } from "./squad-pass-server";
import { squadCard } from "./squad-pass";
import { relationFor } from "./discovery-server";
import { firstDays } from "./first-days";
import { friendShareText, referralOpen } from "./free-door";
import { parentLinkFor } from "./parent-link-server";
import { PARENT_SEND, parentShareText } from "./parent-link";
import { STORY_START, guestVideoNow } from "./pro-story";
import { ageOf } from "./free-upgrade-server";
import { affiliateStatusFor } from "./affiliate-server";
import { liveCallTeaseNow } from "./live-call-data";
import { askedOnLive, liveNowTeaseFor } from "./sunday-live-server";
import { friendTagNamesFor, monthRecapFor, pinsOf, taggedPostsFor, trainingNowAmong, videosOf } from "./social-batch-server";
import { trainingNowLine } from "./social-batch";

// The areas this player's first week would go after and a few of its
// drills, from their own ratings and the filmed bank (weekPreview).
async function previewFor(answers: FreeAnswers) {
  const { drills: bank } = await getDrillBank({ onlyWithVideo: true });
  return weekPreview(bank, attributesWeakestFirst(answers.attrs), {
    has_wall: answers.wall,
    has_goal: answers.goal,
    space: answers.space ?? "open",
  });
}

function sessionsFrom(answers: FreeAnswers): number {
  return sessionsFor(TEAM_TRAINING.find((t) => t.id === answers.team)?.load);
}

export async function offerFor(viewer: Viewer, answers: FreeAnswers, stage: FreeStage): Promise<AppOffer> {
  const [preview, link, aff, trial] = await Promise.all([
    previewFor(answers),
    parentLinkFor(viewer.profile.id).catch(() => null),
    affiliateStatusFor(viewer.profile.id).catch(() => ({ affiliate: null, codeBox: false })),
    proTrialEligible(viewer.profile.id).catch(() => false),
  ]);
  // the 3 free days, when this account can still have them (pro.ts)
  const free3 = trial ? offerTrial(aff.affiliate) : null;
  return {
    card: { name: cardName(viewer.profile.full_name), tier: OFFER_CARD_TIER },
    headline: offerHeadline(firstNameOf(viewer.profile.full_name), preview.areas),
    drillsLabel: OFFER_DRILLS_LABEL,
    drills: preview.drills.flatMap((d) => {
      const poster = drillPoster(d.video_url);
      return poster ? [{ poster: `${APP_URL}${poster}` }] : [];
    }),
    drillLocked: OFFER_DRILL_LOCKED,
    gets: [...OFFER_GETS],
    price: free3?.price ?? offerPriceWith(aff.affiliate),
    start: free3?.start ?? OFFER_START,
    later: stage === "ready" ? OFFER_LATER : OFFER_LATER_FIRST,
    terms: free3?.terms ?? offerTermsWith(aff.affiliate),
    // the player is not the one who pays: the same offer, sent to a parent
    ...(link ? { parent: { label: PARENT_SEND, text: parentShareText(link) } } : {}),
    ...(aff.affiliate ? { affiliate: aff.affiliate } : {}),
    ...(aff.codeBox ? { codeBox: true } : {}),
  };
}

// What "Send my link" shares: the player's code to type in the app, and
// their link (a link alone opens the website, never the app).
function inviteTextOf(tracker: Tracker): string {
  return friendShareText({ code: tracker.referral_code, link: joinLink(APP_URL, tracker.referral_code) });
}

export async function planFor(tracker: Tracker): Promise<AppFreePlan> {
  const season: Season = tracker.season ?? "in_season";
  const row = recommendation(await getTargetTable(), season);
  return {
    recommended: row.minutes,
    line: recommendLine(row),
    target: tracker.target_minutes,
    days: tracker.plan_days,
  };
}

export async function freeFeedFor(viewer: Viewer, tracker: Tracker, today: string): Promise<AppFreeFeed> {
  const [feed, requests, logs, squad, first] = await Promise.all([
    feedFor(viewer, today),
    friendRequestsFor(viewer),
    getWeekLogs(viewer.profile.id, today),
    squadFor(viewer.profile.id).then(squadCard).catch(() => undefined),
    firstDaysFacts(viewer.profile.id).catch(() => null),
  ]);
  const week = weekProgress(logs, tracker.target_minutes ?? 0, today);
  // THE SOCIAL BATCH (122): the videos on the open posts, the friends tagged
  // on them ("with Diego"), and the friends training right now. Each read
  // fails soft to nothing until 122 is applied.
  const admin = viewer.demo ? null : createServiceClient();
  const openIds = [...feed.cards, ...feed.clubCards].flatMap((c) => (c.state === "open" ? [c.id] : []));
  const friendIds = feed.faces.filter((f) => !f.you).map((f) => f.id);
  const [videos, tagLines, nowIds] = await Promise.all([
    admin ? videosOf(admin, openIds) : Promise.resolve(new Map<string, string>()),
    admin ? friendTagNamesFor(admin, viewer.profile.id, openIds) : Promise.resolve(new Map<string, string>()),
    admin ? trainingNowAmong(admin, viewer.profile.id, friendIds) : Promise.resolve(new Set<string>()),
  ]);
  const withSocial = (c: AppFeedCard): AppFeedCard =>
    c.state === "open" ? { ...c, videoUrl: videos.get(c.id) ?? null, together: c.together ?? tagLines.get(c.id) ?? null } : c;
  // the same cards the website draws; a locked one carries no photo of the post
  const cards: AppFeedCard[] = feed.cards.map(withSocial);
  const trainingNow = feed.faces
    .filter((f) => !f.you && nowIds.has(f.id))
    .map((f) => ({ id: f.id, first: f.first, name: f.first, initials: f.initials, photo: f.photo ?? null }));
  return {
    date: longDayLabel(today),
    unlocked: feed.unlocked,
    faces: feed.faces,
    friendCount: feed.friendCount,
    friendsToday: feed.friendsToday,
    cards,
    clubCards: feed.clubCards.map(withSocial),
    clubCount: feed.clubCount,
    trainingNow,
    trainingNowLine: trainingNowLine(trainingNow.map((t) => t.first), `${viewer.profile.id}:${today}`),
    requests,
    week: { minutes: week.minutes, target: week.target, percent: week.percent },
    invite: joinLink(APP_URL, tracker.referral_code),
    inviteText: inviteTextOf(tracker),
    squad,
    askCode: !tracker.referred_by && referralOpen(tracker.created_at, Date.now()),
    firstDays: first
      ? firstDays({ joinedAt: tracker.created_at, friends: feed.friendCount, ...first }, Date.now())
      : null,
  };
}

// Under 18 by the birthday given at sign-up. No birthday on file counts as
// under 18: the parent's button comes first, Start is still there.
function isMinor(tracker: Tracker, today: string): boolean {
  const age = ageOf(tracker, today);
  return age === null || age < 18;
}

export async function freeWeekFor(
  viewer: Viewer,
  tracker: Tracker,
  answers: FreeAnswers | null,
  today: string
): Promise<AppFreeWeek> {
  const target = tracker.target_minutes ?? 0;
  const [logs, friends, myPhoto, preview, recap, card, parentLink] = await Promise.all([
    getWeekLogs(viewer.profile.id, today),
    friendsWeekFor(viewer, today),
    myPhotoFor(viewer),
    answers ? previewFor(answers).catch(() => null) : Promise.resolve(null),
    // the Monday moment: never allowed to break the Week tab
    weekRecapFor(viewer, tracker, today).catch(() => null),
    // the week's card (Sunday noon and Monday), for newer builds only
    weekCardFor(viewer, tracker).catch(() => null),
    // "Send to a parent" on the Train tab's lock (made once, then kept)
    parentLinkFor(viewer.profile.id).catch(() => null),
  ]);
  const [aff, trial, liveTease, liveNow] = await Promise.all([
    affiliateStatusFor(viewer.profile.id).catch(() => ({ affiliate: null, codeBox: false })),
    proTrialEligible(viewer.profile.id).catch(() => false),
    // the Sunday live call on the Train tab's lock: the guest, never a link
    liveCallTeaseNow().catch(() => null),
    // while a call is live in the app (109): a count and the guest's photo
    // to blur, never the stream
    liveNowTeaseFor(APP_URL).catch(() => null),
  ]);
  const live = liveTease ? (liveNow ? { ...liveTease, now: liveNow } : liveTease) : null;
  const week = weekProgress(logs, target, today);
  const gym = tracksGym(tracker.grade);
  const me = {
    id: viewer.profile.id,
    name: shortName(viewer.profile.full_name),
    // the board counts timed training; the ring above it counts all of it
    minutes: boardMinutes(logs),
    starred: Boolean(tracker.starred_at),
    photo: myPhoto,
  };
  return {
    today,
    label: weekLabel(today),
    minutes: week.minutes,
    gymMinutes: gym ? week.gymMinutes : 0,
    target,
    percent: week.percent,
    planDays: tracker.plan_days,
    strip: weekStrip(logs, tracker.plan_days, today),
    todayLine: todayLine(logs, tracker.plan_days, today),
    splitLine: splitLine(tracker.plan_days.length),
    gymLine: gym ? gymThisWeekLine(week.gymMinutes) : null,
    entries: logs
      .filter((l) => l.kind === "training" || gym)
      .map((l) => ({ id: l.id, day: l.trained_on, label: dayLabel(l.trained_on), minutes: l.minutes, kind: l.kind, photo: Boolean(l.photo), timed: l.timed !== false })),
    board: friendsBoard([me, ...friends], viewer.profile.id),
    invite: joinLink(APP_URL, tracker.referral_code),
    inviteText: inviteTextOf(tracker),
    // no answers: the player came in by the door (free-door.ts), and the
    // one card on Week opens the quiz before the offer
    upgrade: {
      ...(live ? { live } : {}),
      area: preview?.areas[0] ?? null,
      sessions: answers ? sessionsFrom(answers) : 0,
      ...(answers ? {} : { quiz: true }),
      // with a code on the account, the price with it (affiliate.ts)
      price: aff.affiliate ? aff.affiliate.month : PRO_PRICE_LINE,
      ...(aff.affiliate ? { affiliate: aff.affiliate } : {}),
      ...(aff.codeBox ? { codeBox: true } : {}),
      // the 3 free days (Dec 12 2026): the Train tab's button and the line
      // under it; builds before this read the price and say Join as before
      ...(trial ? { trial: { button: TRIAL_BUTTON, line: trialLine(aff.affiliate ? aff.affiliate.month : PRO_PRICE_LINE) } } : {}),
      // the player is not the one who pays: the Train tab's lock has "Send
      // to a parent" too (the offer's own words and link)
      ...(parentLink ? { parent: { label: PARENT_SEND, text: parentShareText(parentLink, trial) } } : {}),
      // pick, load, start (app/offer.tsx, build 33)
      start: {
        title: STORY_START.ready,
        ...(({ start, price, terms }) => ({ button: start, line: price, terms }))(
          trial ? offerTrial(aff.affiliate) : { start: OFFER_START, price: offerPriceWith(aff.affiliate), terms: offerTermsWith(aff.affiliate) }
        ),
        // a kid account's phone is already in the parent's hands (116)
        parentFirst: !tracker.kid && isMinor(tracker, today),
        parentLink,
        free: trial,
        video: guestVideoNow(Date.now()),
      },
    },
    recap,
    weekCard: card,
  };
}

// Share my week (lib/elite/week-card.ts): what is on the player's own
// card, and the words that go with it on the share sheet. Every share is
// an invite, so the words end with their own join link
// (lib/elite/share-link.ts decides which code it carries). Null until the
// player has trained this week.
export async function freeWeekCardFor(
  viewer: Viewer,
  tracker: Tracker,
  today: string
): Promise<{ card: WeekCard; text: string } | null> {
  const [logs, link] = await Promise.all([getWeekLogs(viewer.profile.id, today), shareLinkFor(tracker, false)]);
  // nothing trained yet this week: there is no card (week-card.ts)
  if (!hasWeekToShare(weekProgress(logs, 0, today).minutes)) return null;
  return {
    card: weekCard({
      fullName: viewer.profile.full_name,
      logs,
      target: tracker.target_minutes ?? 0,
      today,
      gym: tracksGym(tracker.grade),
    }),
    text: shareText("week", link),
  };
}

export async function freeYouFor(viewer: Viewer, tracker: Tracker, today: string): Promise<AppFreeYou> {
  const admin = createServiceClient();
  const [all, logs] = await Promise.all([
    admin ? auraLogsOf(admin, viewer.profile.id) : Promise.resolve([]),
    getWeekLogs(viewer.profile.id, today),
  ]);
  const week = weekProgress(logs, tracker.target_minutes ?? 0, today);
  const aura = auraLevel(auraPoints(all, tracker.target_minutes ?? 0));
  return {
    name: shortName(viewer.profile.full_name),
    aura: { level: aura.level, label: auraLabel(aura.level), progress: aura.progress, next: auraNextLine(aura) },
    weekMinutes: week.minutes,
    allMinutes: allTimeMinutes(all),
    gymLine: tracksGym(tracker.grade) ? gymThisWeekLine(week.gymMinutes) : null,
    starred: Boolean(tracker.starred_at),
    invite: joinLink(APP_URL, tracker.referral_code),
    inviteText: inviteTextOf(tracker),
    // THE MONTHLY RECAP (122): last month, the 1st to the 7th only
    monthRecap: viewer.demo ? null : await monthRecapFor(viewer.profile.id, today).catch(() => null),
  };
}

// One player's profile, for the phone. Who may be sent one is the
// website's own rule (profileFor and tracker.ts profileView: the whole
// profile for the player, their friends, clubmates and the coaches; the
// public card for any other player while the owner is findable; a block
// either way closes it), and so is which photos come with it. Added here:
// whether each of their clubs is one the caller is in too (its page opens
// only for its members), the words for the level, and the Add friend button.
export async function appProfileFor(viewer: Viewer, target: string, today: string): Promise<AppProfile | null> {
  const id = target === "me" ? viewer.profile.id : target;
  const admin = createServiceClient();
  const staff = viewer.role !== "player";
  const [p, mine, relation, asked] = await Promise.all([
    profileFor(viewer, id, today),
    admin ? clubIdsOf(admin, viewer.profile.id) : Promise.resolve([] as string[]),
    admin && !staff && !viewer.demo ? relationFor(admin, viewer.profile.id, id).catch(() => null) : Promise.resolve(null),
    askedOnLive(id).catch(() => false),
  ]);
  if (!p) return null;
  const myClubs = new Set(mine);
  // THE SOCIAL BATCH (122): the videos on their posts, their pins (only
  // posts this viewer is already sent), and the posts they are tagged on.
  // A public card (no posts) gets none of it.
  const full = (p.view ?? "full") !== "public";
  const [videos, pins, tagged] = await Promise.all([
    admin && full ? videosOf(admin, p.posts.map((g) => g.id)) : Promise.resolve(new Map<string, string>()),
    admin && full && !viewer.demo ? pinsOf(admin, p.id) : Promise.resolve([] as string[]),
    admin && full && !staff && !viewer.demo ? taggedPostsFor(viewer.profile.id, p.id, today) : Promise.resolve([]),
  ]);
  const shownIds = new Set(p.posts.map((g) => g.id));
  return {
    id: p.id,
    name: p.name,
    first: firstNameOf(p.name),
    initials: p.initials,
    photo: p.photo,
    username: p.username ?? null,
    starred: p.starred,
    you: p.you,
    friend: p.friend,
    level: p.levelName,
    playingFor: p.playingFor,
    aura: { level: p.aura.level, label: auraLabel(p.aura.level), progress: p.aura.progress, next: p.you ? auraNextLine(p.aura) : null },
    weekMinutes: p.weekMinutes,
    allMinutes: p.allMinutes,
    clubs: p.clubs.map((c) => ({ id: c.id, name: c.name, mine: myClubs.has(c.id) })),
    posts: p.posts.map((g) => ({ id: g.id, day: g.day, at: g.at, minutes: g.minutes, kind: g.kind, photoUrl: g.photoUrl, comments: g.comments, videoUrl: videos.get(g.id) ?? null })),
    pinned: pins.filter((id) => shownIds.has(id)),
    tagged,
    propsPost: p.propsPost,
    view: p.view ?? "full",
    relation: p.you ? "you" : staff ? "none" : relation ?? (p.friend ? "friends" : "add"),
    askedOnLive: asked,
  };
}

// The players the caller has blocked, so a block can be taken back.
export async function appBlockedFor(viewer: Viewer): Promise<AppBlocked> {
  return { blocked: await blockedFor(viewer) };
}

// SEARCH YOUR FRIENDS (people-search.ts): the caller's ACCEPTED friends
// and nobody else, each with the name everyone sees, @username and photo.
// A friend is someone the caller already sees (mayViewAvatar), so nothing
// here reaches past what their profile already shows the caller.
export async function appFriendsFor(viewer: Viewer): Promise<AppFriends> {
  if (viewer.demo) {
    return {
      friends: demoFriends().map((f) => ({ id: f.id, name: f.name, initials: initialsOf(f.name), username: null, photo: f.photo ?? null })),
    };
  }
  const admin = createServiceClient();
  if (!admin) return { friends: [] };
  const ids = await friendIdsOf(admin, viewer.profile.id);
  if (ids.length === 0) return { friends: [] };
  const [names, usernames, photos] = await Promise.all([namesOf(admin, ids), usernamesOf(admin, ids), avatarsOf(admin, ids)]);
  return {
    friends: ids
      .map((id) => {
        const name = names.get(id) ?? "A teammate";
        return { id, name, initials: initialsOf(name), username: usernames.get(id) ?? null, photo: photos.get(id) ?? null };
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}
