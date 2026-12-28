import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { AVATAR_MAX_BYTES } from "@/lib/elite/tracker";
import {
  CLUB_PHOTO_EDGE,
  CLUB_PHOTO_MAX_BYTES,
  CLUB_PHOTO_SHRINK,
  CLUB_BACKDROP_WORDS,
  CLUB_EDIT_WORDS,
  CLUB_PHOTO_WORDS,
  clubPhotoOffered,
  clubPhotoPath,
  clubPhotoReportText,
  clubBackdrop,
  clubCrestPhoto,
  mayReportClubPhoto,
  maySeeClubPhoto,
  maySetClubPhoto,
  ownsClubImagePath,
  ownsClubPhotoPath,
} from "@/lib/elite/club-photo";

// THE CLUB PHOTO (Coach Yinka, Nov 27 2026: club pictures in the app, yes;
// "for the club photos you need to use a group photo"). Migration 094.
//
// What is held here:
//   - the captain, and nobody else, sets, changes and removes it; a club a
//     coach made has no captain, so nobody sets one for it
//   - only the club's own members are ever handed a link to it; a player
//     who is not on the club gets none, whatever they ask for
//   - a member who is not the captain reports it, the coaches are texted
//     once a photo, and a coach removes it or says no action
//   - the old file is deleted when a new photo replaces it, when it is
//     removed, and when the club ends
//   - the migration only adds
//   - the two native screens show it only when there is one
//   - the words
// The database and storage are stood in for by a small one in memory.

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const CLUB = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const COACH_CLUB = "33333333-3333-4333-8333-333333333333";
const CAPTAIN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MEMBER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const STRANGER = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const COACH = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PHOTO = "99999999-9999-4999-8999-999999999999";
const OLD = `clubs/${CLUB}/photo-${PHOTO}.jpg`;
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xdb, 1, 2, 3, 0xff, 0xd9]);

// ---- A small database and bucket in memory -------------------------------------

type Row = Record<string, unknown>;
type Seed = {
  clubs?: Row[];
  members?: Row[];
  reports?: Row[];
  files?: string[];
  // 094 is not applied: the column and the report table are not there
  notApplied?: boolean;
  // the club row cannot be written
  pointerFails?: boolean;
};
const NO_COLUMN = { code: "42703", message: 'column elite_tracker_clubs.photo_path does not exist' };

function memory(seed: Seed = {}) {
  const tables: Record<string, Row[]> = {
    elite_tracker_clubs: seed.clubs ?? [
      { id: CLUB, name: "Renegados FC", captain_id: CAPTAIN, archived_at: null, photo_path: null, kind: "player", join_code: "RENE2345" },
      { id: OTHER, name: "Haymarket 08s", captain_id: STRANGER, archived_at: null, photo_path: null, kind: "player", join_code: "HAYM2345" },
      { id: COACH_CLUB, name: "Team 7", captain_id: null, archived_at: null, photo_path: null, kind: "coach", join_code: "TEAM2345" },
    ],
    elite_tracker_club_members: seed.members ?? [
      { club_id: CLUB, profile_id: CAPTAIN, joined_at: "2026-11-01T00:00:00Z" },
      { club_id: CLUB, profile_id: MEMBER, joined_at: "2026-11-02T00:00:00Z" },
      { club_id: OTHER, profile_id: STRANGER, joined_at: "2026-11-01T00:00:00Z" },
      { club_id: COACH_CLUB, profile_id: MEMBER, joined_at: "2026-11-03T00:00:00Z" },
    ],
    elite_club_photo_reports: seed.reports ?? [],
  };
  const files = new Set(seed.files ?? []);
  const log = { uploaded: [] as string[], removed: [] as string[], signed: [] as string[] };

  function from(table: string) {
    const st = { op: "select" as "select" | "update" | "upsert", cols: "", filters: [] as ((r: Row) => boolean)[], patch: {} as Row, rows: [] as Row[], keys: [] as string[] };
    const run = (): { data: Row[] | null; error: unknown; count?: number } => {
      const touchesPhoto =
        table === "elite_club_photo_reports" ||
        (table === "elite_tracker_clubs" && (st.cols.includes("photo_path") || st.cols.includes("backdrop_path") || "photo_path" in st.patch || "backdrop_path" in st.patch));
      if (seed.notApplied && touchesPhoto) return { data: null, error: NO_COLUMN };
      const rows = tables[table].filter((r) => st.filters.every((f) => f(r)));
      if (st.op === "select") return { data: rows.map((r) => ({ ...r })), error: null, count: rows.length };
      if (st.op === "update") {
        if (seed.pointerFails && table === "elite_tracker_clubs") return { data: null, error: { code: "57014", message: "timeout" } };
        for (const r of rows) Object.assign(r, st.patch);
        return { data: rows.map((r) => ({ ...r })), error: null };
      }
      for (const row of st.rows) {
        const clash = tables[table].some((r) => st.keys.every((k) => r[k] === row[k]));
        if (!clash) tables[table].push({ resolved_at: null, resolved_by: null, action: null, created_at: new Date().toISOString(), ...row });
      }
      return { data: null, error: null };
    };
    const q = {
      select(cols: string) {
        if (st.op === "select") st.cols = cols;
        return q;
      },
      update(patch: Row) {
        st.op = "update";
        st.patch = patch;
        return q;
      },
      upsert(row: Row | Row[], opts: { onConflict: string }) {
        st.op = "upsert";
        st.rows = Array.isArray(row) ? row : [row];
        st.keys = opts.onConflict.split(",");
        return q;
      },
      eq(col: string, v: unknown) {
        st.filters.push((r) => r[col] === v);
        return q;
      },
      in(col: string, vs: unknown[]) {
        st.filters.push((r) => vs.includes(r[col]));
        return q;
      },
      is(col: string, v: unknown) {
        st.filters.push((r) => (r[col] ?? null) === v);
        return q;
      },
      async maybeSingle() {
        const res = run();
        return { data: res.data?.[0] ?? null, error: res.error };
      },
      then<T>(done: (v: ReturnType<typeof run>) => T) {
        return Promise.resolve(run()).then(done);
      },
    };
    return q;
  }

  const bucket = {
    async upload(path: string) {
      files.add(path);
      log.uploaded.push(path);
      return { error: null };
    },
    async remove(paths: string[]) {
      for (const p of paths) {
        files.delete(p);
        log.removed.push(p);
      }
      return { error: null };
    },
    async createSignedUrls(paths: string[], seconds: number) {
      log.signed.push(...paths);
      return { data: paths.filter((p) => files.has(p)).map((path) => ({ path, signedUrl: `https://signed.example/${path}?for=${seconds}s` })) };
    },
  };
  const admin = { from, storage: { from: (name: string) => (expect(name).toBe("tracker-posts"), bucket) } };
  const club = (id: string) => tables.elite_tracker_clubs.find((c) => c.id === id)!;
  return { admin, tables, files, log, club };
}

