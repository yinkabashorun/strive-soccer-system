import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHmac, createPublicKey, createVerify, generateKeyPairSync } from "node:crypto";
import {
  LIVE_FIRES_SHOWN_MAX,
  LIVE_ON_CALL_MS,
  SUNDAY_LIVE_WORDS as W,
  askersLine,
  callForEvent,
  clampTaps,
  cleanStreamSettings,
  countdownWords,
  jumpPoints,
  liveNowTease,
  modeLine,
  muxEventAction,
  muxTokenParts,
  onCallNow,
  othersFires,
  parseMuxSignature,
  pickFaces,
  playbackUrl,
  sundayLiveMode,
  watchLabel,
  watchingLine,
} from "@/lib/elite/sunday-live";
import { missingMuxKeys, signPlaybackToken, signedPlaybackUrl, verifyMuxSignature, LIVE_STREAM_BODY, LIVE_STREAM_BODY_PLAIN, createLiveStream } from "@/lib/elite/mux";
import { currentLiveCall, liveCallState } from "@/lib/elite/live-call";

// SUNDAY LIVE, WATCHED IN THE APP (109; Coach Yinka, Dec 22 2026: "YES live
// in app"). What is held here:
//   - the screen's mode from the schedule and the stream's own events
//   - the countdown, the watching and asked lines, friends first
//   - the question on the call now, the jump points in the replay
//   - Mux's signed playback token (as Mux's own SDK builds it) and its
//     webhook signature check
//   - a free player never gets a playback address or a name
//   - 109 is additive, fails soft, the webhook fails closed

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const MIN = 60_000;
// Sunday Jan 10 2027, 7:00 PM New York
const START_ISO = "2027-01-11T00:00:00.000Z";
const START = Date.parse(START_ISO);
const iso = (ms: number) => new Date(ms).toISOString();
const CALL = { id: "c1", scheduled_at: START_ISO, zoom_url: "", guest_name: "Coach Gary", guest_line: "Armenia U19", guest_photo_url: null, replay_url: null };

describe("the screen's mode", () => {
  it("before, waiting, live, processing, replay, ended", () => {
    expect(sundayLiveMode(null)).toBe("none");
    expect(sundayLiveMode(CALL, START - 3 * 864e5)).toBe("upcoming");
    expect(sundayLiveMode(CALL, START - 10 * MIN)).toBe("waiting");
    const live = { ...CALL, went_live_at: iso(START - 2 * MIN) };
    expect(sundayLiveMode(live, START + 30 * MIN)).toBe("live");
    // a call that runs long is still live past its hour
    expect(sundayLiveMode(live, START + 100 * MIN)).toBe("live");
    const ended = { ...live, ended_at: iso(START + 70 * MIN) };
    expect(sundayLiveMode(ended, START + 80 * MIN)).toBe("processing");
    // 110: a recording plays only once a coach published it
    const published = { ...ended, replay_playback_id: "abc123", replay_published_at: iso(START + 90 * MIN) };
    expect(sundayLiveMode(published, START + 80 * MIN)).toBe("replay");
    expect(sundayLiveMode(published, START + 9 * 864e5)).toBe("ended");
    expect(sundayLiveMode({ ...ended, replay_playback_id: "abc123" }, START + 80 * MIN)).toBe("ended");
    // never went live: after the hour it is over
    expect(sundayLiveMode(CALL, START + 3 * 60 * MIN)).toBe("ended");
  });

  it("the watch button only when there is something to watch", () => {
    expect(watchLabel("live")).toEqual({ label: W.watch });
    expect(watchLabel("waiting")).toEqual({ label: W.watch });
    expect(watchLabel("replay")).toEqual({ label: W.watchReplay });
    for (const m of ["none", "upcoming", "processing", "ended"] as const) expect(watchLabel(m)).toBeNull();
  });

  it("a stream that runs long, or a recording on its way, stays this week's call", () => {
    const live = { ...CALL, went_live_at: iso(START) };
    expect(currentLiveCall([live], START + 90 * MIN)?.id).toBe("c1");
    const done = { ...live, ended_at: iso(START + 70 * MIN) };
    expect(currentLiveCall([done], START + 2 * 60 * MIN)?.id).toBe("c1");
    expect(liveCallState({ ...done, replay_playback_id: "abc", replay_published_at: iso(START + 90 * MIN) }, START + 2 * 60 * MIN)).toBe("replay");
    expect(liveCallState({ ...done, replay_playback_id: "abc" }, START + 2 * 60 * MIN)).toBe("ended");
    // a call that never went live and has no replay drops off, as before
    expect(currentLiveCall([CALL], START + 2 * 60 * MIN)).toBeNull();
  });
});

