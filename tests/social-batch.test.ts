import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CREW_SHARE_WORDS,
  MENTIONS_MAX,
  MENTION_WORDS,
  PINS_MAX,
  PIN_WORDS,
  POST_VIDEO_MAX_BYTES,
  POST_VIDEO_MAX_SECONDS,
  RECAP_DAYS,
  RECAP_WORDS,
  TAG_MAX,
  TAG_WORDS,
  VIDEO_WORDS,
  cleanFriendTags,
  clockStartedMs,
  isTrainingNow,
  mayShareToCrew,
  mentionHandles,
  mentionPieces,
  mentionSuggestions,
  mentionTyping,
  monthBounds,
  monthRecap,
  ownsPostVideoPath,
  postVideoPath,
  recapMonthFor,
  taggedOnLine,
  trainingNowLine,
  videoLengthOk,
  withMention,
  withNames,
  withPinsFirst,
} from "../lib/elite/social-batch";
import { KIND_TOPIC, mentionNotice, noticeProblems, taggedNotice } from "../lib/elite/notices";
import { KID_ROUTES, kidRouteAllowed } from "../lib/elite/kid-mode";

const read = (f: string) => readFileSync(f, "utf8");
const ME = "11111111-1111-4111-8111-111111111111";
const KAI = "22222222-2222-4222-8222-222222222222";
const NICO = "33333333-3333-4333-8333-333333333333";
const POST = "55555555-5555-4555-8555-555555555555";

// THE VOICE (marketing/copy/voice-guide.md): every line a player reads
function voiceProblems(line: string): string[] {
  const out: string[] = [];
  if (/!/.test(line)) out.push("exclamation mark");
  if (/[\u2014\u2013]/.test(line)) out.push("long dash");
  if (/\p{Extended_Pictographic}/u.test(line)) out.push("emoji");
  if (/\b(bro|boys|dawg|king)\b/i.test(line)) out.push("slang the guide bans");
  if (/\b(they|them|their)\b/i.test(line)) out.push("they/them/their");
  if ((line.match(/\d+(?:h|m|st|nd|rd|th)?\b/g) ?? []).length > 1 && !/\d+h \d+m/.test(line)) out.push("more than one number");
  if (/\b(AI|algorithm|automated)\b/.test(line)) out.push("the machinery");
  return out;
}

const EVERY_WORD: string[] = [
  ...Object.values(VIDEO_WORDS),
  ...Object.values(MENTION_WORDS),
  ...Object.values(PIN_WORDS),
  ...Object.values(RECAP_WORDS),
  ...Object.values(TAG_WORDS),
  ...Object.values(CREW_SHARE_WORDS).map((w) => (typeof w === "function" ? w("Renegados FC") : w)),
  trainingNowLine(["Kai"], "a")!,
  trainingNowLine(["Kai"], "b")!,
  trainingNowLine(["Kai", "Nico"])!,
  trainingNowLine(["Kai", "Nico", "Diego"])!,
  taggedOnLine("Marcus"),
];

describe("the social batch's words follow the voice guide", () => {
  it("no exclamation, no dash, no emoji, no banned slang, never they/them/their, one number a line", () => {
    for (const w of EVERY_WORD) expect(voiceProblems(w), w).toEqual([]);
  });
  it("the two notices pass the notice rule and sit under Friends, push only", () => {
    for (const n of [
      mentionNotice({ first: "Kai", postId: POST, commentId: "c1", body: "@marcus.b same wall tomorrow?" }),
      taggedNotice({ first: "Kai", postId: POST, minutes: 45 }),
      taggedNotice({ first: "Kai", postId: POST, minutes: 0 }),
    ]) {
      expect(noticeProblems(n), n.title).toEqual([]);
      expect(n.push).toBe(true);
      expect(n.bell).toBe(false);
    }
    expect(KIND_TOPIC.mention).toBe("friends");
    expect(KIND_TOPIC.tagged).toBe("friends");
  });
  it("a mention's push carries the comment, never shouting what was typed", () => {
    const n = mentionNotice({ first: "Kai", postId: POST, commentId: "c1", body: "@marcus.b LETS GO!!!" });
    expect(n.title).toBe("Kai mentioned you");
    expect(n.body).not.toContain("!");
  });
  it("the notices are keyed so each is sent once: per comment, per post", () => {
    expect(mentionNotice({ first: "Kai", postId: POST, commentId: "c1", body: "x" }).key).toBe("mention:c1");
    expect(taggedNotice({ first: "Kai", postId: POST, minutes: 45 }).key).toBe(`tagged:${POST}`);
    const server = read("lib/elite/free-notices-server.ts");
    expect(server).toMatch(/MENTION_REF_PREFIX\}\$\{input\.commentId\}/);
    expect(server).toMatch(/TAGGED_REF_PREFIX\}\$\{input\.postId\}/);
    // claimed in the ledger before anything is sent
    const mentions = server.slice(server.indexOf("export async function noticeMentions"), server.indexOf("export async function noticeTagged"));
    expect(mentions.indexOf("claim(admin")).toBeLessThan(mentions.indexOf("notifyProfile("));
  });
});

