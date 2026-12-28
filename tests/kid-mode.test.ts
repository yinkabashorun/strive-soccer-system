// KID MODE (116, lib/elite/kid-mode.ts; Coach Yinka, Dec 27 2026: "Kid mode,
// parent signs up"). Held here: the age split, the parent's recorded
// agreement, every social route refusing a kid account, a kid's posts never
// public, the three tabs, and that nothing changes before 116 is applied.
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  KID_AGREEMENT_POINTS,
  KID_PARENT_STATEMENT,
  KID_ROUTES,
  KID_TABS,
  cleanInitial,
  cleanKidJoin,
  kidDisplayName,
  kidFirstTab,
  kidJoinProblem,
  kidRouteAllowed,
  kidTabs,
} from "@/lib/elite/kid-mode";
import { kidColumnsMissingError, kidOf } from "@/lib/elite/kid-columns";
import { accessAllowed } from "@/lib/elite/app-api";
import { oldEnough, profileView } from "@/lib/elite/tracker";

const root = path.resolve(__dirname, "..");
const read = (f: string) => readFileSync(path.join(root, f), "utf8");

// ---- the routes ---------------------------------------------------------------

function routeFiles(dir: string): string[] {
  const out: string[] = [];
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) out.push(...routeFiles(p));
    else if (f === "route.ts") out.push(p);
  }
  return out;
}

