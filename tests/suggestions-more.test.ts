import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  SUGGESTIONS_MAX,
  activeReason,
  addAllLabel,
  dailyOrder,
  isNewAccount,
  rankSuggestions,
  type SuggestionCandidate,
  type SuggestionFacts,
} from "@/lib/elite/suggestions";

// Dec 26 2026 (Coach Yinka): "after i click add it shows i request but if i
// click off and then go back it says add again", "the suggested list needs to
// be like infinite and easy to refresh", the add button "not instagram level".
const read = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8");

const facts: SuggestionFacts = { viewerId: "me", friendIds: new Set(), pendingIds: new Set(["asked"]), blockedIds: new Set(), hiddenIds: new Set() };
const base = (id: string, more: Partial<SuggestionCandidate> = {}): SuggestionCandidate => ({
  id,
  role: "player",
  freeApp: true,
  discoverable: true,
  contact: false,
  mutual: [],
  club: null,
  near: false,
  topRank: null,
  weekMinutes: 0,
  ...more,
});

describe("the list goes on past the people in common", () => {
  it("anyone on the app is suggested, after the ones with something in common", () => {
    const ranked = rankSuggestions(
      [base("z", { anyone: true, order: 5 }), base("n", { anyone: true, fresh: true }), base("a", { anyone: true, weekMinutes: 130 }), base("m", { mutual: ["Diego"] })],
      facts
    );
    expect(ranked.map((r) => r.id)).toEqual(["m", "a", "n", "z"]);
    expect(ranked.map((r) => r.line)).toEqual(["Friends with Diego", "Trained 2h 10m this week", "New on Strive Soccer", "Trains on Strive Soccer"]);
  });
  it("someone already asked, a friend or nobody on the app is never suggested", () => {
    expect(rankSuggestions([base("asked", { anyone: true }), base("x")], facts)).toEqual([]);
  });
  it("is long enough to keep scrolling", () => {
    expect(SUGGESTIONS_MAX).toBeGreaterThanOrEqual(1000);
  });
  it("everyone else comes in an order that holds all day and changes tomorrow", () => {
    expect(dailyOrder("a", "2026-12-26")).toBe(dailyOrder("a", "2026-12-26"));
    const today = ["a", "b", "c", "d", "e"].sort((x, y) => dailyOrder(x, "2026-12-26") - dailyOrder(y, "2026-12-26")).join("");
    const tomorrow = ["a", "b", "c", "d", "e"].sort((x, y) => dailyOrder(x, "2026-12-27") - dailyOrder(y, "2026-12-27")).join("");
    expect(today).not.toBe(tomorrow);
  });
  it("the words", () => {
    expect(activeReason(45)).toBe("Trained 45m this week");
    expect(activeReason(120)).toBe("Trained 2h this week");
    expect(addAllLabel(6)).toBe("Add all 6");
    const now = Date.parse("2026-12-26T12:00:00Z");
    expect(isNewAccount("2026-12-20T12:00:00Z", now)).toBe(true);
    expect(isNewAccount("2026-11-20T12:00:00Z", now)).toBe(false);
    expect(isNewAccount(null, now)).toBe(false);
  });
  it("the server reads everyone on the app and this week's minutes", () => {
    const s = read("lib/elite/suggestions-server.ts");
    expect(s).toContain("everyoneOnApp(admin)");
    expect(s).toContain("weekMinutesOf(today)");
  });
});

describe("Requested stays Requested", () => {
  it("every Add the server took is kept for the app's life and every Add button reads it", () => {
    const pill = read("mobile/src/AddFriendPill.tsx");
    expect(pill).toContain("useRequested(id)");
    expect(pill).toContain("noteFriendAnswer(id, res.relation)");
    // search, a profile and Add all note it the same way
    expect(read("mobile/app/search.tsx")).toContain("noteFriendAnswer(id, res.relation)");
    expect(read("mobile/app/player/[id].tsx")).toContain("noteFriendAnswer(p.id, res.relation)");
    expect(read("mobile/app/friend/suggested.tsx")).toContain("noteFriendAnswer(x.id, res.relation)");
    const api = read("mobile/src/api/suggestions.ts");
    expect(api).toContain("export function markSuggestionRequested");
  });
});

describe("Add friends, one screen", () => {
  it("search, four tiles, Add all, pull to refresh and the end of the list", () => {
    const hub = read("mobile/app/friend/suggested.tsx");
    expect(hub).toContain('router.push("/search")');
    expect(hub).toContain("<RefreshControl");
    expect(hub).toContain("addAllLabel(item.addAll.length)");
    expect(hub).toContain("SUGGESTIONS_END");
    expect(read("mobile/app/(free)/friends.tsx")).toContain('router.push("/friend/suggested")');
  });
});
