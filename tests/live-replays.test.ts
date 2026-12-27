import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { generateKeyPairSync } from "node:crypto";

// REPLAYS THE COACH PUBLISHES OR DELETES, AND PAST SHOWS (110; Coach Yinka,
// Dec 24 2026: "make it so i can delete or publish"). What is held here:
//   - the published rule: a Mux recording is a draft until a coach publishes
//     it; a replay link the coach typed counts as published; before 110 every
//     recording reads as a draft (fails closed)
//   - the webhook stores the asset id and leaves the recording a draft
//   - delete: Mux 204 and 404 clear the row, anything else changes nothing,
//     an old recording with no asset id only leaves the app
//   - the library: published only, newest first, members whose offer has the
//     call only
//   - the watch route refuses a past show that is not published, and signs
//     a recording only once it is

const MIN = 60_000;
const ID1 = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";
const ID3 = "33333333-3333-4333-8333-333333333333";
// Sunday Jan 10 2027, 7 PM New York
const START_ISO = "2027-01-11T00:00:00.000Z";
const START = Date.parse(START_ISO);
const iso = (n: number) => new Date(n).toISOString();

type Row = Record<string, unknown>;
const db = {
  calls: [] as Row[],
  settings: [] as Row[],
  missing: new Set<string>(),
  updates: [] as { patch: Row; id: unknown }[],
};

function rows(table: string): Row[] {
  if (table === "elite_live_calls") return db.calls;
  if (table === "elite_settings") return db.settings;
  return [];
}

// A stand-in for the Supabase client: filters, order, a column that is not
// there yet (db.missing) answers 42703 the way PostgREST does.
function builder(table: string) {
  let out = [...rows(table)];
  let patch: Row | null = null;
  let error: { code: string; message: string } | null = null;
  let eqId: unknown = undefined;
  let picked: string[] | null = null;
  const pick = (r: Row) => (picked ? Object.fromEntries(picked.filter((c) => c in r).map((c) => [c, r[c]])) : r);
  const miss = (cols: string[]) => {
    const m = cols.find((c) => db.missing.has(c.trim()));
    if (m) error = { code: "42703", message: `column elite_live_calls.${m} does not exist` };
  };
  const b: Record<string, unknown> = {
    select: (cols = "*") => {
      const list = String(cols).split(",").map((c) => c.trim());
      miss(list);
      // only the columns asked for, as PostgREST answers (applied at the end)
      if (cols !== "*") picked = list;
      return b;
    },
    update: (p: Row) => ((patch = p), miss(Object.keys(p)), b),
    order: (col: string, o?: { ascending?: boolean }) => (
      (out = [...out].sort((x, y) => String(x[col]).localeCompare(String(y[col])) * (o?.ascending === false ? -1 : 1))), b
    ),
    limit: () => b,
    not: () => b,
    eq: (col: string, v: unknown) => {
      if (col === "id") eqId = v;
      out = out.filter((r) => r[col] === v);
      return b;
    },
    gte: (col: string, v: string) => ((out = out.filter((r) => String(r[col]) >= v)), b),
    lte: (col: string, v: string) => ((out = out.filter((r) => String(r[col]) <= v)), b),
    in: (col: string, vs: string[]) => ((out = out.filter((r) => vs.includes(String(r[col])))), b),
    maybeSingle: () => Promise.resolve({ data: out[0] ? pick(out[0]) : null, error: null }),
    then: (ok: (v: { data: unknown; error: unknown }) => unknown) => {
      if (patch && !error) {
        for (const r of out) Object.assign(r, patch);
        db.updates.push({ patch, id: eqId });
      }
      return Promise.resolve({ data: error ? null : out.map(pick), error }).then(ok);
    },
  };
  return b;
}
vi.mock("@/lib/elite/supabase/server", () => ({
  createServiceClient: () => ({ from: (t: string) => builder(t), rpc: async () => ({ error: null }) }),
}));
vi.mock("next/cache", async (actual) => ({ ...(await actual<typeof import("next/cache")>()), unstable_noStore: () => undefined }));
vi.mock("@/lib/elite/app-api", () => ({
  appRoute: (opts: unknown, h: (ctx: unknown) => unknown) => Object.assign(h, { opts }),
  appJson: (body: unknown, status = 200) => ({ body, status }),
}));

