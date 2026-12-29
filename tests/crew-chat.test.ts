// THE CREW HOME AND THE CREW CHAT (121, Coach Yinka, Dec 28 2026): the
// rules, every word against the voice guide, the keys that make each live
// update once, and the source checks that hold the routes to members only,
// kid mode's default deny, and the migration to its shape.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CREW_LIVE_PER_DAY,
  CREW_MESSAGES_PER_DAY,
  CREW_MESSAGE_MAX,
  champsKey,
  cleanCrewMessage,
  cleanCrewReason,
  cleanGoalHours,
  crewPushHour,
  crewUnread,
  goalShare,
  liveEventsAfterTraining,
  mayDeleteCrewMessage,
  mayReadCrew,
  mayReportCrewMessage,
  maySendInCrew,
  mergeCrewChat,
  nextLiveSlot,
  raceEventFor,
  rollCallKey,
  trainedOn,
  visibleCrewMessages,
  type CrewChatItem,
} from "@/lib/elite/crew-chat";
import {
  CREW_WORDS,
  ballChainLine,
  ballLine,
  champsLines,
  crewChatPushTitle,
  crewGoalLine,
  crewRaceLine,
  crewTodayLine,
  goalLines,
  leadLines,
  liveLine,
  passLines,
  raceDownLines,
  raceUpLines,
  rollCallLine,
  rollCallTitle,
  trainingTitle,
} from "@/lib/elite/crew-chat-words";
import { KID_ROUTES, kidRouteAllowed } from "@/lib/elite/kid-mode";
import { crewChatNotice, interruptionFor, KIND_TOPIC, noticeProblems } from "@/lib/elite/notices";

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const WEEK = "2026-12-28";

describe("a message", () => {
  it("is 1 to 300 characters, its spaces folded", () => {
    expect(cleanCrewMessage("  turf   at\n6 ")).toEqual({ ok: true, body: "turf at 6" });
    expect(cleanCrewMessage("   ")).toEqual({ ok: false, why: "empty" });
    expect(cleanCrewMessage(42)).toEqual({ ok: false, why: "empty" });
    expect(cleanCrewMessage("x".repeat(CREW_MESSAGE_MAX)).ok).toBe(true);
    expect(cleanCrewMessage("x".repeat(CREW_MESSAGE_MAX + 1))).toEqual({ ok: false, why: "too_long" });
    expect(CREW_MESSAGES_PER_DAY).toBe(200);
  });
  it("is deleted by its writer only, reported by anyone else", () => {
    expect(mayDeleteCrewMessage({ viewerId: "a", authorId: "a" })).toBe(true);
    expect(mayDeleteCrewMessage({ viewerId: "b", authorId: "a" })).toBe(false);
    expect(mayReportCrewMessage({ viewerId: "a", authorId: "a" })).toBe(false);
    expect(mayReportCrewMessage({ viewerId: "b", authorId: "a" })).toBe(true);
    expect(cleanCrewReason("bullying")).toBe("bullying");
    expect(cleanCrewReason("nope")).toBeNull();
  });
  it("is hidden across a block either way and once the viewer reported it", () => {
    const rows = [
      { id: "1", club_id: "c", profile_id: "a", body: "x", created_at: "1", removed_at: null },
      { id: "2", club_id: "c", profile_id: "blocked", body: "x", created_at: "2", removed_at: null },
      { id: "3", club_id: "c", profile_id: "a", body: "x", created_at: "3", removed_at: null },
      { id: "4", club_id: "c", profile_id: "a", body: "x", created_at: "4", removed_at: "4" },
    ];
    expect(visibleCrewMessages(rows, { blockedIds: new Set(["blocked"]), reportedIds: new Set(["3"]) }).map((r) => r.id)).toEqual(["1"]);
  });
});

