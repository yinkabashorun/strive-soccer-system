// WHO INVITED YOU? (Coach Yinka, Dec 12 2026: "How can we make it so the
// players actually get credited"). lib/elite/invited-by-server.ts against
// mocks of the friend request, the database and the teammate count.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const s = {
  request: { ok: true, relation: "requested", line: "Request sent." } as { ok: true; relation: string; line: string } | { ok: false; error: string },
  updated: [{ profile_id: "me" }] as unknown[],
  updates: [] as unknown[],
  counted: 0,
  asked: [] as unknown[],
};

vi.mock("@/lib/elite/discovery-server", () => ({
  requestFriendFromApp: async (_viewer: unknown, id: unknown) => {
    s.asked.push(id);
    return s.request;
  },
}));
vi.mock("@/lib/elite/squad-pass-server", () => ({
  countTeammate: async () => {
    s.counted++;
  },
}));
vi.mock("@/lib/elite/tracker-server", () => ({
  namesOf: async (_a: unknown, ids: string[]) => new Map(ids.map((id) => [id, "Kai T."])),
}));
vi.mock("@/lib/elite/supabase/server", () => ({
  createServiceClient: () => ({
    from: () => ({
      update: (row: unknown) => {
        s.updates.push(row);
        const chain = { eq: () => chain, is: () => chain, select: async () => ({ data: s.updated, error: null }) };
        return chain;
      },
    }),
  }),
}));

import { nameInviter } from "@/lib/elite/invited-by-server";
import { INVITED_ALREADY, INVITED_LATE, REFERRAL_WINDOW_DAYS } from "@/lib/elite/free-door";

const NOW = Date.parse("2026-12-12T18:00:00Z");
const ID = "11111111-1111-4111-8111-111111111111";
const viewer = { profile: { id: "me" } } as never;
const tracker = (t: Record<string, unknown> = {}) => ({ referred_by: null, created_at: "2026-12-11T18:00:00Z", ...t }) as never;

beforeEach(() => {
  s.request = { ok: true, relation: "requested", line: "Request sent." };
  s.updated = [{ profile_id: "me" }];
  s.updates = [];
  s.counted = 0;
  s.asked = [];
});

describe("who invited you", () => {
  it("names the friend once: a request, the credit, the count", async () => {
    const res = await nameInviter({ viewer, tracker: tracker(), id: ID, now: NOW });
    expect(res).toEqual({ ok: true, line: "Kai T. gets the credit for bringing you in." });
    expect(s.asked).toEqual([ID]);
    expect(s.updates).toEqual([{ referred_by: ID }]);
    expect(s.counted).toBe(1);
  });

  it("never moves a credit already given", async () => {
    const res = await nameInviter({ viewer, tracker: tracker({ referred_by: "someone" }), id: ID, now: NOW });
    expect(res).toEqual({ ok: false, error: INVITED_ALREADY });
    expect(s.asked).toEqual([]);
  });

  it("a race that lost (credit written meanwhile) gives no second credit", async () => {
    s.updated = [];
    const res = await nameInviter({ viewer, tracker: tracker(), id: ID, now: NOW });
    expect(res).toEqual({ ok: false, error: INVITED_ALREADY });
    expect(s.counted).toBe(0);
  });

  it("only in a new account's first days", async () => {
    const old = new Date(NOW - (REFERRAL_WINDOW_DAYS + 1) * 864e5).toISOString();
    const res = await nameInviter({ viewer, tracker: tracker({ created_at: old }), id: ID, now: NOW });
    expect(res).toEqual({ ok: false, error: INVITED_LATE });
    expect(s.asked).toEqual([]);
  });

  it("a refused request (yourself, a block, nobody) gives no credit", async () => {
    s.request = { ok: false, error: "That player isn't here." };
    const res = await nameInviter({ viewer, tracker: tracker(), id: "me", now: NOW });
    expect(res).toEqual({ ok: false, error: "That player isn't here." });
    expect(s.updates).toEqual([]);
    expect(s.counted).toBe(0);
  });
});

describe("where it shows", () => {
  const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
  it("the route goes through the one action", () => {
    const route = read("app/api/app/free/invited/route.ts");
    expect(route).toContain("nameInviter(");
    expect(route).not.toMatch(/createServiceClient|\.from\(/);
  });
  it("Friends opens it once per phone, while the server says the credit can be given", () => {
    const friends = read("mobile/app/(free)/friends.tsx");
    expect(friends).toContain('const askInviter = Boolean(f?.askCode) && viewer?.state.kind === "free" && (!FIXTURES || fixtureAsksInviter());');
    expect(friends).toContain('void setPref("invitedAsked", who);');
    expect(friends).toContain('router.push("/friend/invited");');
  });
  it("the screen picks from search, offers the code, and can be skipped", () => {
    const screen = read("mobile/app/friend/invited.tsx");
    expect(screen).toContain("nameInviter(id)");
    expect(screen).toContain("useSearch(query)");
    expect(screen).toContain('router.replace("/friend/enter-code")');
    // Skip in the corner and at the bottom; Skip and Done go on to contacts
    expect(screen.match(/onPress=\{leave\}/g)?.length).toBe(3);
    expect(screen).toContain('router.replace("/friend/contacts?first=1")');
    // no clipboard permission: pasting is the keyboard's own Paste
    expect(screen).not.toMatch(/expo-clipboard|Clipboard\./);
  });
  it("the contacts page opened after it can be skipped, and says Done once a friend is invited", () => {
    const page = read("mobile/app/friend/contacts.tsx");
    expect(page).toContain('const first = useLocalSearchParams<{ first?: string }>().first === "1";');
    expect(page).toContain("{invited.size > 0 ? CONTACTS_DONE : CONTACTS_SKIP}");
  });
  it("the invite page copies the code with Get the app", () => {
    expect(read("components/elite/GetTheApp.tsx")).toMatch(/onClick=\{\(\) => \{\s*if \(code\) void navigator\.clipboard\?\.writeText\(code\)/);
  });
});
