import { useEffect, useRef, useState, type ComponentRef, type RefObject } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { PostVideo } from "./PostVideo";
import { dragLock } from "./card-drag";
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from "react-native-gesture-handler";
import Svg, { Text as SvgText } from "react-native-svg";
import { DEFAULT_CORNER, cornerLabel, nearestCorner, type Corner } from "@shared/photo-corner";
import {
  CARD_POINT,
  CARD_POINTS,
  CARD_WORDS_TOP,
  QUOTE_BOX_W,
  cardSaid,
  cardShade,
  defaultQuoteStyle,
  placeQuote,
  quoteFont,
  quoteSize,
  quoteBoxH,
  quoted,
  type CardFace,
  type QuoteStyle,
} from "@shared/session-card";
import { tick } from "@/feel";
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
  // where the quote sits, how big, which font and colour (Dec 26 2026);
  // with onQuoteStyle the quote can be dragged and pinched on the card.
  // editScale: how much the screen has shrunk the card (ScaledCard), so a
  // finger's move is turned back into the card's own points.
  quoteStyle?: QuoteStyle | null;
  onQuoteStyle?: (st: QuoteStyle) => void;
  editScale?: number;
  // the small photo's corner (Dec 26 2026); with onInsetCorner it can be
  // dragged, and it lands in the nearest corner (lib/elite/photo-corner.ts)
  insetCorner?: Corner;
  onInsetCorner?: (c: Corner) => void;
  // A FINISH VIDEO (122): plays on mute over the big photo (its still);
  // `videoMuted` false once the player taps for sound
  video?: string | null;
  videoMuted?: boolean;
};

