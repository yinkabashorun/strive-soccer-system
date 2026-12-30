import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { CLUB_INVITE_LINE, INVITE_LINE, invitePreview, invitePreviewImage } from "@/lib/elite/invite-preview";

// Nov 30 2026 (Coach Yinka, with his own invite in iMessage previewing as the
// website's old "Premium Player Development" card): an invite link previews
// as the invite itself.
const root = path.resolve(__dirname, "..");
const read = (f: string) => readFileSync(path.join(root, f), "utf8");

describe("an invite link's preview", () => {
  it("says who sent it, or which club; a friend's card shows no code (Dec 30 2026)", () => {
    expect(invitePreview({ kind: "friend", first: "Marcus" }, "NZTSH383")).toEqual({
      title: "Marcus invited you to Strive Soccer",
      head: "Marcus invited you",
      description: INVITE_LINE,
      code: null,
    });
    // a crew's card keeps its code to type in Crews
    expect(invitePreview({ kind: "club", name: "Renegados FC" }, "CATH2345").code).toBe("CATH2345");
    expect(invitePreview({ kind: "club", name: "Renegados FC" }, "CATH2345").title).toBe("Join Renegados FC on Strive Soccer");
    // fewer than 4 players: a new club; 4 or more: how many are on it
    expect(invitePreview({ kind: "club", name: "Renegados FC", players: 3 }, "CATH2345").description).toBe(CLUB_INVITE_LINE);
    expect(invitePreview({ kind: "club", name: "Renegados FC" }, "CATH2345").description).toBe(CLUB_INVITE_LINE);
    expect(invitePreview({ kind: "club", name: "Renegados FC", players: 4 }, "CATH2345").description).toBe("4 players are already on it.");
    expect(invitePreview({ kind: "club", name: "Renegados FC", players: 12 }, "CATH2345").description).toBe("12 players are already on it.");
    // a code nobody owns says nothing about anyone, and shows no code
    expect(invitePreview(null, "XXXX").code).toBeNull();
    expect(INVITE_LINE).not.toMatch(/premium|development|coaching/i);
  });

  it("the picture's address carries only the code", () => {
    expect(invitePreviewImage({ ref: "NZTSH383", club: null })).toBe("/api/og/invite?ref=NZTSH383");
    expect(invitePreviewImage({ ref: null, club: "CATH2345" })).toBe("/api/og/invite?club=CATH2345");
    expect(invitePreviewImage({ ref: null, club: null })).toBe("/api/og/invite");
  });

  it("the join page and the picture use the same words, and only a first name", () => {
    const page = read("app/(join)/join/page.tsx");
    expect(page).toContain("export async function generateMetadata(");
    expect(page).toContain("return linkMetadata(p, invitePreviewImage({ ref, club }));");
    expect(read("lib/elite/link-preview.ts")).toContain('twitter: { card: "summary_large_image" as const');
    const route = read("app/api/og/invite/route.tsx") + read("lib/elite/og-picture.tsx");
    expect(route).toContain("invitePreview(");
    expect(route).toContain("cleanReferralCode(") ;
    expect(route).toContain("cleanClubCode(");
    expect(route).toContain("width: 1200,");
    expect(route).toContain("height: 630,");
    // the card may carry the club's logo, never a player's photo or full name
    expect(route).not.toMatch(/avatar|full_name|last/i);
    expect(read("app/api/og/invite/route.tsx")).toContain('landing?.kind === "club"\n        ? (() =>');
    expect(read("app/api/og/invite/route.tsx")).not.toMatch(/kind === "friend"[^\n]*photo/);
  });
});