type Db = ReturnType<typeof memory>;
const at = { db: memory(), viewer: null as null | { profile: { id: string }; role: string; demo: boolean }, texts: [] as string[], tracker: true };
// the fake stands in for the service client everywhere it is handed over
type Admin = Parameters<typeof import("@/lib/elite/club-photo-server").clubPhotoPathsOf>[0];
const adminOf = (db: Db) => db.admin as unknown as Admin;

vi.mock("@/lib/elite/supabase/server", () => ({ createServiceClient: () => at.db.admin }));
vi.mock("@/lib/elite/session", () => ({ getViewer: async () => at.viewer }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/elite/coach-alerts", () => ({
  textCoaches: async (text: string) => {
    at.texts.push(text);
    return 1;
  },
}));
// the two club readers the actions use, over the same rows
vi.mock("@/lib/elite/tracker-server", () => ({
  getTracker: async () => (at.tracker ? { profile_id: at.viewer?.profile.id } : null),
  clubById: async (_admin: unknown, id: string) => at.db.tables.elite_tracker_clubs.find((c) => c.id === id) ?? null,
  membersOf: async (_admin: unknown, id: string) => at.db.tables.elite_tracker_club_members.filter((m) => m.club_id === id),
}));

const as = (id: string, role = "player") => {
  at.viewer = { profile: { id }, role, demo: false };
};
const withPhoto = (seed: Seed = {}) => {
  const db = memory({ files: [OLD], ...seed });
  db.club(CLUB).photo_path = OLD;
  at.db = db;
  return db;
};

beforeEach(() => {
  at.db = memory();
  at.viewer = null;
  at.texts = [];
  at.tracker = true;
});

// ---- The rules --------------------------------------------------------------------

describe("the file", () => {
  it("sits in the club's own folder, and nothing else counts as a club's photo", () => {
    expect(clubPhotoPath(CLUB, PHOTO)).toBe(OLD);
    expect(clubPhotoPath("nope", PHOTO)).toBeNull();
    expect(clubPhotoPath(CLUB, "../x")).toBeNull();
    expect(ownsClubPhotoPath(OLD, CLUB)).toBe(true);
    expect(ownsClubPhotoPath(OLD, OTHER)).toBe(false); // another club's photo
    expect(ownsClubPhotoPath(`${CLUB}/avatar-${PHOTO}.jpg`, CLUB)).toBe(false); // a profile photo's path
    expect(ownsClubPhotoPath(`clubs/${CLUB}/photo-${PHOTO}.jpg/x`, CLUB)).toBe(false);
    expect(ownsClubPhotoPath(`clubs/${CLUB}/../${OTHER}/photo-${PHOTO}.jpg`, CLUB)).toBe(false);
    expect(ownsClubPhotoPath(`clubs/${CLUB}/photo-${PHOTO}.png`, CLUB)).toBe(false);
    expect(ownsClubPhotoPath(null, CLUB)).toBe(false);
  });

  it("is held to the profile photo's size, and keeps the shape of a group photo", () => {
    expect(CLUB_PHOTO_MAX_BYTES).toBe(AVATAR_MAX_BYTES);
    expect(CLUB_PHOTO_SHRINK[0].edge).toBe(CLUB_PHOTO_EDGE);
    // each step is smaller than the one before it
    for (let i = 1; i < CLUB_PHOTO_SHRINK.length; i++) {
      expect(CLUB_PHOTO_SHRINK[i].edge).toBeLessThan(CLUB_PHOTO_SHRINK[i - 1].edge);
      expect(CLUB_PHOTO_SHRINK[i].compress).toBeLessThanOrEqual(CLUB_PHOTO_SHRINK[i - 1].compress);
    }
    // the logo is the club's round profile picture, so the phone cuts it
    // square (Coach Yinka, Dec 5 2026), like a profile photo; the backdrop
    // (100) is cropped wide
    const phone = code("mobile/src/club-photo.ts");
    expect(phone).toContain('const square = slot === "logo";');
    expect(phone).toContain("allowsEditing: true, aspect: square ? [1, 1] : [16, 9]");
    expect(phone).toContain('openCamera({ facing: "back", square })');
    expect(phone).toContain("fitWithin(photo.width, photo.height, step.edge)");
  });
});

describe("who may do what", () => {
  const club = { captain_id: CAPTAIN, archived_at: null };
  it("only the captain sets it, never on a club that has ended, and nobody on a club with no captain", () => {
    expect(maySetClubPhoto(club, CAPTAIN)).toBe(true);
    expect(maySetClubPhoto(club, MEMBER)).toBe(false);
    expect(maySetClubPhoto({ ...club, archived_at: "2026-11-20T00:00:00Z" }, CAPTAIN)).toBe(false);
    // a club a coach made: no captain, so nobody sets one (a coach only removes)
    expect(maySetClubPhoto({ captain_id: null, archived_at: null }, MEMBER)).toBe(false);
    expect(maySetClubPhoto({ captain_id: null, archived_at: null }, COACH)).toBe(false);
  });
  it("a member who is not the captain reports it", () => {
    const memberIds = [CAPTAIN, MEMBER];
    expect(mayReportClubPhoto({ captainId: CAPTAIN, memberIds, viewerId: MEMBER })).toBe(true);
    expect(mayReportClubPhoto({ captainId: CAPTAIN, memberIds, viewerId: CAPTAIN })).toBe(false);
    expect(mayReportClubPhoto({ captainId: CAPTAIN, memberIds, viewerId: STRANGER })).toBe(false);
    // a club with no captain: any member
    expect(mayReportClubPhoto({ captainId: null, memberIds, viewerId: MEMBER })).toBe(true);
  });
  it("members and coaches are sent it, nobody else", () => {
    expect(maySeeClubPhoto({ member: true, staff: false })).toBe(true);
    expect(maySeeClubPhoto({ member: false, staff: true })).toBe(true);
    expect(maySeeClubPhoto({ member: false, staff: false })).toBe(false);
  });
  it("the club photo is the crest; the backdrop is this week's training photo", () => {
    expect(clubCrestPhoto("own")).toBe("own");
    expect(clubCrestPhoto(null)).toBeNull();
    expect(clubCrestPhoto(undefined)).toBeNull();
    expect(clubBackdrop("training")).toBe("training");
    expect(clubBackdrop(null)).toBeNull();
    expect(clubPhotoOffered({ clubPhoto: null })).toBe(true);
    expect(clubPhotoOffered({ clubPhoto: "x" })).toBe(true);
    expect(clubPhotoOffered({})).toBe(false); // a server that cannot keep one yet
  });
});

