import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  PASS_DAYS,
  PASS_MAX,
  SQUAD_BODY,
  SQUAD_READY_BODY,
  SQUAD_READY_TITLE,
  SQUAD_TITLE,
  TEAMMATES_PER_PASS,
  buildSquad,
  countdownLine,
  daysLeftOf,
  passEndsAt,
  passesEarned,
  runningLine,
  squadSlots,
  waitingLine,
} from "@/lib/elite/squad-pass";
import { PRO_PRODUCT_NAME } from "@/lib/elite/pro";
import { proMonthEndNotice, squadPassNotice } from "@/lib/elite/notices";
import { KEEP_PRO_BUTTON, KEEP_PRO_NOT_NOW, KEEP_PRO_TITLE, keepProBody } from "@/lib/elite/one-app";
import { referralOpen, REFERRAL_WINDOW_DAYS, CODE_ROW } from "@/lib/elite/free-door";

// BRING YOUR SQUAD (Nov 24 2026, Coach Yinka: "take deep thought on the
// best referral loops we can implement and do exactly that"): five
// friends (three until Dec 1 2026) who join with a player's link and post their first training
// earn that player a month of Strive Pro.
const root = path.resolve(__dirname, "..");
const read = (f: string) => readFileSync(path.join(root, f), "utf8");
const people = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ id: `p${from + i}`, name: `Player ${from + i}` }));

describe("five friends who train earn a month (Coach Yinka Dec 1 2026; it was three)", () => {
  it("every five is a month, up to the most an account can earn", () => {
    expect([TEAMMATES_PER_PASS, PASS_DAYS, PASS_MAX]).toEqual([5, 30, 6]);
    expect([0, 1, 4, 5, 9, 10, 29, 30, 60].map(passesEarned)).toEqual([0, 0, 0, 1, 1, 2, 5, 6, 6]);
    expect(passesEarned(-4)).toBe(0);
  });

  it("the five places show who trained, then who joined, then what is open", () => {
    expect(squadSlots([], [], 0).map((s) => s.state)).toEqual(["open", "open", "open", "open", "open"]);
    expect(squadSlots(people(1), people(1, 5), 1)).toEqual([
      { state: "trained", name: "Player 0" },
      { state: "joined", name: "Player 5" },
      { state: "open", name: null },
      { state: "open", name: null },
      { state: "open", name: null },
    ]);
    // a sixth friend starts the next five: the first five were used
    expect(squadSlots(people(6), [], 6).map((s) => [s.state, s.name])).toEqual([
      ["trained", "Player 5"],
      ["open", null],
      ["open", null],
      ["open", null],
      ["open", null],
    ]);
    expect(squadSlots(people(2), people(9, 5), 2)).toHaveLength(5);
  });

  it("a month started while one is running carries on from its end", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    expect(passEndsAt(now, null).toISOString()).toBe("2026-12-31T12:00:00.000Z");
    expect(passEndsAt(now, new Date("2026-12-10T12:00:00Z")).toISOString()).toBe("2027-01-09T12:00:00.000Z");
    // one that is already over does not count
    expect(passEndsAt(now, new Date("2026-11-20T12:00:00Z")).toISOString()).toBe("2026-12-31T12:00:00.000Z");
  });

  it("the card says where things stand, with the countdown on a running month", () => {
    const start = buildSquad({ trained: [], joined: [], passes: [], runningUntil: null });
    expect(start).toMatchObject({ ready: 0, title: SQUAD_TITLE, body: SQUAD_BODY, waiting: null, canEarnMore: true, daysLeft: null });
    const earned = buildSquad({ trained: people(5), joined: [], passes: [{ started: false, running: false }], runningUntil: null });
    expect(earned).toMatchObject({ ready: 1, title: SQUAD_READY_TITLE, body: SQUAD_READY_BODY });
    const running = buildSquad({ trained: people(5), joined: people(1, 9), passes: [{ started: true, running: true }], runningUntil: "Thu, Dec 24", daysLeft: 12 });
    expect(running).toMatchObject({ ready: 0, runningUntil: "Thu, Dec 24", daysLeft: 12, title: SQUAD_TITLE });
    expect(buildSquad({ trained: people(30), joined: [], passes: [], runningUntil: null }).canEarnMore).toBe(false);
  });

  it("the countdown: whole days left, rounded up, and nothing once the month is over", () => {
    const now = new Date("2026-12-01T12:00:00Z").getTime();
    expect(daysLeftOf("2026-12-31T12:00:00Z", now)).toBe(30);
    expect(daysLeftOf("2026-12-13T09:00:00Z", now)).toBe(12);
    expect(daysLeftOf("2026-12-01T13:00:00Z", now)).toBe(1);
    expect(daysLeftOf("2026-12-01T11:00:00Z", now)).toBeNull();
    expect(daysLeftOf(null, now)).toBeNull();
    expect(countdownLine(12)).toBe("Free month of Strive Pro · 12 days left");
    expect(countdownLine(1)).toBe("Free month of Strive Pro · 1 day left");
  });

  it("says it in plain words, with the membership's own name and no price", () => {
    expect(SQUAD_TITLE).toBe("Get 5 friends to join. Get a month of Strive Pro free.");
    expect(SQUAD_BODY).toBe("A friend counts after joining with your link and posting a first training.");
    expect(waitingLine([])).toBeNull();
    expect(waitingLine(people(1))).toBe("Player 0 joined. Player 0 counts after posting a first training.");
    expect(waitingLine(people(3))).toBe("Player 0 and 2 more joined. Each friend counts after posting a first training.");
    expect(runningLine("Thu, Dec 24")).toBe("Your earned month of Strive Pro runs until Thu, Dec 24.");
    const push = squadPassNotice({ number: 1 });
    expect(push.body).toBe("Five friends joined and trained. Start it when you're ready.");
    for (const line of [SQUAD_TITLE, SQUAD_BODY, SQUAD_READY_TITLE, SQUAD_READY_BODY, push.title, push.body]) {
      expect(line).not.toMatch(/—|\$|free trial|referral|unlock|AI\b|automated|teammate/i);
    }
    // the name is the one the paid membership is sold under
    expect(SQUAD_TITLE).toContain(PRO_PRODUCT_NAME);
  });
});

