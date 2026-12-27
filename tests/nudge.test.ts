import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  NUDGES_RECEIVED_PER_DAY,
  NUDGES_SENT_PER_DAY,
  NUDGE_WORDS,
  nudgeAlreadyLine,
  nudgeBodies,
  nudgeRef,
  nudgeRefusal,
  nudgeable,
} from "@/lib/elite/nudge";
import { KIND_TOPIC, noticeProblems, nudgeNotice } from "@/lib/elite/notices";

const ok = { self: false, friend: true, blocked: false, trained: false, night: false, sentToday: 0, receivedToday: 0, hasDevice: true };

describe("nudge a friend", () => {
  it("lists friends who did not train today, never a blocked one", () => {
    expect(nudgeable({ friends: ["a", "b", "c"], blocked: new Set(["b"]), trainedToday: new Set(["c"]) })).toEqual(["a"]);
  });

  it("refuses in order: not a friend, trained, night, limits, no phone", () => {
    expect(nudgeRefusal(ok)).toBeNull();
    expect(nudgeRefusal({ ...ok, friend: false })).toBe("notFriend");
    expect(nudgeRefusal({ ...ok, self: true })).toBe("notFriend");
    expect(nudgeRefusal({ ...ok, blocked: true })).toBe("notFriend");
    expect(nudgeRefusal({ ...ok, trained: true })).toBe("trained");
    expect(nudgeRefusal({ ...ok, night: true })).toBe("night");
    expect(nudgeRefusal({ ...ok, sentToday: NUDGES_SENT_PER_DAY })).toBe("tooMany");
    expect(nudgeRefusal({ ...ok, receivedToday: NUDGES_RECEIVED_PER_DAY })).toBe("full");
    expect(nudgeRefusal({ ...ok, hasDevice: false })).toBe("off");
  });

  it("is one push under Friends, keyed per sender per day, with clean words", () => {
    const n = nudgeNotice({ first: "Diego", fromId: "x", nyDate: "2026-12-27", to: "y" });
    expect(n.title).toBe("Diego nudged you");
    expect(n.key).toBe("nudge:x:2026-12-27");
    expect(n.push).toBe(true);
    expect(n.bell).toBe(false);
    expect(KIND_TOPIC.nudge).toBe("friends");
    expect(noticeProblems(n)).toEqual([]);
    expect(nudgeBodies("Diego")).toContain(n.body);
  });

  it("never says what the friend did not do", () => {
    const all = [...nudgeBodies("Diego"), ...Object.values(NUDGE_WORDS), nudgeAlreadyLine("Diego")].join(" ").toLowerCase();
    expect(all).not.toMatch(/haven't trained|didn't train|missed|lazy|slacking|\bthey\b|\bthem\b/);
  });

  it("claims in the free notices ledger, one per sender a day", () => {
    expect(nudgeRef("abc")).toBe("nudge:abc");
    const src = readFileSync("lib/elite/nudge-server.ts", "utf8");
    expect(src).toContain('kind: "friend_post", ny_date: today, ref: nudgeRef(me)');
    expect(src).toContain("isQuietTime");
  });

  it("is on the Week tab and a friend's profile in the app", () => {
    expect(readFileSync("mobile/app/(free)/my-week.tsx", "utf8")).toContain("<NudgeCard />");
    expect(readFileSync("mobile/app/player/[id].tsx", "utf8")).toContain("<NudgeButton");
  });
});