describe("the words", () => {
  it("the countdown: days and hours, then hours and minutes, then minutes", () => {
    expect(countdownWords(START_ISO, START - (2 * 24 + 4) * 60 * MIN)).toBe("Starts in 2 days, 4 hours");
    expect(countdownWords(START_ISO, START - 24 * 60 * MIN)).toBe("Starts in 1 day");
    expect(countdownWords(START_ISO, START - (3 * 60 + 12) * MIN)).toBe("Starts in 3 hours, 12 minutes");
    expect(countdownWords(START_ISO, START - 60 * MIN)).toBe("Starts in 1 hour");
    expect(countdownWords(START_ISO, START - 9 * MIN)).toBe("Starts in 9 minutes");
    expect(countdownWords(START_ISO, START - MIN)).toBe("Starts in 1 minute");
    expect(countdownWords(START_ISO, START)).toBe(W.startingNow);
    expect(modeLine("upcoming", START_ISO, START - 9 * MIN)).toBe("Starts in 9 minutes");
  });

  const f = (first: string, friend = false) => ({ id: first, first, initials: first[0], photo: null, friend });

  it("friends first, five at most", () => {
    const people = [f("Nico"), f("Diego", true), f("Jalen"), f("Kai", true), f("Mateo"), f("Ava"), f("Zoe")];
    expect(pickFaces(people).map((p) => p.first)).toEqual(["Diego", "Kai", "Nico", "Jalen", "Mateo"]);
  });

  it("who is watching, first names only, named the way a person says it", () => {
    expect(watchingLine([f("Diego"), f("Kai"), f("Nico"), f("Jalen"), f("Ty")])).toBe("Diego, Kai and 3 other friends are watching");
    expect(watchingLine([f("Diego"), f("Kai"), f("Nico")])).toBe("Diego, Kai and 1 other friend are watching");
    expect(watchingLine([f("Diego"), f("Kai")])).toBe("Diego and Kai are watching");
    expect(watchingLine([f("Diego")])).toBe("Diego is watching");
    expect(watchingLine([])).toBe("");
  });

  it("who asked", () => {
    expect(askersLine([f("Diego"), f("Kai"), f("Nico")], 14, 16)).toBe("Diego, Kai and 12 others asked questions");
    expect(askersLine([f("Diego")], 1, 1)).toBe("Diego asked a question");
    expect(askersLine([f("Diego")], 1, 2)).toBe("Diego asked questions");
    expect(askersLine([], 0)).toBe("");
  });

  it("no em dashes, no AI words, never 'they' in what a member reads", () => {
    for (const [k, v] of Object.entries(W)) {
      expect(v, k).not.toMatch(/\u2014/);
      expect(v, k).not.toMatch(/\bAI\b|automated|algorithm/i);
      expect(v, k).not.toMatch(/\b(they|them|their)\b/i);
    }
  });
});

