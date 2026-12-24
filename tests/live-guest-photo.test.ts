import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { guestPhotoPath, guestStorageKey, isGuestPhotoFile } from "@/lib/elite/live-guest-photo";
import { cleanOwnPhoto, OWN_PHOTO } from "@/lib/elite/live-call";

const ID = "3f2b8c1e-9a4d-4b7e-8c21-5d6e7f8a9b0c";

describe("the Sunday Live guest photo from the coach's phone", () => {
  it("is kept as a path on our own site that the 107 check and every reader take", () => {
    const path = guestPhotoPath(ID);
    expect(path).toBe(`/live-guests/${ID}.jpg`);
    expect(OWN_PHOTO.test(path!)).toBe(true);
    expect(cleanOwnPhoto(path)).toBe(path);
  });

  it("names only a file the upload makes", () => {
    expect(isGuestPhotoFile(`${ID}.jpg`)).toBe(true);
    for (const bad of ["../x.jpg", `${ID}.png`, "a.jpg", `${ID}.jpg/x`, ""]) expect(guestStorageKey(bad)).toBeNull();
    expect(guestStorageKey(`${ID}.jpg`)).toBe(`live-guests/${ID}.jpg`);
  });

  it("the upload is for coaches and cleans the JPEG before storing it", () => {
    const src = readFileSync("lib/elite/live-call-actions.ts", "utf8");
    const fn = src.slice(src.indexOf("export async function uploadGuestPhoto"));
    expect(fn).toMatch(/requireCoach\(\)/);
    expect(fn).toMatch(/cleanJpeg\(/);
    expect(fn.indexOf("cleanJpeg(")).toBeLessThan(fn.indexOf(".upload("));
  });

  it("the coach form adds the photo from the phone, never a typed path", () => {
    const src = readFileSync("components/elite/LiveCallAdmin.tsx", "utf8");
    expect(src).toMatch(/type="file"/);
    expect(src).toMatch(/uploadGuestPhoto/);
    expect(src).not.toMatch(/placeholder="\/courses/);
  });
});
