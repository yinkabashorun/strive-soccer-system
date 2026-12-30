import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { SITE_NAME, linkMetadata, linkPreview, linkPreviewImage } from "@/lib/elite/link-preview";

// EVERY SHARED LINK LOOKS LIKE THE APP (Coach Yinka, Dec 1 2026: "when
// sharing the strive pro link. it needs to have the same level display as
// it does in the app. and thats with sharing any link. also change the link
// names from strive elite to Strive Soccer").
const root = path.resolve(__dirname, "..");
const read = (f: string) => readFileSync(path.join(root, f), "utf8");

describe("what a shared link shows", () => {
  it("each kind has its own words and a real drill still, under the name Strive Soccer", () => {
    expect(SITE_NAME).toBe("Strive Soccer");
    expect(linkPreview("app").title).toBe("Strive Soccer");
    expect(linkPreview("pro").title).toBe("Strive Elite on Strive Soccer");
    expect(linkPreview("parent", "Marcus").title).toBe("Marcus asked for Strive Elite");
    expect(linkPreview("parent", null).title).toBe("Strive Elite on Strive Soccer");
    for (const k of ["app", "pro", "parent"] as const) {
      const p = linkPreview(k, "Marcus");
      const file = p.still.startsWith("og-") ? path.join(root, "public/og", `${p.still.slice(3)}.jpg`) : path.join(root, "public/drills/posters", `${p.still}.jpg`);
      expect(existsSync(file), p.still).toBe(true);
      // the membership may be named (Strive Elite), the app never is: it is Strive Soccer
      expect(JSON.stringify(p)).not.toMatch(/Strive Elite app|\$\d|—|\bAI\b|guarantee/);
    }
  });

  it("the parent link's picture names the player only by the code it carries", () => {
    expect(linkPreviewImage("parent", "ABC123")).toBe("/api/og/card?kind=parent&code=ABC123");
    expect(linkPreviewImage("pro", "ABC123")).toBe("/api/og/card?kind=pro");
    expect(linkPreviewImage("app")).toBe("/api/og/card?kind=app");
    const route = read("app/api/og/card/route.tsx");
    expect(route).toContain("cleanParentCode(");
    expect(route).not.toMatch(/photo|avatar|email/i);
  });

  it("the metadata carries the picture for iMessage and X, and the site's name", () => {
    const m = linkMetadata(linkPreview("pro"), linkPreviewImage("pro"));
    expect(m.openGraph.siteName).toBe("Strive Soccer");
    expect(m.openGraph.images[0]).toMatchObject({ url: "/api/og/card?kind=pro", width: 1200, height: 630 });
    expect(m.twitter.card).toBe("summary_large_image");
  });

  it("every page a player shares uses it: the site, Strive Elite, a parent's link, an invite", () => {
    expect(read("app/layout.tsx")).toContain('linkMetadata(SITE, linkPreviewImage("app"))');
    expect(read("app/(public)/pro/page.tsx")).toContain('linkMetadata(linkPreview("pro"), linkPreviewImage("pro"))');
    expect(read("app/(public)/pro/for/[code]/page.tsx")).toContain('linkMetadata(linkPreview("parent", first), linkPreviewImage("parent", code))');
    expect(read("app/(join)/join/page.tsx")).toContain("linkMetadata(p, invitePreviewImage({ ref, club }))");
    // one picture for all of them
    expect(read("app/api/og/invite/route.tsx")).toContain("ogPicture(");
    expect(read("app/api/og/card/route.tsx")).toContain("ogPicture(");
  });

  it("no page title uses Strive Elite as the site's name: only the membership's pages, the coaching offer's page and the 5v5 event", () => {
    const { execSync } = require("node:child_process") as typeof import("node:child_process");
    const hits = execSync(`grep -rln 'title.*Strive Elite' app --include=*.tsx || true`, { cwd: root }).toString().trim().split("\n").filter(Boolean);
    // the membership's own pages, and the Account page's Strive Elite section
    const membership = hits.filter((f) => /^app\/\(public\)\/pro\//.test(f) || f === "app/account/page.tsx");
    expect(hits.filter((f) => !membership.includes(f)).sort()).toEqual(["app/(public)/5v5/page.tsx", "app/(public)/demo/page.tsx"]);
  });
});

describe("the partners link card", () => {
  it("has its own words, not Strive Elite's", async () => {
    const { linkPreview, linkPreviewImage } = await import("@/lib/elite/link-preview");
    const p = linkPreview("partners");
    expect(p.head).toBe("Get paid $7.25 a month for every player you bring");
    expect(p.eyebrow).toBe("STRIVE PARTNERS");
    expect(p.description).toContain("10% off Strive Elite");
    expect(linkPreviewImage("partners")).toBe("/api/og/card?kind=partners");
    const fs = await import("node:fs");
    expect(fs.readFileSync("app/(join)/partners/page.tsx", "utf8")).toContain('linkPreviewImage("partners"');
    expect(fs.readFileSync("app/api/og/card/route.tsx", "utf8")).toContain('asked === "partners"');
  });
});