describe("the question on the call now, and the jump points", () => {
  const q = (id: string, name: string, askedAt: number | null, mine = false) => ({ id, name, body: `${name}'s question`, askedAt: askedAt === null ? null : iso(askedAt), mine });

  it("the newest one marked asked, for a minute", () => {
    const now = START + 30 * MIN;
    const list = [q("a", "Diego R.", now - 50_000), q("b", "Mateo S.", now - 10_000), q("c", "Kai M.", null)];
    expect(onCallNow(list, now)?.id).toBe("b");
    expect(onCallNow(list, now + LIVE_ON_CALL_MS)).toBeNull();
    expect(onCallNow([q("c", "Kai M.", null)], now)).toBeNull();
  });

  it("each asked question is a place in the recording, counted from going live", () => {
    const live = START - 60_000;
    const jumps = jumpPoints([q("b", "Mateo S.", live + 64 * MIN + 9_000), q("a", "Diego R.", live + 12 * MIN + 30_000), q("c", "Kai M.", null), q("d", "Me", live + 20 * MIN, true)], iso(live));
    expect(jumps.map((j) => j.label)).toEqual(["Jump to Diego's question", "Jump to your question", "Jump to Mateo's question"]);
    expect(jumps[0]).toMatchObject({ seconds: 750, clock: "12:30" });
    expect(jumps[2]).toMatchObject({ seconds: 3849, clock: "1:04:09" });
    expect(jumpPoints([q("a", "Diego R.", live)], null)).toEqual([]);
    // asked before the stream went live: the start of the recording
    expect(jumpPoints([q("a", "Diego R.", live - 5 * MIN)], iso(live))[0].seconds).toBe(0);
  });
});

describe("the fire button", () => {
  it("other people's fires: the new total less what this phone sent, capped; nothing on the first read", () => {
    expect(othersFires(null, 500, 0)).toBe(0);
    expect(othersFires(100, 106, 2)).toBe(4);
    expect(othersFires(100, 101, 5)).toBe(0);
    expect(othersFires(100, 400, 0)).toBe(LIVE_FIRES_SHOWN_MAX);
  });
  it("a send carries 0 to 20 taps", () => {
    expect(clampTaps(5)).toBe(5);
    expect(clampTaps(500)).toBe(20);
    expect(clampTaps(-3)).toBe(0);
    expect(clampTaps("9")).toBe(0);
  });
});

describe("Mux: the signed playback address", () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const pem = privateKey.export({ type: "pkcs1", format: "pem" }).toString();
  const b64 = Buffer.from(pem).toString("base64");

  it("claims as Mux's SDK builds them: sub the playback id, aud v, exp, kid in the claims, no iat", () => {
    const { header, claims } = muxTokenParts("PLAY123", "KEY9", 1_000, 21_600);
    expect(header).toEqual({ alg: "RS256", typ: "JWT" });
    expect(claims).toEqual({ sub: "PLAY123", aud: "v", exp: 22_600, kid: "KEY9" });
  });

  it("an RS256 token that verifies with the public key, from the base64 PEM Mux hands out", () => {
    const token = signPlaybackToken("PLAY123", "KEY9", b64, 1_000);
    const [h, c, s] = token.split(".");
    const ok = createVerify("RSA-SHA256").update(`${h}.${c}`).verify(createPublicKey(publicKey.export({ type: "spki", format: "pem" })), Buffer.from(s, "base64url"));
    expect(ok).toBe(true);
    expect(JSON.parse(Buffer.from(c, "base64url").toString())).toMatchObject({ sub: "PLAY123", aud: "v", kid: "KEY9" });
  });

  it("no keys, no address; only a clean playback id becomes an address", () => {
    expect(signedPlaybackUrl("PLAY123", {})).toBeNull();
    expect(missingMuxKeys({})).toHaveLength(5);
    const env = { MUX_TOKEN_ID: "a", MUX_TOKEN_SECRET: "b", MUX_SIGNING_KEY_ID: "KEY9", MUX_SIGNING_KEY_PRIVATE: b64, MUX_WEBHOOK_SECRET: "w" };
    expect(signedPlaybackUrl("PLAY123", env)).toMatch(/^https:\/\/stream\.mux\.com\/PLAY123\.m3u8\?token=/);
    expect(playbackUrl("../x", "t")).toBeNull();
  });

  it("the stream is made with signed playback and a signed recording", () => {
    expect(LIVE_STREAM_BODY.playback_policies).toEqual(["signed"]);
    expect(LIVE_STREAM_BODY.new_asset_settings.playback_policies).toEqual(["signed"]);
    expect(cleanStreamSettings({ id: "abc", playback_id: "def", stream_key: "k-1" })).toEqual({ id: "abc", playback_id: "def", stream_key: "k-1" });
    expect(cleanStreamSettings({ id: "abc" })).toBeNull();
    expect(LIVE_STREAM_BODY_PLAIN.playback_policies).toEqual(["signed"]);
    expect(LIVE_STREAM_BODY_PLAIN.new_asset_settings.playback_policies).toEqual(["signed"]);
  });

  it("a stream Mux turns down with the full settings is made again with the plain ones", async () => {
    const env = { MUX_TOKEN_ID: "a", MUX_TOKEN_SECRET: "b", MUX_SIGNING_KEY_ID: "KEY9", MUX_SIGNING_KEY_PRIVATE: b64, MUX_WEBHOOK_SECRET: "w" };
    const bodies: unknown[] = [];
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      if (bodies.length === 1) return new Response(JSON.stringify({ error: { messages: ["latency_mode not allowed"] } }), { status: 400 });
      return new Response(JSON.stringify({ data: { id: "LS1", stream_key: "sk", playback_ids: [{ id: "PB1", policy: "signed" }] } }), { status: 201 });
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      expect(await createLiveStream(env)).toEqual({ id: "LS1", playback_id: "PB1", stream_key: "sk" });
      expect(bodies).toEqual([LIVE_STREAM_BODY, LIVE_STREAM_BODY_PLAIN]);
      expect(String(quiet.mock.calls[0])).toContain("latency_mode not allowed");
    } finally {
      vi.unstubAllGlobals();
      quiet.mockRestore();
    }
  });
});

