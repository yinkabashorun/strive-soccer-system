import zips from "@/lib/elite/zip-data/us-zips.json";
import type { LatLng } from "@/lib/elite/suggestions";

// EVERY REAL US ZIP CODE, its city, state and map point (Coach Yinka, Dec 25
// 2026: "make sure its actual zip codes like i should show there city and
// state ... where they cant make up a random one or make a mistake").
// From GeoNames' US postal codes (CC BY 4.0, credited on /support), built
// by scripts/zip-data.mjs into zip-data/us-zips.json. Server only: the
// file is 1.6 MB and never ships to a phone or a browser.
//   zipPlace("20155") -> { zip, city: "Gainesville", state: "VA", lat, lng }
//   zipPlace("00000") -> null   (not a real zip: never saved)
export type ZipPlace = { zip: string; city: string; state: string } & LatLng;

const table = zips as Record<string, string>;

export function zipPlace(zip: string | null | undefined): ZipPlace | null {
  if (!zip || !/^\d{5}$/.test(zip)) return null;
  const row = table[zip];
  if (!row) return null;
  const [city, state, lat, lng] = row.split("|");
  return { zip, city, state, lat: Number(lat), lng: Number(lng) };
}

// "Gainesville, VA"
export function placeName(p: ZipPlace): string {
  return `${p.city}, ${p.state}`;
}
