import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";

// Build 13 (Nov 30 2026) failed on Apple's certificate limit: every run on a
// fresh Mac made a new development certificate. The TestFlight run now
// clears old development certificates first, and only those.
const root = path.resolve(__dirname, "..");
const script = pathToFileURL(path.join(root, "scripts/asc-clear-dev-certs.mjs")).href;

describe("clearing old development certificates before a TestFlight build", () => {
  it("revokes development certificates only, never distribution", async () => {
    const { devCertsToRevoke } = await import(script);
    const certs = [
      { id: "a", attributes: { certificateType: "DEVELOPMENT" } },
      { id: "b", attributes: { certificateType: "IOS_DEVELOPMENT" } },
      { id: "c", attributes: { certificateType: "DISTRIBUTION" } },
      { id: "d", attributes: { certificateType: "IOS_DISTRIBUTION" } },
      { id: "e", attributes: {} },
    ];
    expect(devCertsToRevoke(certs)).toEqual(["a", "b"]);
    expect(devCertsToRevoke(undefined)).toEqual([]);
  });

  it("signs an App Store Connect token Apple can verify", async () => {
    const { ascToken } = await import(script);
    const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const p8 = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const t: string = ascToken({ keyId: "K1", issuerId: "I1", p8, now: 1000 });
    const [h, b, s] = t.split(".");
    expect(JSON.parse(Buffer.from(h, "base64url").toString())).toEqual({ alg: "ES256", kid: "K1", typ: "JWT" });
    expect(JSON.parse(Buffer.from(b, "base64url").toString())).toEqual({ iss: "I1", iat: 1000, exp: 1900, aud: "appstoreconnect-v1" });
    const ok = verify("sha256", Buffer.from(`${h}.${b}`), { key: createPublicKey(privateKey), dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url"));
    expect(ok).toBe(true);
  });

  it("runs after the key is written and before the archive, and never prints the key", () => {
    const wf = readFileSync(path.join(root, ".github/workflows/ios-native-testflight.yml"), "utf8");
    const key = wf.indexOf("name: Write the App Store Connect key");
    const clear = wf.indexOf("name: Clear old development certificates");
    const archive = wf.indexOf("name: Archive");
    expect(key).toBeGreaterThan(-1);
    expect(clear).toBeGreaterThan(key);
    expect(archive).toBeGreaterThan(clear);
    expect(wf.slice(clear, archive)).toContain("node ../scripts/asc-clear-dev-certs.mjs");
    const src = readFileSync(path.join(root, "scripts/asc-clear-dev-certs.mjs"), "utf8");
    expect(src).not.toMatch(/console\.log\([^)]*(p8|token|auth)/i);
    expect(src).not.toMatch(/DISTRIBUTION/);
  });
});

describe("a revoke Apple turns down", () => {
  it("is tried once more with a fresh token, then warned about, never fatal", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("scripts/asc-clear-dev-certs.mjs", "utf8");
    expect(src).not.toMatch(/throw new Error\(`Revoking/);
    expect(src).toMatch(/Going on to the archive/);
    expect(src).toMatch(/headers: auth\(\)/);
  });
});
