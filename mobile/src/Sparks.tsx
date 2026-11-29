import Animated, { ZoomIn } from "react-native-reanimated";
import { color } from "./theme";

// A few gold flecks arriving around the ring: the reward, nothing more. Gold,
// because it marks something earned (a finished session, a post that went
// up). Never shown with Reduce Motion on (the screens that use it check).
const FLECKS = [
  { l: 60, t: 150, w: 6, h: 14, r: "30deg" },
  { l: 320, t: 130, w: 5, h: 12, r: "-25deg" },
  { l: 44, t: 300, w: 4, h: 10, r: "60deg" },
  { l: 338, t: 290, w: 6, h: 6, r: "0deg" },
  { l: 110, t: 96, w: 5, h: 5, r: "0deg" },
  { l: 270, t: 84, w: 4, h: 11, r: "15deg" },
] as const;

export function Sparks({ delay = 300 }: { delay?: number }) {
  return (
    <>
      {FLECKS.map((f, i) => (
        <Animated.View
          key={i}
          pointerEvents="none"
          entering={ZoomIn.delay(delay + i * 70).duration(500)}
          style={{ position: "absolute", left: f.l, top: f.t, width: f.w, height: f.h, borderRadius: 2, backgroundColor: color.gold, transform: [{ rotate: f.r }], opacity: 0.85 }}
        />
      ))}
    </>
  );
}
