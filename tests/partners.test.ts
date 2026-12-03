import { describe, expect, it } from "vitest";
import { money, partnerApplyMailto, partnerEarnings, PARTNER_WORDS } from "@/lib/elite/partners";
import { AFFILIATE_COMMISSION_CENTS } from "@/lib/elite/affiliate";

// The partners page shows the program's own numbers, never a promise.
describe("the partners page", () => {
  it("earns the fixed commission per player per month", () => {
    expect(AFFILIATE_COMMISSION_CENTS).toBe(725);
    expect(partnerEarnings(20)).toEqual({ month: "$145", year: "$1,740" });
    expect(partnerEarnings(10)).toEqual({ month: "$72.50", year: "$870" });
    expect(partnerEarnings(0).month).toBe("$0");
  });

  it("formats money plainly", () => {
    expect(money(36250)).toBe("$362.50");
    expect(money(870000)).toBe("$8,700");
  });

  it("states the price and the rule as the program runs", () => {
    expect(PARTNER_WORDS.title).toContain("$7.25");
    expect(PARTNER_WORDS.playerGets[0]).toContain("$26.10");
    expect(PARTNER_WORDS.rules.join(" ")).toContain("18 or older");
    expect(PARTNER_WORDS.calcNote).toContain("not a promise");
  });

  it("never writes a long dash or an exclamation mark", () => {
    const all = JSON.stringify(PARTNER_WORDS);
    expect(all).not.toMatch(/[—–!]/);
  });

  it("opens an email with the subject filled in", () => {
    expect(partnerApplyMailto()).toMatch(/^mailto:strivesoccerdevelop@gmail\.com\?subject=Strive%20Soccer%20partner/);
  });
});