describe("who is in the chat", () => {
  it("members only, never a kid, never a team; an ended crew is read only", () => {
    expect(maySendInCrew({ member: true, ended: false, kid: false, isTeam: false })).toBe(true);
    expect(maySendInCrew({ member: false, ended: false, kid: false, isTeam: false })).toBe(false);
    expect(maySendInCrew({ member: true, ended: true, kid: false, isTeam: false })).toBe(false);
    expect(maySendInCrew({ member: true, ended: false, kid: true, isTeam: false })).toBe(false);
    expect(maySendInCrew({ member: true, ended: false, kid: false, isTeam: true })).toBe(false);
    expect(mayReadCrew({ member: true, kid: false, isTeam: false })).toBe(true);
    expect(mayReadCrew({ member: true, kid: true, isTeam: false })).toBe(false);
  });
  it("kid mode refuses every crew route by default", () => {
    for (const name of ["crew-home", "crew-chat"]) {
      expect(KID_ROUTES.has(name)).toBe(false);
      expect(kidRouteAllowed(name, "free_app")).toBe(false);
    }
    const route = read("app/api/app/free/clubs/[id]/home/route.ts");
    expect(route).toContain('appRoute({ name: "crew-home", access: "free_app" }');
    expect(route).toContain('appRoute({ name: "crew-chat", access: "free_app", limit: 60 }');
  });
  it("the server reads a crew only for one of its members, crews only", () => {
    const server = read("lib/elite/crew-chat-server.ts");
    expect(server).toContain("(await myClubsFor(viewer, today)).find((c) => c.id === clubId)");
    expect(server).toContain("return club && !club.isTeam ? club : null;");
    // blocks both ways and reports, for messages and Strive's lines
    expect(server).toContain("visibleCrewMessages(rows, { blockedIds, reportedIds })");
    expect(server).toContain("if (named.some((id) => blockedIds.has(id))) continue;");
    // the word filter before anything is written
    expect(server).toMatch(/isOffensive\(cleaned\.body\)\) return fail\(OFFENSIVE_MESSAGE\)/);
  });
});

describe("the stream", () => {
  it("is oldest first with the newest kept, ties by id", () => {
    const item = (id: string, at: string): CrewChatItem => ({ type: "live", id, at, kind: "goal", line: "x", gold: true });
    expect(mergeCrewChat([item("b", "2"), item("a", "2"), item("c", "1"), item("d", "3")], 3).map((x) => x.id)).toEqual(["a", "b", "d"]);
  });
  it("a face goes gold for timed training that day only: never gym, typed or removed", () => {
    const day = "2026-12-28";
    const logs = [
      { profile_id: "a", trained_on: day, kind: "training", timed: true, removed: false },
      { profile_id: "b", trained_on: day, kind: "gym", timed: true, removed: false },
      { profile_id: "c", trained_on: day, kind: "training", timed: false, removed: false },
      { profile_id: "d", trained_on: day, kind: "training", timed: true, removed: true },
      { profile_id: "e", trained_on: "2026-12-27", kind: "training", timed: true, removed: false },
    ];
    expect([...trainedOn(logs, day)]).toEqual(["a"]);
  });
  it("training lands from the posts themselves, timed-only rule for live updates", () => {
    const server = read("lib/elite/crew-chat-server.ts");
    expect(server).toContain('buildFeed({ rows: logs.filter((r) => r.kind === "training"');
    expect(server).toContain('feed: "clubs"');
    expect(server).toContain("!onBoards(entry as PostRow)) return 0;");
    expect(server).toContain("timed: onBoards(l)");
  });
});

describe("the crew goal", () => {
  it("is whole hours, 1 to 100, or none", () => {
    expect(cleanGoalHours(10)).toBe(600);
    expect(cleanGoalHours("5")).toBe(300);
    expect(cleanGoalHours(null)).toBeNull();
    for (const bad of [0, 101, 2.5, "x", undefined, -1]) expect(cleanGoalHours(bad)).toBeUndefined();
  });
  it("fills the gold bar to at most full", () => {
    expect(goalShare(300, 600)).toBe(0.5);
    expect(goalShare(900, 600)).toBe(1);
    expect(goalShare(300, null)).toBe(0);
  });
  it("is the captain's alone, and resets each Monday by its week", () => {
    const server = read("lib/elite/crew-chat-server.ts");
    expect(server).toContain("if (!got.club.captain) return fail(CREW_WORDS.captainOnly);");
    expect(server).toContain('.eq("week_monday", monday)');
  });
});

