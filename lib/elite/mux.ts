// MUX, the server side of Sunday Live (109). Never imported by the phone.
//
// Reads five environment values and nothing else; none of them is ever
// written to the repository or sent to a phone:
//   MUX_TOKEN_ID, MUX_TOKEN_SECRET          the API (basic auth)
//   MUX_SIGNING_KEY_ID, MUX_SIGNING_KEY_PRIVATE   signed playback (the
//                                           private key as Mux gives it:
//                                           base64 of the PEM)
//   MUX_WEBHOOK_SECRET                      the webhook's signing secret
//   MUX_LIVE_STREAM_ID (optional)           a stream made by hand in Mux
// Any of the five missing: muxConfigured() is false and Sunday Live stays the
// Zoom card, as before.
//
// SHAPES, CHECKED against @mux/mux-node 15.5.1's own source (Dec 22 2026;
// docs.mux.com is blocked from the build session): the token (lib/jwt.ts),
// the webhook check (resources/webhooks/webhooks.ts), the live stream create
// body and its fields (resources/video/live-streams.ts). The RTMP address is
// from memory (sunday-live.ts MUX_RTMP_URL).
import { createHmac, createPrivateKey, createSign, timingSafeEqual } from "node:crypto";
import {
  MUX_ENV_KEYS,
  MUX_SIGNATURE_TOLERANCE_S,
  muxSignedPayload,
  muxTokenParts,
  parseMuxSignature,
  playbackUrl,
  type LiveStreamSettings,
} from "./sunday-live";

const API = "https://api.mux.com";

export function missingMuxKeys(env: Record<string, string | undefined> = process.env): string[] {
  return MUX_ENV_KEYS.filter((k) => !(env[k] ?? "").trim());
}
export function muxConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return missingMuxKeys(env).length === 0;
}

const b64url = (buf: Buffer) => buf.toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

// The private key as a PEM: Mux hands it out base64-encoded; a raw PEM pasted
// as it is works too.
export function signingKeyPem(raw: string): string {
  const s = raw.trim();
  if (s.startsWith("-----BEGIN")) return s;
  return Buffer.from(s, "base64").toString("utf8");
}

// A signed playback token for one playback id (RS256).
export function signPlaybackToken(playbackId: string, keyId: string, privateKey: string, nowSec = Math.floor(Date.now() / 1000), ttl?: number): string {
  const { header, claims } = muxTokenParts(playbackId, keyId, nowSec, ttl);
  const input = `${b64url(Buffer.from(JSON.stringify(header)))}.${b64url(Buffer.from(JSON.stringify(claims)))}`;
  const key = createPrivateKey(signingKeyPem(privateKey));
  const sig = createSign("RSA-SHA256").update(input).sign(key);
  return `${input}.${b64url(sig)}`;
}

// The address a member's phone plays. Null when Mux is not set up or the
// key cannot be read.
export function signedPlaybackUrl(playbackId: string, env: Record<string, string | undefined> = process.env, nowSec?: number): string | null {
  if (!muxConfigured(env)) return null;
  try {
    const token = signPlaybackToken(playbackId, env.MUX_SIGNING_KEY_ID!.trim(), env.MUX_SIGNING_KEY_PRIVATE!, nowSec);
    return playbackUrl(playbackId, token);
  } catch {
    return null;
  }
}

