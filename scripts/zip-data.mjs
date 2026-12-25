// Builds lib/elite/zip-data/us-zips.json from GeoNames' US postal codes
// (https://download.geonames.org/export/zip/US.zip, CC BY 4.0), as shipped
// in the npm package zipcodes-us 1.2.0 (data/US.txt). Run:
//   node scripts/zip-data.mjs path/to/US.txt
// One entry per 5-digit zip: "City|ST|lat|lng". A zip listed twice keeps
// its first line. Do not edit the JSON by hand.
import { readFileSync, writeFileSync } from "node:fs";
const src = process.argv[2];
if (!src) throw new Error("usage: node scripts/zip-data.mjs US.txt");
const out = {};
for (const line of readFileSync(src, "utf8").split("\n")) {
  const c = line.split("\t");
  if (c.length < 11 || c[0] !== "US" || !/^\d{5}$/.test(c[1])) continue;
  const lat = Number(c[9]), lng = Number(c[10]);
  if (!c[2] || !/^[A-Z]{2}$/.test(c[4]) || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
  if (!(c[1] in out)) out[c[1]] = `${c[2]}|${c[4]}|${lat}|${lng}`;
}
const keys = Object.keys(out).sort();
const sorted = Object.fromEntries(keys.map((k) => [k, out[k]]));
writeFileSync(new URL("../lib/elite/zip-data/us-zips.json", import.meta.url), JSON.stringify(sorted) + "\n");
console.log(keys.length, "zip codes");