// ---- Who is handed a link ------------------------------------------------------------

describe("who is sent the photo", () => {
  it("a member of the club is handed a short signed link, from the private bucket", async () => {
    const db = withPhoto();
    const { clubOwnPhotosFor } = await import("@/lib/elite/club-photo-server");
    const got = await clubOwnPhotosFor(adminOf(db), MEMBER, [CLUB]);
    expect(got.available).toBe(true);
    expect(got.urls.get(CLUB)).toBe(`https://signed.example/${OLD}?for=900s`);
    expect(db.log.signed).toEqual([OLD]);
  });

  it("a player who is not on the club gets no link, whatever club is asked for", async () => {
    const db = withPhoto();
    const { clubOwnPhotosFor } = await import("@/lib/elite/club-photo-server");
    const got = await clubOwnPhotosFor(adminOf(db), STRANGER, [CLUB, OTHER]);
    expect(got.urls.has(CLUB)).toBe(false);
    expect([...got.urls.keys()]).toEqual([]); // the stranger's own club has no photo
    // nothing of the club's was even signed
    expect(db.log.signed).toEqual([]);
  });

  it("a member who left the club stops being sent it", async () => {
    const db = withPhoto();
    const { clubOwnPhotosFor } = await import("@/lib/elite/club-photo-server");
    expect((await clubOwnPhotosFor(adminOf(db), MEMBER, [CLUB])).urls.size).toBe(1);
    db.tables.elite_tracker_club_members = db.tables.elite_tracker_club_members.filter((m) => m.profile_id !== MEMBER);
    expect((await clubOwnPhotosFor(adminOf(db), MEMBER, [CLUB])).urls.size).toBe(0);
  });

  it("a player who reported it is not sent it again; everyone else on the club still is", async () => {
    const db = withPhoto({ reports: [{ club_id: CLUB, photo_path: OLD, reporter_id: MEMBER, resolved_at: null }] });
    const { clubOwnPhotosFor } = await import("@/lib/elite/club-photo-server");
    expect((await clubOwnPhotosFor(adminOf(db), MEMBER, [CLUB])).urls.size).toBe(0);
    expect((await clubOwnPhotosFor(adminOf(db), CAPTAIN, [CLUB])).urls.get(CLUB)).toContain(OLD);
    // a report of an EARLIER photo hides nothing of the new one
    const NEW = `clubs/${CLUB}/photo-88888888-8888-4888-8888-888888888888.jpg`;
    db.club(CLUB).photo_path = NEW;
    db.files.add(NEW);
    expect((await clubOwnPhotosFor(adminOf(db), MEMBER, [CLUB])).urls.get(CLUB)).toContain(NEW);
  });

  it("a stored path outside the club's own folder is never signed", async () => {
    const db = memory({ files: [`clubs/${OTHER}/photo-${PHOTO}.jpg`, `${CAPTAIN}/avatar-${PHOTO}.jpg`] });
    const { clubOwnPhotosFor } = await import("@/lib/elite/club-photo-server");
    for (const path of [`clubs/${OTHER}/photo-${PHOTO}.jpg`, `${CAPTAIN}/avatar-${PHOTO}.jpg`, "https://elsewhere.example/x.jpg"]) {
      db.club(CLUB).photo_path = path;
      expect((await clubOwnPhotosFor(adminOf(db), MEMBER, [CLUB])).urls.size).toBe(0);
    }
    expect(db.log.signed).toEqual([]);
  });

  it("until 094 is applied nothing is shown and the app is told nothing can be set", async () => {
    const db = memory({ notApplied: true });
    const { clubOwnPhotosFor, clubPhotoPathsOf } = await import("@/lib/elite/club-photo-server");
    expect(await clubPhotoPathsOf(adminOf(db), [CLUB])).toBeNull();
    expect(await clubOwnPhotosFor(adminOf(db), MEMBER, [CLUB])).toEqual({ available: false, urls: new Map() });
  });

  it("the app's club readers hand the photo only through that check, and other clubs keep the crest", () => {
    const server = code("lib/elite/club-app-server.ts");
    // the card and the page: the viewer's own id from the session, the clubs from myClubsFor
    expect(server).toContain("clubOwnPhotosFor(admin, viewer.profile.id, ids)");
    expect(server).toContain('clubOwnImagesFor(admin, viewer.profile.id, ids, "backdrop")');
    expect(server).toContain("clubOwnPhotosFor(admin, viewer.profile.id, [clubId])");
    expect(server).toContain('clubOwnImagesFor(admin, viewer.profile.id, [clubId], "backdrop")');
    expect(server).toContain("...(own.available ? { clubPhoto: own.urls.get(clubId) ?? null } : {})");
    expect(server).toContain("...(backdrop.available ? { clubBackdrop: backdrop.urls.get(clubId) ?? null } : {})");
    // clubs near you: a crest, a name, a record and a count, never a photo
    const near = server.slice(server.indexOf("export async function appClubNearFor"), server.indexOf("// ---- Games out of the app"));
    expect(near).not.toMatch(/photo/i);
    // the weekly matchup's two sides and a profile's club list carry no photo
    expect(code("lib/elite/club-matchups.ts")).not.toMatch(/clubPhoto|photo_path/);
    expect(code("lib/elite/club-matchups-server.ts")).not.toMatch(/clubPhoto|photo_path|club-photo/);
    expect(code("lib/elite/free-app-server.ts")).not.toMatch(/clubPhoto|club-photo/);
    // and the one place a link is made never uses a public address
    const own = code("lib/elite/club-photo-server.ts");
    expect(own).not.toMatch(/getPublicUrl/);
    expect(own).toContain("createSignedUrls(paths, POST_URL_SECONDS)");
    // the club row is never read with its photo by the shared club readers,
    // so a database without the column reads clubs exactly as before
    expect(code("lib/elite/tracker-server.ts")).toContain('const CLUB_COLUMNS = "id, name, join_code, kind, captain_id, archived_at";');
  });
});

