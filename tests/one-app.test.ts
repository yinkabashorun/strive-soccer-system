// ONE APP (Coach Yinka, Nov 24 2026: "pro should just add tabs", after "why
// would they lose friends when they upgrade"). A free player who starts
// Strive Elite keeps everything the free app gave them, and gains one tab.
// These tests hold that from the rule down to the routes.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { FREE_APP_TABS, PRO_ENDED_LINE, POST_SESSION_ROW, TRAIN_TAB, firstTab, getsFreeApp, keepsFreeApp, oneAppTabs, proEnded, trainCovered } from "@/lib/elite/one-app";
import { seasonOfMember } from "@/lib/elite/pro-social-server";
import { livesInFreeApp, memberState } from "@/lib/elite/member-gate";
import { accessAllowed } from "@/lib/elite/app-api";
import { nativeRouteFor } from "@/lib/elite/notice-routes";
import { parseSessionRef, sessionLogId, sessionLogMinutes, SESSION_LOG_MAX } from "@/lib/elite/session-log";
import { devicesWhere } from "@/lib/elite/push";
import { topicsFor } from "@/lib/elite/notices";

const src = (p: string) => readFileSync(p, "utf8");
const proOn = { tier: "pro", subscription_status: "active", onboarded_at: "2026-11-20T00:00:00Z" };
const proOff = { tier: "pro", subscription_status: "none", onboarded_at: null };

describe("the tabs", () => {
  // Dec 1 2026 (Coach Yinka: "the training tab should be covered with
  // strive pro"): a free player has Train too, covered by Strive Elite.
  it("a free player and a Pro member have the same five tabs, Friends first, Train second (Dec 1 2026)", () => {
    expect(oneAppTabs(false).map((t) => t.label)).toEqual(["Friends", "Train", "Week", "Crews", "You"]);
    expect(oneAppTabs(true)).toEqual(oneAppTabs(false));
    expect(oneAppTabs(true)).toEqual([FREE_APP_TABS[0], TRAIN_TAB, ...FREE_APP_TABS.slice(1)]);
    // an iPhone tab bar shows five; a sixth would be hidden under "More"
    expect(oneAppTabs(true).length).toBeLessThanOrEqual(5);
  });

  it("Strive Elite opens Train; a free player's Train is covered and the app opens on Friends", () => {
    expect(trainCovered(false)).toBe(true);
    expect(trainCovered(true)).toBe(false);
    expect(firstTab(false)).toBe("friends");
    expect(firstTab(true)).toBe("train");
  });
});

