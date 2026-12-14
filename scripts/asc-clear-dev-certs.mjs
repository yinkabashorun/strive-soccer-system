// CLEARS THE TEAM'S OLD DEVELOPMENT CERTIFICATES BEFORE A BUILD.
//
// Why (build 13, Nov 30 2026: "Your account has reached the maximum number of
// certificates"): every TestFlight run starts on a fresh GitHub Mac with an
// empty keychain. Automatic signing archives with a DEVELOPMENT identity, so
// each run made Apple a new development certificate whose private key died
// with that Mac. After a dozen runs Apple's limit was full and the archive
// stopped. A development certificate made by an earlier run can never be
// used again (its key is gone), so the run clears every development
// certificate first and Xcode makes the one it needs.
//
// Only DEVELOPMENT and IOS_DEVELOPMENT certificates are touched. Distribution
// certificates (what the App Store and TestFlight builds are signed with) are
// never listed or revoked here. Revoking a development certificate changes
// nothing for an app already in TestFlight or the App Store.
//
// Uses the same App Store Connect API key as the archive step, read from the
// file the workflow writes ($RUNNER_TEMP/keys/AuthKey_<ID>.p8), never printed.
// Runs: node ../scripts/asc-clear-dev-certs.mjs  (from mobile/, in the workflow)

import { createPrivateKey, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const DEV_TYPES = ["DEVELOPMENT", "IOS_DEVELOPMENT"];

/** Which certificates to revoke: development ones only, never distribution. */
export function devCertsToRevoke(certs) {
  return (certs ?? []).filter((c) => DEV_TYPES.includes(c?.attributes?.certificateType)).map((c) => c.id);
}

const b64url = (b) => Buffer.from(b).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

/** A short App Store Connect token, signed ES256 (raw r||s). */
export function ascToken({ keyId, issuerId, p8, now = Math.floor(Date.now() / 1000) }) {
  const header = b64url(JSON.stringify({ alg: "ES256", kid: keyId, typ: "JWT" }));
  const body = b64url(JSON.stringify({ iss: issuerId, iat: now, exp: now + 15 * 60, aud: "appstoreconnect-v1" }));
  const data = `${header}.${body}`;
  const sig = sign("sha256", Buffer.from(data), { key: createPrivateKey(p8), dsaEncoding: "ieee-p1363" });
  return `${data}.${b64url(sig)}`;
}

async function main() {
  const keyId = process.env.ASC_KEY_ID;
  const issuerId = process.env.ASC_ISSUER_ID;
  const dir = process.env.RUNNER_TEMP;
  if (!keyId || !issuerId || !dir) throw new Error("ASC_KEY_ID, ASC_ISSUER_ID and RUNNER_TEMP are needed.");
  const p8 = readFileSync(path.join(dir, "keys", `AuthKey_${keyId}.p8`), "utf8");
  const auth = { Authorization: `Bearer ${ascToken({ keyId, issuerId, p8 })}` };
  const api = "https://api.appstoreconnect.apple.com/v1/certificates";

  const res = await fetch(`${api}?filter[certificateType]=${DEV_TYPES.join(",")}&limit=200`, { headers: auth });
  if (!res.ok) throw new Error(`Listing certificates failed: ${res.status} ${await res.text()}`);
  const ids = devCertsToRevoke((await res.json()).data);
  console.log(`Development certificates on the team: ${ids.length}. Clearing them so this run can make its own.`);
  // A revoke Apple refuses (build 28, Dec 14 2026: one DELETE answered 401 after
  // a minute while the list call worked) must not stop the build: the clearing
  // only matters when the team is near Apple's certificate limit. A fresh token
  // per request, and a refused revoke is a warning, never a failed run.
  let left = 0;
  for (const id of ids) {
    try {
      const fresh = { Authorization: `Bearer ${ascToken({ keyId, issuerId, p8 })}` };
      const del = await fetch(`${api}/${id}`, { method: "DELETE", headers: fresh });
      if (!del.ok && del.status !== 404) { left++; console.warn(`::warning::Could not revoke ${id}: ${del.status}. The build goes on.`); }
    } catch (e) {
      left++; console.warn(`::warning::Could not revoke ${id}: ${e instanceof Error ? e.message : e}. The build goes on.`);
    }
  }
  console.log(left ? `Done. ${left} left in place.` : "Done.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