import {
  REPLAY_WORDS as R,
  currentLiveCall,
  hasReplay,
  liveCallState,
  pastShow,
  publishedPlaybackId,
  publishedReplays,
  replayStatus,
  type LiveCallRow,
} from "@/lib/elite/live-call";
import { muxEventAction, sundayLiveMode } from "@/lib/elite/sunday-live";
import { deleteMuxAsset } from "@/lib/elite/mux";
import { applyMuxEvent, watchViewFor } from "@/lib/elite/sunday-live-server";
import { deleteReplay, replaysForCoach, setReplayPublished } from "@/lib/elite/live-replays-server";
import { pastShowsFor } from "@/lib/elite/live-call-data";

const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");

const CALL: LiveCallRow = {
  id: ID1,
  scheduled_at: START_ISO,
  zoom_url: "",
  guest_name: "Coach Gary",
  guest_line: "Armenia U19",
  guest_photo_url: "/free-demo/av-gary.jpg",
  replay_url: null,
  went_live_at: iso(START),
  ended_at: iso(START + 65 * MIN),
};
const DRAFT = { ...CALL, replay_playback_id: "REC1", replay_asset_id: "ASSET1", replay_published_at: null };
const PUBLISHED = { ...DRAFT, replay_published_at: iso(START + 3 * 60 * MIN) };
const AFTER = START + 2 * 60 * MIN;

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const MUX_ENV = {
  MUX_TOKEN_ID: "tok",
  MUX_TOKEN_SECRET: "sec",
  MUX_SIGNING_KEY_ID: "kid",
  MUX_SIGNING_KEY_PRIVATE: Buffer.from(privateKey.export({ type: "pkcs1", format: "pem" }).toString()).toString("base64"),
  MUX_WEBHOOK_SECRET: "whsec",
};

beforeEach(() => {
  db.calls = [];
  db.settings = [{ key: "live_stream", value: { id: "STREAM1", playback_id: "LIVEPB", stream_key: "key-1" } }];
  db.missing = new Set();
  db.updates = [];
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the published rule", () => {
  it("a recording is a draft until a coach publishes it; a typed link counts as published", () => {
    expect(hasReplay(DRAFT)).toBe(false);
    expect(publishedPlaybackId(DRAFT)).toBeNull();
    expect(replayStatus(DRAFT)).toBe("draft");
    expect(hasReplay(PUBLISHED)).toBe(true);
    expect(publishedPlaybackId(PUBLISHED)).toBe("REC1");
    expect(replayStatus(PUBLISHED)).toBe("published");
    const link = { ...CALL, replay_url: "https://youtu.be/x" };
    expect(hasReplay(link)).toBe(true);
    expect(replayStatus(link)).toBe("published");
    expect(replayStatus(CALL)).toBeNull();
    // before 110: no published_at column at all, so a recording reads as a draft
    expect(hasReplay({ ...CALL, replay_playback_id: "REC1" })).toBe(false);
  });

  it("a draft is never shown as a replay on the card or the screen", () => {
    expect(liveCallState(DRAFT, AFTER)).toBe("ended");
    expect(sundayLiveMode(DRAFT, AFTER)).toBe("ended");
    expect(liveCallState(PUBLISHED, AFTER)).toBe("replay");
    expect(sundayLiveMode(PUBLISHED, AFTER)).toBe("replay");
    // no recording yet: still on its way
    expect(sundayLiveMode(CALL, AFTER)).toBe("processing");
  });

  it("publishing puts it on the card; the card keeps its week", () => {
    expect(currentLiveCall([PUBLISHED], AFTER)?.id).toBe(ID1);
    expect(currentLiveCall([PUBLISHED], START + 9 * 864e5)).toBeNull();
    // a draft that never went live drops off like any call with nothing to show
    expect(currentLiveCall([{ ...DRAFT, went_live_at: null, ended_at: null }], AFTER)).toBeNull();
  });
});