describe("live updates: once each, by their key", () => {
  const members = (m: Record<string, number>) => Object.entries(m).map(([id, minutes]) => ({ id, minutes }));
  it("taking 1st says the lead, not a pass", () => {
    const e = liveEventsAfterTraining({ week: WEEK, posterId: "kai", entryMinutes: 60, members: members({ kai: 200, diego: 180, nico: 100 }), goalMinutes: null });
    expect(e).toEqual([{ key: `lead:${WEEK}:kai`, kind: "lead", data: { who: "kai", minutes: 200 } }]);
  });
  it("passing names the highest member passed, with the gap", () => {
    const e = liveEventsAfterTraining({ week: WEEK, posterId: "kai", entryMinutes: 60, members: members({ kai: 150, diego: 300, nico: 120, jalen: 100 }), goalMinutes: null });
    expect(e).toEqual([{ key: `pass:${WEEK}:kai:nico`, kind: "pass", data: { who: "kai", passed: "nico", gap: 30 } }]);
  });
  it("nobody is passed who had nothing, and nothing is said for no minutes", () => {
    expect(liveEventsAfterTraining({ week: WEEK, posterId: "kai", entryMinutes: 30, members: members({ kai: 30, diego: 40, nico: 0 }), goalMinutes: null })).toEqual([]);
    expect(liveEventsAfterTraining({ week: WEEK, posterId: "kai", entryMinutes: 0, members: members({ kai: 30, diego: 10 }), goalMinutes: 60 })).toEqual([]);
  });
  it("already 1st says nothing new", () => {
    expect(liveEventsAfterTraining({ week: WEEK, posterId: "kai", entryMinutes: 30, members: members({ kai: 300, diego: 100 }), goalMinutes: null })).toEqual([]);
  });
  it("the goal is said the once the crew crosses it", () => {
    const e = liveEventsAfterTraining({ week: WEEK, posterId: "kai", entryMinutes: 30, members: members({ kai: 300, diego: 320 }), goalMinutes: 600 });
    expect(e.map((x) => x.key)).toEqual([`goal:${WEEK}`]);
    expect(liveEventsAfterTraining({ week: WEEK, posterId: "kai", entryMinutes: 30, members: members({ kai: 400, diego: 320 }), goalMinutes: 600 })).toEqual([]);
  });
  it("the race: up names the crew passed, down the crew that passed us, the first look marks only", () => {
    const rows = [
      { id: "us", place: 2, minutes: 40 },
      { id: "them", place: 3, minutes: 36 },
      { id: "top", place: 1, minutes: 55 },
    ];
    expect(raceEventFor({ week: WEEK, clubId: "us", before: null, rows })).toBeNull();
    expect(raceEventFor({ week: WEEK, clubId: "us", before: { place: 2, aheadId: "top" }, rows })).toBeNull();
    expect(raceEventFor({ week: WEEK, clubId: "us", before: { place: 3, aheadId: "them" }, rows })).toEqual({ key: `race:${WEEK}:up:them`, kind: "race", data: { other: "them", up: 1, gap: 4 } });
    const down = [
      { id: "us", place: 3, minutes: 36 },
      { id: "them", place: 2, minutes: 40 },
    ];
    expect(raceEventFor({ week: WEEK, clubId: "us", before: { place: 2, aheadId: null }, rows: down })).toEqual({ key: `race:${WEEK}:down:them`, kind: "race", data: { other: "them", up: 0, gap: 4 } });
  });
  it("six a crew a day at most, each slot one row", () => {
    expect(CREW_LIVE_PER_DAY).toBe(6);
    expect(nextLiveSlot([])).toBe(1);
    expect(nextLiveSlot([1, 2, 4])).toBe(3);
    expect(nextLiveSlot([1, 2, 3, 4, 5, 6])).toBeNull();
    const sql = read("supabase/migrations/121_crew_chat.sql");
    expect(sql).toContain("unique (club_id, key)");
    expect(sql).toMatch(/create unique index if not exists elite_crew_events_slot_idx\s+on public\.elite_crew_events \(club_id, ny_date, slot\)/);
  });
  it("keys are stable: roll call once a player a day, champs once a week", () => {
    expect(rollCallKey("2026-12-28", "p")).toBe("roll:2026-12-28:p");
    expect(champsKey("2026-12-21")).toBe("champs:2026-12-21");
  });
  it("fire where timed training is written, and from the hourly job", () => {
    for (const f of ["lib/elite/session-log.ts", "lib/elite/team-drills-server.ts", "app/api/app/free/clock/finish/route.ts"]) {
      expect(read(f), f).toContain("crewLiveAfterTraining(");
    }
    expect(read("app/api/elite/cron/weekly-plans/route.ts")).toContain("runCrewRaceUpdates(");
  });
});

