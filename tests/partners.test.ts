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
    expect(PARTNER_WORDS.rules.join(" ")).toContain("One code per player");
    expect(JSON.stringify(PARTNER_WORDS)).not.toContain("18 or older");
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

// A partner makes their own code (Dec 3 2026): the simplest form, instant.
import { cleanPartnerSignup, partnerBioLine, suggestCode } from "@/lib/elite/partners";
import { readFileSync } from "node:fs";

describe("a partner makes their own code", () => {
  const ok = { name: "Coach Mike", email: "Mike@Example.com ", code: "mike10", adult: true };
  it("takes name, email, code and the agree box, nothing else", () => {
    expect(cleanPartnerSignup(ok)).toEqual({ ok: true, name: "Coach Mike", email: "mike@example.com", code: "MIKE10" });
    expect(cleanPartnerSignup({ ...ok, adult: false })).toEqual({ ok: false, error: "Tick the box to agree to the rules." });
    expect(cleanPartnerSignup({ ...ok, email: "nope" }).ok).toBe(false);
    expect(cleanPartnerSignup({ ...ok, code: "a b" }).ok).toBe(false);
    expect(cleanPartnerSignup({ ...ok, name: "M" }).ok).toBe(false);
  });
  it("keeps Strive's own names for Strive", () => {
    expect(cleanPartnerSignup({ ...ok, code: "STRIVE10" })).toEqual({ ok: false, error: "That code is taken. Pick another." });
    expect(cleanPartnerSignup({ ...ok, code: "COACHYINKA" }).ok).toBe(false);
  });
  it("suggests a code from the name and writes the bio line", () => {
    expect(suggestCode("Coach Mike Jones")).toBe("COACHMIKE");
    expect(partnerBioLine("MIKE", "https://thestriveapp.com/a/MIKE")).toBe("10% off Strive Elite with my code MIKE: thestriveapp.com/a/MIKE");
  });
  it("makes the code live at once, one per email, and tells the coaches", () => {
    const src = readFileSync("lib/elite/partner-actions.ts", "utf8");
    expect(src).toContain("active: true");
    expect(src).toContain('.eq("email", form.email)');
    expect(src).toContain("textCoaches(");
    expect(src).toContain("rateLimit(");
  });
  it("asks nothing about who the partner is", () => {
    const form = readFileSync("components/elite/PartnerForm.tsx", "utf8");
    expect(form).not.toMatch(/kind|Instagram handle|coach or creator/i);
  });
});