describe("1. training now", () => {
  const now = Date.parse("2026-12-28T20:00:00Z");
  it("reads when the clock started from when the server heard it", () => {
    expect(clockStartedMs({ seen_at: "2026-12-28T19:30:00Z", ago_seconds: 60 })).toBe(Date.parse("2026-12-28T19:29:00Z"));
  });
  it("is on only while the clock is under its cap", () => {
    expect(isTrainingNow({ seen_at: "2026-12-28T19:30:00Z", ago_seconds: 0 }, now)).toBe(true);
    expect(isTrainingNow({ seen_at: "2026-12-28T17:20:00Z", ago_seconds: 0 }, now)).toBe(false);
    expect(isTrainingNow({ seen_at: "not a time", ago_seconds: 0 }, now)).toBe(false);
  });
  it("says names, never who is not training", () => {
    expect(trainingNowLine([])).toBeNull();
    expect(trainingNowLine(["Kai", "Nico"])).toBe("Kai and Nico are training now");
    expect(trainingNowLine(["Kai", "Nico", "Diego"])).toBe("Kai and 2 friends are training now");
  });
  it("reads friends only, leaves out blocks and kids, and sends no push", () => {
    const server = read("lib/elite/social-batch-server.ts");
    const fn = server.slice(server.indexOf("export async function trainingNowAmong"), server.indexOf("// ---- 2. Video posts"));
    expect(fn).toMatch(/blockedEitherWay/);
    expect(fn).toMatch(/kids\.has/);
    expect(fn).not.toMatch(/notify/);
    expect(read("lib/elite/free-app-server.ts")).toMatch(/trainingNowAmong\(admin, viewer\.profile\.id, friendIds\)/);
  });
});