// ---- Setting, changing, removing ------------------------------------------------------

describe("the captain sets, changes and removes it", () => {
  it("stores the new photo in the club's folder and points the club at it", async () => {
    const db = at.db;
    const { saveClubPhotoAs } = await import("@/lib/elite/club-photo-server");
    expect(await saveClubPhotoAs(CAPTAIN, CLUB, JPEG)).toBe("ok");
    const path = db.club(CLUB).photo_path as string;
    expect(ownsClubPhotoPath(path, CLUB)).toBe(true);
    expect(db.log.uploaded).toEqual([path]);
    expect(db.files.has(path)).toBe(true);
    expect(db.log.removed).toEqual([]);
  });

  it("deletes the old file when a new photo replaces it, and closes the reports on the old one", async () => {
    const db = withPhoto({ reports: [{ club_id: CLUB, photo_path: OLD, reporter_id: MEMBER, resolved_at: null, action: null }] });
    const { saveClubPhotoAs } = await import("@/lib/elite/club-photo-server");
    expect(await saveClubPhotoAs(CAPTAIN, CLUB, JPEG)).toBe("ok");
    const path = db.club(CLUB).photo_path as string;
    expect(path).not.toBe(OLD);
    expect(db.log.removed).toEqual([OLD]);
    expect(db.files.has(OLD)).toBe(false);
    expect(db.files.has(path)).toBe(true);
    expect(db.tables.elite_club_photo_reports[0].action).toBe("replaced");
    expect(db.tables.elite_club_photo_reports[0].resolved_at).not.toBeNull();
  });

  it("anyone but the captain is refused before a byte is stored", async () => {
    const db = withPhoto();
    const { saveClubPhotoAs } = await import("@/lib/elite/club-photo-server");
    expect(await saveClubPhotoAs(MEMBER, CLUB, JPEG)).toBe("not_captain");
    expect(await saveClubPhotoAs(STRANGER, CLUB, JPEG)).toBe("not_captain");
    // a club a coach made has no captain: nobody sets one, a member included
    expect(await saveClubPhotoAs(MEMBER, COACH_CLUB, JPEG)).toBe("not_captain");
    expect(await saveClubPhotoAs(CAPTAIN, "44444444-4444-4444-8444-444444444444", JPEG)).toBe("no_club");
    // a club that has ended
    db.club(CLUB).archived_at = "2026-11-20T00:00:00Z";
    expect(await saveClubPhotoAs(CAPTAIN, CLUB, JPEG)).toBe("not_captain");
    expect(db.log.uploaded).toEqual([]);
    expect(db.log.removed).toEqual([]);
    expect(db.club(CLUB).photo_path).toBe(OLD);
  });

  it("takes only a small JPEG", async () => {
    const { saveClubPhotoAs } = await import("@/lib/elite/club-photo-server");
    expect(await saveClubPhotoAs(CAPTAIN, CLUB, Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2]))).toBe("bad");
    const big = new Uint8Array(CLUB_PHOTO_MAX_BYTES + 1);
    big.set([0xff, 0xd8, 0xff]);
    expect(await saveClubPhotoAs(CAPTAIN, CLUB, big)).toBe("bad");
    expect(at.db.log.uploaded).toEqual([]);
  });

  it("a write that could not be finished leaves the club as it was, with no stray file", async () => {
    const db = withPhoto({ pointerFails: true });
    const { saveClubPhotoAs } = await import("@/lib/elite/club-photo-server");
    expect(await saveClubPhotoAs(CAPTAIN, CLUB, JPEG)).toBe("error");
    expect(db.club(CLUB).photo_path).toBe(OLD);
    expect(db.files.has(OLD)).toBe(true); // the old photo is still there
    expect(db.log.removed).toEqual(db.log.uploaded); // the new file was taken back out
    expect([...db.files]).toEqual([OLD]);
  });

  it("says so when the server cannot keep one yet (094 not applied)", async () => {
    at.db = memory({ notApplied: true });
    const { saveClubPhotoAs } = await import("@/lib/elite/club-photo-server");
    expect(await saveClubPhotoAs(CAPTAIN, CLUB, JPEG)).toBe("unavailable");
    expect(at.db.log.uploaded).toEqual([]);
  });

  it("Remove the club photo: the captain only; the file and the pointer both go", async () => {
    const db = withPhoto();
    const { removeMyClubPhoto } = await import("@/lib/elite/club-photo-actions");
    as(MEMBER);
    expect(await removeMyClubPhoto(CLUB)).toEqual({ ok: false, error: CLUB_PHOTO_WORDS.captainOnly });
    as(STRANGER);
    expect((await removeMyClubPhoto(CLUB)).ok).toBe(false);
    as(COACH, "coach"); // a coach uses the coach's own action
    expect((await removeMyClubPhoto(CLUB)).ok).toBe(false);
    expect(db.club(CLUB).photo_path).toBe(OLD);
    expect(db.log.removed).toEqual([]);
    as(CAPTAIN);
    expect(await removeMyClubPhoto(CLUB)).toEqual({ ok: true });
    expect(db.club(CLUB).photo_path).toBeNull();
    expect(db.log.removed).toEqual([OLD]);
    expect(db.files.size).toBe(0);
  });

  it("the backdrop (100) is its own image: set, changed and removed without touching the logo", async () => {
    const db = withPhoto();
    const { saveClubImageAs, clubOwnImagesFor } = await import("@/lib/elite/club-photo-server");
    expect(await saveClubImageAs(CAPTAIN, CLUB, JPEG, "backdrop")).toBe("ok");
    const first = db.club(CLUB).backdrop_path as string;
    expect(ownsClubImagePath(first, CLUB, "backdrop")).toBe(true);
    expect(ownsClubImagePath(first, CLUB, "logo")).toBe(false);
    expect(db.club(CLUB).photo_path).toBe(OLD);
    // members are sent it; a stranger is not
    expect((await clubOwnImagesFor(adminOf(db), MEMBER, [CLUB], "backdrop")).urls.has(CLUB)).toBe(true);
    expect((await clubOwnImagesFor(adminOf(db), STRANGER, [CLUB], "backdrop")).urls.has(CLUB)).toBe(false);
    // a new one replaces it and the old file goes
    expect(await saveClubImageAs(CAPTAIN, CLUB, JPEG, "backdrop")).toBe("ok");
    expect(db.club(CLUB).backdrop_path).not.toBe(first);
    expect(db.files.has(first)).toBe(false);
    // only the captain
    expect(await saveClubImageAs(MEMBER, CLUB, JPEG, "backdrop")).toBe("not_captain");
    // the captain takes the backdrop off; the logo stays
    const { removeMyClubPhoto } = await import("@/lib/elite/club-photo-actions");
    as(CAPTAIN);
    expect(await removeMyClubPhoto(CLUB, "backdrop")).toEqual({ ok: true });
    expect(db.club(CLUB).backdrop_path).toBeNull();
    expect(db.club(CLUB).photo_path).toBe(OLD);
    expect(db.files.has(OLD)).toBe(true);
  });

  it("a coach's Remove and a club ending take both images down", async () => {
    const db = withPhoto();
    const { saveClubImageAs, endClubPhoto } = await import("@/lib/elite/club-photo-server");
    expect(await saveClubImageAs(CAPTAIN, CLUB, JPEG, "backdrop")).toBe("ok");
    await endClubPhoto(adminOf(db), CLUB);
    expect(db.club(CLUB).photo_path).toBeNull();
    expect(db.club(CLUB).backdrop_path).toBeNull();
    expect(db.files.size).toBe(0);
  });

  it("nobody signed in, or an account with no free app, does nothing", async () => {
    const db = withPhoto();
    const { removeMyClubPhoto, reportClubPhoto } = await import("@/lib/elite/club-photo-actions");
    expect((await removeMyClubPhoto(CLUB)).ok).toBe(false);
    expect((await reportClubPhoto(CLUB)).ok).toBe(false);
    as(CAPTAIN);
    at.tracker = false;
    expect((await removeMyClubPhoto(CLUB)).ok).toBe(false);
    expect(db.club(CLUB).photo_path).toBe(OLD);
  });
});

