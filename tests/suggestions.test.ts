import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  CONTACT_HASHES_MAX,
  FEW_FRIENDS,
  NEAR_MILES,
  SUGGESTIONS_STALE_MS,
  ZIP_SNOOZE_MS,
  cleanHashes,
  cleanZip,
  contactEmail,
  contactHashes,
  contactKey,
  contactPhone,
  isNear,
  milesBetween,
  mutualReason,
  rankSuggestions,
  sha256Hex,
  snoozeUntil,
  suggestionPlace,
  suggestionsStale,
  zipPromptDue,
  type SuggestionCandidate,
  type SuggestionFacts,
} from "@/lib/elite/suggestions";
import * as words from "@/lib/elite/suggestions";

const read = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8");

// Suggested for you (Dec 24 2026, migration 111).

describe("contacts are scrambled the same way on the phone and the server", () => {
  it("SHA-256 matches node's", () => {
    for (const s of ["", "abc", "phone:5715550142", "email:diego@example.com", "é ü 漢 😀", "x".repeat(200)]) {
      expect(sha256Hex(s)).toBe(createHash("sha256").update(s, "utf8").digest("hex"));
    }
  });
  it("numbers become 10 US digits, emails lower case", () => {
    expect(contactPhone("(571) 555-0142")).toBe("5715550142");
    expect(contactPhone("+1 571 555 0142")).toBe("5715550142");
    expect(contactPhone("15715550142")).toBe("5715550142");
    expect(contactPhone("555-0142")).toBeNull();
    expect(contactPhone("+44 20 7946 0958")).toBeNull();
    expect(contactEmail("  Diego@Example.COM ")).toBe("diego@example.com");
    expect(contactEmail("not an email")).toBeNull();
    expect(contactKey("phone", "571.555.0142")).toBe("phone:5715550142");
    expect(contactKey("email", "A@B.co")).toBe("email:a@b.co");
  });
  it("the phone sends only scrambled codes, each once", () => {
    const hashes = contactHashes([
      { phoneNumbers: [{ number: "(571) 555-0142" }, { number: "+1 571 555 0142" }], emails: [{ email: "Diego@Example.com" }] },
      { phoneNumbers: [{ number: "911" }], emails: [] },
    ]);
    expect(hashes).toEqual([sha256Hex("phone:5715550142"), sha256Hex("email:diego@example.com")]);
    for (const h of hashes) expect(h).toMatch(/^[0-9a-f]{64}$/);
  });
  it("the server takes 64-hex codes only, capped", () => {
    const h = sha256Hex("phone:5715550142");
    expect(cleanHashes([h, h, "5715550142", 7, "Z".repeat(64)])).toEqual([h]);
    expect(cleanHashes("nope")).toEqual([]);
    const many = Array.from({ length: CONTACT_HASHES_MAX + 50 }, (_, i) => sha256Hex(`phone:${i}`));
    expect(cleanHashes(many)).toHaveLength(CONTACT_HASHES_MAX);
  });
});

describe("the zip code", () => {
  it("is 5 digits (a ZIP+4 keeps its first five)", () => {
    expect(cleanZip("20155")).toBe("20155");
    expect(cleanZip(" 20155-1234 ")).toBe("20155");
    expect(cleanZip("201551234")).toBe("20155");
    expect(cleanZip("2015")).toBeNull();
    expect(cleanZip("abcde")).toBeNull();
    expect(cleanZip(null)).toBeNull();
  });
  it("near means within 25 miles of each zip's centre", () => {
    expect(NEAR_MILES).toBe(25);
    const gainesville = { lat: 38.806662, lng: -77.621357 }; // 20155
    const haymarket = { lat: 38.8706, lng: -77.6438 }; // 20169, about 4.6 mi
    const baltimore = { lat: 39.2904, lng: -76.6122 }; // about 62 mi
    expect(milesBetween(gainesville, haymarket)).toBeGreaterThan(3);
    expect(milesBetween(gainesville, haymarket)).toBeLessThan(6);
    expect(isNear(gainesville, haymarket)).toBe(true);
    expect(isNear(gainesville, baltimore)).toBe(false);
    expect(isNear(gainesville, null)).toBe(false);
    expect(milesBetween(gainesville, gainesville)).toBe(0);
  });
  it("the pop-up: until a zip, Remind me tomorrow (24 hours) or Never; never before 111", () => {
    const now = Date.parse("2026-12-24T15:00:00Z");
    const base = { available: true, zip: null, after: null, never: false };
    expect(zipPromptDue(base, now)).toBe(true);
    expect(zipPromptDue({ ...base, available: false }, now)).toBe(false);
    expect(zipPromptDue({ ...base, zip: "20155" }, now)).toBe(false);
    expect(zipPromptDue({ ...base, never: true }, now)).toBe(false);
    const later = snoozeUntil(now);
    expect(Date.parse(later) - now).toBe(ZIP_SNOOZE_MS);
    expect(ZIP_SNOOZE_MS).toBe(24 * 60 * 60 * 1000);
    expect(zipPromptDue({ ...base, after: later }, now + 60_000)).toBe(false);
    expect(zipPromptDue({ ...base, after: later }, now + ZIP_SNOOZE_MS)).toBe(true);
  });
});

