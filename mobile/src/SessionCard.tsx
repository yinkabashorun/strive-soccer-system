import { useRef, useState, type ComponentRef, type RefObject } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { CARD_POINT, CARD_POINTS, cardSaid, cardShade, quoteSize, type CardFace } from "@shared/session-card";
import { Shade } from "@/Shade";
import { HEAD_LINE, color, font } from "@/theme";

// THE TRAINING CARD, drawn with views over the player's own photo: the
// layout of the mock Coach Yinka saw (Nov 28 2026), in the app's own type
// (Oswald for the big type, Inter for the labels; gold only on ELITE, the
// eyebrows and who said the quote). What goes on it is decided in
// lib/elite/session-card.ts cardFace; this only draws it.
//
// It is laid out at CARD_POINTS (360 x 640), every size written as the
// picture's own pixels divided by CARD_POINT, so the card the screen shows
// scaled down and the 1080 x 1920 picture it captures are the same card.
// Text never follows the phone's text size here: the picture is the same
// picture on every phone.
const px = (n: number) => n / CARD_POINT;

// The view the picture is captured from (src/card-native.ts makeCardFile).
export type CardView = ComponentRef<typeof View>;

// onReady: the photo is drawn (true) or could not be loaded (false); a card
// is never captured before its photo is on it.
//
// inset: the session's other photo, small in the top corner, the way the
// feed shows a post (Coach Yinka, Dec 2 2026: "make it so you're able to
// post the card you'd like by being able to swap. Both pictures should be
// on the card"). A tap on it calls onSwap, and the screen swaps which photo
// is big (the screen gives the card a new key on a swap, so it starts
// over and waits for its photos again). The card is ready only once both photos are drawn; an inset that
// cannot be loaded is left off and never holds the card up.
type Props = {
  face: CardFace;
  photo: string;
  inset?: string | null;
  onSwap?: () => void;
  onReady?: (drawn: boolean) => void;
  cardRef?: RefObject<CardView | null>;
};

export function SessionCard({ face, photo, inset, onSwap, onReady, cardRef }: Props) {
  const q = face.quote;
  // what has finished loading: the big photo (true drawn, false failed) and the inset
  const big = useRef<boolean | null>(null);
  const [insetState, setInsetState] = useState<"loading" | "drawn" | "failed">("loading");
  const insetRef = useRef<"loading" | "drawn" | "failed">("loading");
  const report = () => {
    if (big.current === null) return;
    if (inset && insetRef.current === "loading") return;
    onReady?.(big.current);
  };
  const insetDone = (ok: boolean) => {
    insetRef.current = ok ? "drawn" : "failed";
    setInsetState(insetRef.current);
    report();
  };
  return (
    <View ref={cardRef} collapsable={false} style={styles.card} accessible={!onSwap} accessibilityRole="image" accessibilityLabel={cardSaid(face)}>
      <Image
        source={{ uri: photo }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        cachePolicy="disk"
        onLoad={() => {
          big.current = true;
          report();
        }}
        onError={() => {
          big.current = false;
          report();
        }}
      />
      <Shade id={q ? "card-shade-quote" : "card-shade"} stops={cardShade(Boolean(q))} />

      <View style={styles.top}>
        <Text allowFontScaling={false} style={styles.brand}>
          STRIVE <Text style={{ color: color.gold }}>SOCCER</Text>
        </Text>
        <Text allowFontScaling={false} style={styles.date}>
          {face.dateLine}
        </Text>
      </View>

      {inset && insetState !== "failed" ? (
        <Pressable
          onPress={onSwap}
          disabled={!onSwap}
          hitSlop={px(60)}
          style={styles.inset}
          accessibilityRole="button"
          accessibilityLabel="Swap the two photos on your card"
        >
          <Image source={{ uri: inset }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" onLoad={() => insetDone(true)} onError={() => insetDone(false)} />
        </Pressable>
      ) : null}

      {q ? (
        <View style={[styles.quote, inset && insetState !== "failed" ? { top: px(540) } : null]}>
          <Text allowFontScaling={false} style={[styles.quoteText, { fontSize: px(quoteSize(q.text)), lineHeight: px(quoteSize(q.text) * HEAD_LINE) }]}>
            {q.text}
          </Text>
          <Text allowFontScaling={false} style={styles.by}>
            {q.by}
          </Text>
        </View>
      ) : null}

      <View style={styles.bottom}>
        <Text allowFontScaling={false} style={styles.eyebrow}>
          {face.eyebrow}
        </Text>
        <Text allowFontScaling={false} style={styles.time}>
          {face.time}
        </Text>
        {face.note ? (
          <Text allowFontScaling={false} numberOfLines={2} style={styles.note}>
            {face.note}
          </Text>
        ) : null}
      </View>

      <View style={styles.foot}>
        <Text allowFontScaling={false} style={styles.link}>
          {face.link}
        </Text>
        {/* Apple's own badge artwork goes here once APP_STORE_BADGE_LIVE
            is on (lib/elite/session-card.ts); until then nothing is drawn. */}
      </View>
    </View>
  );
}

// The card as a screen shows it: the same 360 x 640 card, scaled down to
// fit a height and a width, with rounded corners. The post screen shows it
// before the post goes up; the card screen shows it and captures it.
export function ScaledCard({ height, maxWidth, ...card }: Props & { height: number; maxWidth: number }) {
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
        <SessionCard {...card} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { alignSelf: "center", borderRadius: 22, overflow: "hidden", backgroundColor: color.fill2 },
  card: { width: CARD_POINTS.width, height: CARD_POINTS.height, backgroundColor: color.black, overflow: "hidden" },
  top: { position: "absolute", top: px(150), left: px(72), right: px(72) },
  brand: { fontFamily: font.head, fontSize: px(54), lineHeight: px(64), letterSpacing: px(4), color: color.bone },
  date: { fontFamily: font.label, fontSize: px(30), marginTop: px(10), letterSpacing: px(1), color: "rgba(242,239,232,0.82)" },
  quote: { position: "absolute", top: px(330), left: px(72), right: px(72) },
  // the other photo, small in the top corner, like a post on the feed
  inset: {
    position: "absolute",
    top: px(120),
    right: px(72),
    width: px(280),
    height: px(350),
    borderRadius: px(30),
    overflow: "hidden",
    borderWidth: px(6),
    borderColor: color.black,
    backgroundColor: color.fill2,
  },
  quoteText: {
    fontFamily: font.head,
    textTransform: "uppercase",
    letterSpacing: px(1),
    color: color.bone,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: px(2) },
    textShadowRadius: px(18),
  },
  by: { fontFamily: font.label, fontSize: px(28), letterSpacing: px(3), textTransform: "uppercase", color: color.gold, marginTop: px(18) },
  bottom: { position: "absolute", left: px(72), right: px(72), bottom: px(230) },
  eyebrow: {
    fontFamily: font.label,
    fontSize: px(28),
    letterSpacing: px(8),
    textTransform: "uppercase",
    color: color.gold,
    textShadowColor: "rgba(0,0,0,0.55)",
    textShadowOffset: { width: 0, height: px(1) },
    textShadowRadius: px(10),
  },
  time: { fontFamily: font.head, fontSize: px(230), lineHeight: px(272), marginTop: px(6), color: color.bone },
  note: { fontFamily: font.label, fontSize: px(46), lineHeight: px(58), marginTop: px(10), color: color.bone },
  foot: { position: "absolute", left: px(72), right: px(72), bottom: px(110), flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  link: { fontFamily: font.label, fontSize: px(30), color: "rgba(242,239,232,0.85)" },
});
