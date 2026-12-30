import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SQUAD_REWARD_ON, buildSquad, squadCard } from "@/lib/elite/squad-pass";

// Dec 26 2026, Coach Yinka: "just drop that part the whole friends = strive
// pro thing just drop it". Friends no longer earn Strive Elite.
describe("friends no longer earn Strive Elite", () => {
  it("is switched off", () => {
    expect(SQUAD_REWARD_ON).toBe(false);
  });

  it("counts no friend and sends no reminder", () => {
    const src = readFileSync("lib/elite/squad-pass-server.ts", "utf8");
    expect(src).toMatch(/countTeammate\(friendId: string\): Promise<void> \{\n  if \(!SQUAD_REWARD_ON\) return;/);
    expect(src).toContain("Promise<{ sent: number }> {\n  if (!SQUAD_REWARD_ON) return { sent: 0 };");
  });

  it("shows no card, unless a month earned before is still waiting to start", () => {
    const none = buildSquad({ trained: [], joined: [{ id: "a", name: "Kai" }], passes: [], runningUntil: null });
    expect(squadCard(none)).toBeUndefined();
    const waiting = buildSquad({ trained: [], joined: [], passes: [{ started: false, running: false }], runningUntil: null });
    const card = squadCard(waiting);
    expect(card?.ready).toBe(1);
    expect(card?.canEarnMore).toBe(false);
    expect(card?.slots).toEqual([]);
  });

  it("the feed and the website card go through squadCard", () => {
    expect(readFileSync("lib/elite/free-app-server.ts", "utf8")).toContain(".then(squadCard)");
    expect(readFileSync("app/(free)/log/page.tsx", "utf8")).toContain(".then(squadCard)");
  });
});