// ---- Reporting, and the coach ----------------------------------------------------------

describe("a member reports it, a coach removes it", () => {
  it("a member's report is recorded against that photo, and the coaches get one text a photo", async () => {
    const db = withPhoto();
    const { reportClubPhoto } = await import("@/lib/elite/club-photo-actions");
    as(MEMBER);
    expect(await reportClubPhoto(CLUB)).toEqual({ ok: true });
    expect(db.tables.elite_club_photo_reports).toHaveLength(1);
    expect(db.tables.elite_club_photo_reports[0]).toMatchObject({ club_id: CLUB, photo_path: OLD, reporter_id: MEMBER, resolved_at: null });
    expect(at.texts).toEqual([clubPhotoReportText("Renegados FC", "https://thestriveapp.com/coach/free")]);
    // the same player again: one row, no second text
    expect(await reportClubPhoto(CLUB)).toEqual({ ok: true });
    expect(db.tables.elite_club_photo_reports).toHaveLength(1);
    // a second member of the club: a second row, still one text
    db.tables.elite_tracker_club_members.push({ club_id: CLUB, profile_id: COACH, joined_at: "2026-11-05T00:00:00Z" });
    as(COACH);
    expect(await reportClubPhoto(CLUB)).toEqual({ ok: true });
    expect(db.tables.elite_club_photo_reports).toHaveLength(2);
    expect(at.texts).toHaveLength(1);
  });

  it("the captain, and a player who is not on the club, cannot report it", async () => {
    const db = withPhoto();
    const { reportClubPhoto } = await import("@/lib/elite/club-photo-actions");
    as(CAPTAIN);
    expect((await reportClubPhoto(CLUB)).ok).toBe(false);
    as(STRANGER);
    // told exactly what a player is told about a club that does not exist
    expect(await reportClubPhoto(CLUB)).toEqual(await reportClubPhoto("55555555-5555-4555-8555-555555555555"));
    expect(db.tables.elite_club_photo_reports).toEqual([]);
    expect(at.texts).toEqual([]);
  });

  it("there is nothing to report on a club with no photo", async () => {
    const { reportClubPhoto } = await import("@/lib/elite/club-photo-actions");
    as(MEMBER);
    expect(await reportClubPhoto(CLUB)).toEqual({ ok: false, error: CLUB_PHOTO_WORDS.gone });
    expect(at.texts).toEqual([]);
  });

  it("the text to the coaches names the club and never the reporter", () => {
    const text = clubPhotoReportText("Renegados FC", "https://thestriveapp.com/coach/free");
    expect(text).toBe("A crew photo in the free app was reported (Renegados FC). Look at it here: https://thestriveapp.com/coach/free");
    const actions = code("lib/elite/club-photo-actions.ts");
    expect(actions).toContain("if (res.first) await textCoaches(clubPhotoReportText(club.name,");
    expect(actions).not.toMatch(/textCoaches\([^)]*profileId/);
  });

  it("Remove the photo: a coach only; the file goes and the reports close as removed", async () => {
    const db = withPhoto({ reports: [{ club_id: CLUB, photo_path: OLD, reporter_id: MEMBER, resolved_at: null, action: null, resolved_by: null }] });
    const { removeClubPhoto } = await import("@/lib/elite/club-photo-actions");
    for (const who of [CAPTAIN, MEMBER, STRANGER]) {
      as(who);
      expect(await removeClubPhoto(CLUB)).toEqual({ ok: false, error: "Only a coach can do this." });
    }
    expect(db.club(CLUB).photo_path).toBe(OLD);
    as(COACH, "coach");
    expect(await removeClubPhoto(CLUB)).toEqual({ ok: true });
    expect(db.club(CLUB).photo_path).toBeNull();
    expect(db.log.removed).toEqual([OLD]);
    expect(db.tables.elite_club_photo_reports[0]).toMatchObject({ action: "removed", resolved_by: COACH });
    expect(db.tables.elite_club_photo_reports[0].resolved_at).not.toBeNull();
  });

  it("No action: a coach only; the photo stays up and the reports close", async () => {
    const db = withPhoto({ reports: [{ club_id: CLUB, photo_path: OLD, reporter_id: MEMBER, resolved_at: null, action: null, resolved_by: null }] });
    const { dismissClubPhotoReports } = await import("@/lib/elite/club-photo-actions");
    as(MEMBER);
    expect((await dismissClubPhotoReports(CLUB)).ok).toBe(false);
    expect(db.tables.elite_club_photo_reports[0].resolved_at).toBeNull();
    as(COACH, "admin");
    expect(await dismissClubPhotoReports(CLUB)).toEqual({ ok: true });
    expect(db.club(CLUB).photo_path).toBe(OLD);
    expect(db.files.has(OLD)).toBe(true);
    expect(db.tables.elite_club_photo_reports[0]).toMatchObject({ action: "none", resolved_by: COACH });
    // it stays hidden from the player who reported it
    const { clubOwnPhotosFor } = await import("@/lib/elite/club-photo-server");
    expect((await clubOwnPhotosFor(adminOf(db), MEMBER, [CLUB])).urls.size).toBe(0);
  });

  it("a coach is never given a way to set a club's photo", () => {
    const actions = read("lib/elite/club-photo-actions.ts");
    const coachSide = actions.slice(actions.indexOf("// ---- Coach side"));
    expect(coachSide).not.toMatch(/saveClubPhotoAs|saveClubImageAs|upload\(/);
    // the one writer of a club image is held to the captain in the write itself
    const save = code("lib/elite/club-photo-server.ts");
    expect(save).toMatch(/\.update\(\{ \[CLUB_IMAGE_COLUMN\[slot\]\]: path \}\)\s*\.eq\("id", clubId\)\s*\.eq\("captain_id", profileId\)\s*\.is\("archived_at", null\)/);
    expect(code("components/elite/ClubPhotoReports.tsx")).not.toMatch(/type="file"|saveClubPhoto/);
  });

  it("the coach queue shows the club, the photo, Remove the photo and No action", () => {
    const queue = read("components/elite/ClubPhotoReports.tsx");
    expect(queue).toContain("Reported club pictures");
    expect(queue).toContain("{r.name}");
    expect(queue).toContain("removeClubPhoto(r.club_id)");
    expect(queue).toContain("Remove the pictures");
    // the logo and the backdrop (100) are reported together
    expect(queue).toContain("r.backdropUrl");
    expect(queue).toContain("dismissClubPhotoReports(r.club_id)");
    expect(queue).toContain("No action");
    const page = read("app/(coach)/coach/free/page.tsx");
    expect(page).toContain("<ClubPhotoReports reports={data.clubPhotoReports} />");
    expect(page).toContain("data.clubPhotoReports.length");
    const overview = code("lib/elite/tracker-coach.ts");
    // only open reports, and only while the photo is still up
    expect(overview).toMatch(/\.from\("elite_club_photo_reports"\)\s*\.select\("club_id, reporter_id, created_at"\)\s*\.is\("resolved_at", null\)/);
    expect(overview).toContain(".filter(([id]) => clubPhotoUrl.has(id) || clubBackdropUrl.has(id))");
    expect(overview).toContain("clubPhotosForCoach(admin,");
  });
});

// ---- A crew that ends ---------------------------------------------------------------------

describe("when a club ends, its photo goes with it", () => {
  it("the file and the pointer are removed, and its reports are closed", async () => {
    const db = withPhoto({ reports: [{ club_id: CLUB, photo_path: OLD, reporter_id: MEMBER, resolved_at: null, action: null }] });
    const { endClubPhoto } = await import("@/lib/elite/club-photo-server");
    await endClubPhoto(adminOf(db), CLUB);
    expect(db.club(CLUB).photo_path).toBeNull();
    expect(db.log.removed).toEqual([OLD]);
    expect(db.tables.elite_club_photo_reports[0].resolved_at).not.toBeNull();
    // a club with no photo, or a database without 094: nothing happens, nothing throws
    await endClubPhoto(adminOf(db), OTHER);
    await endClubPhoto(adminOf(memory({ notApplied: true })), CLUB);
    expect(db.log.removed).toEqual([OLD]);
  });

  it("every place a club is ended calls it", () => {
    const walk = (dir: string, out: string[] = []): string[] => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p, out);
        else if (/\.tsx?$/.test(name)) out.push(p);
      }
      return out;
    };
    const ENDS = /archived_at: new Date\(\)\.toISOString\(\)/g;
    const enders = [...walk(join(root, "lib")), ...walk(join(root, "app"))].filter((f) => readFileSync(f, "utf8").includes("archived_at: new Date().toISOString()"));
    expect(enders.map((f) => f.slice(root.length + 1)).sort()).toEqual(["lib/elite/official-teams-server.ts", "lib/elite/tracker-actions.ts", "lib/elite/tracker-server.ts"]);
    for (const f of enders) {
      const src = readFileSync(f, "utf8").replace(/^\s*\/\/.*$/gm, "");
      const ends = src.match(ENDS)?.length ?? 0;
      const clears = src.match(/await endClubPhoto\(/g)?.length ?? 0;
      expect(clears, f).toBe(ends);
      // each ending is followed by its clearing, before the next ending
      let from = 0;
      for (let i = 0; i < ends; i++) {
        const end = src.indexOf("archived_at: new Date().toISOString()", from);
        const clear = src.indexOf("await endClubPhoto(", end);
        const nextEnd = src.indexOf("archived_at: new Date().toISOString()", end + 1);
        expect(clear, f).toBeGreaterThan(end);
        if (nextEnd > -1) expect(clear, f).toBeLessThan(nextEnd);
        from = end + 1;
      }
    }
    // a captain who leaves with players still in the club hands it over: the photo stays
    const actions = code("lib/elite/tracker-actions.ts");
    expect(actions).toContain("if (!next) await endClubPhoto(o.admin, clubId);");
    expect(code("lib/elite/tracker-server.ts")).toContain("if (!next) await endClubPhoto(admin, club.id);");
  });

  it("an account that is deleted takes none of a club's photos with it", () => {
    // account files are removed by the account's own folder; a club's photo
    // is in the club's folder and stays with the club
    const server = code("lib/elite/tracker-server.ts");
    const files = server.slice(server.indexOf("export async function removeTrackerFiles"), server.indexOf("// ---- Clubs ---"));
    expect(files).toContain(".list(profileId,");
    expect(clubPhotoPath(CLUB, PHOTO)!.startsWith("clubs/")).toBe(true);
  });
});

