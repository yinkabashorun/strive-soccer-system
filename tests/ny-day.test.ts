import { describe, expect, it } from "vitest";
import { nyDayOf, nyToday } from "@/lib/elite/time";
import { birthYears } from "@/lib/elite/tracker";

// Dec 7 2026: a player's join screen showed "NaN" for every birth year.
// The date was read from a locale's own format ("en-CA"), which some
// iPhones do not write as YYYY-MM-DD. Dates are built from their parts now.
describe("New York dates never depend on a locale's date format", () => {
  it("builds YYYY-MM-DD in New York time", () => {
    expect(nyDayOf(new Date("2026-12-07T04:59:00Z"))).toBe("2026-12-06");
    expect(nyDayOf(new Date("2026-12-07T05:00:00Z"))).toBe("2026-12-07");
    expect(nyDayOf(new Date("2026-07-04T12:00:00Z"))).toBe("2026-07-04");
    expect(nyToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it("the join screen's years are always real years", () => {
    expect(birthYears("2026-12-07")[0]).toBe(2021);
    for (const bad of ["12/7/2026", "", "NaN"]) {
      const y = birthYears(bad);
      expect(y.every((n) => Number.isFinite(n) && n > 1900)).toBe(true);
    }
  });
  it("nothing reads a date out of toLocaleDateString(\"en-CA\")", async () => {
    const { execSync } = await import("node:child_process");
    const hits = execSync(`grep -rln 'toLocaleDateString("en-CA"' lib components app mobile/src mobile/app --include=*.ts --include=*.tsx || true`).toString().trim();
    expect(hits).toBe("");
  });
});
