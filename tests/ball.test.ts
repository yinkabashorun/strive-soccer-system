import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  BALLS_RECEIVED_PER_DAY,
  BALL_WORDS,
  hasItNowLine,
  ballBodies,
  ballRef,
  chainLine,
  chainSize,
  passRefusal,
  passable,
  passerOfRef,
  chainOrder,
  chainWindow,
  chainPeopleOf,
  chainAfterPass,
  passToLabel,
  hasBallHead,
  passedFromLine,
  CHAIN_SHOWN,
} from "@/lib/elite/ball";
import { KIND_TOPIC, ballPassNotice, noticeProblems, pushTextProblems } from "@/lib/elite/notices";

const ok = { self: false, friend: true, blocked: false, iTrained: true, passedToday: 0, theyTrained: false, receivedToday: 0, hasDevice: true };

describe("pass the ball", () => {
  it("is passed only to friends who haven't trained today, never across a block", () => {
    expect(passable({ friends: ["a", "b", "c"], blocked: new Set(["b"]), trainedToday: new Set(["c"]) })).toEqual(["a"]);
  });

  it("refuses in order: friend, post first, one a day, they trained, full, no phone (never at night)", () => {
    expect(passRefusal(ok)).toBeNull();
    expect(passRefusal({ ...ok, friend: false })).toBe("notFriend");
    expect(passRefusal({ ...ok, self: true })).toBe("notFriend");
    expect(passRefusal({ ...ok, blocked: true })).toBe("notFriend");
    expect(passRefusal({ ...ok, iTrained: false })).toBe("postFirst");
    expect(passRefusal({ ...ok, passedToday: 1 })).toBe("already");
    expect(passRefusal({ ...ok, theyTrained: true })).toBe("trained");
    expect(passRefusal({ ...ok, receivedToday: BALLS_RECEIVED_PER_DAY })).toBe("full");
    expect(passRefusal({ ...ok, hasDevice: false })).toBe("off");
  });

  it("counts the chain both ways, each player once, loops ignored", () => {
    // a -> b -> me -> c -> d
    const back = new Map([["me", "b"], ["b", "a"], ["c", "me"], ["d", "c"]]);
    const forward = new Map([["a", "b"], ["b", "me"], ["me", "c"], ["c", "d"]]);
    expect(chainSize("me", back, forward)).toBe(5);
    expect(chainSize("x", new Map(), new Map())).toBe(1);
    expect(chainSize("me", new Map([["me", "a"], ["a", "me"]]), new Map())).toBe(2);
    expect(chainLine(2)).toBeNull();
    expect(chainLine(5)).toBe("The ball has gone through 5 friends today.");
  });

  it("is one push under Friends, keyed per passer per day, with clean words", () => {
    const n = ballPassNotice({ first: "Diego", fromId: "x", nyDate: "2026-12-27", to: "y" });
    expect(n.title).toBe("Diego passed you the ball");
    expect(n.key).toBe("ball:x:2026-12-27");
    expect(n.push).toBe(true);
    expect(n.bell).toBe(false);
    expect(KIND_TOPIC.ball_pass).toBe("friends");
    expect(noticeProblems(n)).toEqual([]);
    expect(ballBodies()).toContain(n.body);
    for (const body of ballBodies()) expect(pushTextProblems({ title: n.title, body }), body).toEqual([]);
    expect(ballBodies().join(" ").toLowerCase()).not.toMatch(/haven't|didn't|missed|lazy|\bthey\b|\bthem\b/);
    expect(Object.values(BALL_WORDS).join(" ")).not.toMatch(/\bthey\b|\bthem\b|\btheir\b|—/);
  });

  it("claims in the free notices ledger, the passer in the ref", () => {
    expect(ballRef("abc")).toBe("ball:abc");
    expect(passerOfRef("ball:abc")).toBe("abc");
    expect(passerOfRef("passed")).toBeNull();
    const src = readFileSync("lib/elite/ball-server.ts", "utf8");
    expect(src).toContain('kind: "friend_post", ny_date: today, ref: ballRef(me)');
    // Coach Yinka, Dec 28 2026 ("who gaf"): no night refusal for the ball
    expect(src).not.toContain("isQuietTime");
    expect(Object.keys(BALL_WORDS)).not.toContain("night");
  });

  it("sits on the Friends tab", () => {
    expect(readFileSync("mobile/app/(free)/friends.tsx", "utf8")).toContain("<BallCard />");
  });
});

