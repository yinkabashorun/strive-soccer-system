import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Modal, ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  clockFace,
  FREE_TOUR,
  TOUR_ACCEPTED,
  TOUR_BOARD,
  TOUR_CLOCK_MINUTES,
  TOUR_FRIENDS,
  TOUR_LAST,
  TOUR_LATER,
  TOUR_NEXT,
  TOUR_SKIP,
  tourBoard,
  tourDue,
  type TourCard,
  type TourFriend,
  type TourRow,
} from "@shared/free-tour";
import { FIXTURES } from "@/config";
import { fixtureTour } from "@/api/fixtures";
import { loadPrefs, prefsNow, setPref } from "@/prefs";
import { tick } from "@/feel";
import { Image } from "expo-image";
import { MyAvatar } from "@/Avatar";
import { Body, Button, Disc, Head, Icon, Label, Press, Ring } from "@/ui";
import { MetalText } from "@/MetalText";
import { Shade } from "@/Shade";
import { color, font, metal } from "@/theme";

// THE FIRST-RUN TOUR (lib/elite/free-tour.ts decides every word and every
// number): three cards over Friends the first time a new free player lands
// there. Each card plays a small piece of the app itself, with the player's
// own photo in it (set a moment before): friends joining around you, you
// passing a friend on the board, the clock between your two photos. Swipe
// between the cards or tap Next. Card one can send the player's link right
// there; the last card's button starts the training clock. Skip and Not now
// put it away for good on this phone (prefs.tourSeen, by email). Never for
// a member, never again once seen. With Reduce Motion every card shows its
// last frame, nothing moves.
type Me = { photo?: string | null; initials: string };

// The coaches' own photos, and the start and finish photos from the app
// walkthrough video (Coach Yinka's own, no faces in them).
const COACH = {
  yinka: require("../assets/tour/coach-yinka.jpg"),
  gary: require("../assets/tour/coach-gary.jpg"),
} as const;
const START_PHOTO = require("../assets/tour/start.jpg");
const FINISH_PHOTO = require("../assets/tour/finish.jpg");

function CoachFace({ who, size }: { who: TourFriend["key"]; size: number }) {
  return <Image alt="" source={COACH[who]} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color.fill2 }} contentFit="cover" />;
}

export function FreeTour({
  free,
  email,
  me,
  onInvite,
  onPost,
}: {
  free: boolean;
  email: string | null | undefined;
  me?: Me | null;
  onInvite: () => void;
  onPost: () => void;
}) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  useEffect(() => {
    let alive = true;
    void loadPrefs().then(() => {
      if (!alive) return;
      setLoaded(true);
      const due = FIXTURES ? fixtureTour() && prefsNow().tourSeen === "" : tourDue({ free, email, seen: prefsNow().tourSeen });
      setOpen(due);
    });
    return () => {
      alive = false;
    };
  }, [free, email]);
  if (!loaded || !open) return null;

  const last = i === FREE_TOUR.length - 1;
  // the scene takes the top of the card, the words sit under it
  const stage = Math.round(Math.max(200, Math.min(360, height * 0.42 - (height < 740 ? 70 : 0))));
  const face: Me = me ?? { initials: "" };

  function close() {
    setOpen(false);
    void setPref("tourSeen", (email ?? "").trim().toLowerCase() || "seen");
  }
  function go(n: number) {
    if (n === i) return;
    tick();
    setI(n);
    pager.current?.scrollTo({ x: n * width, animated: !reduce });
  }
  function next() {
    if (!last) return go(i + 1);
    tick();
    close();
    onPost();
  }
  function settled(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const n = Math.max(0, Math.min(FREE_TOUR.length - 1, Math.round(e.nativeEvent.contentOffset.x / width)));
    if (n !== i) {
      tick();
      setI(n);
    }
  }

  return (
    <Modal visible animationType={reduce ? "none" : "fade"} presentationStyle="fullScreen" onRequestClose={close}>
      <View style={[styles.fill, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.top}>
          <View style={styles.dots} accessible accessibilityLabel={`${i + 1} of ${FREE_TOUR.length}`}>
            {FREE_TOUR.map((c, n) => (
              <Press key={c.key} onPress={() => go(n)} style={styles.dotHit} accessibilityLabel={`Card ${n + 1}`}>
                <View style={[styles.dot, n === i ? styles.dotOn : null]} />
              </Press>
            ))}
          </View>
          {!last ? (
            <Press onPress={close} style={styles.skip} accessibilityLabel={TOUR_SKIP}>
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
          style={{ flex: 1 }}
        >
          {FREE_TOUR.map((card, n) => (
            <View key={card.key} style={[styles.page, { width }]}>
              <View style={[styles.stage, { height: stage }]}>
                <Scene card={card} play={n === i} reduce={reduce} me={face} stage={stage} />
              </View>
              <Words card={card} play={n === i} reduce={reduce} onInvite={onInvite} />
            </View>
          ))}
        </ScrollView>

        <View style={styles.foot}>
          <Button label={last ? TOUR_LAST : TOUR_NEXT} onPress={next} />
          {last ? (
            <Press onPress={close} style={styles.later} accessibilityLabel={TOUR_LATER}>
              <Label dim size={15}>
                {TOUR_LATER}
              </Label>
            </Press>
          ) : (
            <View style={styles.later} />
          )}
        </View>
      </View>
    </Modal>
  );
}

// The card's words: they rise in each time the card comes into view.
function Words({ card, play, reduce, onInvite }: { card: TourCard; play: boolean; reduce: boolean; onInvite: () => void }) {
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (play) setRound((r) => r + 1);
  }, [play]);
  return (
    <Animated.View key={`${card.key}-${round}`} entering={reduce ? FadeIn.duration(200) : FadeInDown.duration(420).delay(120)} style={styles.words}>
      <Head size={36}>{card.title}</Head>
      <Body dim style={{ marginTop: 10 }}>
        {card.line}
      </Body>
      {card.extra ? <Button quiet style={{ marginTop: 18 }} label={card.extra} onPress={onInvite} /> : null}
    </Animated.View>
  );
}

