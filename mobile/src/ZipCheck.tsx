import { View } from "react-native";
import { ZIP_CHECKING, ZIP_UNKNOWN, cleanZip } from "@shared/suggestions";
import { useZipPlace } from "@/api/suggestions";
import { Body, Icon } from "@/ui";
import { color } from "@/theme";

// THE ZIP CHECK (Coach Yinka, Dec 25 2026: "make sure its actual zip codes
// like i should show there city and state ... where they cant make up a
// random one or make a mistake"). Once 5 digits are typed the town shows
// under the box ("Gainesville, VA"), or "We couldn't find that zip code."
// A zip that is not real cannot be saved here or on the server.
//   short     fewer than 5 digits: nothing shown, nothing to save
//   checking  asking the server
//   ok        a real zip: the town in gold with a tick
//   unknown   not a real zip: red line, Save stays off
//   offline   the check did not answer: Save stays on, the server checks it
export type ZipCheckState = "short" | "checking" | "ok" | "unknown" | "offline";

export function useZipCheck(value: string): { state: ZipCheckState; place: string | null } {
  const zip = cleanZip(value);
  const q = useZipPlace(zip);
  if (!zip) return { state: "short", place: null };
  if (q.isError) return { state: "offline", place: null };
  if (!q.data) return { state: "checking", place: null };
  return q.data.place ? { state: "ok", place: q.data.place } : { state: "unknown", place: null };
}

// Can the zip be saved? Only a real one (or when the check could not answer).
export function zipSavable(state: ZipCheckState): boolean {
  return state === "ok" || state === "offline";
}

export function ZipCheckLine({ state, place }: { state: ZipCheckState; place: string | null }) {
  if (state === "short" || state === "offline") return <View style={{ minHeight: 24, marginTop: 12 }} />;
  return (
    <View style={{ minHeight: 24, marginTop: 12, flexDirection: "row", alignItems: "center", gap: 8 }} accessibilityLiveRegion="polite">
      {state === "ok" ? <Icon name="check" size={18} stroke={color.gold} /> : null}
      <Body size={15} dim={state === "checking"} style={state === "ok" ? { color: color.gold } : state === "unknown" ? { color: color.danger } : undefined}>
        {state === "ok" ? place : state === "unknown" ? ZIP_UNKNOWN : ZIP_CHECKING}
      </Body>
    </View>
  );
}