describe("the dot and the push", () => {
  it("the dot is something new by someone else since the chat was opened", () => {
    expect(crewUnread({ latestByOthers: null, readAt: null })).toBe(false);
    expect(crewUnread({ latestByOthers: "2026-12-28T10", readAt: null })).toBe(true);
    expect(crewUnread({ latestByOthers: "2026-12-28T10", readAt: "2026-12-28T11" })).toBe(false);
    expect(crewUnread({ latestByOthers: "2026-12-28T12", readAt: "2026-12-28T11" })).toBe(true);
  });
  it("one push per crew per hour, claimed first, never across a block, quiet hours never apply", () => {
    expect(crewPushHour(new Date("2026-12-28T19:42:00Z"))).toBe("2026-12-28T19");
    const server = read("lib/elite/crew-chat-server.ts");
    expect(server).toContain("await admin.from(PUSHES).insert({ club_id: club.id, hour_key: hour })");
    expect(server).toContain("if (!maySend(claimOutcome(error))) return 0;");
    expect(server).toContain("if (blocked.has(id)) continue;");
    expect(interruptionFor("crew_chat", { hour: 23, minute: 30 })).toBe("active");
    expect(KIND_TOPIC.crew_chat).toBe("clubs");
    const n = crewChatNotice({ crew: "Top G FC", count: 3, clubId: "c", hour: "2026-12-28T19", from: "Kai", body: "turf at 6" });
    expect(n.title).toBe("3 new messages in Top G FC");
    expect(n.body).toBe("Kai: turf at 6");
    expect(n.bell).toBe(false);
    expect(noticeProblems(n)).toEqual([]);
    expect(crewChatPushTitle(1, "Top G FC")).toBe("New message in Top G FC");
    expect(crewChatPushTitle(2, "x".repeat(60))).toBe("2 new messages in your crew");
  });
  it("live updates never push", () => {
    const server = read("lib/elite/crew-chat-server.ts");
    const live = server.slice(server.indexOf("async function postLive("), server.indexOf("// ---- The coaches' queue"));
    expect(live).not.toMatch(/notifyProfile|notifyPlayer/);
  });
});

describe("every word, to the voice guide", () => {
  const names = { nameOf: (id: string) => ({ k: "Kai", d: "Diego" } as Record<string, string>)[id] ?? "A teammate", crew: "Top G FC", clubOf: () => "kk's prodigies" };
  const lines: string[] = [];
  for (const m of [12, 45, 250]) {
    lines.push(...leadLines("Diego", m), ...passLines("Kai", "Diego", m), ...raceUpLines("kk's prodigies", m), ...raceDownLines("kk's prodigies", m));
    lines.push(crewGoalLine(m, null), crewGoalLine(m, 600), crewGoalLine(700, 600), trainingTitle("Kai", m, false), trainingTitle("Kai", m, true));
  }
  lines.push(...goalLines(10), ...champsLines("Top G FC"));
  for (const [t, n] of [[0, 5], [3, 5], [5, 5], [1, 1], [0, 1]]) lines.push(crewTodayLine(t, n), rollCallLine(t, Math.max(n, 1)));
  lines.push(rollCallTitle("Kai M.", false), rollCallTitle("You", true), ballLine({ receiver: "Kai", passer: "Diego" }), ballLine({ receiver: "Kai", passer: null }), ballChainLine(4)!);
  lines.push(crewRaceLine(2, "Silver"), crewRaceLine(null, "Gold"), crewRaceLine(11, "Bronze"), ...Object.values(CREW_WORDS));
  for (const kind of ["lead", "pass", "race", "goal", "champs"] as const) {
    lines.push(liveLine({ key: `${kind}:x`, kind, data: { who: "k", passed: "d", minutes: 120, gap: 9, other: "o", up: 1 } }, names));
  }
  const sentences = lines.flatMap((l) => l.split(/(?<=[.?])\s+/)).filter(Boolean);

  it("there are lines to hold", () => {
    expect(sentences.length).toBeGreaterThan(80);
  });
  it("none of the words that stay out of the app's voice", () => {
    for (const l of sentences) expect(l, l).not.toMatch(/\b(bro|boys|dawg|king|gc)\b|your move|journey|crush it|beast mode|consistency|unlock/i);
  });
  it("no exclamation mark, no emoji, no long dash", () => {
    for (const l of sentences) {
      expect(l, l).not.toMatch(/!/);
      expect(l, l).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(l, l).not.toMatch(/[—–]/);
    }
  });
  it("at most one number with a unit a sentence", () => {
    const units = /\d+h( \d+m)?\b|\d+m\b|\d+ (minutes?|hours?)\b/g;
    for (const l of sentences) expect((l.match(units) ?? []).length, l).toBeLessThanOrEqual(1);
  });
  it("never they, them or their for someone unseen", () => {
    for (const l of sentences) expect(l, l).not.toMatch(/\b(they|them|their)\b/i);
  });
  it("every live moment has three lines or more, and the pick never changes for a key", () => {
    for (const set of [leadLines("D", 60), passLines("K", "D", 5), raceUpLines("O", 5), raceDownLines("O", 5), goalLines(10), champsLines("T")]) expect(set.length).toBeGreaterThanOrEqual(3);
    const e = { key: "lead:2026-12-28:k", kind: "lead" as const, data: { who: "k", minutes: 90 } };
    expect(liveLine(e, names)).toBe(liveLine(e, names));
  });
  it("counts the crew, never names who did not train", () => {
    expect(crewTodayLine(3, 5)).toBe("3 of 5 of us trained today.");
    expect(crewTodayLine(0, 5)).not.toMatch(/Kai|Diego/);
  });
});