// Each card's scene starts over every time the card comes into view, so a
// swipe back plays it again. Off screen it waits on its first frame.
function Scene({ card, play, reduce, me, stage }: { card: TourCard; play: boolean; reduce: boolean; me: Me; stage: number }) {
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (play) setRound((r) => r + 1);
  }, [play]);
  const still = reduce;
  const k = `${card.key}-${round}`;
  if (card.key === "friends") return <FriendsScene key={k} play={play} still={still} me={me} ring={Math.min(124, stage - 118)} />;
  if (card.key === "board") return <BoardScene key={k} play={play} still={still} me={me} rowH={Math.min(68, Math.floor((stage - 36 - 40) / 3))} />;
  return <ClockScene key={k} play={play} still={still} />;
}

// A clock in ms since the scene began playing (0 until it plays). With
// Reduce Motion it stands at the end at once.
function useSceneTime(play: boolean, still: boolean, endMs: number): number {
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
function Pop({ at, t, still, children, haptic = true }: { at: number; t: number; still: boolean; children: ReactNode; haptic?: boolean }) {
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

// ONE: a friend accepts (it drops in like a notification); your face in
// the middle, your friends pop in beside you.
function FriendsScene({ play, still, me, ring }: { play: boolean; still: boolean; me: Me; ring: number }) {
  const t = useSceneTime(play, still, 2200);
  const glow = useSharedValue(still ? 0.35 : 0);
  useEffect(() => {
    if (still || !play) return;
    glow.value = withDelay(1400, withSequence(withTiming(1, { duration: 260 }), withTiming(0.35, { duration: 700, easing: Easing.out(Easing.cubic) })));
  }, [play, still, glow]);
  const halo = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ scale: 0.9 + 0.2 * glow.value }] }));
  const [left, right] = [TOUR_FRIENDS[0], TOUR_FRIENDS[1]];
  return (
    <View style={[styles.sceneFill, { justifyContent: "center" }]}>
      <View style={styles.accepted}>
        <Pop at={1400} t={t} still={still}>
          <View style={styles.pill}>
            <CoachFace who={TOUR_ACCEPTED.key} size={26} />
            <Label size={13}>{`${TOUR_ACCEPTED.name} accepted your request`}</Label>
            <Disc size={20} earned>
              <Icon name="check" size={12} stroke={color.black} />
            </Disc>
          </View>
        </Pop>
      </View>
      <View style={styles.circle}>
        <Friend f={left} at={250} t={t} still={still} />
        <View style={{ alignItems: "center" }}>
          <Animated.View style={[styles.halo, halo]} />
          <Ring size={ring} stroke={4} value={1} animate={!still} duration={900}>
            <MyAvatar uri={me.photo} initials={me.initials} size={ring - 18} />
          </Ring>
          <Label size={12} style={styles.faceName}>
            You
          </Label>
        </View>
        <Friend f={right} at={560} t={t} still={still} />
      </View>
    </View>
  );
}