const cand = (id: string, over: Partial<SuggestionCandidate> = {}): SuggestionCandidate => ({
  id,
  role: "player",
  freeApp: true,
  discoverable: true,
  contact: false,
  mutual: [],
  club: null,
  near: false,
  topRank: null,
  weekMinutes: 0,
  ...over,
});
const facts = (over: Partial<SuggestionFacts> = {}): SuggestionFacts => ({
  viewerId: "me",
  friendIds: new Set(),
  pendingIds: new Set(),
  blockedIds: new Set(),
  hiddenIds: new Set(),
  ...over,
});

describe("who is suggested, and in what order", () => {
  it("contacts, then friends of friends, clubmates, near you, top players", () => {
    const ranked = rankSuggestions(
      [
        cand("top", { topRank: 1, weekMinutes: 400 }),
        cand("near", { near: true }),
        cand("club", { club: "Renegados FC" }),
        cand("mutual1", { mutual: ["Diego"] }),
        cand("mutual3", { mutual: ["Diego", "Nico", "Jalen"] }),
        cand("contact", { contact: true, near: true }),
      ],
      facts()
    );
    expect(ranked.map((r) => r.id)).toEqual(["contact", "mutual3", "mutual1", "club", "near", "top"]);
    expect(ranked.map((r) => r.line)).toEqual([
      "In your contacts",
      "Friends with Diego and 2 more",
      "Friends with Diego",
      "Renegados FC",
      "Near you",
      "Top player this week",
    ]);
  });
  it("never yourself, a friend, a request either way, a block, the x, staff, the hidden or no reason", () => {
    const f = facts({
      friendIds: new Set(["friend"]),
      pendingIds: new Set(["pending"]),
      blockedIds: new Set(["blocked"]),
      hiddenIds: new Set(["hidden"]),
    });
    const ranked = rankSuggestions(
      [
        cand("me", { contact: true }),
        cand("friend", { contact: true }),
        cand("pending", { contact: true }),
        cand("blocked", { contact: true }),
        cand("hidden", { contact: true }),
        cand("coach", { contact: true, role: "coach" }),
        cand("off", { contact: true, discoverable: false }),
        cand("member", { contact: true, freeApp: false }),
        cand("nothing"),
        cand("ok", { contact: true }),
        cand("ok", { contact: true }),
      ],
      f
    );
    expect(ranked.map((r) => r.id)).toEqual(["ok"]);
  });
  it("has no age rule (his word: they don't have to accept)", () => {
    const src = read("lib/elite/suggestions.ts").replace(/\/\/.*$/gm, "");
    expect(src).not.toMatch(/\bbirth|\bage\b|years? old/i);
  });
  it("never says a zip, a town or a distance", () => {
    const ranked = rankSuggestions([cand("a", { near: true })], facts());
    expect(ranked[0].line).toBe("Near you");
    expect(ranked[0].line).not.toMatch(/\d|mile/i);
  });
  it("names the mutual friend, never they", () => {
    expect(mutualReason("Diego", 0)).toBe("Friends with Diego");
    expect(mutualReason("Diego", 2)).toBe("Friends with Diego and 2 more");
  });
});

describe("where the row sits on Friends", () => {
  it("fewer than 5 friends: always under Start training", () => {
    expect(FEW_FRIENDS).toBe(5);
    expect(suggestionPlace(0, 6, 0)).toBe("top");
    expect(suggestionPlace(4, 1, 0)).toBe("top");
  });
  it("5 or more: still at the top (Dec 28 2026)", () => {
    // always at the top now, however many friends (Dec 28 2026)
    expect(suggestionPlace(5, 6, 2)).toBe("top");
    expect(suggestionPlace(12, 6, 0)).toBe("top");
  });
  it("nothing to show: nowhere", () => {
    expect(suggestionPlace(0, 0, 0)).toBe("none");
  });
  it("read again after a few hours", () => {
    expect(suggestionsStale(0, SUGGESTIONS_STALE_MS)).toBe(true);
    expect(suggestionsStale(0, SUGGESTIONS_STALE_MS - 1)).toBe(false);
  });
});