describe("the migration", () => {
  const sql = read("supabase/migrations/121_crew_chat.sql");
  it("is additive: no drop, row security on every table, one coach-read policy each", () => {
    expect(sql).not.toMatch(/^\s*drop\b/im);
    expect(sql).not.toMatch(/\bdrop (table|index|policy|column|trigger|function)\b/i);
    const tables = [...sql.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1]);
    expect(tables).toEqual([
      "elite_crew_messages",
      "elite_crew_message_props",
      "elite_crew_message_reports",
      "elite_crew_goals",
      "elite_crew_events",
      "elite_crew_race_marks",
      "elite_crew_reads",
      "elite_crew_push_claims",
    ]);
    for (const t of tables) {
      expect(sql).toContain(`alter table public.${t} enable row level security;`);
      expect(sql).toContain(`create policy ${t}_coach_read on public.${t}`);
    }
    expect(sql).toContain("check (char_length(body) between 1 and 300)");
  });
  it("fails soft until applied", () => {
    const server = read("lib/elite/crew-chat-server.ts");
    expect(server).toContain("export function missingCrewTables(");
    expect(server).toContain('available: false, canSend: false');
  });
});

describe("posts shared into the crew (122) show in the chat", () => {
  it("names who shared it and whose training it is", async () => {
    const { sharedTitle } = await import("@/lib/elite/crew-chat-words");
    expect(sharedTitle("Diego", "Kai", 45, false, false)).toBe("Diego shared Kai's 45m");
    expect(sharedTitle("Diego", "Marcus", 45, false, true)).toBe("Diego shared your 45m");
    expect(sharedTitle("Marcus", "Marcus", 45, true, true)).toBe("You shared your 45m");
    expect(sharedTitle("Kai", "Kai", 60, false, false)).toBe("Kai shared 1h of training");
  });
  it("the crew chat reads the shares through the one reader", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("lib/elite/crew-chat-server.ts", "utf8");
    expect(src).toMatch(/crewSharedPostsFor\(me, clubId/);
    expect(src).toMatch(/items\.push\(\.\.\.\(await sharedPosts\(/);
  });
});

describe("a clash is not a missing table (Dec 29 2026)", () => {
  it("a second roll call says it was already sent, not that the chat is off", async () => {
    const { missingCrewTables } = await import("@/lib/elite/crew-chat-server");
    expect(missingCrewTables({ code: "23505", message: 'duplicate key value violates unique constraint "elite_crew_events_club_id_key_key"' })).toBe(false);
    expect(missingCrewTables({ code: "42P01", message: 'relation "elite_crew_events" does not exist' })).toBe(true);
    expect(missingCrewTables({ code: "PGRST205", message: "Could not find the table 'public.elite_crew_messages' in the schema cache" })).toBe(true);
    expect(missingCrewTables(null)).toBe(false);
  });
  it("the message box sits above the goal, at the top of the crew home", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("mobile/src/CrewHome.tsx", "utf8");
    expect(src.indexOf("styles.box")).toBeLessThan(src.indexOf("{/* the crew goal */}"));
  });
});
