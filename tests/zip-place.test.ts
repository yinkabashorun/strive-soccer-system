import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { placeName, zipPlace } from "@/lib/elite/zip-place";
import { lookupZip } from "@/lib/elite/suggestions-server";
import { ZIP_UNKNOWN } from "@/lib/elite/suggestions";

// Only real zip codes, with their town (Coach Yinka, Dec 25 2026).
describe("real zip codes", () => {
  it("knows a real zip, its town, state and map point", () => {
    const p = zipPlace("20155");
    expect(p && placeName(p)).toBe("Gainesville, VA");
    expect(p!.lat).toBeCloseTo(38.8157, 3);
    expect(placeName(zipPlace("21228")!)).toBe("Catonsville, MD");
    expect(placeName(zipPlace("10001")!)).toBe("New York, NY");
  });
  it("refuses a made-up or broken zip", () => {
    expect(zipPlace("00000")).toBeNull();
    expect(zipPlace("99999")).toBeNull();
    expect(zipPlace("2015")).toBeNull();
    expect(zipPlace(null)).toBeNull();
  });
  it("the lookup answers a town, or null for a zip that is not real", () => {
    expect(lookupZip("20155")).toEqual({ zip: "20155", place: "Gainesville, VA" });
    expect(lookupZip("00000")).toEqual({ zip: "00000", place: null });
    expect(lookupZip("abc")).toBeNull();
  });
  it("covers the whole country", () => {
    const table = JSON.parse(readFileSync("lib/elite/zip-data/us-zips.json", "utf8")) as Record<string, string>;
    expect(Object.keys(table).length).toBeGreaterThan(40000);
  });
  it("saving a zip that is not real is refused with its own words", () => {
    const server = readFileSync("lib/elite/suggestions-server.ts", "utf8");
    expect(server).toMatch(/!zipPlace\(zip\)/);
    expect(server).toMatch(/"unknown_zip"/);
    expect(readFileSync("app/api/app/free/zip/route.ts", "utf8")).toMatch(/ZIP_UNKNOWN/);
    expect(ZIP_UNKNOWN).toMatch(/couldn't find that zip code/);
  });
  it("the phone shows the town and only saves a real zip", () => {
    const sheet = readFileSync("mobile/app/friend/zip.tsx", "utf8");
    expect(sheet).toMatch(/ZipCheckLine/);
    expect(sheet).toMatch(/disabled=\{!zipSavable\(check\.state\)\}/);
    const join = readFileSync("mobile/app/join/[step].tsx", "utf8");
    expect(join).toMatch(/zipCheck\.state === "unknown"\) return setError\(ZIP_UNKNOWN\)/);
  });
  it("the zip table never ships to a phone or a browser", () => {
    const lib = readFileSync("lib/elite/zip-place.ts", "utf8");
    expect(lib).toMatch(/Server only/);
    for (const f of ["mobile/src/ZipCheck.tsx", "mobile/src/api/suggestions.ts"]) expect(readFileSync(f, "utf8")).not.toMatch(/us-zips|lib\/elite\/zip-place|@\/lib/);
  });
});
