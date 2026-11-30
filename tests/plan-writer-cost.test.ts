import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { planCacheSystem, usageLine } from "@/lib/elite/ai-coach";

// Nov 29 2026, Coach Yinka: "structure the training so it doesnt become
// super expensive as the app scales". The plan writer's cost per member
// stays flat as the member count grows (lib/elite/ai-coach.ts, the COST
// comment above buildSystem).
const src = readFileSync("lib/elite/ai-coach.ts", "utf8");

describe("the plan writer stays cheap as the app grows", () => {
  it("the shared part is one system block marked for the prompt cache", () => {
    const blocks = planCacheSystem("the methodology and the drill bank");
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ type: "text", text: "the methodology and the drill bank", cache_control: { type: "ephemeral" } });
    expect(src).toContain("system: planCacheSystem(buildSystem(bank, n)),");
  });

  it("nothing about one player is in the cached part: the system prompt takes only the bank and the session count", () => {
    expect(src).toMatch(/const buildSystem = \(bank: Drill\[\] \| undefined, n: number\) =>/);
    // the player, the notes and the player's hard rules travel in the user message
    expect(src).toMatch(/const userMsg = `\$\{context\}\$\{memoryBlock\}\$\{templateBlock\}\$\{strengthBlock\}\$\{programBlock\}/);
    expect(src).toContain('messages: [{ role: "user", content: userMsg }]');
  });

  it("the model writes only the player's own parts: a drill is its title, sets and minutes", () => {
    expect(src).toContain('"drills": [ { "title": "the bank title, character for character", "reps":');
    expect(src).not.toMatch(/"exercise": "Setup first/);
    expect(src).not.toMatch(/"notes": "2-3 key cues/);
    // the setup and cues come from the bank (bank-conform.ts fromBank)
    expect(readFileSync("lib/elite/bank-conform.ts", "utf8")).toContain("exercise: d.how,");
  });

  it("every call logs what it cost, cached and not", () => {
    expect(usageLine({ input_tokens: 1200, cache_creation_input_tokens: 0, cache_read_input_tokens: 9800, output_tokens: 1450 })).toBe(
      "in 1200 (cache write 0, cache read 9800) out 1450"
    );
    expect(usageLine(undefined)).toBe("in 0 (cache write 0, cache read 0) out 0");
    expect(src).toContain("console.log(`[strive-ai] usage ${usageLine(res.usage)}`);");
  });
});