describe("on the server", () => {
  const server = read("lib/elite/squad-pass-server.ts");
  const sql = read("supabase/migrations/086_squad_pass.sql");

  it("a teammate counts on a training PHOTO post, once, for whoever brought them", () => {
    const post = read("app/api/elite/tracker/post/route.ts");
    expect(post).toContain("await countTeammate(viewer.profile.id)");
    // the one-tap log with no photo does not count anyone
    expect(read("lib/elite/tracker-actions.ts")).not.toContain("countTeammate");
    expect(sql).toMatch(/teammate\s+uuid primary key/);
    expect(server).toContain('.insert({ teammate: posterId, profile_id: broughtBy })');
    expect(server).toContain("if (error) return; // already counted");
  });

  it("a month is earned once (the database's key), and its owner is told once", () => {
    expect(sql).toContain("unique (profile_id, number)");
    expect(server).toContain("if (fresh > 0) await notifyProfile(profileId, squadPassNotice({ number: earned }))");
  });

  it("only the server writes a count or a month", () => {
    expect((sql.match(/enable row level security/g) ?? []).length).toBe(2);
    expect(sql).not.toMatch(/for (insert|update|delete|all)/i);
    expect(server).not.toMatch(/createClient\(\)/);
  });

  it("starting takes no card, starts one month for two taps, and never switches a paying member's membership", () => {
    // no checkout is ever opened from here; a paying member's month is a
    // credit, made in pro-server.ts (tests/next-month-free.test.ts)
    expect(server).not.toMatch(/checkout/i);
    expect(server).toContain('.is("started_at", null)');
    expect(server).toContain('if (row && isPro(row.tier) && row.subscription_status === "active") return creditPass(admin, profileId, next);');
    expect(server).toContain('.update({ subscription_status: "trialing" }).eq("id", row.id).neq("subscription_status", "active")');
  });

  it("when the month is up the account is a free account again, unless they pay or another month runs", () => {
    expect(read("app/api/elite/cron/weekly-plans/route.ts")).toContain("await endDuePasses()");
    expect(server).toContain('.update({ subscription_status: "none" }).eq("id", player.id).eq("subscription_status", "trialing")');
    expect(server).toContain('.in("status", ["active", "trialing", "past_due"])');
    // a Strive Pro row that is not on, on an account with a free log, is a free account
    expect(read("lib/elite/member-gate.ts")).toContain("if (gate?.startPro) return i.isFree ? free");
  });

  it("the run that switches the account back to free asks once if they want to keep it (Dec 1 2026)", () => {
    // only when the membership really went off, never for a payer or a second run
    expect(server).toContain('.eq("subscription_status", "trialing").select("id");');
    expect(server).toContain("switchedOff = (off.data?.length ?? 0) > 0;");
    expect(server).toContain("if (switchedOff) await notifyProfile(p.profile_id, proMonthEndNotice({ number: p.number }))");
    const n = proMonthEndNotice({ number: 2 });
    expect(n).toMatchObject({
      kind: "pro_month_end",
      title: "Your free month of Strive Pro ended",
      body: "Your friends and clubs are all still here. Want to keep your weeks built around you?",
      path: "/log/week",
      key: "pro_month_end:2",
      push: true,
      bell: false,
    });
  });

  it("Week asks the same once, with a way to start paying and a way to say not now", () => {
    expect(KEEP_PRO_TITLE).toBe("Your free month of Strive Pro ended");
    expect(keepProBody("$29 a month")).toBe("Your friends, your clubs and your posts are all still here. Keep your weeks built around you for $29 a month?");
    expect([KEEP_PRO_BUTTON, KEEP_PRO_NOT_NOW]).toEqual(["Keep Strive Pro", "Not now"]);
    const week = read("mobile/app/(free)/my-week.tsx");
    expect(week).toContain("{ended && keep ? (");
    expect(week).toContain("onPress={() => void startPro.start()}");
    expect(week).toContain('setPref("proEndedSeen", true)');
    // only an earned month is asked about; a cancelled card keeps the calm line
    const data = read("lib/elite/app-data.ts");
    expect(data).toContain('ended === "earned" ? { proEnded: true, keepPro: { price: PRO_PRICE_LINE } } : { proEnded: true }');
    // an account that already holds its own Strive Pro row is not asked the quiz again to pay
    expect(read("lib/elite/free-upgrade-server.ts")).toContain("(!intake.answers && !(row && isPro(row.tier)))");
  });

  it("a running earned month counts down on Train", () => {
    expect(server).toContain("export async function earnedDaysLeft(profileId: string)");
    expect(read("lib/elite/app-data.ts")).toContain("days ? { countdown: countdownLine(days) } : {}");
    expect(read("mobile/src/HomeScreen.tsx")).toContain("{me.data.free.countdown}");
  });

  it("a friend who installed the app from the link still counts: the code names who sent them, in the first week", () => {
    expect(REFERRAL_WINDOW_DAYS).toBe(7);
    const now = new Date("2026-12-08T12:00:00Z").getTime();
    expect(referralOpen("2026-12-02T12:00:00Z", now)).toBe(true);
    expect(referralOpen("2026-12-01T11:00:00Z", now)).toBe(false);
    expect(referralOpen(null, now)).toBe(false);
    expect(CODE_ROW).toBe("Got a code from a friend?");
    expect(read("lib/elite/free-door-server.ts")).toContain("referralOpen(input.tracker.created_at, Date.now())");
    // set once: never over who already brought them in
    expect(read("lib/elite/free-door-server.ts")).toContain('.is("referred_by", null)');
    expect(read("lib/elite/free-app-server.ts")).toContain("askCode: !tracker.referred_by && referralOpen(tracker.created_at, Date.now())");
    const friends = read("mobile/app/(free)/friends.tsx");
    expect(friends.match(/label=\{CODE_ROW\}|\{CODE_ROW\}/g)?.length).toBeGreaterThanOrEqual(2);
    expect(friends).toContain('router.push("/friend/enter-code")');
    expect(read("mobile/app/friend/enter-code.tsx")).toContain("<CodeDoor onNoCode={back} noCodeLabel={CODE_ROW_NOT_NOW} />");
  });

  it("the card is the only place it is asked, on both Friends screens", () => {
    expect(read("components/elite/FriendsFeed.tsx").match(/<SquadCard\b/g)?.length).toBe(1);
    expect(read("mobile/app/(free)/friends.tsx").match(/<SquadCard\b/g)?.length).toBe(1);
  });
});
