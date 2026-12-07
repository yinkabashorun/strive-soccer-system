import { describe, expect, it } from "vitest";
import { FIVE_V_FIVE, dayOf, ghlFormId, lastDayBefore, money, phaseAt, priceAt, registerTarget } from "@/lib/events/five-v-five";

const at = (iso: string) => Date.parse(iso);

describe("5v5 pricing", () => {
  it("early bird is $450 up to the last second of Dec 4 ET", () => {
    expect(priceAt(at("2026-11-19T15:00:00Z"))).toBe(450);
    expect(priceAt(at("2026-12-05T04:59:59Z"))).toBe(450); // 11:59:59pm EST Dec 4
  });
  it("$550 from midnight Dec 5 ET", () => {
    expect(FIVE_V_FIVE.earlyBirdEndsIso).toBe("2026-12-05T05:00:00.000Z");
    expect(priceAt(at("2026-12-05T05:00:00Z"))).toBe(550);
    expect(priceAt(at("2026-12-11T04:59:59Z"))).toBe(550); // last second of Dec 10
  });
  it("closes when Dec 6 starts in New York", () => {
    expect(phaseAt(at("2026-12-11T05:00:00Z"))).toBe("closed");
    expect(priceAt(at("2026-12-21T15:00:00Z"))).toBeNull();
    expect(registerTarget(at("2026-12-11T05:00:00Z"))).toBeNull();
  });
  it("labels the deadlines in New York days", () => {
    expect(lastDayBefore(FIVE_V_FIVE.earlyBirdEndsIso)).toBe("Friday, Dec 4");
    expect(dayOf(FIVE_V_FIVE.earlyBirdEndsIso)).toBe("Dec 5");
    expect(lastDayBefore(FIVE_V_FIVE.registrationClosesIso)).toBe("Thursday, Dec 10");
  });
  it("sends teams to the Google Form, the DM until it is set, nothing when closed", () => {
    const now = at("2026-11-19T15:00:00Z");
    expect(registerTarget(now, "")).toEqual({ href: FIVE_V_FIVE.instagramDm, kind: "dm" });
    expect(registerTarget(now, "https://forms.gle/abc123")).toEqual({ href: "https://forms.gle/abc123", kind: "form" });
    expect(registerTarget(now, "https://docs.google.com/forms/d/e/x/viewform")?.kind).toBe("form");
    expect(registerTarget(now, "javascript:alert(1)")?.kind).toBe("dm");
    expect(registerTarget(now, "https://evil.example/forms.gle/x")?.kind).toBe("dm");
    expect(registerTarget(at("2026-12-11T05:00:00Z"), "https://forms.gle/abc123")).toBeNull();
  });
  it("embeds the GHL form on the page", () => {
    const now = at("2026-11-19T15:00:00Z");
    const ghl = "https://api.leadconnectorhq.com/widget/form/lHiFBnSdihwHaGDbeOBO";
    expect(registerTarget(now, ghl)).toEqual({ href: "#register", kind: "embed" });
    expect(ghlFormId(ghl)).toBe("lHiFBnSdihwHaGDbeOBO");
    expect(ghlFormId("https://api.leadconnectorhq.com/widget/form/x/../y")).toBeNull();
    expect(registerTarget(now, "https://api.leadconnectorhq.com/widget/form/a?b=1")?.kind).toBe("dm");
    expect(registerTarget(now)?.kind).toBe("embed"); // the live config
  });
  it("formats money", () => {
    expect(money(3000)).toBe("$3,000");
  });
});

describe("the 5v5 page facts (Coach Yinka, Nov 28)", () => {
  it("carries the venue, the per-player price and last year's champions", async () => {
    const { FIVE_V_FIVE, money } = await import("@/lib/events/five-v-five");
    expect(FIVE_V_FIVE.venue).toBe("SoFive Rockville, MD");
    expect(FIVE_V_FIVE.shortDate).toBe("Sat, Dec 19");
    expect(FIVE_V_FIVE.time).toBe("3 to 8 PM");
    expect(money(FIVE_V_FIVE.earlyBird / FIVE_V_FIVE.rosterMax)).toBe("$45");
    expect(FIVE_V_FIVE.lastChampions).toBe("Broke Ballers FC");
    expect(money(FIVE_V_FIVE.lastPrize)).toBe("$700");
  });
  it("never states a team count on the page", async () => {
    const fs = await import("node:fs");
    const src = fs.readFileSync("components/events/FiveVFiveLanding.tsx", "utf8");
    expect(src).not.toMatch(/E\.teams/);
  });
});