describe("the webhook keeps the asset id and leaves the recording a draft", () => {
  const ready = (id = "ASSETNEW", pb = "RECNEW") => ({
    type: "video.asset.ready",
    created_at: iso(START + 80 * MIN),
    data: { id, live_stream_id: "STREAM1", playback_ids: [{ id: pb, policy: "signed" }] },
  });

  it("reads the asset id from the event", () => {
    expect(muxEventAction(ready())).toMatchObject({ kind: "replay", playbackId: "RECNEW", assetId: "ASSETNEW" });
    expect(muxEventAction(ready("bad id!"))).toMatchObject({ kind: "replay", assetId: null });
  });

  it("a new recording replaces an old one, as a draft, even over a published one", async () => {
    vi.stubEnv("MUX_TOKEN_ID", "");
    db.calls = [{ ...PUBLISHED }];
    expect(await applyMuxEvent(ready())).toBe("applied");
    expect(db.calls[0]).toMatchObject({ replay_playback_id: "RECNEW", replay_asset_id: "ASSETNEW", replay_published_at: null });
    expect(hasReplay(db.calls[0] as LiveCallRow)).toBe(false);
  });

  it("before 110: the playback id alone, which reads as a draft", async () => {
    db.missing = new Set(["replay_asset_id", "replay_published_at"]);
    db.calls = [{ ...CALL }];
    expect(await applyMuxEvent(ready())).toBe("applied");
    expect(db.calls[0].replay_playback_id).toBe("RECNEW");
    expect(db.calls[0].replay_asset_id).toBeUndefined();
    expect(hasReplay(db.calls[0] as LiveCallRow)).toBe(false);
  });
});

describe("publish and delete, from /coach/calls", () => {
  const fetchAnswers = (status: number) => {
    const f = vi.fn(async () => new Response(status === 204 ? null : "nope", { status }));
    vi.stubGlobal("fetch", f);
    return f;
  };
  const env = () => {
    for (const [k, v] of Object.entries(MUX_ENV)) vi.stubEnv(k, v);
  };

  it("Mux: 204 deleted, 404 already gone, anything else refused, no keys off", async () => {
    env();
    const f = fetchAnswers(204);
    expect(await deleteMuxAsset("ASSET1")).toBe("deleted");
    expect(f).toHaveBeenCalledWith("https://api.mux.com/video/v1/assets/ASSET1", expect.objectContaining({ method: "DELETE" }));
    fetchAnswers(404);
    expect(await deleteMuxAsset("ASSET1")).toBe("gone");
    fetchAnswers(500);
    expect(await deleteMuxAsset("ASSET1")).toBe("refused");
    expect(await deleteMuxAsset("../x")).toBe("refused");
    vi.unstubAllEnvs();
    vi.stubEnv("MUX_TOKEN_ID", "");
    expect(await deleteMuxAsset("ASSET1")).toBe("off");
  });

  it("publish, then unpublish", async () => {
    db.calls = [{ ...DRAFT }];
    expect(await setReplayPublished(ID1, true, AFTER)).toEqual({ ok: true });
    expect(db.calls[0].replay_published_at).toBe(iso(AFTER));
    expect((await replaysForCoach(START + 864e5))[0]).toMatchObject({ id: ID1, status: "published", recording: true, published: true });
    expect(await setReplayPublished(ID1, false, AFTER)).toEqual({ ok: true });
    expect(db.calls[0].replay_published_at).toBeNull();
    expect((await replaysForCoach(START + 864e5))[0]).toMatchObject({ status: "draft" });
    // no recording, nothing to publish
    db.calls = [{ ...CALL }];
    expect(await setReplayPublished(ID1, true)).toEqual({ ok: false, error: R.noRecording });
    // before 110 nothing can be published
    db.calls = [{ ...DRAFT }];
    db.missing = new Set(["replay_asset_id", "replay_published_at"]);
    expect(await setReplayPublished(ID1, true)).toEqual({ ok: false, error: R.needs110 });
  });

  it("delete: Mux 204 or 404 clears the row; 500 changes nothing", async () => {
    env();
    db.calls = [{ ...PUBLISHED }];
    fetchAnswers(500);
    expect(await deleteReplay(ID1)).toEqual({ ok: false, error: R.muxRefused });
    expect(db.calls[0]).toMatchObject({ replay_playback_id: "REC1", replay_asset_id: "ASSET1" });
    expect(db.updates).toHaveLength(0);

    fetchAnswers(204);
    expect(await deleteReplay(ID1)).toEqual({ ok: true, message: R.deleted });
    expect(db.calls[0]).toMatchObject({ replay_playback_id: null, replay_asset_id: null, replay_published_at: null });

    db.calls = [{ ...PUBLISHED }];
    fetchAnswers(404);
    expect(await deleteReplay(ID1)).toEqual({ ok: true, message: R.deleted });
    expect(db.calls[0].replay_playback_id).toBeNull();
  });

  it("an old recording with no asset id only leaves the app, and says so", async () => {
    const f = fetchAnswers(204);
    db.calls = [{ ...PUBLISHED, replay_asset_id: null }];
    expect(await deleteReplay(ID1)).toEqual({ ok: true, message: R.deletedRowOnly });
    expect(f).not.toHaveBeenCalled();
    expect(db.calls[0].replay_playback_id).toBeNull();
  });

  it("no keys: nothing is deleted", async () => {
    vi.stubEnv("MUX_TOKEN_ID", "");
    db.calls = [{ ...PUBLISHED }];
    expect(await deleteReplay(ID1)).toEqual({ ok: false, error: R.muxOff });
    expect(db.calls[0].replay_playback_id).toBe("REC1");
  });

  it("the coach's Delete asks first, and the actions are coach-gated", () => {
    const ui = read("components/elite/LiveReplaysAdmin.tsx");
    expect(ui).toMatch(/window\.confirm\(R\.confirmDelete\)/);
    expect(R.confirmDelete).toBe("Delete this recording? It can't be brought back.");
    const actions = read("lib/elite/sunday-live-actions.ts");
    for (const fn of ["publishReplay", "removeReplay"]) {
      const body = actions.slice(actions.indexOf(`export async function ${fn}`));
      expect(body.slice(0, 320)).toMatch(/if \(!\(await isCoach\(\)\)\) return \{ ok: false, error: "Coaches only\." \}/);
    }
  });
});