function Friend({ f, at, t, still }: { f: TourFriend; at: number; t: number; still: boolean }) {
  return (
    <Pop at={at} t={t} still={still}>
      <View style={{ alignItems: "center" }}>
        <CoachFace who={f.key} size={62} />
        <Label size={12} style={styles.faceName}>
          {f.name}
        </Label>
      </View>
    </Pop>
  );
}

// TWO: this week's board. Your bar grows with a session and your row moves
// up past a friend, lit gold.
function BoardScene({ play, still, me, rowH }: { play: boolean; still: boolean; me: Me; rowH: number }) {
  const START = 700;
  const COUNT = 1500;
  const t = useSceneTime(play, still, START + COUNT + 200);
  const k = Math.max(0, Math.min(1, (t - START) / COUNT));
  const you = Math.round(TOUR_BOARD.youFrom + (TOUR_BOARD.youTo - TOUR_BOARD.youFrom) * (1 - Math.pow(1 - k, 3)));
  const rows = tourBoard(you);
  const top = Math.max(...rows.map((r) => r.mins));
  const place = rows.findIndex((r) => r.you);
  const passed = place < tourBoard(TOUR_BOARD.youFrom).findIndex((r) => r.you);
  const order: string[] = [...TOUR_BOARD.friends.map((f) => f.key), "you"];
  return (
    <View style={[styles.sceneFill, { justifyContent: "center" }]}>
      <View style={styles.boardHead}>
        <Label dim size={12} style={styles.tracked}>
          THIS WEEK
        </Label>
        <Pop at={START + COUNT * 0.6} t={t} still={still}>
          {passed ? (
            <View style={styles.passPill}>
              <Label size={12} style={{ color: color.black }}>
                {`You passed ${TOUR_BOARD.friends[1].name}`}
              </Label>
            </View>
          ) : (
            <View />
          )}
        </Pop>
      </View>
      <View style={{ height: rowH * rows.length }}>
        {order.map((key) => {
          const r = rows.find((x) => x.key === key)!;
          return <BoardRow key={key} row={r} place={rows.indexOf(r)} share={r.mins / top} me={me} still={still} rowH={rowH} />;
        })}
      </View>
    </View>
  );
}