export function SessionCard({ face, photo, inset, onSwap, onReady, cardRef, quoteStyle, onQuoteStyle, editScale = 1, insetCorner = DEFAULT_CORNER, onInsetCorner, video, videoMuted = true }: Props) {
  const q = face.quote;
  // the screen keeps the look from the first time a quote is on the card, so
  // a font, a colour or a swap of the photos never jumps the quote back
  const withInset = Boolean(inset);
  useEffect(() => {
    if (q && !quoteStyle && onQuoteStyle) onQuoteStyle(defaultQuoteStyle(withInset));
  }, [q, quoteStyle, onQuoteStyle, withInset]);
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
      {video ? <PostVideo uri={video} muted={videoMuted} /> : null}
      <Shade id={q ? "card-shade-quote" : "card-shade"} stops={cardShade(Boolean(q))} />

      <View style={styles.top}>
        <Wordmark />
        <Text allowFontScaling={false} style={styles.date}>
          {face.dateLine}
        </Text>
      </View>

      {inset && insetState !== "failed" ? (
        <InsetPhoto uri={inset} corner={insetCorner} onCorner={onInsetCorner} onSwap={onSwap} onDone={insetDone} editScale={editScale} />
      ) : null}

      {q ? (
        <CardQuote
          text={q.text}
          style={quoteStyle ?? defaultQuoteStyle(Boolean(inset && insetState !== "failed"))}
          onChange={onQuoteStyle}
          editScale={editScale}
        />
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

// THE SMALL PHOTO (Dec 26 2026: "control where the small photo is. like
// swipe it to the top right, or any other corner"): it follows the finger,
// and on letting go lands in the nearest corner. A tap still swaps the two.
const INSET_W = px(280);
const INSET_H = px(350);
const INSET_SIDE = px(72);
const INSET_EDGE = px(120);
function insetAt(c: Corner): { x: number; y: number } {
  const right = CARD_POINTS.width - INSET_SIDE - INSET_W;
  // a bottom corner sits just above the session's time, so it never covers it
  const bottom = CARD_WORDS_TOP * CARD_POINTS.height - INSET_H - px(40);
  return { x: c === "tl" || c === "bl" ? INSET_SIDE : right, y: c === "tl" || c === "tr" ? INSET_EDGE : bottom };
}
function InsetPhoto({
  uri,
  corner,
  onCorner,
  onSwap,
  onDone,
  editScale,
}: {
  uri: string;
  corner: Corner;
  onCorner?: (c: Corner) => void;
  onSwap?: () => void;
  onDone: (ok: boolean) => void;
  editScale: number;
}) {
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  // the last move, read when the finger lifts
  const moved = useRef<{ dx: number; dy: number } | null>(null);
  const at = insetAt(corner);
  const lock = useRef(dragLock()).current;
  useEffect(() => lock.off, [lock]);
  const pan = usePanGesture({
    enabled: Boolean(onCorner),
    runOnJS: true,
    minDistance: 4,
    onActivate: lock.on,
    onUpdate: (e) => {
      const d = { dx: e.translationX / (editScale || 1), dy: e.translationY / (editScale || 1) };
      moved.current = d;
      setDrag(d);
    },
    onDeactivate: () => {
      const d = moved.current ?? { dx: 0, dy: 0 };
      moved.current = null;
      const next = nearestCorner(at.x + d.dx + INSET_W / 2, at.y + d.dy + INSET_H / 2, CARD_POINTS.width, CARD_POINTS.height);
      setDrag(null);
      if (next !== corner) {
        tick();
        onCorner?.(next);
      }
    },
    onFinalize: () => {
      setDrag(null);
      lock.off();
    },
  });
  // a tap swaps the two photos; a drag moves it (one detector holds both,
  // so the drag is never eaten by a press)
  // a flick that moves the photo is a drag, never also a swap
  const tap = useTapGesture({ enabled: Boolean(onSwap), maxDistance: 8, runOnJS: true, onDeactivate: (e) => !e.canceled && onSwap?.() });
  const both = useSimultaneousGestures(pan, tap);
  const photo = (
    <View
      style={[styles.inset, { left: at.x + (drag?.dx ?? 0), top: at.y + (drag?.dy ?? 0) }]}
      accessible
      accessibilityRole="button"
      accessibilityLabel={onCorner ? `Swap the two photos on your card. Drag to move it, now ${cornerLabel(corner)}.` : "Swap the two photos"}
      onAccessibilityTap={onSwap}
    >
      <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" pointerEvents="none" onLoad={() => onDone(true)} onError={() => onDone(false)} />
    </View>
  );
  return onCorner || onSwap ? <GestureDetector gesture={both}>{photo}</GestureDetector> : photo;
}

// STRIVE SOCCER on the card (Coach Yinka, Dec 26 2026: "the font is all
// white, the same thick font. with a nice slim gold outline"): drawn as
// outlined letters, since a plain text can't be.
const BRAND_SIZE = px(66);
export function Wordmark() {
  return (
    <Svg width={px(600)} height={px(84)} accessibilityElementsHidden importantForAccessibility="no">
      {/* the gold drawn first and the white on top, so the outline sits
          outside the letters and the letters keep their full weight */}
      <SvgText x={px(4)} y={px(68)} fontFamily={font.head} fontSize={BRAND_SIZE} letterSpacing={px(6)} fill={color.gold} stroke={color.gold} strokeWidth={px(4)} strokeLinejoin="round">
        STRIVE SOCCER
      </SvgText>
      <SvgText x={px(4)} y={px(68)} fontFamily={font.head} fontSize={BRAND_SIZE} letterSpacing={px(6)} fill={color.bone}>
        STRIVE SOCCER
      </SvgText>
    </Svg>
  );
}

// The quote, where the player put it. Drag moves it; pinch makes it bigger
// or smaller. A light tap at the start and the end of a move.
function CardQuote({ text, style, onChange, editScale }: { text: string; style: QuoteStyle; onChange?: (st: QuoteStyle) => void; editScale: number }) {
  const f = quoteFont(style.font);
  const at = useRef<QuoteStyle>(style);
  at.current = style;
  // Each gesture applies only its own change since its last frame, to the
  // quote as it stands now: a drag and a pinch at once never undo each other
  // (one shared starting point made the quote jump).
  const lastPan = useRef({ x: 0, y: 0 });
  const lastScale = useRef(1);
  const panLock = useRef(dragLock()).current;
  const pinchLock = useRef(dragLock()).current;
  useEffect(
    () => () => {
      panLock.off();
      pinchLock.off();
    },
    [panLock, pinchLock]
  );
  const boxH = quoteBoxH(text);
  const pan = usePanGesture({
    enabled: Boolean(onChange),
    // starts at the first move, ahead of the page's own scroll
    minDistance: 1,
    runOnJS: true,
    onBegin: () => {
      lastPan.current = { x: 0, y: 0 };
    },
    onActivate: panLock.on,
    onFinalize: panLock.off,
    onUpdate: (e) => {
      const k = editScale || 1;
      const dx = (e.translationX - lastPan.current.x) / k;
      const dy = (e.translationY - lastPan.current.y) / k;
      lastPan.current = { x: e.translationX, y: e.translationY };
      const now = at.current;
      const next = placeQuote({ ...now, x: now.x + dx, y: now.y + dy }, boxH);
      at.current = next;
      onChange?.(next);
    },
  });
  const pinch = usePinchGesture({
    enabled: Boolean(onChange),
    runOnJS: true,
    onBegin: () => {
      lastScale.current = 1;
    },
    onActivate: pinchLock.on,
    onFinalize: pinchLock.off,
    onUpdate: (e) => {
      const ratio = e.scale / (lastScale.current || 1);
      lastScale.current = e.scale;
      const now = at.current;
      const size = now.size * ratio;
      // grow around the middle of the quote, not its corner
      const dx = (QUOTE_BOX_W * size - QUOTE_BOX_W * now.size) / 2;
      const dy = (boxH * size - boxH * now.size) / 2;
      const next = placeQuote({ ...now, size, x: now.x - dx, y: now.y - dy }, boxH);
      at.current = next;
      onChange?.(next);
    },
  });
  const both = useSimultaneousGestures(pan, pinch);
  const size = (quoteSize(text) * style.size * f.scale) / CARD_POINT;
  const box = (
    <View
      style={[styles.quote, { left: style.x, top: style.y, width: QUOTE_BOX_W * style.size }]}
      accessibilityLabel={onChange ? `${text}. Drag to move, pinch to resize.` : undefined}
    >
      <Text
        allowFontScaling={false}
        style={[
          styles.quoteText,
          {
            fontFamily: f.family,
            textTransform: f.upper ? "uppercase" : "none",
            fontSize: size,
            lineHeight: size * HEAD_LINE,
            color: style.color === "gold" ? color.gold : style.color === "black" ? color.black : color.bone,
          },
          // black type gets a soft light glow, not a dark shadow, so it reads on a dark photo
          style.color === "black" ? { textShadowColor: "rgba(255,255,255,0.35)" } : null,
        ]}
      >
        {quoted(text)}
      </Text>
    </View>
  );
  return onChange ? <GestureDetector gesture={both}>{box}</GestureDetector> : box;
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
        <SessionCard {...card} editScale={scale} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { alignSelf: "center", borderRadius: 22, overflow: "hidden", backgroundColor: color.fill2 },
  card: { width: CARD_POINTS.width, height: CARD_POINTS.height, backgroundColor: color.black, overflow: "hidden" },
  top: { position: "absolute", top: px(150), left: px(72), right: px(72) },
  date: { fontFamily: font.label, fontSize: px(30), marginTop: px(10), letterSpacing: px(1), color: "rgba(242,239,232,0.82)" },
  quote: { position: "absolute" },
  // the other photo, small in the top corner, like a post on the feed
  inset: {
    position: "absolute",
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