describe("past shows: the library and the watch route", () => {
  const OLDER = { ...PUBLISHED, id: ID2, scheduled_at: iso(START - 7 * 864e5) };
  const LINK = { ...CALL, id: ID3, scheduled_at: iso(START - 14 * 864e5), replay_url: "https://youtu.be/x", went_live_at: null, ended_at: null };

  it("published only, newest first, no week limit", () => {
    const list = publishedReplays([LINK, DRAFT, OLDER] as LiveCallRow[], START + 60 * 864e5);
    expect(list.map((c) => c.id)).toEqual([ID2, ID3]);
    expect(publishedReplays([PUBLISHED, OLDER, LINK] as LiveCallRow[], START + 60 * 864e5).map((c) => c.id)).toEqual([ID1, ID2, ID3]);
    expect(pastShow(PUBLISHED, "https://thestriveapp.com")).toEqual({
      id: ID1,
      at: START_ISO,
      date: "Sunday, Jan 10, 2027",
      guest: "Coach Gary",
      line: "Armenia U19",
      photo: "https://thestriveapp.com/free-demo/av-gary.jpg",
    });
  });

  it("only for a membership whose offer has the call", async () => {
    db.calls = [{ ...PUBLISHED }, { ...DRAFT, id: ID2, scheduled_at: iso(START - 864e5) }];
    expect((await pastShowsFor("pro", "", START + 864e5)).map((s) => s.id)).toEqual([ID1]);
    // the same gate as the card: every paying offer has the call today, and
    // the route itself is members only (a free player never reaches it)
    expect(read("lib/elite/live-call-data.ts")).toMatch(/pastShowsFor[\s\S]{0,200}if \(!liveCallOn\(tier\)\) return \[\];/);
    const route = read("app/api/app/live/replays/route.ts");
    expect(route).toMatch(/access: "member"/);
    // the player itself: a club's Club Pass member has no Sunday call (tiers.ts liveCallOn)
    expect(route).toMatch(/pastShowsFor\(player, APP_URL\)/);
  });

  it("before 110 the library is empty of recordings (fails closed)", async () => {
    db.missing = new Set(["replay_asset_id", "replay_published_at"]);
    db.calls = [{ ...PUBLISHED }, { ...LINK }];
    expect((await pastShowsFor("pro", "", START + 864e5)).map((s) => s.id)).toEqual([ID3]);
  });

  it("the screen: a draft is refused, a published one is signed", async () => {
    for (const [k, v] of Object.entries(MUX_ENV)) vi.stubEnv(k, v);
    const me = { playerId: "p1", profileId: "pr1" };
    db.calls = [{ ...DRAFT }];
    expect(await watchViewFor(me, "", START + 3 * 864e5, ID1)).toBeNull();
    db.calls = [{ ...PUBLISHED }];
    const view = await watchViewFor(me, "", START + 30 * 864e5, ID1);
    expect(view).toMatchObject({ callId: ID1, mode: "replay", replayLink: null });
    expect(view?.playbackUrl).toMatch(/^https:\/\/stream\.mux\.com\/REC1\.m3u8\?token=/);
    // an unknown id
    expect(await watchViewFor(me, "", START + 3 * 864e5, ID2)).toBeNull();
    // this week's draft: the screen says the call is done and signs nothing
    db.calls = [{ ...DRAFT }];
    const now = await watchViewFor(me, "", AFTER);
    expect(now).toMatchObject({ mode: "ended", playbackUrl: null });
  });

  it("the route answers 404 for a show that is not up", async () => {
    vi.stubEnv("MUX_TOKEN_ID", "");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(START + 3 * 864e5);
    db.calls = [{ ...DRAFT }];
    const mod = await import("@/app/api/app/live/watch/route");
    const GET = mod.GET as unknown as (ctx: unknown) => Promise<{ status?: number; body?: unknown }>;
    const ctx = (url: string) => ({
      req: new Request(url),
      viewer: { profile: { id: "pr1" } },
      player: { id: "p1", tier: "pro", subscription_status: "active" },
    });
    expect(await GET(ctx(`https://x/api/app/live/watch?call=${ID1}`))).toEqual({ body: { ok: false, error: R.gone }, status: 404 });
    db.calls = [{ ...PUBLISHED }];
    expect(await GET(ctx(`https://x/api/app/live/watch?call=${ID1}`))).toMatchObject({ ok: true, view: { mode: "replay" } });
    vi.useRealTimers();
  });
});

