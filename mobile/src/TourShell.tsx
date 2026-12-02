import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Modal, ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { TOUR_LATER, TOUR_NEXT, TOUR_SKIP, type TourFriend } from "@shared/free-tour";
import { tick } from "@/feel";
import { tourStage } from "@/layout-rules";
import { Body, Button, Head, Label, Press } from "@/ui";
import { color, font } from "@/theme";

// THE TOUR'S FRAME, shared by the first-run tour over Friends
// (src/FreeTour.tsx) and the first look at Clubs (src/ClubsTour.tsx): a
// full screen of cards, each a framed scene that plays a small piece of the
// app above its words. Swipe between the cards (and back) or tap Next; tap
// a dot to jump; Skip, and Not now on the last card, close it. Every scene
// starts over each time its card comes into view; with Reduce Motion every
// scene stands on its last frame and nothing moves.
export type ShellCard = { key: string; title: string; line: string; extra?: string | null };
export type SceneArgs = { play: boolean; still: boolean; stage: number };

export function TourShell({
  cards,
  lastLabel,
  onLast,
  lastQuiet,
  onExtra,
  onClose,
  scene,
}: {
  cards: readonly ShellCard[];
  lastLabel: string;
  onLast: () => void;
  // a second, quiet button under the last card's main one
  lastQuiet?: { label: string; onPress: () => void } | null;
  // a card's own quiet button (its `extra`)
  onExtra?: (card: ShellCard) => void;
  onClose: () => void;
  scene: (card: ShellCard, a: SceneArgs) => ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const [i, setI] = useState(0);
  const last = i === cards.length - 1;
  // the scene takes the top of the card, the words sit under it
  // (Coach Yinka, Dec 2 2026, on the Clubs tour: "the next button covers
  // what's showing"): the scene's size comes from the room really there,
  // the pager's height less the tallest card's words, so the words always
  // end above the buttons. Before the first measure, a guess from the screen.
  const [pagerH, setPagerH] = useState(0);
  const [wordsH, setWordsH] = useState(0);
  const guess = Math.max(200, Math.min(360, height * 0.42 - (height < 740 ? 70 : 0)));
  const stage = Math.round(pagerH && wordsH ? tourStage(pagerH, wordsH) : guess);

  function go(n: number) {
    if (n === i) return;
    tick();
    setI(n);
    pager.current?.scrollTo({ x: n * width, animated: !reduce });
  }
  function next() {
    if (!last) return go(i + 1);
    tick();
    onClose();
    onLast();
  }
  function settled(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const n = Math.max(0, Math.min(cards.length - 1, Math.round(e.nativeEvent.contentOffset.x / width)));
    if (n !== i) {
      tick();
      setI(n);
    }
  }

  return (
    <Modal visible animationType={reduce ? "none" : "fade"} presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={[styles.fill, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.top}>
          <View style={styles.dots} accessible accessibilityLabel={`${i + 1} of ${cards.length}`}>
            {cards.map((c, n) => (
              <Press key={c.key} onPress={() => go(n)} style={styles.dotHit} accessibilityLabel={`Card ${n + 1}`}>
                <View style={[styles.dot, n === i ? styles.dotOn : null]} />
              </Press>
            ))}
          </View>
          {!last ? (
            <Press onPress={onClose} style={styles.skip} accessibilityLabel={TOUR_SKIP}>
              <Label dim size={15}>
                {TOUR_SKIP}
              </Label>
            </Press>
          ) : null}
        </View>

        <ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          bounces={false}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={settled}
          scrollEventThrottle={16}
          onLayout={(e) => setPagerH(e.nativeEvent.layout.height)}
          style={{ flex: 1 }}
        >
          {cards.map((card, n) => (
            <View key={card.key} style={[styles.page, { width }]}>
              <View style={[styles.stage, { height: stage }]}>
                <Replay play={n === i}>{(round) => <View key={`${card.key}-${round}`} style={{ flex: 1 }}>{scene(card, { play: n === i, still: reduce, stage })}</View>}</Replay>
              </View>
              <Replay play={n === i}>
                {(round) => (
                  <Animated.View key={`${card.key}-${round}`} entering={reduce ? FadeIn.duration(200) : FadeInDown.duration(420).delay(120)}
                    onLayout={(e) => {
                      const h = Math.ceil(e.nativeEvent.layout.height);
                      setWordsH((w) => Math.max(w, h));
                    }}
                    style={styles.words}
                  >
                    <Head size={36}>{card.title}</Head>
                    <Body dim style={{ marginTop: 10 }}>
                      {card.line}
                    </Body>
                    {card.extra && onExtra ? <Button quiet style={{ marginTop: 18 }} label={card.extra} onPress={() => onExtra(card)} /> : null}
                  </Animated.View>
                )}
              </Replay>
            </View>
          ))}
        </ScrollView>

        <View style={styles.foot}>
          <Button label={last ? lastLabel : TOUR_NEXT} onPress={next} />
          {last && lastQuiet ? (
            <Button
              quiet
              style={{ marginTop: 10 }}
              label={lastQuiet.label}
              onPress={() => {
                tick();
                onClose();
                lastQuiet.onPress();
              }}
            />
          ) : null}
          {last ? (
            <Press onPress={onClose} style={styles.later} accessibilityLabel={TOUR_LATER}>
              <Label dim size={15}>
                {TOUR_LATER}
              </Label>
            </Press>
          ) : (
            <View style={[styles.later, lastQuiet ? { marginBottom: 66 } : null]} />
          )}
        </View>
      </View>
    </Modal>
  );
}

// A round number that goes up each time `play` turns on, so what is keyed
// by it starts over when its card comes back into view.
function Replay({ play, children }: { play: boolean; children: (round: number) => ReactNode }) {
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (play) setRound((r) => r + 1);
  }, [play]);
  return <>{children(round)}</>;
}

