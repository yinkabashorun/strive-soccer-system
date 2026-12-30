import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, type Href } from "expo-router";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import {
  BALL_WORDS,
  chainAfterPass,
  chainLine,
  hasBallHead,
  hasBallTitle,
  passToLabel,
  passedFromLine,
  passedToLine,
  type BallChainPerson,
  type BallFriend,
  type BallView,
} from "@shared/ball";
import { firstNameOf, initialsOf } from "@shared/tracker";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { ballKey, fetchBallNow, passBallTo, useBall } from "@/api/free";
import { useMe } from "@/api/queries";
import { queryClient } from "@/api/queryClient";
import { feel, sfx, tick } from "@/feel";
import { Avatar, MyAvatar } from "@/Avatar";
import { OPEN_CLOCK } from "@/ClockRow";
import { SoccerBall } from "@/SoccerBall";
import { Body, Button, Card, Eyebrow, Head, Label, Press } from "@/ui";
import { FIXTURES } from "@/config";
import { color } from "@/theme";

// PASS THE BALL (Coach Yinka, Dec 27 2026, his pick over a plain nudge;
// Dec 28 2026: "make sure pass the ball is up to an elite standard").
// The ball is drawn on screen (src/SoccerBall.tsx), faces are big and never
// dimmed, every screen has one clear action.

// A face with the ball tucked at its bottom right.
function FaceWithBall({ person, size, me, ball = true }: { person: BallFriend | null; size: number; me?: boolean; ball?: boolean }) {
  const ballSize = Math.max(16, Math.round(size * 0.36));
  return (
    <View style={{ width: size, height: size }}>
      {me || !person ? (
        <MyAvatar uri={person?.photo} initials={initialsOf(person?.name ?? "")} size={size} />
      ) : (
        <Avatar uri={person.photo} initials={initialsOf(person.name)} size={size} />
      )}
      {ball ? (
        <View style={[styles.badge, { right: -ballSize * 0.18, bottom: -ballSize * 0.12 }]}>
          <SoccerBall size={ballSize} />
        </View>
      ) : null}
    </View>
  );
}

// TODAY'S CHAIN, as a picture: the faces in order, overlapping, the ball on
// whoever has it now, "You" under the signed-in player. The line under it
// once the ball has gone through three players or more.
export function ChainStrip({ people, players }: { people: readonly BallChainPerson[]; players: number }) {
  const line = chainLine(players);
  if (people.length < 2) return line ? <Body style={styles.chainLine}>{line}</Body> : null;
  const size = 40;
  return (
    <View accessible accessibilityLabel={`${people.map((p) => (p.you ? BALL_WORDS.you : firstNameOf(p.name))).join(", then ")}. ${line ?? ""}`}>
      <View style={styles.strip}>
        {people.map((p, i) => (
          <View key={p.id} style={{ alignItems: "center", marginLeft: i === 0 ? 0 : -10, zIndex: i }}>
            <View style={[styles.stripFace, p.holder ? { borderColor: color.gold } : null]}>
              {p.you ? <MyAvatar uri={p.photo} initials={initialsOf(p.name)} size={size} /> : <Avatar uri={p.photo} initials={initialsOf(p.name)} size={size} />}
              {p.holder ? (
                <View style={[styles.badge, { right: -6, bottom: -4 }]}>
                  <SoccerBall size={18} />
                </View>
              ) : null}
            </View>
            <Label size={11} style={{ marginTop: 4, color: p.you ? color.gold : color.bone, opacity: p.you || p.holder ? 1 : 0 }} numberOfLines={1}>
              {p.you ? BALL_WORDS.you : firstNameOf(p.name)}
            </Label>
          </View>
        ))}
      </View>
      {line ? <Body style={styles.chainLine}>{line}</Body> : null}
    </View>
  );
}