// ---- The route, the migration, the screens, the words -----------------------------------------

describe("the app's photo route", () => {
  const route = read("app/api/app/free/clubs/[id]/photo/route.ts");
  it("cleans the JPEG, takes the club from the address and the caller from the token", () => {
    expect(route).toContain('access: "free_app"');
    expect(route).toContain("cleanJpeg(new Uint8Array(await file.arrayBuffer()))");
    expect(route).toContain("file.size > CLUB_PHOTO_MAX_BYTES");
    // the logo by default, the backdrop (100) with ?slot=backdrop
    expect(route).toContain('const slot = clubImageSlot(new URL(r.url).searchParams.get("slot"));');
    expect(route).toContain("saveClubImageAs(viewer.profile.id, id, photo, slot)");
    expect(route).toContain('removeMyClubPhoto(id, clubImageSlot(new URL(r.url).searchParams.get("slot")))');
    expect(route).toContain("rateLimit(`club-photo:${viewer.profile.id}`");
    // nothing but the file is read from the form
    expect(route.match(/form\.get\(/g)).toEqual(["form.get("]);
    expect(route).toContain('form.get("photo")');
    expect(route).toContain("removeMyClubPhoto(id, ");
  });
  it("the report is the club route's, through the club photo's own action", () => {
    const club = read("app/api/app/free/clubs/[id]/route.ts");
    expect(club).toMatch(/case "report_photo":\s*return answer\(await reportClubPhoto\(id\)\);/);
  });
});

describe("migration 094", () => {
  const sql = read("supabase/migrations/094_club_photo.sql");
  const statements = sql.replace(/--.*$/gm, "");
  it("only adds: no drop, no delete, no policy changed, safe to run twice", () => {
    expect(statements).not.toMatch(/\bdrop\b|\btruncate\b|alter policy|^\s*(delete|update)\b/im);
    expect(statements).toContain("add column if not exists photo_path text");
    expect(statements).toContain("create table if not exists public.elite_club_photo_reports");
    expect(statements).toContain("create index if not exists");
    expect(statements.match(/create policy/gi)).toHaveLength(1);
    expect(statements).toContain("if not exists (select 1 from pg_policies");
    expect(statements).toContain("if not exists (select 1 from pg_constraint");
  });
  it("row security is on, and the only policy is a coach read", () => {
    expect(statements).toContain("alter table public.elite_club_photo_reports enable row level security");
    expect(statements).toMatch(/create policy elite_club_photo_reports_coach_read on public\.elite_club_photo_reports\s+for select using \(public\.elite_is_coach\(\)\)/);
    expect(statements).not.toMatch(/for (insert|update|all)/i);
    // no storage policy: a player can neither read nor write the folder
    expect(statements).not.toMatch(/storage\./);
  });
  it("holds the photo to the club's own folder, and a report to one member and photo", () => {
    expect(statements).toContain("split_part(photo_path, '/', 2) = id::text");
    expect(statements).toContain("unique (club_id, reporter_id, photo_path)");
    expect(statements).toContain("check (action is null or action in ('removed', 'none', 'replaced'))");
    expect(statements).toContain("references public.elite_tracker_clubs(id) on delete cascade");
    // the path the server writes passes the database's own check
    const pattern = /photo_path ~ '([^']+)'/.exec(statements)![1];
    expect(new RegExp(pattern).test(clubPhotoPath(CLUB, PHOTO)!)).toBe(true);
    expect(new RegExp(pattern).test(`${CLUB}/avatar-${PHOTO}.jpg`)).toBe(false);
  });
});

