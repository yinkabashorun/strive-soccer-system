import { useId } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { crestIndex, crestOf } from "@shared/tracker";
import type { CrestRing } from "./club-view";
import { color, font } from "./theme";

// A club's crest: a shield with two characters in one of six colour pairs,
// worked out from the club's id and name by the website's own rule
// (lib/elite/tracker.ts crestOf), so a club looks the same here, on the
// website and after it is renamed. Never a real club's logo.
//
// `ring` (the film's crest, film.html .kcrest): a black gap and a ring
// around it, gold for a club a coach made (src/club-view.ts crestRing), a
// quiet dark ring for any other. The ring adds RING_ROOM to each side.
export const RING_ROOM = 4;
const RING_PLAIN = "#2c2c2c";
//
// `photo` (Coach Yinka, Dec 5 2026: the club photo is the club's profile
// picture, not its backdrop): the club's own photo, round, in place of the
// shield. No photo, or none sent, and the shield is drawn as before.
export function Crest({ club, size, ring, photo }: { club: { id: string; name: string }; size: number; ring?: CrestRing; photo?: string | null }) {
  const crest = photo ? <ClubPhotoCircle uri={photo} size={size} /> : <Shield club={club} size={size} />;
  if (!ring) return crest;
  const outer = size + RING_ROOM * 2;
  return (
    <View
      style={[styles.ring, { width: outer, height: outer, borderRadius: outer / 2, borderColor: ring === "gold" ? color.gold : RING_PLAIN, borderWidth: ring === "gold" ? 2.5 : 2 }]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {crest}
    </View>
  );
}

function ClubPhotoCircle({ uri, size }: { uri: string; size: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", backgroundColor: color.fill2 }} accessible={false} importantForAccessibility="no-hide-descendants">
      <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="disk" />
    </View>
  );
}

function Shield({ club, size }: { club: { id: string; name: string }; size: number }) {
  const c = crestOf(club);
  // named by its colour pair and its own place on screen, so two crests
  // never take each other's colours, and a crest is never painted from one
  // on a screen out of sight (a tab kept alive behind the one shown)
  const fill = `crest-${crestIndex(club.id)}-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View style={{ width: size, height: size }} accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Defs>
          <LinearGradient id={fill} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={c.from} />
            <Stop offset="1" stopColor={c.to} />
          </LinearGradient>
        </Defs>
        <Circle cx="24" cy="24" r="24" fill={`url(#${fill})`} />
        <Path d="M24 9.5 35.5 13v10.8c0 7.3-5.2 12-11.5 14.7C17.7 35.8 12.5 31.1 12.5 23.8V13z" fill={c.shield} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.letters]}>
        <Text allowFontScaling={false} style={{ fontFamily: font.head, fontSize: Math.max(11, Math.round(size * 0.25)), color: c.ink, letterSpacing: 0.3 }}>
          {c.letters}
        </Text>
      </View>
    </View>
  );
}

// The club's own colour as a soft light behind its card or its page, for a
// club with no training photo to show yet: every club has a look of its
// own from its first minute, never a plain grey box.
export function CrestGlow({ club }: { club: { id: string; name: string } }) {
  const c = crestOf(club);
  const fill = `glow-${crestIndex(club.id)}-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={fill} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={c.from} stopOpacity={0.42} />
            <Stop offset="0.55" stopColor={c.to} stopOpacity={0.14} />
            <Stop offset="1" stopColor="#000" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${fill})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  letters: { alignItems: "center", justifyContent: "center", paddingBottom: 1 },
  ring: { alignItems: "center", justifyContent: "center", backgroundColor: "#000" },
});