// The card on Friends, under Start training. Three states, one action each:
//   a) a friend passed you the ball and you have not trained yet: their
//      face with the ball flying in, "Your turn", Start training;
//   b) you trained and still have the ball: up to five big faces (a tap
//      opens the pass screen with that friend picked) and Pass the ball;
//   c) you passed it: who has it now, and the chain.
// Nothing shows on a day with no ball and no training.
export function BallCard() {
  const q = useBall();
  const reduce = useReducedMotion();
  const b = q.data;
  if (!b) return null;
  const choosing = b.canPass && !b.passedTo && b.friends.length > 0;
  const waiting = Boolean(b.from) && !b.canPass && !b.passedTo;
  if (!choosing && !waiting && !b.passedTo) return null;
  const enter = reduce ? FadeIn.duration(250) : FadeInDown.duration(420);
  const openPass = (to?: string) => {
    tick();
    router.push((to ? { pathname: "/ball", params: { to } } : "/ball") as Href);
  };

  if (waiting && b.from) {
    const first = firstNameOf(b.from.name);
    return (
      <Animated.View entering={enter} style={styles.cardWrap}>
        <Card style={styles.card}>
          <View style={styles.cardRow}>
            <View style={{ width: 64, height: 64 }}>
              <Avatar uri={b.from.photo} initials={initialsOf(b.from.name)} size={64} />
              <Animated.View entering={reduce ? FadeIn.duration(250) : ZoomIn.delay(250).springify().damping(11)} style={[styles.badge, { right: -6, bottom: -4 }]}>
                <SoccerBall size={26} />
              </Animated.View>
            </View>
            <View style={{ flex: 1, marginLeft: 16 }}>
              <Eyebrow>{BALL_WORDS.cardTurn}</Eyebrow>
              <Label size={17} style={{ marginTop: 6 }}>
                {hasBallTitle(first)}
              </Label>
              <Body dim size={14} style={{ marginTop: 2 }}>
                {BALL_WORDS.cardTurnLine}
              </Body>
            </View>
          </View>
          <Button label={BALL_WORDS.startTraining} onPress={() => router.push(OPEN_CLOCK)} style={{ marginTop: 16 }} />
        </Card>
      </Animated.View>
    );
  }

  if (choosing) {
    const shown = b.friends.slice(0, 5);
    return (
      <Animated.View entering={enter} style={styles.cardWrap}>
        <Card style={styles.card}>
          <View style={styles.cardRow}>
            <SoccerBall size={30} />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Eyebrow>{BALL_WORDS.passTitle}</Eyebrow>
              <Label size={17} style={{ marginTop: 4 }}>
                {BALL_WORDS.cardPassTitle}
              </Label>
            </View>
          </View>
          <Body dim size={14} style={{ marginTop: 8 }}>
            {b.from ? passedFromLine(firstNameOf(b.from.name)) : BALL_WORDS.cardPassLine}
          </Body>
          <View style={styles.faceRow}>
            {shown.map((f) => (
              <Press
                key={f.id}
                onPress={() => openPass(f.id)}
                style={styles.rowFace}
                accessibilityLabel={passToLabel(firstNameOf(f.name))}
              >
                <Avatar uri={f.photo} initials={initialsOf(f.name)} size={54} />
                <Label size={12} style={{ marginTop: 6 }} numberOfLines={1}>
                  {firstNameOf(f.name)}
                </Label>
              </Press>
            ))}
          </View>
          <Button label={BALL_WORDS.passButton} onPress={() => openPass()} style={{ marginTop: 12 }} />
        </Card>
      </Animated.View>
    );
  }

  // c) passed
  const people = b.chainPeople ?? [];
  const holder = people.find((p) => p.holder) ?? b.passedTo;
  const to = b.passedTo;
  if (!holder || !to) return null;
  return (
    <Animated.View entering={enter} style={styles.cardWrap}>
      <Card style={styles.card}>
        <View style={styles.cardRow}>
          <FaceWithBall person={holder} size={64} />
          <View style={{ flex: 1, marginLeft: 16 }}>
            <Eyebrow>{BALL_WORDS.ballPassed}</Eyebrow>
            <Label size={17} style={{ marginTop: 6 }}>
              {hasBallHead(firstNameOf(holder.name))}
            </Label>
            {holder.id !== to.id ? (
              <Body dim size={14} style={{ marginTop: 2 }}>
                {passedToLine(firstNameOf(to.name), firstNameOf(holder.name))}
              </Body>
            ) : null}
          </View>
        </View>
        <View style={{ marginTop: 16 }}>
          <ChainStrip people={people} players={b.chain} />
        </View>
      </Card>
    </Animated.View>
  );
}