describe("who keeps the free app", () => {
  it("a free account, before, during and after Strive Elite", () => {
    expect(keepsFreeApp({ hasTracker: true, hasPlayer: false, tier: null })).toBe(true);
    expect(keepsFreeApp({ hasTracker: true, hasPlayer: true, tier: "pro" })).toBe(true);
    // no free account behind them: nothing to keep
    expect(keepsFreeApp({ hasTracker: false, hasPlayer: true, tier: "pro" })).toBe(false);
    // a coaching family has the whole app while the membership is on, and
    // waits on the coach, as it always did, while it is not
    expect(keepsFreeApp({ hasTracker: true, hasPlayer: true, tier: "elite", status: "active" })).toBe(true);
    expect(keepsFreeApp({ hasTracker: true, hasPlayer: true, tier: "complete", status: "trialing" })).toBe(true);
    expect(keepsFreeApp({ hasTracker: true, hasPlayer: true, tier: "elite", status: "none" })).toBe(false);
    expect(keepsFreeApp({ hasTracker: true, hasPlayer: true, tier: "elite" })).toBe(false);
  });

  it("the gate says a paid-up member from the free app is BOTH: in, and social", () => {
    const base = { role: "player" as const, playerId: "p1", consentDue: false };
    expect(memberState({ ...base, isFree: true, hasFreeApp: true, player: proOn })).toEqual({ kind: "ok", social: true });
    // a Pro member who joined directly has no free app: the member app
    expect(memberState({ ...base, isFree: false, hasFreeApp: false, player: proOn })).toEqual({ kind: "ok" });
    // not paid: still a free player, exactly as before
    expect(memberState({ ...base, isFree: true, hasFreeApp: true, freeStage: "ready", player: proOff })).toEqual({ kind: "free", stage: "ready" });
    // and "lives in the free app" still means only that last one
    expect(livesInFreeApp({ hasTracker: true, hasPlayer: true, player: proOn })).toBe(false);
    expect(livesInFreeApp({ hasTracker: true, hasPlayer: true, player: proOff })).toBe(true);
  });

  it("every free route still answers them, and every member route too", () => {
    const social = { kind: "ok", social: true } as const;
    for (const access of ["account", "player", "person", "member", "free", "free_app"] as const) {
      expect(accessAllowed(access, social, false), access).toBe(true);
    }
    // ...except the three that only make sense before Strive Elite is on:
    // the quiz, the offer and the checkout. A member is never sent to pay
    // a second time.
    expect(accessAllowed("free_only", social, false)).toBe(false);
    expect(accessAllowed("free_only", { kind: "free", stage: "offer" }, false)).toBe(true);
    for (const [file, name] of [["intake", "free-intake"], ["offer", "free-offer"], ["upgrade", "free-upgrade"]]) {
      expect(src(`app/api/app/free/${file}/route.ts`), file).toContain(`name: "${name}", access: "free_only"`);
    }
    // a member with no free app is still refused the free routes
    expect(accessAllowed("free_app", { kind: "ok" }, false)).toBe(false);
    expect(accessAllowed("free", { kind: "ok" }, false)).toBe(false);
    // the photo and username gate holds for them like anyone
    expect(accessAllowed("free_app", social, true)).toBe(false);
    // a free player is still refused the member routes
    expect(accessAllowed("member", { kind: "free", stage: "ready" }, false)).toBe(false);
  });

  it("the server's free-app reader answers for both, and the free-only reader for one", () => {
    const s = src("lib/elite/tracker-server.ts");
    expect(s).toMatch(/export async function trackerFor[\s\S]{0,200}freeSideOf\(viewer\)\)\?\.tracker/);
    expect(s).toMatch(/export async function freeAccountFor[\s\S]{0,200}side\.lives \? side\.tracker : null/);
    expect(s).toMatch(/keepsFreeApp\(\{ hasTracker: true, hasPlayer: true, tier: player\?\.tier, status: player\?\.subscription_status \}\)/);
    // the Account page and what a phone is filed under must tell a free
    // account from a member (a member's Account has Cancel Strive Elite)
    for (const p of ["app/account/page.tsx", "app/account/delete/page.tsx", "app/api/elite/push/subscribe/route.ts", "app/api/elite/push/native/route.ts"]) {
      expect(src(p), p).toContain("freeAccountFor(viewer)");
      expect(src(p), p).not.toContain("trackerFor(viewer)");
    }
  });

  it("their notification choices are both kinds: their week, and friends and clubs", () => {
    expect(topicsFor({ member: true, free: true, coachTime: false })).toEqual(expect.arrayContaining(["week", "friends", "clubs"]));
    const s = src("lib/elite/notice-prefs-server.ts");
    expect(s).toContain("freeAccountFor(viewer)");
    expect(s).toMatch(/const member = Boolean\(viewer\.playerId\) && lives === null/);
  });
});

describe("a push reaches the person, whichever key their phone is on file under", () => {
  const A = "11111111-1111-4111-8111-111111111111";
  const B = "22222222-2222-4222-8222-222222222222";
  it("the player's devices and their profile's", () => {
    expect(devicesWhere("player_id", A, [B])).toBe(`player_id.eq.${A},profile_id.eq.${B}`);
    expect(devicesWhere("profile_id", B, [A])).toBe(`profile_id.eq.${B},player_id.eq.${A}`);
    expect(devicesWhere("profile_id", B, [])).toBe(`profile_id.eq.${B}`);
  });
  it("nothing that is not an id ever goes into the filter", () => {
    expect(devicesWhere("player_id", A, ["x,profile_id.neq.0"])).toBe(`player_id.eq.${A}`);
  });
  it("both senders go through it", () => {
    const s = src("lib/elite/push.ts");
    expect(s.match(/\.or\(where\)/g)?.length).toBe(2);
    expect(s).not.toMatch(/\.eq\(column, id\)/);
  });
});