function BoardRow({ row, place, share, me, still, rowH }: { row: TourRow; place: number; share: number; me: Me; still: boolean; rowH: number }) {
  const y = useSharedValue(place * rowH);
  const lit = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current || still) {
      first.current = false;
      y.value = place * rowH;
      return;
    }
    y.value = withSpring(place * rowH, { damping: 16, stiffness: 160 });
    if (row.you) {
      tick();
      lit.value = withSequence(withTiming(1, { duration: 220 }), withTiming(0.4, { duration: 900 }));
    }
  }, [place, still, row.you, rowH, y, lit]);
  const move = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const glow = useAnimatedStyle(() => ({ opacity: lit.value }));
  const mins = row.mins;
  const time = `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
  return (
    <Animated.View style={[styles.row, { height: rowH }, move]}>
      {row.you ? <Animated.View style={[styles.rowGlow, glow]} /> : null}
      <Label size={13} style={[styles.place, row.you ? { color: color.gold } : null]}>
        {place + 1}
      </Label>
      {row.you ? <MyAvatar uri={me.photo} initials={me.initials} size={Math.min(40, rowH - 12)} /> : <CoachFace who={row.key as TourFriend["key"]} size={Math.min(40, rowH - 12)} />}
      <View style={{ flex: 1, marginLeft: 12 }}>
        <View style={styles.rowTop}>
          <Label size={14} style={row.you ? { color: color.gold } : null}>
            {row.name}
          </Label>
          <Label size={13} dim={!row.you} style={row.you ? { color: color.gold } : null}>
            {time}
          </Label>
        </View>
        <View style={styles.track}>
          <View style={[styles.bar, { width: `${Math.max(4, Math.round(share * 100))}%`, backgroundColor: row.you ? metal.mid : color.faint }]} />
        </View>
      </View>
    </Animated.View>
  );
}

// THREE, as the walkthrough video plays it: the start photo, the clock
// running over it, then the finish photo lands with the start photo small
// in its corner and the time on it.
function ClockScene({ play, still }: { play: boolean; still: boolean }) {
  const START = 500;
  const RUN = 1700;
  const t = useSceneTime(play, still, START + RUN + 700);
  const k = Math.max(0, Math.min(1, (t - START) / RUN));
  const eased = 1 - Math.pow(1 - k, 3);
  const seconds = TOUR_CLOCK_MINUTES * 60 * eased;
  const done = t >= START + RUN;
  const swap = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) {
      swap.value = 1;
      return;
    }
    if (!done) return;
    swap.value = withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) });
    tick();
  }, [done, still, swap]);
  // the finish photo comes in over the start photo
  const finish = useAnimatedStyle(() => ({ opacity: swap.value, transform: [{ scale: 1.06 - 0.06 * swap.value }] }));
  // the start photo shrinks into the corner
  const corner = useAnimatedStyle(() => ({ opacity: swap.value, transform: [{ scale: 0.6 + 0.4 * swap.value }] }));
  const chip = useAnimatedStyle(() => ({ opacity: 1 - swap.value }));
  return (
    <View style={StyleSheet.absoluteFill}>
      <Image alt="" source={START_PHOTO} style={StyleSheet.absoluteFill} contentFit="cover" />
      <Animated.View style={[StyleSheet.absoluteFill, finish]}>
        <Image alt="" source={FINISH_PHOTO} style={StyleSheet.absoluteFill} contentFit="cover" />
      </Animated.View>
      <Shade id="tour-clock" stops={[[0.38, 0], [0.7, 0.55], [1, 0.85]]} />
      <Animated.View style={[styles.cornerShot, corner]}>
        <Image alt="" source={START_PHOTO} style={StyleSheet.absoluteFill} contentFit="cover" />
      </Animated.View>
      <Animated.View style={[styles.recChip, chip]}>
        <View style={styles.recDot} />
        <Label size={11} style={styles.tracked}>
          START PHOTO
        </Label>
      </Animated.View>
      <View style={styles.timeOn}>
        <MetalText text={done ? `${TOUR_CLOCK_MINUTES}M` : clockFace(seconds)} size={56} width={220} label={`${TOUR_CLOCK_MINUTES} minutes`} />
        <Label size={11} style={[styles.tracked, { marginTop: -2 }]}>
          {done ? "TRAINING" : "CLOCK RUNNING"}
        </Label>
      </View>
    </View>
  );
}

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
  sceneFill: { flex: 1, padding: 18 },
  // one
  halo: { position: "absolute", top: -28, width: 180, height: 180, borderRadius: 90, backgroundColor: "rgba(200,168,88,0.12)" },
  circle: { flexDirection: "row", alignItems: "center", justifyContent: "space-evenly" },
  faceName: { marginTop: 8, textAlign: "center" },
  accepted: { alignItems: "center", marginBottom: 22, minHeight: 42 },
  pill: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 7, paddingLeft: 8, paddingRight: 10, borderRadius: 999, backgroundColor: color.fill2, borderWidth: 1, borderColor: color.line },
  // two
  boardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 28, marginBottom: 6 },
  tracked: { letterSpacing: 1.6, fontFamily: font.label },
  passPill: { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: color.gold },
  row: { position: "absolute", left: 0, right: 0, flexDirection: "row", alignItems: "center" },
  rowGlow: { position: "absolute", left: -10, right: -10, top: 4, bottom: 4, borderRadius: 16, backgroundColor: "rgba(200,168,88,0.14)" },
  place: { width: 18 },
  rowTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  track: { height: 5, borderRadius: 3, backgroundColor: color.fill2, marginTop: 7, overflow: "hidden" },
  bar: { height: 5, borderRadius: 3 },
  // three
  cornerShot: { position: "absolute", top: 14, left: 14, width: 64, height: 86, borderRadius: 12, overflow: "hidden", borderWidth: 2, borderColor: color.black },
  recChip: { position: "absolute", top: 16, left: 16, flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.55)" },
  recDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.danger },
  timeOn: { position: "absolute", left: 0, right: 0, bottom: 18, alignItems: "center" },
});