// THE BALL FLIES: from the passer's photo (top left of the stage) in an arc
// to the friend's face (the middle), spinning; a pop and the success
// haptic when it lands, and the friend's ring pulses. Reduce Motion: the
// ball is simply there.
function PassStage({ to, myInitials, onLanded }: { to: BallFriend; myInitials: string; onLanded: () => void }) {
  const reduce = useReducedMotion();
  const [w, setW] = useState(0);
  const p = useSharedValue(reduce ? 1 : 0);
  const ring = useSharedValue(1);
  const BIG = 140;
  const RING = BIG + 20;
  const SMALL = 56;
  const BALL = 38;
  const H = 230;
  const landed = () => {
    sfx("pop");
    feel("session");
    onLanded();
  };
  useEffect(() => {
    if (!w) return;
    if (reduce) {
      landed();
      return;
    }
    p.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }, (fin) => {
      if (fin) runOnJS(landed)();
    });
    ring.value = withDelay(880, withSequence(withSpring(1.08, { damping: 6, stiffness: 260 }), withSpring(1, { damping: 10 })));
    // once, when the stage has its width
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w]);
  const ringX = w / 2 - RING / 2;
  const ringY = 52;
  const from = { x: 8 + SMALL - BALL * 0.6, y: SMALL - BALL * 0.6 };
  const end = { x: ringX + RING - BALL * 0.9, y: ringY + RING - BALL * 0.95 };
  const ballStyle = useAnimatedStyle(() => {
    const t = p.value;
    return {
      opacity: reduce ? 1 : Math.min(1, t * 6),
      transform: [
        { translateX: from.x + (end.x - from.x) * t },
        { translateY: from.y + (end.y - from.y) * t - Math.sin(Math.PI * t) * 90 },
        { rotate: `${t * 720}deg` },
      ],
    };
  }, [w]);
  const ringStyle = useAnimatedStyle(() => ({ transform: [{ scale: ring.value }] }));
  return (
    <View style={{ height: H, marginTop: 18 }} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
      {w ? (
        <>
          <View style={{ position: "absolute", left: 8, top: 0 }}>
            <MyAvatar uri={null} initials={myInitials} size={SMALL} />
          </View>
          <Animated.View style={[styles.bigRing, { position: "absolute", left: ringX, top: ringY, width: RING, height: RING }, ringStyle]}>
            <Avatar uri={to.photo} initials={initialsOf(to.name)} size={BIG} />
          </Animated.View>
          <Animated.View style={[{ position: "absolute", left: 0, top: 0 }, ballStyle]}>
            <SoccerBall size={BALL} />
          </Animated.View>
        </>
      ) : null}
    </View>
  );
}