describe("the words", () => {
  it("no em dash, no they/them/their", () => {
    for (const [k, v] of Object.entries(words)) {
      if (typeof v !== "string") continue;
      expect(v, k).not.toMatch(/—|\b(they|them|their)\b/i);
    }
  });
  it("the zip says why and that nobody sees it", () => {
    expect(words.ZIP_TITLE).toBe("What's your zip code?");
    expect(words.ZIP_LINE).toBe("We use it to find players near you. Nobody sees it.");
    expect(words.ZIP_LATER).toBe("Remind me tomorrow");
    expect(words.ZIP_NEVER).toBe("Never");
  });
});

describe("the server and the database", () => {
  const server = read("lib/elite/suggestions-server.ts");
  const contactsRoute = read("app/api/app/free/suggestions/contacts/route.ts");
  it("keeps nothing from the contacts: the match is in memory, never written or logged", () => {
    const fn = server.slice(server.indexOf("export async function contactSuggestionsFor"), server.indexOf("// ---- The x"));
    expect(fn).not.toMatch(/\.insert\(|\.upsert\(|\.update\(|console\./);
    expect(contactsRoute).not.toMatch(/console\.|\.insert\(|\.upsert\(/);
    expect(contactsRoute).toMatch(/limit: 6, windowMs: 15 \* 60_000/);
  });
  it("never sends a zip to anyone but its owner", () => {
    const cards = server.slice(server.indexOf("async function cardsFor"), server.indexOf("// ---- People you may know"));
    expect(cards).not.toMatch(/zip/i);
  });
  it("migration 111: additive, row security on, a coach-read policy, never applied by code", () => {
    const m = read("supabase/migrations/111_friend_suggestions.sql");
    expect(m.replace(/--.*$/gm, "")).not.toMatch(/\bdrop\b/i);
    expect(m).toMatch(/zip ~ '\^\[0-9\]\{5\}\$'/);
    expect(m).toMatch(/elite_suggestion_dismissals enable row level security/);
    expect(m).toMatch(/elite_zip_centers enable row level security/);
    expect(m).toMatch(/zip_prompt_never boolean not null default false/);
  });
  it("migration 112 is the generated zip centres", () => {
    const head = read("supabase/migrations/112_zip_centers_seed.sql").slice(0, 600);
    expect(head).toMatch(/GENERATED by scripts\/zip-centers-sql\.mjs from us-zips 2022\.9\.1/);
  });
  it("a new account that skipped the zip is asked in 24 hours", () => {
    const join = read("app/api/elite/auth/join/route.ts");
    expect(join).toMatch(/startZipForNewAccount\(userId, body\.zip\)/);
    expect(server).toMatch(/zip \? \{ zip \} : \{ zip_prompt_after: snoozeUntil\(nowMs\) \}/);
  });
});

describe("the iPhone app", () => {
  const root = resolve(__dirname, "..", "mobile");
  const app = (p: string) => readFileSync(resolve(root, p), "utf8");
  it("Friends shows the row under Start training and in the feed", () => {
    const friends = app("app/(free)/friends.tsx");
    expect(friends).toMatch(/<SuggestedRow slot="top" friendCount=\{f\.friendCount\} \/>/);
    expect(friends).not.toMatch(/slot="feed"/);
    expect(friends.indexOf('<SuggestedRow slot="top"')).toBeLessThan(friends.indexOf("<BallCard />"));
    expect(friends).toMatch(/if \(accept\) void refreshSuggestions\(\)/);
  });
  it("contacts leave the phone scrambled only, after the one tap or a yes given before", () => {
    const match = app("src/contact-match.ts");
    expect(match).toMatch(/Fields\.PhoneNumbers, Contacts\.Fields\.Emails/);
    expect(match).not.toMatch(/Fields\.Name|api\(|fetch\(/);
    expect(match).toMatch(/return contactHashes\(data\)/);
    const calls = app("src/api/suggestions.ts");
    expect(calls).toMatch(/body: \{ hashes \}/);
  });
  it("the zip pop-up opens by itself, cannot be swiped away, and has the three ways out", () => {
    expect(app("app/(free)/_layout.tsx")).toMatch(/<ZipPrompt \/>/);
    const sheet = app("app/friend/zip.tsx");
    expect(sheet).toMatch(/gestureEnabled: !ask/);
    for (const w of ["ZIP_SAVE", "ZIP_LATER", "ZIP_NEVER"]) expect(sheet).toContain(w);
    expect(app("app/settings.tsx")).toMatch(/\/friend\/zip\?mode=edit/);
  });
  it("sign-up asks the zip only once it can be stored, with Skip", () => {
    const join = app("app/join/[step].tsx");
    expect(join).toMatch(/const open = useJoinOpen\(\)\.data;\s*const zipAsked = open\?\.zip === true;/);
    expect(join).toContain("ZIP_SKIP");
  });
  it("uses the same contacts permission sentence", () => {
    const cfg = JSON.parse(app("app.json")).expo;
    expect(cfg.ios.infoPlist.NSContactsUsageDescription).toMatch(/scrambled numbers and emails/);
  });
});
