import * as Haptics from "expo-haptics";
import { prefsNow } from "./prefs";

// The count-in, felt: a light tap on each of 3, 2 and 1, and a firmer one
// as the session starts. Off when this phone switched vibration off, like
// every other haptic (src/feel.ts).
export function countBeat(kind: "number" | "go"): void {
  if (!prefsNow().vibration) return;
  const style = kind === "go" ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light;
  void Haptics.impactAsync(style).catch(() => undefined);
}