// every appRoute in the iPhone app's API: its name and access level
const ROUTES = routeFiles(path.join(root, "app/api/app")).flatMap((f) => {
  const src = readFileSync(f, "utf8");
  return [...src.matchAll(/appRoute\(\s*\{\s*name:\s*"([^"]+)",\s*access:\s*"([^"]+)"/g)].map((m) => ({ file: path.relative(root, f), name: m[1], access: m[2] }));
});

// the social side of the app: never reached by a kid account
const SOCIAL = [
  "free-friends", "free-friend", "free-friend-ask", "free-friend-request", "free-feed", "free-props",
  "free-comments", "free-comment", "free-comment-delete", "free-comment-report", "free-clubs", "free-club",
  "free-club-join", "free-clubs-top", "free-ball", "free-ball-pass", "free-search", "free-suggestions",
  "free-suggestions-contacts", "free-suggestions-hide", "free-profile", "free-board", "free-invited",
  "free-zip", "free-code", "free-code-who", "free-discovery", "free-block", "free-blocked", "free-report",
  "free-official", "free-week", "free-you", "free-week-card", "free-pass", "live", "live-watch",
  "live-question-ask", "username", "photo",
  // the crew home and the crew chat (121)
  "crew-home", "crew-chat",
  // the social batch (122): pins, leaving a tag, sharing to a crew, video uploads
  "free-pins", "free-tags", "free-crew-share", "free-video",
];

describe("kid mode: who is a kid", () => {
  const today = "2026-12-27";
  it("is a player under 13 by the birthday, the same split as the free app", () => {
    expect(oldEnough({ month: 1, year: 2015 }, today)).toBe(false); // 11
    expect(oldEnough({ month: 11, year: 2013 }, today)).toBe(true); // 13
    expect(oldEnough({ month: 12, year: 2013 }, today)).toBe(false); // the month is not over yet
  });

  it("keeps the player's first name and last initial only", () => {
    expect(cleanInitial("bryant")).toBe("B");
    expect(cleanInitial(" 9 ")).toBe("");
    const f = cleanKidJoin({ kidFirst: " Sam ", kidInitial: "b", parentName: "Pat Parent", email: "PAT@x.com ", password: "longenough" });
    expect(f).toEqual({ kidFirst: "Sam", kidInitial: "B", parentName: "Pat Parent", email: "pat@x.com", password: "longenough" });
    expect(kidDisplayName(f!)).toBe("Sam B.");
  });

  it("checks each screen in the parent's words", () => {
    expect(kidJoinProblem({ kidFirst: "", kidInitial: "B" }, "kid")?.step).toBe("kid");
    expect(kidJoinProblem({ kidFirst: "Sam", kidInitial: "" }, "kid")?.step).toBe("kid");
    expect(kidJoinProblem({ parentName: "P", email: "a@b.co", password: "12345678" }, "parent")?.step).toBe("parent");
    expect(kidJoinProblem({ parentName: "Pat", email: "nope", password: "12345678" }, "parent")?.step).toBe("parent");
    expect(kidJoinProblem({ parentName: "Pat", email: "a@b.co", password: "short" }, "parent")?.step).toBe("parent");
    expect(kidJoinProblem({ kidFirst: "Sam", kidInitial: "B", parentName: "Pat", email: "a@b.co", password: "12345678" })).toBeNull();
  });

  it("the parent's box and points name the parent and the player, never they or them", () => {
    expect(KID_PARENT_STATEMENT).toContain("parent or legal guardian");
    expect(KID_PARENT_STATEMENT).toContain("Terms and Privacy Policy");
    for (const line of [KID_PARENT_STATEMENT, ...KID_AGREEMENT_POINTS]) {
      expect(line).not.toMatch(/\b(they|them|their)\b/i);
      expect(line).not.toMatch(/[\u2014\u2013]/);
    }
  });
});

describe("kid mode: the parent's agreement is recorded", () => {
  const created: { userId: string; deleted: boolean } = { userId: "kid-1", deleted: false };
  const writes: { table: string; op: string; row: Record<string, unknown> }[] = [];
  const consent = vi.fn<(i: { profileId: string; source: string; guardianName?: string | null }) => Promise<boolean>>();

  beforeEach(() => {
    writes.length = 0;
    created.deleted = false;
    consent.mockReset();
    vi.resetModules();
    const from = (table: string) => ({
      upsert: (row: Record<string, unknown>) => (writes.push({ table, op: "upsert", row }), Promise.resolve({ error: null })),
      insert: (row: Record<string, unknown>) => (writes.push({ table, op: "insert", row }), Promise.resolve({ error: null })),
      update: (row: Record<string, unknown>) => ({
        eq: () => (writes.push({ table, op: "update", row }), Promise.resolve({ error: null })),
      }),
    });
    vi.doMock("@/lib/elite/supabase/server", () => ({
      createServiceClient: () => ({
        from,
        auth: {
          admin: {
            createUser: () => Promise.resolve({ data: { user: { id: created.userId } }, error: null }),
            deleteUser: () => ((created.deleted = true), Promise.resolve({ error: null })),
          },
        },
      }),
    }));
    vi.doMock("@/lib/elite/legal-server", () => ({ recordConsent: consent }));
    vi.doMock("@/lib/elite/session-start", () => ({ establishSession: () => Promise.resolve(true) }));
    vi.doMock("@/lib/elite/email-confirm-server", () => ({ sendFirstCode: () => Promise.resolve() }));
    vi.doMock("@/lib/elite/tracker-server", () => ({ getTargetTable: () => Promise.resolve([]) }));
  });

  const body = { kidFirst: "Sam", kidInitial: "b", parentName: "Pat Parent", email: "pat@example.com", password: "longenough", agreed: { parent: true } };

  it("records it with source kid_parent and the parent's typed name, and marks the account a kid", async () => {
    consent.mockResolvedValue(true);
    const { joinKid } = await import("@/lib/elite/kid-join-server");
    const res = await joinKid(body, { month: 3, year: 2016 }, "test");
    expect(res.status).toBe(200);
    expect(consent).toHaveBeenCalledWith(expect.objectContaining({ profileId: "kid-1", source: "kid_parent", guardianName: "Pat Parent" }));
    const tracker = writes.find((w) => w.table === "elite_trackers" && w.op === "insert")!.row;
    expect(tracker.kid).toBe(true);
    expect(tracker.parent_name).toBe("Pat Parent");
    expect(tracker.referred_by).toBeUndefined();
    const profile = writes.find((w) => w.table === "elite_profiles" && w.op === "upsert")!.row;
    expect(profile.full_name).toBe("Sam B.");
    expect(profile.email).toBe("pat@example.com");
    const hidden = writes.find((w) => w.table === "elite_profiles" && w.op === "update")!.row;
    expect(hidden).toEqual({ discoverable: false, feature_instagram: false, private_account: true });
    expect(created.deleted).toBe(false);
  });

  it("never leaves a kid account without the agreement on record", async () => {
    consent.mockResolvedValue(false);
    const { joinKid } = await import("@/lib/elite/kid-join-server");
    const res = await joinKid(body, { month: 3, year: 2016 }, "test");
    expect(res.status).toBe(500);
    expect(created.deleted).toBe(true);
  });

  it("refuses without the parent's box, before anything is made", async () => {
    const { joinKid } = await import("@/lib/elite/kid-join-server");
    const res = await joinKid({ ...body, agreed: { parent: false } }, { month: 3, year: 2016 }, "test");
    expect(res.status).toBe(400);
    expect(writes).toHaveLength(0);
    expect(consent).not.toHaveBeenCalled();
  });

  it("the consent kind kid_parent is allowed by the type and the database", () => {
    expect(read("lib/elite/legal.ts")).toMatch(/ConsentSource = "signup" \| "in_app" \| "kid_parent"/);
    expect(read("supabase/migrations/116_kid_mode.sql")).toMatch(/source in \('signup', 'in_app', 'kid_parent'\)/);
  });
});

describe("kid mode: the server refuses every social route for a kid", () => {
  it("found the app's routes", () => {
    expect(ROUTES.length).toBeGreaterThan(80);
  });

  it("every social route is refused", () => {
    const names = new Set(ROUTES.map((r) => r.name));
    for (const name of SOCIAL) {
      expect(names.has(name), `route ${name} exists`).toBe(true);
      for (const r of ROUTES.filter((x) => x.name === name)) {
        expect(kidRouteAllowed(r.name, r.access), `${r.file} ${r.name}`).toBe(false);
      }
    }
  });

  it("default deny: only the named routes and account routes reach a kid", () => {
    for (const r of ROUTES) {
      const allowed = kidRouteAllowed(r.name, r.access);
      expect(allowed, `${r.file} ${r.name}`).toBe(r.access === "account" || KID_ROUTES.has(r.name));
    }
    // nothing social is on the list
    for (const name of KID_ROUTES) expect(SOCIAL).not.toContain(name);
  });

  it("appRoute checks it before any handler runs, and a kid owes no photo or username", () => {
    const src = read("lib/elite/app-api.ts");
    expect(src).toMatch(/if \(kid && !kidRouteAllowed\(opts\.name, opts\.access\)\) return appJson\(\{ error: "kid"/);
    expect(src.indexOf("kidRouteAllowed(opts.name")).toBeLessThan(src.indexOf("await handler("));
    expect(src).toMatch(/const setupDue = kid \? false : profileSetupDue/);
  });

  it("the drill bank and the courses are free for a kid, and for nobody else outside membership", () => {
    const freeReady = { kind: "free" as const, stage: "ready" as const };
    expect(accessAllowed("training", freeReady, false, false, true)).toBe(true);
    expect(accessAllowed("training", freeReady, false, false, false)).toBe(false);
    expect(accessAllowed("training", { kind: "ok" } as never, false, false, false)).toBe(true);
    expect(accessAllowed("training", freeReady, false, true, true)).toBe(false); // email first
    expect(read("app/api/app/drills/route.ts")).toMatch(/access: "training"/);
    expect(read("app/api/app/courses/[slug]/route.ts")).toMatch(/access: "training"/);
  });

  it("friend requests, friendships and clubs refuse a kid in the shared code too", () => {
    const src = read("lib/elite/tracker-server.ts");
    for (const fn of ["makeFriends", "requestFriend", "joinClub", "requestClub"]) {
      const body = src.slice(src.indexOf(`export async function ${fn}(`));
      const head = body.slice(0, body.indexOf("\n}\n"));
      expect(head, fn).toMatch(/anyKid\(admin/);
    }
  });
});

describe("kid mode: a kid's posts are never public", () => {
  const sql = read("supabase/migrations/116_kid_mode.sql");

  it("the database keeps a kid profile unfindable, unfeatured and private on every write", () => {
    expect(sql).toMatch(/new\.discoverable := false;/);
    expect(sql).toMatch(/new\.feature_instagram := false;/);
    expect(sql).toMatch(/new\.private_account := true;/);
    expect(sql).toMatch(/before insert or update on public\.elite_profiles/);
  });

  it("the database refuses every social row naming a kid", () => {
    for (const t of ["elite_tracker_friends", "elite_tracker_friend_requests", "elite_tracker_club_members", "elite_tracker_club_requests", "elite_log_props", "elite_log_comments", "elite_club_coaches"]) {
      expect(sql, t).toMatch(new RegExp(`create trigger elite_kid_social_guard before insert on public\\.${t}\\b`));
    }
  });

  it("a kid's post is stored for friends only, which a kid never has", () => {
    expect(sql).toMatch(/new\.audience := 'friends';/);
  });

  it("an unfindable owner is never opened to a stranger", () => {
    const base = { viewerId: "v", staff: false, targetId: "kid", friendIds: new Set<string>(), clubmateIds: new Set<string>(), blocks: [] };
    expect(profileView({ ...base, discoverable: false, openPosts: false })).toBeNull();
  });

  it("never on the weekly top-5 graphic or the coaches' list of who to ask", () => {
    expect(read("lib/elite/leaderboard-post-server.ts")).toMatch(/kidIdsAmong\(admin/);
  });

  it("the website shows a kid account none of the free pages", () => {
    const src = read("app/(free)/layout.tsx");
    expect(src).toMatch(/tracker\.kid === true/);
    expect(src.indexOf("tracker.kid === true")).toBeLessThan(src.indexOf("profileSetupDue(viewer.setup)"));
  });
});

describe("kid mode: the tabs", () => {
  it("are Train, Week and You, and the app opens on Train", () => {
    expect(KID_TABS.map((t) => t.key)).toEqual(["train", "week", "you"]);
    expect(kidTabs().map((t) => t.label)).toEqual(["Train", "Week", "You"]);
    expect(kidFirstTab()).toBe("train");
  });

  it("the server sends them, with no photo or username owed", () => {
    const src = read("lib/elite/app-data.ts");
    expect(src).toMatch(/tabs: kid\s*\?\s*kidTabs\(\)/);
    expect(src).toMatch(/profileSetup: kid \? null :/);
  });
});

describe("kid mode: nothing changes before 116 is applied", () => {
  it("a missing column reads as not a kid", () => {
    expect(kidColumnsMissingError({ code: "42703", message: "column elite_trackers.kid does not exist" })).toBe(true);
    expect(kidColumnsMissingError({ code: "PGRST204" })).toBe(true);
    expect(kidColumnsMissingError(null)).toBe(false);
    expect(kidOf(undefined)).toBe(false);
    expect(kidOf({ kid: "true" })).toBe(false);
    expect(kidOf({ kid: true })).toBe(true);
  });

  it("the account read falls back to the plain read without the kid columns", () => {
    const src = read("lib/elite/tracker-server.ts");
    expect(src).toMatch(/kidColumnsMissingError\(withKid\.error\)\) noteKidColumnsMissing\(\)/);
    expect(src).toMatch(/kid: false, parent_name: null/);
  });

  it("anyone under 13 is still refused unless the parent's sign-up AND the database are ready", () => {
    const src = read("app/api/elite/auth/join/route.ts");
    expect(src).toMatch(/if \(young && birth && body\.kid === true && \(await kidModeReady\(\)\)\)/);
    expect(src).toMatch(/return NextResponse\.json\(\{ error: UNDER_AGE_LINE, reason: "age" \}, \{ status: 403 \}\);/);
  });

  it("the phone offers the parent's path only when the server says kid mode is on", () => {
    expect(read("app/api/app/free/open/route.ts")).toMatch(/kids: await kidModeReady\(\)/);
  });
});

describe("the kid social guard works on every table it guards (119, Dec 28 2026)", () => {
  it("reads the row as json, never a column one of the tables lacks", () => {
    const fix = readFileSync("supabase/migrations/119_fix_kid_social_guard.sql", "utf8");
    expect(fix).toContain("to_jsonb(new)");
    const body = fix.slice(fix.indexOf("create or replace function public.elite_kid_social_guard"));
    expect(body).not.toMatch(/\bnew\.(a|b|requester|recipient|profile_id)\b/);
    // the newest migration that defines the guard is the fixed one
    const files = readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort();
    const last = files.filter((f) => readFileSync(path.join("supabase/migrations", f), "utf8").includes("function public.elite_kid_social_guard")).pop();
    expect(last).toBe("119_fix_kid_social_guard.sql");
  });
});
