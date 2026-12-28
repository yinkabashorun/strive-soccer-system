import { useId, type RefObject } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { CARD_POINT, CARD_POINTS } from "@shared/session-card";
import { INVITE_FACES_MAX, storyHeadline } from "@shared/crew-invite";
import { Crest } from "@/Crest";
import { Wordmark, type CardView } from "@/SessionCard";
import { color, font } from "@/theme";

// THE CREW'S STORY CARD (120, Coach Yinka Dec 28 2026: "Instagram level
// and simple"): a 1080 x 1920 picture a player shares to a story or saves
// to Photos, drawn on the phone the way the training card is
// (src/SessionCard.tsx, captured by src/card-native.ts makeCardFile).
//
// Black and the app's gold. Top to bottom: STRIVE SOCCER; the crew's logo
// big in a gold ring over a soft gold light; "YOU'RE INVITED"; the crew's name
// big; up to six faces; "12 players · 14h 20m this week"; the CREW CODE big
// in a gold outline (his word, Dec 28 2026: "nobody will use a qr code, but a
// simple club code could be fireeee"); "Get Strive Soccer and type it in Crews".
export const CREW_CODE_EYEBROW = "Crew code";
export const CREW_CODE_HOW = "Get Strive Soccer and type it in Crews";
//
// Laid out at 360 x 640 points, every size the picture's own pixels over
// CARD_POINT, so the card on screen and the picture are the same card.
const px = (n: number) => n / CARD_POINT;

export type CrewCardFace = { id: string; initials: string; photo: string | null };

export function CrewInviteCard({
  crew,
  faces,
  stat,
  code,
  cardRef,
}: {
  crew: { id: string; name: string; photo: string | null };
  faces: readonly CrewCardFace[];
  stat: string;
  code: string;
  cardRef?: RefObject<CardView | null>;
}) {
  const glow = `glow${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const shown = faces.slice(0, INVITE_FACES_MAX);
  const long = crew.name.length > 16;
  return (
    <View ref={cardRef} collapsable={false} style={styles.card} accessible accessibilityRole="image" accessibilityLabel={`${storyHeadline(crew.name)}. ${stat}.`}>
      <Svg style={StyleSheet.absoluteFill} width={CARD_POINTS.width} height={CARD_POINTS.height}>
        <Defs>
          <RadialGradient id={glow} gradientUnits="userSpaceOnUse" cx={CARD_POINTS.width / 2} cy={px(560)} r={px(900)}>
            <Stop offset="0" stopColor={color.gold} stopOpacity={0.34} />
            <Stop offset="0.6" stopColor={color.black} stopOpacity={0.96} />
            <Stop offset="1" stopColor={color.black} stopOpacity={1} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={CARD_POINTS.width} height={CARD_POINTS.height} fill={`url(#${glow})`} />
      </Svg>

      <View style={styles.top}>
        <Wordmark />
      </View>

      <View style={styles.middle}>
        <Crest club={crew} size={px(360)} ring="gold" photo={crew.photo} />
        <Text allowFontScaling={false} style={styles.eyebrow}>
          {"You're invited"}
        </Text>
        <Text allowFontScaling={false} numberOfLines={2} adjustsFontSizeToFit style={[styles.name, long ? styles.nameLong : null]}>
          {crew.name}
        </Text>
        {shown.length ? (
          <View style={styles.faces}>
            {shown.map((f, i) => (
              <View key={f.id} style={[styles.face, i > 0 ? { marginLeft: -px(30) } : null, { zIndex: shown.length - i }]}>
                {f.photo ? (
                  <Image source={{ uri: f.photo }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
                ) : (
                  <Text allowFontScaling={false} style={styles.initials}>
                    {f.initials}
                  </Text>
                )}
              </View>
            ))}
          </View>
        ) : null}
        <Text allowFontScaling={false} style={styles.stat}>
          {stat}
        </Text>
      </View>

      <View style={styles.bottom}>
        <Text allowFontScaling={false} style={styles.codeEyebrow}>
          {CREW_CODE_EYEBROW}
        </Text>
        <View style={styles.codeBox} accessible accessibilityLabel={`${CREW_CODE_EYEBROW} ${code.split("").join(" ")}`}>
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={styles.code}>
            {code}
          </Text>
        </View>
        <Text allowFontScaling={false} numberOfLines={2} style={styles.join}>
          {CREW_CODE_HOW}
        </Text>
      </View>
    </View>
  );
}

// The card as a screen shows it: scaled down, with rounded corners.
export function ScaledCrewCard({ height, maxWidth, ...card }: Parameters<typeof CrewInviteCard>[0] & { height: number; maxWidth: number }) {
  const scale = Math.min(maxWidth / CARD_POINTS.width, height / CARD_POINTS.height);
  const shown = { width: CARD_POINTS.width * scale, height: CARD_POINTS.height * scale };
  return (
    <View style={[styles.frame, shown]}>
      <View
        style={{
          position: "absolute",
          width: CARD_POINTS.width,
          height: CARD_POINTS.height,
          left: (shown.width - CARD_POINTS.width) / 2,
          top: (shown.height - CARD_POINTS.height) / 2,
          transform: [{ scale }],
        }}
      >
        <CrewInviteCard {...card} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { alignSelf: "center", borderRadius: 22, overflow: "hidden", backgroundColor: color.fill2, borderWidth: 1, borderColor: "rgba(200,168,88,0.28)" },
  card: { width: CARD_POINTS.width, height: CARD_POINTS.height, backgroundColor: color.black, overflow: "hidden" },
  top: { position: "absolute", top: px(130), left: 0, right: 0, alignItems: "center" },
  middle: { position: "absolute", top: px(340), left: px(80), right: px(80), alignItems: "center" },
  eyebrow: { marginTop: px(64), fontFamily: font.label, fontSize: px(30), letterSpacing: px(9), textTransform: "uppercase", color: color.gold },
  name: { marginTop: px(16), fontFamily: font.head, fontSize: px(124), lineHeight: px(146), textTransform: "uppercase", textAlign: "center", color: color.bone, letterSpacing: px(1) },
  nameLong: { fontSize: px(100), lineHeight: px(118) },
  faces: { flexDirection: "row", marginTop: px(46) },
  face: {
    width: px(132),
    height: px(132),
    borderRadius: px(66),
    borderWidth: px(7),
    borderColor: color.black,
    backgroundColor: color.fill2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  initials: { fontFamily: font.label, fontSize: px(34), color: color.bone },
  stat: { marginTop: px(28), fontFamily: font.label, fontSize: px(38), color: "rgba(242,239,232,0.82)" },
  bottom: { position: "absolute", left: px(80), right: px(80), bottom: px(130), alignItems: "center" },
  codeEyebrow: { fontFamily: font.label, fontSize: px(30), letterSpacing: px(9), textTransform: "uppercase", color: color.gold },
  codeBox: {
    marginTop: px(22),
    paddingHorizontal: px(56),
    paddingVertical: px(22),
    borderRadius: px(36),
    borderWidth: px(4),
    borderColor: color.gold,
    backgroundColor: "rgba(200,168,88,0.10)",
    alignSelf: "stretch",
    alignItems: "center",
  },
  code: { fontFamily: font.head, fontSize: px(150), lineHeight: px(176), letterSpacing: px(14), color: color.bone },
  join: { marginTop: px(30), fontFamily: font.label, fontSize: px(34), color: color.bone, textAlign: "center" },
});