describe("Mux: the webhook", () => {
  const secret = "whsec_test";
  const body = JSON.stringify({ type: "video.live_stream.active", created_at: "2027-01-11T00:00:05.000Z", data: { id: "STREAM1" } });
  const sign = (t: number, b = body) => createHmac("sha256", secret).update(`${t}.${b}`).digest("hex");

  it("t=...,v1=... over '<t>.<raw body>', five minutes at most", () => {
    const now = 1_800_000_000;
    expect(parseMuxSignature(`t=${now},v1=${sign(now)}`)).toEqual({ timestamp: now, signatures: [sign(now)] });
    expect(verifyMuxSignature(body, `t=${now},v1=${sign(now)}`, secret, now)).toBe(true);
    expect(verifyMuxSignature(body, `t=${now},v1=deadbeef,v1=${sign(now)}`, secret, now)).toBe(true);
    expect(verifyMuxSignature(body + " ", `t=${now},v1=${sign(now)}`, secret, now)).toBe(false);
    expect(verifyMuxSignature(body, `t=${now},v1=${sign(now)}`, "other", now)).toBe(false);
    expect(verifyMuxSignature(body, `t=${now},v1=${sign(now)}`, secret, now + 301)).toBe(false);
    expect(verifyMuxSignature(body, `t=${now},v1=${sign(now)}`, undefined, now)).toBe(false);
    expect(verifyMuxSignature(body, null, secret, now)).toBe(false);
  });

  it("the three events that matter, and the call each belongs to", () => {
    expect(muxEventAction(JSON.parse(body))).toEqual({ kind: "active", streamId: "STREAM1", at: "2027-01-11T00:00:05.000Z" });
    expect(muxEventAction({ type: "video.live_stream.idle", created_at: "2027-01-11T01:10:00Z", data: { id: "STREAM1" } }).kind).toBe("idle");
    expect(
      muxEventAction({ type: "video.asset.ready", created_at: "2027-01-11T01:15:00Z", data: { live_stream_id: "STREAM1", playback_ids: [{ id: "PUB", policy: "public" }, { id: "SIGNED1", policy: "signed" }] } })
    ).toMatchObject({ kind: "replay", playbackId: "SIGNED1" });
    expect(muxEventAction({ type: "video.asset.ready", created_at: "2027-01-11T01:15:00Z", data: { playback_ids: [{ id: "X", policy: "signed" }] } }).kind).toBe("ignore");
    expect(muxEventAction({ type: "video.asset.created", created_at: "2027-01-11T01:15:00Z", data: {} }).kind).toBe("ignore");
    const calls = [{ id: "jan3", scheduled_at: iso(START - 7 * 864e5) }, { id: "jan10", scheduled_at: START_ISO }];
    expect(callForEvent(calls, iso(START - 20 * MIN))?.id).toBe("jan10");
    expect(callForEvent(calls, iso(START + 5 * 60 * MIN))?.id).toBe("jan10");
    expect(callForEvent(calls, iso(START - 3 * 864e5))).toBeNull();
  });

  it("the route fails closed: no secret, no read; a bad signature, nothing written", async () => {
    const src = read("app/api/mux/webhook/route.ts");
    expect(src).toMatch(/if \(!secret\) return NextResponse\.json\(\{ ok: false \}, \{ status: 404 \}\)/);
    expect(src).toMatch(/verifyMuxSignature\(raw, req\.headers\.get\("mux-signature"\), secret\)/);
    expect(src.indexOf("verifyMuxSignature")).toBeLessThan(src.indexOf("applyMuxEvent(event)"));
    vi.stubEnv("MUX_WEBHOOK_SECRET", "");
    const mod = await import("@/app/api/mux/webhook/route");
    expect((await mod.POST(new Request("https://x/api/mux/webhook", { method: "POST", body }))).status).toBe(404);
    vi.stubEnv("MUX_WEBHOOK_SECRET", secret);
    expect((await mod.POST(new Request("https://x/api/mux/webhook", { method: "POST", body, headers: { "mux-signature": "t=1,v1=00" } }))).status).toBe(401);
    vi.unstubAllEnvs();
  });
});

