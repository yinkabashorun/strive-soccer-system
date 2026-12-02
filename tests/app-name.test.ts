import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { APP_NAME, APP_WORDMARK } from "@/lib/elite/app-name";

// The app is called Strive Soccer (Coach Yinka, Dec 1 2026). Strive Elite
// stays the coaching membership's name, never the app's.
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === "node_modules" ? [] : files(p);
    return /\.(tsx?|json)$/.test(f) ? [p] : [];
  });
}
const withoutComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

describe("the app's name", () => {
  it("is Strive Soccer", () => {
    expect(APP_NAME).toBe("Strive Soccer");
    expect(APP_WORDMARK.join(" ")).toBe("STRIVE SOCCER");
  });

  it("is the name under the icon and in every permission box", () => {
    const ios = JSON.parse(readFileSync("mobile/app.json", "utf8")).expo.ios.infoPlist;
    expect(ios.CFBundleDisplayName).toBe("Strive Soccer");
    const app = readFileSync("mobile/app.json", "utf8");
    expect(app).not.toMatch(/"Strive Elite (saves|opens|uses)/);
  });

  it("never says Strive Elite in the iPhone app's own words", () => {
    for (const f of [...files("mobile/app"), ...files("mobile/src")]) {
      const src = withoutComments(readFileSync(f, "utf8"));
      expect(src, f).not.toMatch(/Strive Elite|>ELITE<|^\s*ELITE\s*$/m);
    }
  });

  it("is on every card and invite that leaves the app", () => {
    expect(readFileSync("lib/elite/week-card.ts", "utf8")).toContain('WEEK_CARD_BRAND = "STRIVE SOCCER"');
    expect(readFileSync("app/api/og/invite/route.tsx", "utf8")).toContain('eyebrow: "STRIVE SOCCER"');
    // every shared link's preview carries the app's name (Dec 1 2026)
    expect(readFileSync("lib/elite/link-preview.ts", "utf8")).toContain('SITE_NAME = "Strive Soccer"');
    for (const f of ["lib/elite/link-preview.ts", "lib/elite/og-picture.tsx", "lib/elite/free-door.ts", "lib/elite/club-app.ts", "lib/elite/invite-preview.ts", "lib/elite/app-version.ts", "lib/elite/email-confirm.ts"]) {
      expect(withoutComments(readFileSync(f, "utf8")), f).not.toMatch(/Strive Elite/);
    }
  });
});
