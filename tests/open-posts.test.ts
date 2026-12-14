import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  AUDIENCES,
  PICK_DEFAULT_AUDIENCE,
  audienceChoices,
  mayViewPhoto,
  mayViewProfilePhoto,
  profilePosts,
  profileView,
  type PhotoViewer,
  type PostRow,
} from "@/lib/elite/tracker";
import { openPostsAmong, readPrivate } from "@/lib/elite/discovery-read";
import { PRIVATE_DETAIL, PRIVATE_ROW } from "@/lib/elite/discovery";

// OPEN POSTS (Coach Yinka, Dec 10 2026: "you should be able to see profiles
// before even adding them ... feel more like Instagram and open"; his pick:
// open, with a private switch, everyone starts open).
const code = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const today = "2026-12-10";

function post(owner: string, audience: PostRow["audience"], over: Partial<PostRow> = {}): PostRow {
  return {
    id: `${owner}-${audience ?? "none"}`,
    profile_id: owner,
    trained_on: "2026-11-01",
    minutes: 45,
    kind: "training",
    created_at: "2026-11-01T15:00:00.000Z",
    photo_path: `${owner}/x.jpg`,
    caption: null,
    removed_at: null,
    proof: "clock",
    audience,
    ...over,
  };
}
const stranger = (over: Partial<PhotoViewer> = {}): PhotoViewer => ({
  id: "me",
  staff: false,
  friendIds: new Set(),
  clubmateIds: new Set(),
  unlocked: false,
  reported: new Set(),
  ...over,
});

describe("who opens a profile", () => {
  const base = { viewerId: "me", staff: false, targetId: "t", friendIds: new Set<string>(), blocks: [] };
  it("a findable player with open posts is 'open', a private one stays the public card", () => {
    expect(profileView({ ...base, discoverable: true, openPosts: true })).toBe("open");
    expect(profileView({ ...base, discoverable: true, openPosts: false })).toBe("public");
    expect(profileView({ ...base, discoverable: true })).toBe("public");
    // not findable: nothing, open or not
    expect(profileView({ ...base, discoverable: false, openPosts: true })).toBeNull();
    // a block closes it whatever else is true
    expect(profileView({ ...base, discoverable: true, openPosts: true, blocks: [{ blocker: "t", blocked: "me" }] })).toBeNull();
  });
});

describe("which posts a stranger sees", () => {
  const open = stranger({ openOwnerIds: new Set(["t"]) });
  it("every post, whatever its audience, only on the profile, only while the account is open", () => {
    expect(mayViewProfilePhoto(post("t", "all"), open, today)).toBe(true);
    // open by default: a post with no audience (older posts) is Everyone too
    expect(mayViewProfilePhoto(post("t", null), open, today)).toBe(true);
    // every post is public (Dec 10 2026: "Make all posts public"), the old
    // Friends only and Clubs only posts included
    for (const a of ["friends", "clubs"] as const) expect(mayViewProfilePhoto(post("t", a), open, today), String(a)).toBe(true);
    // private (or not findable): not in openOwnerIds, nothing
    expect(mayViewProfilePhoto(post("t", "all"), stranger(), today)).toBe(false);
    // never the feed, never props
    expect(mayViewPhoto(post("t", "all", { trained_on: today }), open, today)).toBe(false);
    // a removed post, or one the viewer reported, never
    expect(mayViewProfilePhoto(post("t", "all", { removed_at: "2026-12-01T00:00:00Z" }), open, today)).toBe(false);
    expect(mayViewProfilePhoto(post("t", "all"), stranger({ openOwnerIds: new Set(["t"]), reported: new Set(["t-all"]) }), today)).toBe(false);
    // a friend still sees an Everyone post in the feed
    expect(mayViewPhoto(post("t", "all", { trained_on: today }), stranger({ friendIds: new Set(["t"]) }), today)).toBe(true);
    expect(profilePosts([post("t", "all"), post("t", "friends", { id: "x" })], "t", open, today).map((g) => g.id)).toEqual(["x", "t-all"]);
  });

  it("the profile reader opens posts only for a findable, not private owner", () => {
    const prof = code("lib/elite/tracker-server.ts");
    expect(prof).toContain("openOwnerIds: openPosts ? new Set([targetId]) : new Set<string>(),");
    expect(prof).toContain('const card = view === "public";');
  });
});

describe("the private switch fails closed", () => {
  const admin = (res: { data: unknown; error: unknown }) => {
    const q: Record<string, unknown> = {};
    for (const k of ["select", "in", "eq"]) q[k] = () => q;
    q.maybeSingle = async () => res;
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve(res).then(ok);
    return { from: () => q } as never;
  };
  it("an error or a missing column opens nobody and reads as private", async () => {
    const missing = { code: "42703", message: "column private_account does not exist" };
    expect([...(await openPostsAmong(admin({ data: null, error: missing }), ["t"]))]).toEqual([]);
    expect(await readPrivate(admin({ data: null, error: missing }), "t")).toEqual({ available: false, on: true });
    expect([...(await openPostsAmong(admin({ data: [{ id: "t" }], error: null }), ["t"]))]).toEqual(["t"]);
    expect(await readPrivate(admin({ data: { private_account: false }, error: null }), "t")).toEqual({ available: true, on: false });
    // the read asks for findable AND not private
    const read = code("lib/elite/discovery-read.ts");
    expect(read).toContain('.eq("discoverable", true)\n      .eq("private_account", false);');
  });
});

describe("the post screen and Settings", () => {
  it("Everyone is the first choice; with no club, the club choices are left out", () => {
    expect(AUDIENCES.map((a) => [a.id, a.label])).toEqual([["all", "Everyone"], ["friends", "Friends only"], ["clubs", "Clubs only"]]);
    expect(PICK_DEFAULT_AUDIENCE).toBe("all");
    expect(audienceChoices(false).map((a) => a.id)).toEqual(["all", "friends"]);
    expect(audienceChoices(true).map((a) => a.id)).toEqual(["all", "friends", "clubs"]);
  });
  it("the Private account switch is in Settings, with plain words", () => {
    expect(PRIVATE_ROW).toBe("Private account");
    expect(PRIVATE_DETAIL).not.toMatch(/\bthey\b|\bthem\b/);
    const settings = code("mobile/app/settings.tsx");
    expect(settings).toContain("<SettingRow label={PRIVATE_ROW} detail={PRIVATE_DETAIL}");
    expect(settings).toContain("setDiscovery({ private: on })");
  });
  it("migration 104 adds the switch, off by default, and changes no row", () => {
    const sql = code("supabase/migrations/104_open_posts.sql");
    expect(sql).toContain("add column if not exists private_account boolean not null default false");
    expect(sql).not.toMatch(/audience_check/);
    expect(sql).not.toMatch(/^\s*update\s/im);
  });
  it("search suggests the top players this week before anything is typed", () => {
    const search = code("mobile/app/search.tsx");
    expect(search).toContain("{!typed ? <Suggested exclude={new Set(all.map((f) => f.id))} onOpen={open} onNote={setNote} /> : null}");
    expect(search).toContain("filter((r) => !r.me && !exclude.has(r.id))");
  });
});
