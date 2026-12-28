import { useId, useRef, useState, type RefObject } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { CARD_LINK, CARD_POINT, CARD_POINTS } from "@shared/session-card";
import { RECAP_WORDS, type MonthRecap } from "@shared/social-batch";
import { Wordmark, type CardView } from "@/SessionCard";
import { shareCrewCard } from "@/card-share";
import { usePrefs } from "@/prefs";
import { feel } from "@/feel";
import { Body, Button, Card, Eyebrow, Head } from "@/ui";
import { color, font } from "@/theme";

// THE MONTHLY RECAP (122, lib/elite/social-batch.ts monthRecap): on the 1st
// to the 7th of each month the You tab shows last month, timed training
// only, with the story card to share. "Got it" puts it away on this phone.
// Nothing is shown for a month with no timed training, and no push is sent.
//
// The story card is 1080 x 1920, drawn the way the training card and the
// crew card are (captured by src/card-native.ts), saved once and sent on to
// Instagram by the same pipeline (src/card-share.ts).
const px = (n: number) => n / CARD_POINT;

export function MonthStoryCard({ recap, name, cardRef }: { recap: MonthRecap; name: string; cardRef?: RefObject<CardView | null> }) {
  const glow = `rg${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View ref={cardRef} collapsable={false} style={styles.card} accessible accessibilityRole="image" accessibilityLabel={`${recap.title}. ${recap.hours} of timed training. ${recap.lines.join(" ")}`}>
      <Svg style={StyleSheet.absoluteFill} width={CARD_POINTS.width} height={CARD_POINTS.height}>
        <Defs>
          <RadialGradient id={glow} gradientUnits="userSpaceOnUse" cx={CARD_POINTS.width / 2} cy={px(820)} r={px(1000)}>
            <Stop offset="0" stopColor={color.gold} stopOpacity={0.3} />
            <Stop offset="0.62" stopColor={color.black} stopOpacity={0.96} />
            <Stop offset="1" stopColor={color.black} stopOpacity={1} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={CARD_POINTS.width} height={CARD_POINTS.height} fill={`url(#${glow})`} />
      </Svg>
      <View style={styles.top}>
        <Wordmark />
      </View>
      <View style={styles.middle}>
        <Text allowFontScaling={false} style={styles.eyebrow}>
          {recap.title}
        </Text>
        <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={styles.hours}>
          {recap.hours}
        </Text>
        <Text allowFontScaling={false} style={styles.timed}>
          {RECAP_WORDS.timedLine}
        </Text>
        <Text allowFontScaling={false} numberOfLines={2} style={styles.headline}>
          {recap.headline}
        </Text>
        <View style={styles.rule} />
        {recap.lines.map((l) => (
          <Text key={l} allowFontScaling={false} numberOfLines={2} style={styles.line}>
            {l}
          </Text>
        ))}
      </View>
      <View style={styles.bottom}>
        <Text allowFontScaling={false} numberOfLines={1} style={styles.name}>
          {name}
        </Text>
        <Text allowFontScaling={false} style={styles.link}>
          {CARD_LINK}
        </Text>
      </View>
    </View>
  );
}

function Scaled({ height, maxWidth, ...card }: Parameters<typeof MonthStoryCard>[0] & { height: number; maxWidth: number }) {
  const scale = Math.min(maxWidth / CARD_POINTS.width, height / CARD_POINTS.height);
  const shown = { width: CARD_POINTS.width * scale, height: CARD_POINTS.height * scale };
  return (
    <View style={[styles.frame, shown]}>
      <View style={{ position: "absolute", width: CARD_POINTS.width, height: CARD_POINTS.height, left: (shown.width - CARD_POINTS.width) / 2, top: (shown.height - CARD_POINTS.height) / 2, transform: [{ scale }] }}>
        <MonthStoryCard {...card} />
      </View>
    </View>
  );
}