describe("110 and the rest of the system", () => {
  it("additive only: two columns, a checked asset id, no drop", () => {
    const sql = read("supabase/migrations/110_live_replays.sql");
    expect(sql).not.toMatch(/\bdrop\b/i);
    expect(sql).toMatch(/add column if not exists replay_asset_id text/);
    expect(sql).toMatch(/replay_asset_id ~ '\^\[A-Za-z0-9\]\{1,100\}\$'/);
    expect(sql).toMatch(/add column if not exists replay_published_at timestamptz/);
  });

  it("the phone: the library screen, the row on the card, a past show opened by id", () => {
    expect(read("mobile/app/live/replays.tsx")).toMatch(/pathname: "\/live", params: \{ call: s\.id \}/);
    expect(read("mobile/src/LiveCallCard.tsx")).toContain('router.push("/live/replays")');
    expect(read("mobile/app/live/index.tsx")).toMatch(/useLiveWatch\(past\)/);
    expect(read("mobile/sim/shots.sh")).toMatch(/18h-live-past-shows\|livereplay\|live\/replays\|11/);
    expect(R.rowLine(1)).toBe("1 show to watch");
    expect(R.rowLine(3)).toBe("3 shows to watch");
  });

  it("no em dashes and no 'AI' in the words", () => {
    for (const v of Object.values(R)) {
      const s = typeof v === "function" ? v(2) : v;
      expect(s).not.toMatch(/\u2014|\bAI\b/);
    }
  });
});