describe("2. video posts", () => {
  it("15 seconds at most, 25 MB at most", () => {
    expect(POST_VIDEO_MAX_SECONDS).toBe(15);
    expect(POST_VIDEO_MAX_BYTES).toBe(25_000_000);
    expect(videoLengthOk(15_000)).toBe(true);
    expect(videoLengthOk(15_500)).toBe(true);
    expect(videoLengthOk(16_000)).toBe(false);
    expect(videoLengthOk(0)).toBe(false);
  });
  it("lives only in the player's own folder", () => {
    const path = postVideoPath(ME, POST)!;
    expect(path).toBe(`${ME}/video-${POST}.mp4`);
    expect(ownsPostVideoPath(path, ME)).toBe(true);
    expect(ownsPostVideoPath(path, KAI)).toBe(false);
    expect(ownsPostVideoPath(`${ME}/../${KAI}/video-${POST}.mp4`, ME)).toBe(false);
    expect(ownsPostVideoPath(`${ME}/video-${POST}.exe`, ME)).toBe(false);
    expect(postVideoPath("nope", POST)).toBeNull();
  });
  it("the start photo still starts the clock; the post keeps a still; a kid's post stays photos", () => {
    const route = read("app/api/app/free/clock/finish/route.ts");
    expect(route).toMatch(/if \(!startPhoto \|\| !finishPhoto\) return no\(POST_REFUSED_PHOTO/);
    expect(route).toMatch(/!tracker\.kid && typeof videoPath === "string" && ownsPostVideoPath\(videoPath, viewer\.profile\.id\)/);
    expect(read("supabase/migrations/122_social_batch.sql")).toMatch(/photo_path is not null/);
    expect(kidRouteAllowed("free-video", "free_app")).toBe(false);
  });
  it("records on mute (the app never asks for the microphone) and stops at 15 seconds", () => {
    const cam = read("mobile/app/video-camera.tsx");
    expect(cam).toMatch(/\bmute\b/);
    expect(cam).toMatch(/maxDuration: POST_VIDEO_MAX_SECONDS/);
    expect(cam).not.toMatch(/requestMicrophonePermissions/);
  });
  it("a video plays muted and looped, sound only on a tap", () => {
    const v = read("mobile/src/PostVideo.tsx");
    expect(v).toMatch(/p\.loop = true/);
    expect(v).toMatch(/p\.muted = true/);
  });
});

describe("3. @mentions", () => {
  it("finds each handle once, lowercase, five at most", () => {
    expect(mentionHandles("@Diego.R nice @diego.r @kai_m")).toEqual(["diego.r", "kai_m"]);
    expect(mentionHandles("email me at kai@school.com")).toEqual([]);
    expect(mentionHandles("@a1b @c2d @e3f @g4h @i5j @k6l").length).toBe(MENTIONS_MAX);
    expect(mentionHandles("great job @diego.r.")).toEqual(["diego.r"]);
  });
  it("only a handle the server found is a link", () => {
    const pieces = mentionPieces("Same wall @marcus.b and @nobody", { "marcus.b": ME });
    expect(pieces).toEqual([{ text: "Same wall " }, { text: "@marcus.b", id: ME, handle: "marcus.b" }, { text: " and @nobody" }]);
    expect(mentionPieces("no mentions", {})).toEqual([{ text: "no mentions" }]);
  });
  it("typing @ suggests friends whose @username starts with it", () => {
    const friends = [
      { id: KAI, name: "Kai M.", username: "kai.m" },
      { id: NICO, name: "Nico A.", username: "nico.a" },
      { id: "x", name: "No Name", username: null },
    ];
    expect(mentionTyping("Same wall @ki")).toEqual({ start: 10, query: "ki" });
    expect(mentionTyping("Same wall")).toBeNull();
    expect(mentionSuggestions(friends, "ni").map((f) => f.id)).toEqual([NICO]);
    expect(mentionSuggestions(friends, "").map((f) => f.id)).toEqual([KAI, NICO]);
    expect(withMention("Same wall @ni", "nico.a")).toBe("Same wall @nico.a ");
  });
  it("a mention is never sent across a block, to a kid, or to someone who cannot see the post", () => {
    const server = read("lib/elite/social-batch-server.ts");
    const links = server.slice(server.indexOf("export async function mentionLinksFor"), server.indexOf("// ---- 4. Pinned posts"));
    expect(links).toMatch(/kids\.has\(id\)/);
    expect(links).toMatch(/blockedEitherWay\(blocks, viewerId, id\)/);
    const notices = read("lib/elite/free-notices-server.ts");
    expect(notices).toMatch(/commentTargetFor\(admin, id, post, input\.today\)/);
    expect(notices).toMatch(/x !== input\.authorId && x !== post\.profile_id/);
    expect(read("lib/elite/comments-actions.ts")).toMatch(/noticeMentions\(\{ authorId: p\.profileId, postId: logId, commentId: res\.id/);
  });
});

describe("4. pinned posts", () => {
  it("three at most, pinned first in pin order, only posts the viewer is sent", () => {
    expect(PINS_MAX).toBe(3);
    const posts = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    expect(withPinsFirst(posts, ["c", "x", "a"])).toEqual({ pinned: [{ id: "c" }, { id: "a" }], rest: [{ id: "b" }, { id: "d" }] });
    expect(withPinsFirst(posts, ["a", "b", "c", "d"]).pinned.length).toBe(3);
  });
  it("the database holds three and the player's own posts", () => {
    const sql = read("supabase/migrations/122_social_batch.sql");
    expect(sql).toMatch(/>= 3 then\s+raise exception 'pins_full'/);
    expect(sql).toMatch(/l\.profile_id = new\.profile_id/);
  });
});

describe("5. the monthly recap", () => {
  it("shows on the 1st to the 7th of the month, for last month", () => {
    expect(RECAP_DAYS).toBe(7);
    expect(recapMonthFor("2026-12-01")).toBe("2026-11");
    expect(recapMonthFor("2026-12-07")).toBe("2026-11");
    expect(recapMonthFor("2026-12-08")).toBeNull();
    expect(recapMonthFor("2027-01-03")).toBe("2026-12");
    expect(monthBounds("2026-02")).toEqual({ first: "2026-02-01", last: "2026-02-28" });
  });
  it("counts timed training only, and says nothing for a quiet month", () => {
    expect(monthRecap({ month: "2026-11", entries: [{ day: "2026-11-02", minutes: 60, kind: "training", timed: false }, { day: "2026-11-03", minutes: 40, kind: "gym", timed: true }] })).toBeNull();
    const r = monthRecap({
      month: "2026-11",
      entries: [
        { day: "2026-11-02", minutes: 60, kind: "training", timed: true },
        { day: "2026-11-10", minutes: 90, kind: "training", timed: true },
        { day: "2026-11-11", minutes: 30, kind: "training", timed: false },
        { day: "2026-10-31", minutes: 500, kind: "training", timed: true },
      ],
      topFriend: { first: "Diego", minutes: 200 },
      crew: { name: "Renegados FC", place: 2 },
      seed: "x",
    })!;
    expect(r.minutes).toBe(150);
    expect(r.hours).toBe("2h 30m");
    expect(r.title).toBe("Your November");
    expect(r.lines).toEqual(["2 sessions on the clock.", "Best week: 1h 30m.", "Diego put in the most. December is yours to take.", "2nd in Renegados FC."]);
    for (const l of [...r.lines, r.headline]) expect(voiceProblems(l), l).toEqual([]);
  });
  it("outworking the top friend says so", () => {
    const r = monthRecap({ month: "2026-11", entries: [{ day: "2026-11-02", minutes: 300, kind: "training", timed: true }], topFriend: { first: "Diego", minutes: 200 } })!;
    expect(r.lines).toContain("You outworked Diego this month.");
  });
  it("sends no push", () => {
    const server = read("lib/elite/social-batch-server.ts");
    const fn = server.slice(server.indexOf("export async function monthRecapFor"), server.indexOf("// ---- 6. Share a post"));
    expect(fn).not.toMatch(/notify/);
  });
});

describe("6. share a post to your crew", () => {
  it("only a member, only a post every member could open, never a kid", () => {
    expect(mayShareToCrew({ member: true, postVisibleToCrew: true, kid: false })).toBe(true);
    expect(mayShareToCrew({ member: false, postVisibleToCrew: true, kid: false })).toBe(false);
    expect(mayShareToCrew({ member: true, postVisibleToCrew: false, kid: false })).toBe(false);
    expect(mayShareToCrew({ member: true, postVisibleToCrew: true, kid: true })).toBe(false);
    const server = read("lib/elite/social-batch-server.ts");
    const fn = server.slice(server.indexOf("export async function shareToCrew"), server.indexOf("// ONE POST SHARED INTO A CREW"));
    expect(fn).toMatch(/mates\.clubs\.find\(\(c\) => c\.id === clubId\)/);
    expect(fn).toMatch(/if \(!open && !reachesCrew\) return/);
    expect(fn).toMatch(/blockedEitherWay\(blocks, profileId, ownerId\)/);
  });
  it("the crew chat's one reader is for members only and leaves out blocks and reports", () => {
    const server = read("lib/elite/social-batch-server.ts");
    const fn = server.slice(server.indexOf("export async function crewSharedPostsFor"), server.indexOf("// ---- 7. Trained together"));
    expect(fn).toMatch(/if \(!me\) return null/);
    expect(fn).toMatch(/reported\.has\(p\.id\)/);
    expect(fn).toMatch(/blockedEitherWay\(blocks, viewerId, r\.profile_id\)/);
    expect(read("supabase/migrations/122_social_batch.sql")).toMatch(/unique \(club_id, log_id\)/);
  });
});

describe("7. trained together, with friends", () => {
  it("friends only, never the poster, a block or a kid, eight at most", () => {
    const friends = new Set([KAI, NICO, ...Array.from({ length: 10 }, (_, i) => `f${i}`)]);
    expect(cleanFriendTags({ raw: `${KAI},${ME},stranger,${KAI},${NICO}`, posterId: ME, friends, blocked: new Set([NICO]) })).toEqual([KAI]);
    expect(cleanFriendTags({ raw: [KAI], posterId: ME, friends, blocked: new Set(), kids: new Set([KAI]) })).toEqual([]);
    expect(cleanFriendTags({ raw: [...friends], posterId: ME, friends, blocked: new Set() }).length).toBe(TAG_MAX);
  });
  it("says who in the player's words", () => {
    expect(withNames(["Marcus"])).toBe("with Marcus");
    expect(withNames(["Marcus", "Diego"])).toBe("with Marcus and Diego");
    expect(withNames(["Marcus", "Diego", "Nico", "Kai"])).toBe("with Marcus, Diego and 2 more");
    expect(withNames([])).toBeNull();
  });
  it("the time stays the poster's: a tag writes no entry for the friend", () => {
    const server = read("lib/elite/social-batch-server.ts");
    const fn = server.slice(server.indexOf("export async function tagFriendsOnPost"), server.indexOf("// A tagged friend takes themselves off"));
    expect(fn).not.toMatch(/elite_training_logs"\)\s*\.insert/);
    expect(fn).toMatch(/friend_tag: true/);
    // taking yourself off is your own tag only
    const leave = server.slice(server.indexOf("export async function leaveTag"), server.indexOf("// The friends still tagged"));
    expect(leave).toMatch(/\.eq\("tagged", profileId\)/);
  });
});

describe("kids get none of it, and every read fails soft before 122", () => {
  it("none of the new routes reach a kid", () => {
    for (const name of ["free-pins", "free-tags", "free-crew-share", "free-video"]) {
      expect(KID_ROUTES.has(name), name).toBe(false);
      expect(kidRouteAllowed(name, "free_app"), name).toBe(false);
    }
  });
  it("the migration is additive, with row security and a coach read on each new table", () => {
    const sql = read("supabase/migrations/122_social_batch.sql");
    expect(sql).not.toMatch(/^\s*drop\b/im);
    for (const t of ["elite_post_pins", "elite_crew_shared_posts"]) expect(sql).toContain(`alter table public.${t} enable row level security`);
    expect(sql).toMatch(/array\['elite_post_pins', 'elite_crew_shared_posts'\]/);
    expect(sql).toMatch(/_coach_read/);
  });
  it("the new columns are read on their own, so a missing column never breaks the feed", () => {
    expect(read("lib/elite/tracker-server.ts")).not.toMatch(/POST_COLUMNS = "[^"]*video_path/);
    const server = read("lib/elite/social-batch-server.ts");
    expect(server).toMatch(/export function missingSocialBatch/);
  });
});

describe("a friend is training now (push, Dec 28 2026)", () => {
  const notices = readFileSync(join(process.cwd(), "lib/elite/notices.ts"), "utf8");
  const server = readFileSync(join(process.cwd(), "lib/elite/free-notices-server.ts"), "utf8");
  const route = readFileSync(join(process.cwd(), "app/api/app/free/clock/route.ts"), "utf8");
  it("says the friend's name, then his line", async () => {
    const { trainingNowNotice, TRAINING_NOW_BODIES } = await import("@/lib/elite/notices");
    const n = trainingNowNotice({ first: "Kai", starterId: "s1", seed: "x" });
    expect(n.title).toBe("Kai is training now");
    expect(TRAINING_NOW_BODIES).toEqual(["Don't get outworked."]);
    expect(n.body).toBe("Don't get outworked.");
    expect(notices).toMatch(/training_now: "friends"/);
  });
  it("once per friend a day, 3 a day at most, no kids, no blocks, fresh starts only", () => {
    const fn = server.slice(server.indexOf("export async function noticeTrainingNow"));
    expect(server).toMatch(/TRAINING_NOW_PER_DAY = 3/);
    expect(fn).toMatch(/kidIdsAmong/);
    expect(fn).toMatch(/blocksWith/);
    expect(fn).toMatch(/TRAINING_NOW_REF_PREFIX\}\$\{input\.starterId\}/);
    expect(route).toMatch(/ago <= FRESH_START_SECONDS/);
    expect(route).toMatch(/noticeTrainingNow\(/);
  });
});