// On the You tab: the card, its two buttons, and Got it.
export function MonthRecapCard({ recap, name }: { recap: MonthRecap | null | undefined; name: string }) {
  const [prefs, set] = usePrefs();
  const { width, height } = useWindowDimensions();
  const ref = useRef<CardView>(null);
  const [busy, setBusy] = useState<"ig" | "save" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  if (!recap || prefs.monthRecapSeen === recap.key) return null;

  async function share(instagram: boolean) {
    if (busy) return;
    setBusy(instagram ? "ig" : "save");
    setNote(null);
    const kept = await shareCrewCard({ view: ref, key: recap!.key, instagram });
    setBusy(null);
    if (kept === "saved" || kept === "already") {
      feel("drill");
      setNote(RECAP_WORDS.saved);
    } else if (kept === "refused") setNote("Photos is off for Strive Soccer. Turn it on in Settings to save your card.");
    else setNote("That didn't save. Try again.");
  }

  return (
    <Card style={styles.panel}>
      <Eyebrow>{RECAP_WORDS.eyebrow}</Eyebrow>
      <Head size={30} style={{ marginTop: 6 }}>
        {recap.title}
      </Head>
      <View style={{ marginTop: 16 }}>
        <Scaled recap={recap} name={name} cardRef={ref} height={Math.min(380, height * 0.42)} maxWidth={width - 68} />
      </View>
      {note ? (
        <Body dim size={13.5} style={{ marginTop: 12, textAlign: "center" }}>
          {note}
        </Body>
      ) : null}
      <Button style={{ marginTop: 16 }} label={RECAP_WORDS.share} busy={busy === "ig"} onPress={() => void share(true)} />
      <Button quiet style={{ marginTop: 8 }} label={RECAP_WORDS.save} busy={busy === "save"} onPress={() => void share(false)} />
      <Button quiet style={{ marginTop: 8 }} label={RECAP_WORDS.gotIt} onPress={() => set("monthRecapSeen", recap.key)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  panel: { marginHorizontal: 14, marginTop: 16, padding: 20, borderColor: "rgba(200,168,88,0.28)" },
  frame: { alignSelf: "center", borderRadius: 18, overflow: "hidden", backgroundColor: color.fill2, borderWidth: 1, borderColor: "rgba(200,168,88,0.28)" },
  card: { width: CARD_POINTS.width, height: CARD_POINTS.height, backgroundColor: color.black, overflow: "hidden" },
  top: { position: "absolute", top: px(130), left: 0, right: 0, alignItems: "center" },
  middle: { position: "absolute", top: px(420), left: px(90), right: px(90), alignItems: "center" },
  eyebrow: { fontFamily: font.label, fontSize: px(40), letterSpacing: px(10), textTransform: "uppercase", color: color.gold },
  hours: { marginTop: px(30), fontFamily: font.head, fontSize: px(300), lineHeight: px(340), color: color.bone, textAlign: "center" },
  timed: { marginTop: px(4), fontFamily: font.label, fontSize: px(34), letterSpacing: px(6), textTransform: "uppercase", color: "rgba(242,239,232,0.7)" },
  headline: { marginTop: px(70), fontFamily: font.head, fontSize: px(92), lineHeight: px(110), color: color.bone, textAlign: "center", textTransform: "uppercase" },
  rule: { marginTop: px(54), marginBottom: px(30), width: px(140), height: px(5), borderRadius: px(3), backgroundColor: color.gold },
  line: { marginTop: px(22), fontFamily: font.label, fontSize: px(44), lineHeight: px(56), color: color.bone, textAlign: "center" },
  bottom: { position: "absolute", left: px(80), right: px(80), bottom: px(130), alignItems: "center" },
  name: { fontFamily: font.head, fontSize: px(60), color: color.bone, textTransform: "uppercase", letterSpacing: px(2) },
  link: { marginTop: px(16), fontFamily: font.label, fontSize: px(34), color: color.gold },
});