describe("the two native screens", () => {
  const tab = read("mobile/app/(free)/clubs.tsx");
  const home = read("mobile/src/CrewHome.tsx");
  const page = read("mobile/app/club/[id]/index.tsx");
  const manage = read("mobile/app/club/[id]/manage.tsx");
  const phone = read("mobile/src/club-photo.ts");

  it("the logo is the round crest; behind it is the captain's backdrop or black, never a training photo (Dec 5 2026)", () => {
    // the crew home (121, src/CrewHome.tsx) leads the tab: its backdrop and its logo
    expect(home).toContain("const backdrop = clubBackdrop(club.clubBackdrop);");
    expect(home).toContain("photo={clubCrestPhoto(club.clubPhoto)}");
    expect(tab).toContain("photo={clubCrestPhoto(club.clubPhoto)}");
    expect(page).toContain("photo={clubCrestPhoto(c.clubPhoto)}");
    expect(home).not.toMatch(/clubBackdrop\(club\.(clubPhoto|photo)\)/);
    expect(home).toMatch(/\{backdrop \? \(\s*<>\s*<Image source=\{\{ uri: backdrop \}\}/);
    expect(page).toContain("const heroPhoto = clubBackdrop(c?.clubBackdrop);");
    // no picture: black, never the crest's colour or a teammate's photo
    expect(tab).not.toContain("CrestGlow");
    expect(home).not.toContain("CrestGlow");
    expect(page).not.toContain("CrestGlow");
    expect(page).not.toMatch(/heroPhoto = [^;]*photoUrl/);
    // the logo leads the page, big and centred, the name under it
    expect(page).toContain("<Crest club={c} size={LOGO} ring={crestRing(c.byCoach)} photo={clubCrestPhoto(c.clubPhoto)} />");
    // the server sends no training photo for the card's backdrop
    expect(code("lib/elite/club-app-server.ts")).toContain("photo: null,");
  });

  it("the captain opens Edit crew from the club's page and from Manage", () => {
    expect(page).toMatch(/c\.captain && !c\.ended \? \([\s\S]{0,120}label=\{CLUB_EDIT_WORDS\.button\}/);
    expect(page).toContain("router.push(`/club/${c.id}/edit` as Href)");
    expect(manage).toContain("router.push(`/club/${c.id}/edit` as Href)");
    // the pictures are changed in Edit crew only
    expect(manage).not.toMatch(/pickClubPhoto|saveClubPhoto|removeClubPhoto/);
  });

  it("a member who is not the captain can report it, from the club page's menu", () => {
    expect(page).toContain("...((page.clubPhoto || page.clubBackdrop) && !page.captain");
    expect(page).toContain("label: CLUB_PHOTO_WORDS.report,");
    expect(page).toContain("reportClubPhoto(page.id)");
    expect(phone).toContain('body: { do: "report_photo" }');
  });

  it("Edit crew: the logo, the backdrop (only where one can be kept) and the name, for the captain only", () => {
    const edit = read("mobile/app/club/[id]/edit.tsx");
    expect(edit).toContain("const notCaptain = Boolean(c && (!c.captain || c.ended));");
    expect(edit).toContain("{clubPhotoOffered(c) ? (");
    expect(edit).toContain("{clubBackdropOffered(c) ? (");
    expect(edit).toContain("title: words.title,");
    expect(edit).toContain("message: words.line,");
    expect(edit).toContain("label: CLUB_PHOTO_WORDS.take,");
    expect(edit).toContain("label: CLUB_PHOTO_WORDS.choose,");
    // Remove only while there is one, asked once more, and marked as the one that takes something away
    expect(edit).toMatch(/\.\.\.\(has\(slot\)\s*\? \[\s*\{\s*label: words\.remove,\s*destructive: true,/);
    expect(edit).toContain("removeClubPhoto(c.id, slot)");
    expect(edit).toContain("saveClubPhoto(c!.id, got.photo, slot)");
    expect(edit).toContain("renameClub(c.id, typed)");
    expect(read("mobile/app/_layout.tsx")).toContain('<Stack.Screen name="club/[id]/edit" />');
  });

  it("the photo is sent as plain bytes, the camera is asked first, and only a still photo is picked", () => {
    expect(phone).toContain('oneFileForm("photo", "club.jpg", "image/jpeg", bytes)');
    expect(phone).toContain("base64: true");
    expect(phone).not.toMatch(/new FormData\b/);
    expect(phone.indexOf("requestCameraPermissionsAsync")).toBeLessThan(phone.indexOf("openCamera({"));
    expect(phone).toContain("if (!asked.granted) return { off: true };");
    expect(phone).toContain("Linking.openSettings()");
    for (const m of phone.matchAll(/mediaTypes:\s*\[([^\]]*)\]/g)) expect(m[1]).toBe('"images"');
    // the photo library is allowed here; it still never starts a training clock
    expect(phone).toContain("launchImageLibraryAsync");
    expect(read("mobile/app/post.tsx")).not.toMatch(/club-photo/);
  });

  it("the example build answers the new calls, and one example club has a photo", () => {
    const fx = read("mobile/src/api/fixtures-clubs.ts");
    expect(fx).toContain('"c-renegados": "push-pull-fake-roll",');
    expect(fx).toContain('if (more === "photo") {');
    expect(fx).toContain('if (b.do === "report_photo") live.photoReported.add(id);');
    // our own stills, through the same helper as every other example photo
    expect(fx).toContain("return STARTING_PHOTOS[id] ? m(STARTING_PHOTOS[id]) : null;");
    expect(fx).toContain("if (live.photoSet.has(id)) return m(ADDED_PHOTO);");
    for (const still of ["push-pull-fake-roll", "speed-zigzag-sprint-and-backpedal", "speed-15-yard-sprint"]) {
      expect(fx).toContain(`"${still}"`);
      expect(statSync(join(root, "public/drills/posters", `${still}.jpg`)).isFile()).toBe(true);
    }
  });

  it("the iPhone's own permission sentences name the club photo", () => {
    const app = JSON.parse(read("mobile/app.json")).expo;
    const picker = app.plugins.find((p: unknown) => Array.isArray(p) && p[0] === "expo-image-picker")[1];
    expect(picker.cameraPermission).toContain("your club photo");
    expect(picker.photosPermission).toContain("your club photo");
  });
});

describe("the website", () => {
  it("the club's page leads with the club photo for a member or a coach, through the same check", () => {
    const server = code("lib/elite/tracker-server.ts");
    const page = server.slice(server.indexOf("export async function clubPageFor"), server.indexOf("export async function profileFor"));
    expect(page).toContain("(await clubPhotosForCoach(admin, [clubId])).get(clubId)");
    expect(page).toContain("(await clubOwnPhotosFor(admin, viewer.profile.id, [clubId])).urls.get(clubId)");
    expect(page).toContain("if (own) heroUrl = own;");
    // nobody but a member or a coach ever gets a page back at all
    expect(page.indexOf("if (!club && !staff) return null;")).toBeLessThan(page.indexOf("clubOwnPhotosFor("));
  });
});

describe("the words", () => {
  const lines: string[] = [...Object.values(CLUB_PHOTO_WORDS), ...Object.values(CLUB_BACKDROP_WORDS), ...Object.values(CLUB_EDIT_WORDS)];
  it("are the owner's: short, plain, and they name the club photo", () => {
    expect(CLUB_PHOTO_WORDS.row).toBe("Crew logo");
    expect(CLUB_PHOTO_WORDS.title).toBe("Your crew's logo");
    expect(CLUB_PHOTO_WORDS.take).toBe("Take a photo");
    expect(CLUB_PHOTO_WORDS.choose).toBe("Choose from photos");
    expect(CLUB_PHOTO_WORDS.remove).toBe("Remove the crew logo");
    expect(CLUB_PHOTO_WORDS.report).toBe("Report the crew's pictures");
    expect(CLUB_PHOTO_WORDS.line).toBe("Only the players in your crew see the crew logo. A coach can take it down.");
    expect(CLUB_BACKDROP_WORDS.row).toBe("Backdrop");
    expect(CLUB_BACKDROP_WORDS.add).toBe("Add a backdrop");
    expect(CLUB_EDIT_WORDS.button).toBe("Edit crew");
    for (const l of lines) expect(l.length, l).toBeLessThanOrEqual(130);
  });
  it("never use a dash, an exclamation mark, an emoji, they / them / their, or a word for a machine", () => {
    for (const l of [...lines, clubPhotoReportText("Renegados FC", "https://thestriveapp.com/coach/free")]) {
      expect(l, l).not.toMatch(/[‒-―]|!|\p{Extended_Pictographic}/u);
      expect(l, l).not.toMatch(/\b(they|them|their)\b/i);
      expect(l, l).not.toMatch(/\bAI\b|automated|algorithm/i);
      // nothing says a player has not trained, or counts what was missed
      expect(l, l).not.toMatch(/missed|has not trained|hasn't trained|behind|streak/i);
    }
  });
  it("the report never tells the club who sent it", () => {
    expect(CLUB_PHOTO_WORDS.reportBody).toContain("Nobody is told who reported it.");
    // the reporter's id is stored for the coaches and sent to no player
    expect(code("lib/elite/club-app-server.ts")).not.toMatch(/elite_club_photo_reports|reporter_id/);
  });
});