// A clock in ms since the scene began playing (0 until it plays). With
// Reduce Motion it stands at the end at once.
export function useSceneTime(play: boolean, still: boolean, endMs: number): number {
  const [t, setT] = useState(still ? endMs : 0);
  useEffect(() => {
    if (still) {
      setT(endMs);
      return;
    }
    if (!play) return;
    const began = Date.now();
    let frame = 0;
    const step = () => {
      const e = Date.now() - began;
      setT(Math.min(e, endMs));
      if (e < endMs) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [play, still, endMs]);
  return t;
}

// Something that pops into place at `at` ms (a touch past full size and
// back), with a light tick.
export function Pop({ at, t, still, children, haptic = true }: { at: number; t: number; still: boolean; children: ReactNode; haptic?: boolean }) {
  const shown = t >= at;
  const k = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) {
      k.value = 1;
      return;
    }
    if (!shown) return;
    k.value = withSpring(1, { damping: 11, stiffness: 180, mass: 0.7 });
    if (haptic) tick();
  }, [shown, still, haptic, k]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, k.value * 1.4), transform: [{ scale: 0.4 + 0.6 * k.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

// The coaches' own photos, playing (never a player's photo: the repository
// is public), and the start and finish photos from the app walkthrough
// video (Coach Yinka's own, no faces in them).
const COACH = {
  yinka: require("../assets/tour/coach-yinka.jpg"),
  gary: require("../assets/tour/coach-gary.jpg"),
} as const;
export const START_PHOTO = require("../assets/tour/start.jpg");
export const FINISH_PHOTO = require("../assets/tour/finish.jpg");

export function CoachFace({ who, size }: { who: TourFriend["key"]; size: number }) {
  return <Image alt="" source={COACH[who]} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color.fill2 }} contentFit="cover" />;
}

export const tourStyles = StyleSheet.create({
  sceneFill: { flex: 1, padding: 18 },
  tracked: { letterSpacing: 1.6, fontFamily: font.label },
  pill: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 7, paddingLeft: 8, paddingRight: 10, borderRadius: 999, backgroundColor: color.fill2, borderWidth: 1, borderColor: color.line },
});

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: color.black },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44, paddingHorizontal: 24 },
  dots: { flexDirection: "row", alignItems: "center" },
  dotHit: { minHeight: 44, justifyContent: "center", paddingRight: 6 },
  dot: { width: 14, height: 4, borderRadius: 2, backgroundColor: color.fill2 },
  dotOn: { width: 28, backgroundColor: color.bone },
  skip: { minHeight: 44, minWidth: 44, alignItems: "flex-end", justifyContent: "center" },
  page: { flex: 1, paddingHorizontal: 24, paddingTop: 18 },
  stage: { borderRadius: 30, borderWidth: 1, borderColor: color.line, backgroundColor: color.fill, overflow: "hidden" },
  words: { marginTop: 28 },
  foot: { paddingHorizontal: 24 },
  later: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 4 },
});
