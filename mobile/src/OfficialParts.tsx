import { useEffect, type ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { Crest } from "@/Crest";
import { MetalText } from "@/MetalText";
import { feel } from "@/feel";
import { Body, Eyebrow, Head, Icon, Press } from "@/ui";
import { color, font } from "@/theme";

// The pieces the club and team flows share (103), in the app's own
// language: black, the metal gold, the Crest with the club's letters until a
// crest is set, hairline borders. No pictures for decoration.

// A thin line at the top of a flow: how far along it is.
export function StepLine({ step, of }: { step: number; of: number }) {
  return (
    <View style={styles.track} accessible accessibilityLabel={`Step ${step} of ${of}`}>
      <View style={[styles.fill, { width: `${Math.round((step / of) * 100)}%` }]} />
    </View>
  );
}

export function BackButton({ onPress }: { onPress: () => void }) {
  return (
    <Press onPress={onPress} style={{ width: 44, height: 44, justifyContent: "center" }} accessibilityLabel="Back">
      <Icon name="back" />
    </Press>
  );
}

// One screen of a flow: one big headline, one plain line, then its field.
export function StepHead({ title, line }: { title: string; line: string }) {
  return (
    <>
      <Head size={40} style={{ marginTop: 18 }}>
        {title}
      </Head>
      <Body dim style={{ marginTop: 10 }}>
        {line}
      </Body>
    </>
  );
}

// THE MOMENT OF CREATION: the crest springs in inside the gold ring (the
// member card's rise, a touch of overshoot), with the session's haptic;
// then the name lands under it. With Reduce Motion it is simply there.
export function CreatedHero({
  club,
  crest,
  eyebrow,
  name,
  under,
  children,
}: {
  club: { id: string; name: string };
  crest: string | null;
  eyebrow: string;
  name: string;
  under?: string;
  children?: ReactNode;
}) {
  const reduce = useReducedMotion();
  const k = useSharedValue(reduce ? 1 : 0);
  const n = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    feel("session");
    if (reduce) return;
    k.value = withTiming(1, { duration: 620, easing: Easing.out(Easing.back(1.6)) });
    n.value = withDelay(260, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }));
  }, [reduce, k, n]);
  const crestStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, k.value * 1.4), transform: [{ scale: 0.6 + 0.4 * k.value }] }));
  const nameStyle = useAnimatedStyle(() => ({ opacity: n.value, transform: [{ translateY: (1 - n.value) * 18 }] }));
  return (
    <View style={{ alignItems: "center", marginTop: 28 }}>
      <Animated.View style={crestStyle}>
        <Crest club={club} size={128} ring="gold" photo={crest} />
      </Animated.View>
      <Animated.View style={[{ alignItems: "center", marginTop: 22 }, nameStyle]}>
        <Eyebrow>{eyebrow}</Eyebrow>
        <Head size={38} style={{ textAlign: "center", marginTop: 8 }}>
          {name}
        </Head>
        {under ? (
          <Body dim style={{ textAlign: "center", marginTop: 8 }}>
            {under}
          </Body>
        ) : null}
      </Animated.View>
      {children}
    </View>
  );
}

// The club code, big in the metal gold, on a hairline card.
export function CodeCard({ label, code }: { label: string; code: string }) {
  const { width } = useWindowDimensions();
  return (
    <View style={styles.code}>
      <Body dim size={12.5}>
        {label}
      </Body>
      <MetalText text={code} size={46} width={Math.min(320, width - 80)} label={`${label} ${code.split("").join(" ")}`} />
    </View>
  );
}

// A link to send, on a hairline card.
export function LinkCard({ title, link }: { title: string; link: string }) {
  return (
    <View style={styles.code}>
      <Body dim size={12.5}>
        {title}
      </Body>
      <Body size={14} style={{ marginTop: 6, fontFamily: font.label }} numberOfLines={1}>
        {link.replace(/^https?:\/\//, "")}
      </Body>
    </View>
  );
}

export const officialInput = {
  minHeight: 56,
  borderRadius: 16,
  backgroundColor: color.fill,
  borderWidth: 1,
  borderColor: color.line,
  paddingHorizontal: 16,
  color: color.bone,
  fontFamily: font.body,
  fontSize: 16,
} as const;

const styles = StyleSheet.create({
  track: { height: 2, borderRadius: 1, backgroundColor: color.line, overflow: "hidden", marginTop: 4 },
  fill: { height: 2, backgroundColor: color.gold },
  code: { marginTop: 22, alignSelf: "stretch", alignItems: "center", paddingVertical: 18, borderRadius: 20, borderWidth: 1, borderColor: color.line, backgroundColor: color.fill },
});