// THE PROMPT AFTER EVERY SESSION (Dec 27 2026): after the moment a post goes
// up, and after a finished session for a player with friends in the app,
// before the feed or Home.
describe("pass the ball after every session", () => {
  const read = (p: string) => readFileSync(p, "utf8");
  it("both post screens show it after the moment, before the ask and the feed", () => {
    const post = read("mobile/app/post.tsx");
    expect(post.match(/<PassBallScreen/g)?.length).toBe(2);
    // a kid account (kid mode, 116) has no friends to pass to: straight on
    expect(post.match(/onDone=\{\(\) => \(me\.data\?\.kid === true \? toFeed\(\) : setPassing\(true\)\)\}/g)?.length).toBe(2);
  });
  it("a finished session asks before Home, for a player with friends", () => {
    const s = read("mobile/app/session/[n].tsx");
    expect(s).toContain('if (phase === "pass") return <PassBallScreen');
    expect(s).toMatch(/hasTrain\(me\.data\?\.state\)\) setPhase\("pass"\)/);
  });
  it("moves straight on when there is nobody to pass to", () => {
    const b = read("mobile/src/Ball.tsx");
    expect(b).toMatch(/b\.canPass && !b\.passedTo && b\.friends\.length > 0\) \{\s*setView\(b\);[\s\S]{0,140}\} else leave\(\)/);
    expect(b).toContain(".catch(() => live && leave())");
  });
  it("its words name the person", () => {
    for (const w of [BALL_WORDS.promptHead, BALL_WORDS.promptLine, hasItNowLine("Kai")]) expect(w).not.toMatch(/\b(they|them|their)\b/i);
  });
});

// THE ELITE PASS (Dec 28 2026): the chain as faces, only reachable friends,
// a pick before a pass, the drawn ball.
describe("pass the ball, the elite pass", () => {
  const read = (p: string) => readFileSync(p, "utf8");
  it("orders the chain from the first passer to the holder, marks you and the holder", () => {
    const back = new Map([["me", "b"], ["b", "a"], ["c", "me"], ["d", "c"]]);
    const forward = new Map([["a", "b"], ["b", "me"], ["me", "c"], ["c", "d"]]);
    expect(chainOrder("me", back, forward)).toEqual(["a", "b", "me", "c", "d"]);
    expect(chainOrder("x", new Map(), new Map())).toEqual(["x"]);
    const faces = new Map(["a", "b", "me", "c", "d"].map((id) => [id, { id, name: `${id.toUpperCase()} Z.`, photo: null }]));
    const people = chainPeopleOf(["a", "b", "me", "c", "d"], "me", faces);
    expect(people.map((p) => [p.id, p.you, p.holder])).toEqual([
      ["a", false, false],
      ["b", false, false],
      ["me", true, false],
      ["c", false, false],
      ["d", false, true],
    ]);
    expect(chainPeopleOf(["me"], "me", faces)).toEqual([]);
  });
  it("draws at most CHAIN_SHOWN faces, ending on the holder or keeping you in view", () => {
    const ids = Array.from({ length: 30 }, (_, i) => `p${i}`);
    expect(chainWindow(ids, "p25")).toHaveLength(CHAIN_SHOWN);
    expect(chainWindow(ids, "p25").at(-1)).toBe("p29");
    expect(chainWindow(ids, "p2")).toContain("p2");
    expect(chainWindow(["a", "b"], "a")).toEqual(["a", "b"]);
  });
  it("adds the new holder after a pass on the phone", () => {
    const me = { id: "me", name: "Marcus B.", photo: null };
    const kai = { id: "k", name: "Kai M.", photo: null };
    expect(chainAfterPass([], me, kai).map((p) => [p.id, p.you, p.holder])).toEqual([
      ["me", true, false],
      ["k", false, true],
    ]);
  });
  it("lists only friends who can get the push, in a batched read", () => {
    const src = read("lib/elite/ball-server.ts");
    expect(src).toMatch(/export async function reachable/);
    expect(src).toMatch(/elite_push_subscriptions"\)\.select\("profile_id"\)\.in\(/);
    expect(src).toMatch(/elite_native_push_tokens"\)\.select\("profile_id"\)\.in\(/);
    expect(src).toMatch(/elite_profiles"\)\.select\("id, notify_off"\)\.in\(/);
    expect(src).toContain("list = reach ? open.filter((id) => reach.has(id)) : []");
    expect(src).toContain("chainPeople: chainPeopleOf(chainIds, me, known)");
  });
  it("a tap only picks a face; the big button passes", () => {
    const b = read("mobile/src/Ball.tsx");
    expect(b).toContain("onPress={() => pick(f.id)}");
    expect(b).toContain("label={first ? passToLabel(first) : BALL_WORDS.pickFirst} disabled={!to}");
    expect(b).toContain("<SoccerBall");
    expect(b).not.toMatch(/lit=\{false\}/);
    expect(read("mobile/app/ball.tsx")).toContain("preselect=");
    expect(read("mobile/src/SoccerBall.tsx")).toContain("Polygon");
  });
  it("its words are plain: no em dash, no they, them or their", () => {
    const words = [...Object.values(BALL_WORDS), passToLabel("Kai"), hasBallHead("Kai"), passedFromLine("Diego")].join(" ");
    expect(words).not.toMatch(/\u2014|\u2013/);
    expect(words).not.toMatch(/\b(they|them|their)\b/i);
    expect(passToLabel("Kai")).toBe("Pass to Kai");
    expect(hasBallHead("Kai")).toBe("Kai has the ball");
  });
});
