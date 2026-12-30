import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CHECKOUT_PRODUCT_NAME, PRO_PRODUCT_NAME } from "@/lib/elite/pro";
import { TIER_LABEL, tierChip } from "@/lib/elite/tiers";
import { cardTierLabel } from "@/lib/elite/experience";

// THE PAID MEMBERSHIP IS STRIVE ELITE (Dec 30 2026). It was "Strive Pro"
// (tier "pro" in the code, unchanged). The old coaching membership (tier
// "elite") is now "Strive Coaching". Only the words people see changed.
const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

describe("the paid membership's name", () => {
  it("is Strive Elite everywhere it is named, and the coaching membership is Strive Coaching", () => {
    expect(PRO_PRODUCT_NAME).toBe("Strive Elite");
    expect(CHECKOUT_PRODUCT_NAME).toBe(PRO_PRODUCT_NAME);
    expect(TIER_LABEL.pro).toBe("Strive Elite");
    expect(TIER_LABEL.elite).toBe("Strive Coaching");
    expect(tierChip("pro")).toBe("Elite");
    expect(cardTierLabel("pro")).toBe("Elite");
    expect(cardTierLabel("elite")).toBe("Coaching");
  });

  it("never says Strive Pro anywhere in the website, the app or their tests", () => {
    const dirs = ["app", "lib", "components", "mobile/app", "mobile/src", "tests", "mobile/tests"];
    // a comment may still name the old name, as history; nothing else may
    const hits = execSync(`grep -rn "Strive Pro\\|STRIVE PRO" ${dirs.join(" ")} || true`, { cwd: root })
      .toString()
      .trim()
      .split("\n")
      .filter(Boolean)
      .filter((l) => !l.startsWith("tests/elite-rename.test.ts:"))
      .filter((l) => !/^[^:]+:\d+:\s*(\/\/|\*|\/\*)/.test(l));
    expect(hits).toEqual([]);
  });

  it("/elite opens the membership's page, which stays at /pro", () => {
    const config = read("next.config.js");
    expect(config).toContain('source: "/elite", destination: "/pro"');
    expect(config).toContain('source: "/elite/join", destination: "/pro/join"');
  });
});