describe("a finished session counts once on the week", () => {
  const P = "33333333-3333-4333-8333-333333333333";
  it("the entry's id is the same for the same session, and different for another", () => {
    const id = sessionLogId(P, 3, 2);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(sessionLogId(P, 3, 2)).toBe(id);
    expect(sessionLogId(P, 3, 3)).not.toBe(id);
    expect(sessionLogId(P, 4, 2)).not.toBe(id);
    expect(sessionLogId("44444444-4444-4444-8444-444444444444", 3, 2)).not.toBe(id);
  });

  it("the minutes are the ones really trained, only once every drill is done", () => {
    const done = (s: number) => ({ completed: true, duration_min: 6, actual_seconds: s });
    expect(sessionLogMinutes([done(300), done(240), done(360)])).toBe(15);
    // one drill still open: not finished, nothing on the week
    expect(sessionLogMinutes([done(300), { completed: false, duration_min: 6, actual_seconds: null }])).toBeNull();
    // tapped through in seconds: finished, and worth nothing
    expect(sessionLogMinutes([done(4), done(6)])).toBeNull();
    expect(sessionLogMinutes([])).toBeNull();
    // a drill from before the clock keeps the plan's minutes (the one rule)
    expect(sessionLogMinutes([{ completed: true, duration_min: 6, actual_seconds: null }])).toBe(6);
    // never more than the table takes
    expect(sessionLogMinutes(Array.from({ length: 40 }, () => done(720)))).toBe(SESSION_LOG_MAX);
  });

  it("the phone names a session and nothing else", () => {
    expect(parseSessionRef("3-2")).toEqual({ week: 3, session: 2 });
    for (const bad of ["", "3", "3-", "0-1", "3-0", "3-2-1", "a-b", "3-2; drop", null, 32]) expect(parseSessionRef(bad), String(bad)).toBeNull();
  });

  it("the tick itself settles it, for the website and the app alike", () => {
    const s = src("lib/elite/player-actions.ts");
    expect(s).toMatch(/settleSessionLogForDrill\(\{ playerId: viewer\.playerId, profileId: viewer\.profile\.id, homeworkId: id \}\)/);
    const log = src("lib/elite/session-log.ts");
    // only an account with the free app has a week to put it on
    expect(log).toMatch(/from\("elite_trackers"\)[\s\S]{0,160}if \(!tracker\) return false/);
    // a second write of the same session is "already there", not an error
    expect(log).toContain('"23505"');
    // a drill unticked takes it back off, unless friends already see a photo
    expect(log).toMatch(/\.delete\(\)\.eq\("id", id\)\.eq\("profile_id", i\.profileId\)\.is\("photo_path", null\)/);
  });

  it("posting it adds a photo to that same entry: the time is never sent, never counted twice", () => {
    const route = src("app/api/elite/tracker/post/route.ts");
    expect(route).toMatch(/settleSessionLog\(ref\)/);
    expect(route).toMatch(/attachSessionPhoto\(\{ profileId: viewer\.profile\.id, logId, caption, audience, photo, look \}\)/);
    const attach = src("lib/elite/tracker-server.ts");
    const fn = attach.slice(attach.indexOf("export async function attachSessionPhoto"), attach.indexOf("// Every photo an account ever posted"));
    expect(fn).not.toMatch(/minutes/);
    expect(fn).toMatch(/\.is\("photo_path", null\)/);
    // the phone's session post carries no length
    const phone = src("mobile/src/post-api.ts");
    expect(phone).toMatch(/= \{ session: input\.session, caption: input\.caption\.trim\(\), audience: input\.audience \?\? DEFAULT_AUDIENCE \}/);
    // and the phone has no way left to send a typed length with a photo
    expect(phone).not.toMatch(/minutes/);
  });
});