// THE PROMPT AFTER EVERY SESSION (Coach Yinka, Dec 27 2026: "after every
// session completed you should be prompted to pass the ball to a
// teammate"). Full screen, after the moment a post goes up (app/post.tsx)
// and after a finished Strive Elite session (app/session/[n].tsx), before the
// feed or Home, and as its own screen from the card on Friends (app/ball.tsx,
// `preselect` the face tapped there). It reads the ball fresh, since the
// training was just written; when there is nobody to pass to (already
// passed today, every friend trained, no friends, a read that fails) it
// moves straight on and the player never sees it.
//
// A tap on a face only PICKS it (a gold ring and a light tick); the big
// button "Pass to Kai" sends it, so a misclick never passes. Then the ball
// flies to the friend's face, "KAI HAS THE BALL", the chain, Keep going.
// "Not now" moves on; the ball stays passable from the card on Friends.
export function PassBallScreen({ onDone, preselect }: { onDone: () => void; preselect?: string }) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const me = useMe();
  const [view, setView] = useState<BallView | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [landed, setLanded] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const left = useRef(false);
  const leave = () => {
    if (left.current) return;
    left.current = true;
    onDone();
  };

  useEffect(() => {
    let live = true;
    fetchBallNow()
      .then((b) => {
        if (!live) return;
        if (b.canPass && !b.passedTo && b.friends.length > 0) {
          setView(b);
          if (preselect && b.friends.some((f) => f.id === preselect)) setPicked(preselect);
        } else leave();
      })
      .catch(() => live && leave());
    return () => {
      live = false;
    };
    // once, when the screen opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!view) return <View style={styles.screen} />;
  const to = picked ? view.friends.find((f) => f.id === picked) : undefined;
  const myName = me.data?.free?.name ?? "";
  const mine: BallFriend = view.chainPeople?.find((p) => p.you) ?? { id: "__me", name: myName, photo: null };

  function pick(id: string) {
    if (busy || done) return;
    tick();
    setNote(null);
    setPicked(id);
  }

  async function pass() {
    if (!to || busy) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await passBallTo(to.id);
      if (!res.ok) {
        setNote(res.error ?? BALL_WORDS.failed);
        return;
      }
      setDone(true);
      void queryClient.invalidateQueries({ queryKey: ballKey });
      if (!FIXTURES) setTimeout(leave, reduce ? 1400 : 2600);
    } catch (e) {
      setNote(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    } finally {
      setBusy(false);
    }
  }

  if (done && to) {
    const people = chainAfterPass(view.chainPeople ?? [], mine, to);
    return (
      <View style={[styles.screen, { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 20 }]}>
        <View style={{ paddingHorizontal: 24 }}>
          <Eyebrow>{BALL_WORDS.ballPassed}</Eyebrow>
          <Head size={40} style={{ marginTop: 10 }}>
            {hasBallHead(firstNameOf(to.name))}
          </Head>
          <PassStage to={to} myInitials={initialsOf(mine.name)} onLanded={() => setLanded(true)} />
          {landed ? (
            <Animated.View entering={FadeIn.duration(320)} style={{ marginTop: 8 }}>
              <ChainStrip people={people} players={view.chain + 1} />
            </Animated.View>
          ) : null}
        </View>
        <View style={{ flex: 1 }} />
        <View style={{ paddingHorizontal: 24 }}>
          <Button label={BALL_WORDS.keepGoing} onPress={leave} />
        </View>
      </View>
    );
  }

  const first = to ? firstNameOf(to.name) : null;
  return (
    <View style={[styles.screen, { paddingTop: insets.top + 36, paddingBottom: insets.bottom + 16 }]}>
      <Animated.View entering={reduce ? FadeIn.duration(250) : FadeInDown.duration(420)} style={styles.top}>
        <FaceWithBall person={mine} size={76} me />
        <Eyebrow style={{ marginTop: 16 }}>{BALL_WORDS.passTitle}</Eyebrow>
        <Head size={40} style={{ marginTop: 6, textAlign: "center" }}>
          {BALL_WORDS.promptHead}
        </Head>
        <Body dim style={{ marginTop: 8, textAlign: "center" }}>
          {BALL_WORDS.promptLine}
        </Body>
      </Animated.View>
      <ScrollView style={{ flex: 1, marginTop: 18 }} contentContainerStyle={styles.grid}>
        {view.friends.map((f, i) => {
          const on = f.id === picked;
          const name = firstNameOf(f.name);
          return (
            <Animated.View key={f.id} entering={reduce ? FadeIn.duration(200) : FadeInDown.delay(80 + i * 45).duration(360)} style={styles.cell}>
              <Press
                onPress={() => pick(f.id)}
                style={{ alignItems: "center" }}
                accessibilityLabel={name}
                accessibilityState={{ selected: on }}
              >
                <View style={[styles.pickRing, on ? styles.pickRingOn : null]}>
                  <Avatar uri={f.photo} initials={initialsOf(f.name)} size={84} />
                  {on ? (
                    <Animated.View entering={reduce ? FadeIn.duration(150) : ZoomIn.springify().damping(12)} style={[styles.badge, { right: -4, bottom: -2 }]}>
                      <SoccerBall size={28} />
                    </Animated.View>
                  ) : null}
                </View>
                <Label size={14} style={{ marginTop: 8, color: on ? color.gold : color.bone }} numberOfLines={1}>
                  {name}
                </Label>
              </Press>
            </Animated.View>
          );
        })}
      </ScrollView>
      <View style={{ paddingHorizontal: 24, paddingTop: 10 }}>
        {note ? (
          <Body dim size={13.5} style={{ marginBottom: 10, textAlign: "center" }}>
            {note}
          </Body>
        ) : null}
        <Button label={first ? passToLabel(first) : BALL_WORDS.pickFirst} disabled={!to} busy={busy} onPress={() => void pass()} />
        <Button quiet label={BALL_WORDS.notNow} onPress={leave} style={{ marginTop: 6 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.black },
  top: { alignItems: "center", paddingHorizontal: 24 },
  badge: { position: "absolute" },
  bigRing: { padding: 7, borderRadius: 999, borderWidth: 3, borderColor: color.gold, alignItems: "center", justifyContent: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 14, paddingBottom: 12 },
  cell: { width: "33.333%", alignItems: "center", marginBottom: 18 },
  pickRing: { padding: 4, borderRadius: 999, borderWidth: 3, borderColor: "transparent" },
  pickRingOn: { borderColor: color.gold },
  cardWrap: { marginHorizontal: 14, marginTop: 16 },
  card: { padding: 16, borderColor: color.gold },
  cardRow: { flexDirection: "row", alignItems: "center" },
  faceRow: { flexDirection: "row", marginTop: 14, justifyContent: "flex-start" },
  rowFace: { width: "20%", alignItems: "center", minHeight: 44 },
  strip: { flexDirection: "row", alignItems: "flex-start" },
  stripFace: { borderRadius: 999, borderWidth: 2, borderColor: color.black },
  chainLine: { marginTop: 8, color: color.gold, fontSize: 14 },
});