describe("a free player never gets the stream", () => {
  it("the free tease is a line, a count and a photo to blur: no address, no name", () => {
    const t = liveNowTease("Coach Gary", "https://thestriveapp.com/free-demo/av-gary.jpg");
    expect(t).toEqual({ line: "LIVE NOW · Coach Gary", watching: 0, still: "https://thestriveapp.com/free-demo/av-gary.jpg" });
    expect(liveNowTease("", null).line).toBe("LIVE NOW · Coach Yinka");
    // no real photo of the guest: the guest is not named (Dec 27 2026)
    expect(liveNowTease("Coach Gary", null).line).toBe("LIVE NOW · Coach Yinka");
    expect(liveNowTease("Coach Gary", null).watching).toBe(0);
    expect(Object.keys(t).sort()).toEqual(["line", "still", "watching"]);
  });

  it("the watch route and the fire route are for members whose offer includes the call", async () => {
    for (const p of ["app/api/app/live/watch/route.ts", "app/api/app/live/react/route.ts"]) {
      const src = read(p);
      expect(src, p).toMatch(/access: "member"/);
      expect(src, p).toMatch(/if \(!player \|\| !mayUseQuestions\(player\)\) return appJson\(\{ ok: false, error: SUNDAY_LIVE_WORDS\.notMember \}, 403\)/g);
    }
    // the free side reads only the tease, never the watch view or the stream
    const free = read("lib/elite/free-app-server.ts");
    expect(free).toMatch(/liveNowTeaseFor\(APP_URL\)/);
    expect(free).not.toMatch(/watchViewFor|signedPlaybackUrl|playback_id/);
    const server = read("lib/elite/sunday-live-server.ts");
    const tease = server.slice(server.indexOf("export async function liveNowTeaseFor"), server.indexOf("export async function askedOnLive"));
    expect(tease).not.toMatch(/signedPlaybackUrl|playback/);
    const cover = read("mobile/src/TrainCover.tsx");
    expect(cover).not.toMatch(/playbackUrl|VideoView|stream\.mux/);
    expect(cover).toMatch(/blurRadius/);
  });

  it("a playback address is made only for live or the replay", () => {
    const server = read("lib/elite/sunday-live-server.ts");
    expect(server.match(/signedPlaybackUrl\(/g)?.length).toBe(2);
    expect(server).toMatch(/if \(mode === "live"\) view\.playbackUrl = signedPlaybackUrl\(stream\.playback_id\)/);
    expect(server).toMatch(/if \(mode === "replay"\) view\.playbackUrl = replayPlayback\(call\)/);
    // 110: only a published recording is ever signed
    expect(server).toMatch(/const id = publishedPlaybackId\(call\);\n  return id \? signedPlaybackUrl\(id\) : null;/);
  });
});

describe("109 and the rest of the system", () => {
  const sql = read("supabase/migrations/109_sunday_live_in_app.sql");
  it("additive only: new columns, two tables, row security on, coach policies, no drop", () => {
    expect(sql).not.toMatch(/\bdrop\b/i);
    expect(sql).toMatch(/add column if not exists went_live_at timestamptz/);
    expect(sql).toMatch(/add column if not exists ended_at timestamptz/);
    expect(sql).toMatch(/add column if not exists replay_playback_id text/);
    for (const t of ["elite_live_presence", "elite_live_reactions"]) {
      expect(sql).toMatch(new RegExp(`create table if not exists public\\.${t}`));
      expect(sql).toMatch(new RegExp(`alter table public\\.${t} enable row level security`));
      expect(sql).toMatch(new RegExp(`create policy ${t}_coach_all`));
    }
    expect(sql).toMatch(/revoke execute on function public\.elite_live_react\(uuid, bigint, integer\) from public, anon, authenticated/);
    expect(sql).toMatch(/least\(p_n, 20\)/);
  });

  it("the call reader fails soft before 109 (falls back to the old columns)", () => {
    const data = read("lib/elite/live-call-data.ts");
    expect(data).toMatch(/if \(missingColumn\(error\)\) \(\{ data, error \} = await read\(COLUMNS\)\)/);
  });

  it("the shared file imports nothing from the server", () => {
    const src = read("lib/elite/sunday-live.ts");
    const imports = [...src.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
    expect(imports).toEqual(["./live-call"]);
  });

  it("no Mux key, token or stream key is ever written in the repo", () => {
    for (const p of ["lib/elite/mux.ts", "lib/elite/sunday-live.ts", "lib/elite/sunday-live-server.ts", "components/elite/LiveStreamAdmin.tsx"]) {
      expect(read(p), p).not.toMatch(/BEGIN (RSA )?PRIVATE KEY-----\n[A-Za-z0-9]/);
      expect(read(p), p).not.toMatch(/(MUX_TOKEN_ID|MUX_TOKEN_SECRET|MUX_SIGNING_KEY_ID|MUX_SIGNING_KEY_PRIVATE|MUX_WEBHOOK_SECRET)\s*[:=]\s*"/);
    }
  });

  it("the screen: Reduce Motion floats nothing; no open chat; polls only while live", () => {
    const screen = read("mobile/app/live/index.tsx");
    expect(screen).toMatch(/if \(reduce\) return null;/);
    expect(screen).toMatch(/entering=\{reduce \? undefined : FadeInDown/);
    expect(screen).not.toMatch(/TextInput/);
    const queries = read("mobile/src/api/queries.ts");
    expect(queries).toMatch(/refetchInterval: callId \? false : \(q\) => \(q\.state\.data\?\.mode === "live" \? LIVE_POLL_MS : 30_000\)/);
  });

  it("the profile mark is one optional field the server fills", () => {
    expect(read("lib/elite/app-contract.ts")).toMatch(/askedOnLive\?: boolean;/);
    expect(read("lib/elite/free-app-server.ts")).toMatch(/askedOnLive: asked,/);
    expect(read("mobile/app/player/[id].tsx")).toMatch(/<AskedOnLiveMark on=\{p\.askedOnLive\} \/>/);
    expect(read("mobile/app/(free)/me.tsx")).toMatch(/<AskedOnLiveMark on=\{mine\.data\?\.askedOnLive\} \/>/);
  });
});

describe("nobody sees how many are watching (Dec 24 2026)", () => {
  it("the live screen names friends only, and sends no line with no friend watching", () => {
    const server = readFileSync("lib/elite/sunday-live-server.ts", "utf8");
    expect(server).toMatch(/faces\.filter\(\(f\) => f\.friend\)/);
    expect(server).toMatch(/view\.watching = line \?/);
    expect(server).not.toMatch(/watchers\.length/);
  });
});