describe("when Strive Elite ends", () => {
  it("is said only to someone it was really on for", () => {
    expect(proEnded({ tier: "pro", status: "canceled", hadEarnedMonth: false })).toBe(true);
    expect(proEnded({ tier: "pro", status: "none", hadEarnedMonth: true })).toBe(true);
    // tapped Start and never paid: it was never on
    expect(proEnded({ tier: "pro", status: "none", hadEarnedMonth: false })).toBe(false);
    // it is on
    expect(proEnded({ tier: "pro", status: "active", hadEarnedMonth: true })).toBe(false);
    expect(proEnded({ tier: "pro", status: "trialing", hadEarnedMonth: true })).toBe(false);
    expect(proEnded({ tier: "elite", status: "canceled", hadEarnedMonth: false })).toBe(false);
  });

  it("the line is calm, says what is kept, and sells nothing", () => {
    expect(PRO_ENDED_LINE).toMatch(/still here/);
    expect(PRO_ENDED_LINE).not.toMatch(/upgrade|\$|price|missed|lost|!|—/i);
    expect(POST_SESSION_ROW).toBe("Post it to your friends");
  });
});

describe("where a notice opens for a member with the free tabs", () => {
  it("their week on Train, their friends on Friends, a course as the course", () => {
    expect(nativeRouteFor("/dashboard", "social", "week")).toBe("/(free)/train");
    expect(nativeRouteFor("/courses", "social")).toBe("/(free)/train");
    expect(nativeRouteFor("/courses/keep-it-up", "social")).toBe("/course/keep-it-up");
    expect(nativeRouteFor("/log", "social", "friends")).toBe("/(free)/friends");
    expect(nativeRouteFor("/log/clubs", "social")).toBe("/(free)/clubs");
    expect(nativeRouteFor("/you", "social")).toBe("/(free)/me");
    expect(nativeRouteFor("/messages", "social", "coach")).toBe("/inbox");
  });
});