// Is this request really from Mux? HMAC-SHA256 of "<t>.<raw body>" with the
// secret, hex, compared in constant time; older than 5 minutes is refused.
export function verifyMuxSignature(rawBody: string, header: string | null, secret: string | undefined, nowSec = Math.floor(Date.now() / 1000)): boolean {
  if (!secret) return false;
  const parsed = parseMuxSignature(header);
  if (!parsed) return false;
  if (nowSec - parsed.timestamp > MUX_SIGNATURE_TOLERANCE_S) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(muxSignedPayload(parsed.timestamp, rawBody)).digest("hex"));
  return parsed.signatures.some((sig) => {
    const got = Buffer.from(sig);
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

// ---- The API -------------------------------------------------------------

type MuxStream = { id?: string; stream_key?: string; status?: string; playback_ids?: { id?: string; policy?: string }[] };

async function muxFetch(path: string, init: RequestInit = {}, env: Record<string, string | undefined> = process.env): Promise<MuxStream | null> {
  const auth = Buffer.from(`${env.MUX_TOKEN_ID?.trim()}:${env.MUX_TOKEN_SECRET?.trim()}`).toString("base64");
  try {
    const res = await fetch(`${API}${path}`, {
      ...init,
      cache: "no-store",
      headers: { authorization: `Basic ${auth}`, "content-type": "application/json", ...(init.headers ?? {}) },
    });
    if (!res.ok) {
      // Mux's own reason (never the keys): which field it turned down.
      const why = (await res.text().catch(() => "")).slice(0, 300);
      console.error("[mux]", path, res.status, why);
      return null;
    }
    const json = (await res.json()) as { data?: MuxStream };
    return json.data ?? null;
  } catch (e) {
    console.error("[mux]", path, (e as Error).message);
    return null;
  }
}

function toSettings(s: MuxStream | null): LiveStreamSettings | null {
  const signed = s?.playback_ids?.find((p) => p.policy === "signed" && p.id);
  if (!s?.id || !s.stream_key || !signed?.id) return null;
  return { id: s.id, playback_id: signed.id, stream_key: s.stream_key };
}

// The body that makes the one reusable stream: signed playback, a signed
// recording, low latency, a minute to reconnect if the coach's connection
// drops. (The low-latency and reconnect pairing is Mux's to accept; not tried
// against a real account.)
export const LIVE_STREAM_BODY = {
  playback_policies: ["signed"],
  new_asset_settings: { playback_policies: ["signed"] },
  latency_mode: "low",
  reconnect_window: 60,
} as const;

// If Mux turns the full body down (an account or plan that does not take low
// latency or a reconnect window), the stream is made with signed playback and
// a signed recording only: the two settings the app cannot work without.
export const LIVE_STREAM_BODY_PLAIN = {
  playback_policies: ["signed"],
  new_asset_settings: { playback_policies: ["signed"] },
} as const;

export async function createLiveStream(env: Record<string, string | undefined> = process.env): Promise<LiveStreamSettings | null> {
  if (!muxConfigured(env)) return null;
  for (const body of [LIVE_STREAM_BODY, LIVE_STREAM_BODY_PLAIN]) {
    const made = toSettings(await muxFetch("/video/v1/live-streams", { method: "POST", body: JSON.stringify(body) }, env));
    if (made) return made;
  }
  return null;
}

export async function getLiveStream(id: string, env: Record<string, string | undefined> = process.env): Promise<(LiveStreamSettings & { status: string }) | null> {
  if (!muxConfigured(env) || !/^[A-Za-z0-9]{1,100}$/.test(id)) return null;
  const s = await muxFetch(`/video/v1/live-streams/${id}`, {}, env);
  const settings = toSettings(s);
  return settings ? { ...settings, status: s?.status ?? "idle" } : null;
}

// DELETE A RECORDING (110): DELETE /video/v1/assets/{asset_id}. Mux answers
// 204 when it is gone; a 404 means it was already gone, which counts the same.
// Anything else is a refusal, and the caller changes nothing.
export type MuxDelete = "deleted" | "gone" | "refused" | "off";
export async function deleteMuxAsset(assetId: string, env: Record<string, string | undefined> = process.env): Promise<MuxDelete> {
  if (!muxConfigured(env)) return "off";
  if (!/^[A-Za-z0-9]{1,100}$/.test(assetId)) return "refused";
  const auth = Buffer.from(`${env.MUX_TOKEN_ID?.trim()}:${env.MUX_TOKEN_SECRET?.trim()}`).toString("base64");
  try {
    const res = await fetch(`${API}/video/v1/assets/${assetId}`, { method: "DELETE", cache: "no-store", headers: { authorization: `Basic ${auth}` } });
    if (res.status === 404) return "gone";
    if (res.ok) return "deleted";
    console.error("[mux] delete asset", res.status, (await res.text().catch(() => "")).slice(0, 300));
    return "refused";
  } catch (e) {
    console.error("[mux] delete asset", (e as Error).message);
    return "refused";
  }
}