describe("the website", () => {
  it("a member who came through the free app gets a Friends tab on their pages, and nobody loses a tab", async () => {
    const { memberTabs, FRIENDS_TAB } = await import("@/lib/elite/experience");
    for (const tier of ["pro", "elite", "complete"]) {
      const plain = memberTabs(tier);
      const social = memberTabs(tier, true);
      expect(social.filter((t) => t.href !== FRIENDS_TAB.href)).toEqual(plain);
      expect(plain.map((t) => t.href)).not.toContain(FRIENDS_TAB.href);
    }
    expect(memberTabs("pro", true).map((t) => t.label)).toEqual(["Home", "Friends", "Week", "Courses", "You"]);
    expect(memberTabs("pro", true).length).toBeLessThanOrEqual(5);
    const shell = src("app/(player)/layout.tsx");
    expect(shell).toContain("hasFreeApp: Boolean(freeAccount)");
    expect(shell).toContain("memberTabs(player?.tier, social)");
  });

  it("the free pages let them in and add a Train tab; Friends, the plus and My week stay", () => {
    const layout = src("app/(free)/layout.tsx");
    expect(layout).toContain("const side = await freeSideOf(viewer);");
    expect(layout).toContain('if (!side) redirect("/dashboard");');
    expect(layout).toContain("train={train}");
    const shell = src("components/elite/FreeShell.tsx");
    expect(shell).toMatch(/\{train \? \(\s*<Tab href="\/dashboard" label="Train"/);
    for (const label of ['label="Friends"', 'label="My week"', 'aria-label="Post my training"']) expect(shell).toContain(label);
  });
});

describe("the phone", () => {
  it("draws the tab bar from the one rule, and Train is the member's own Home", () => {
    expect(src("mobile/src/tabs.ts")).toContain('from "@shared/one-app"');
    expect(src("mobile/app/(free)/_layout.tsx")).toContain("oneAppTabBar(train, org)");
    expect(src("mobile/app/(free)/train.tsx")).toContain("if (hasTrain(me.data?.state)) return <HomeScreen train />;");
    expect(src("mobile/app/(tabs)/index.tsx")).toContain("<HomeScreen />");
  });

  it("the Strive Elite cover is never shown to a member: Strive Elite opens Train", () => {
    expect(src("mobile/app/(free)/train.tsx")).toContain("if (hasTrain(me.data?.state)) return <HomeScreen train />;");
    expect(src("mobile/src/TrainCover.tsx")).toContain("trainCover({ member: false,");
  });
});

// EVERY STRIVE ELITE MEMBER HAS THE WHOLE APP (Coach Yinka, Nov 26 2026: "the
// heart of the app is the free strava for soccer / social media version ...
// even improved experience if a player is on pro ... so incredibly
// seamless"). He bought Strive Elite on the website, opened the iPhone app
// and found Train alone: no Friends, no Clubs, no board. A member who buys
// Strive Elite straight away now gets the free app's side made for them.
describe("every member has the whole app", () => {
  const on = { tier: "pro", status: "active", onboarded: true, age: 15 };

  it("a Strive Elite member, switched on, quiz done, 13 or older: yes", () => {
    expect(getsFreeApp(on)).toBe(true);
    expect(getsFreeApp({ ...on, status: "trialing" })).toBe(true);
    expect(getsFreeApp({ ...on, age: 13 })).toBe(true);
  });

  it("the free app is 13 and older: a younger member is never put among friends, and an unknown age is not 13", () => {
    expect(getsFreeApp({ ...on, age: 12 })).toBe(false);
    expect(getsFreeApp({ ...on, age: null })).toBe(false);
    expect(getsFreeApp({ ...on, age: undefined })).toBe(false);
    expect(getsFreeApp({ ...on, age: Number.NaN })).toBe(false);
  });

  it("not before the membership is on and the quiz is done; every membership gets it", () => {
    expect(getsFreeApp({ ...on, status: "none" })).toBe(false);
    expect(getsFreeApp({ ...on, status: "canceled" })).toBe(false);
    expect(getsFreeApp({ ...on, onboarded: false })).toBe(false);
    // Coach Yinka, Nov 26 2026: "yes everybody should get it"
    expect(getsFreeApp({ ...on, tier: "elite" })).toBe(true);
    expect(getsFreeApp({ ...on, tier: "complete" })).toBe(true);
    expect(getsFreeApp({ ...on, tier: "elite", status: "none" })).toBe(false);
    expect(getsFreeApp({ ...on, tier: "elite", age: 12 })).toBe(false);
  });

  it("their week's target follows the season their own quiz gave", () => {
    expect(seasonOfMember("off_season")).toBe("off_season");
    expect(seasonOfMember("in_season")).toBe("in_season");
    expect(seasonOfMember(null)).toBe("in_season");
  });

  it("the account is made in ONE place, behind the rule, and holds nothing made up", () => {
    const rule = src("lib/elite/pro-social-server.ts");
    expect(rule).toContain("!getsFreeApp({");
    expect(rule).toContain("recommendation(await getTargetTable()");
    expect(rule).toContain("makeTrackerForMember(profileId, season, target)");
    // the row: their own code, the season and the coaches' target for it
    const server = src("lib/elite/tracker-server.ts");
    const made = server.slice(server.indexOf("export async function makeTrackerForMember"), server.indexOf("export async function hasTracker"));
    expect(made).toMatch(/insert\(\{\s*profile_id: profileId,\s*referral_code: newReferralCode\(\),\s*season,\s*target_minutes: targetMinutes,\s*\}\)/);
    expect(made).not.toMatch(/quiz_done_at|quiz_later_at|referred_by|grade/);
  });

  it("both readers make it: the iPhone app's API and the website's member shell, never while the agreement is owed", () => {
    const api = src("lib/elite/app-api.ts");
    expect(api).toMatch(/if \(!tracker && !due\) \{\s*tracker = await ensureFreeApp\(viewer\.profile\.id, player\);/);
    const shell = src("app/(player)/layout.tsx");
    expect(shell).toContain("(consent ? null : await ensureFreeApp(viewer.profile.id, player))");
  });

  it("once made, they are a free player who upgraded: in, and social, with Train in front", () => {
    expect(memberState({ role: "player", playerId: "p", isFree: true, hasFreeApp: true, consentDue: false, player: proOn })).toEqual({ kind: "ok", social: true });
    expect(oneAppTabs(true).map((t) => t.label)).toEqual(["Friends", "Train", "Week", "Crews", "You"]);
  });
});
