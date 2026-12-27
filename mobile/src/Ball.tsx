import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeIn, FadeInDown, useReducedMotion } from "react-native-reanimated";
import { BALL_WORDS, chainLine, hasBallTitle, hasItNowLine, passedToLine, type BallView } from "@shared/ball";
import { firstNameOf, initialsOf } from "@shared/tracker";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { ballKey, fetchBallNow, passBallTo, useBall } from "@/api/free";
import { queryClient } from "@/api/queryClient";
import { feel, tick } from "@/feel";
import { Avatar } from "@/Avatar";
import { PlayerLink } from "@/ProfileParts";
import { Body, Button, Card, Eyebrow, Hairline, Head, Label, Press } from "@/ui";
import { FIXTURES } from "@/config";
import { color } from "@/theme";

// PASS THE BALL (Coach Yinka, Dec 27 2026, his pick over a plain nudge):
// on Friends, under Start training. Three states, one card:
//   - a friend passed you the ball and you have not posted yet: their face
//     and "Your turn";
//   - you posted today and still have the ball to pass: the friends who
//     haven't trained today, each with Pass (one pass a day);
//   - you passed it: who has it now, and how far it has gone today.
// Nothing shows on a day with no ball and no training.
export function BallCard() {
  const q = useBall();
  const reduce = useReducedMotion();
  const [sent, setSent] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const b = q.data;
  if (!b) return null;
  const passedTo = sent ? b.friends.find((f) => f.id === sent) ?? b.passedTo : b.passedTo;
  const choosing = b.canPass && !passedTo && b.friends.length > 0;
  const chain = chainLine(passedTo && sent ? b.chain + 1 : b.chain);
  if (!b.from && !choosing && !passedTo) return null;

  async function pass(id: string) {
    tick();
    setNote(null);
    setSent(id);
    try {
      const res = await passBallTo(id);
      if (!res.ok) {
        setSent(null);
        setNote(res.error ?? BALL_WORDS.failed);
      } else {
        feel("drill");
        void queryClient.invalidateQueries({ queryKey: ballKey });
      }
    } catch (e) {
      setSent(null);
      setNote(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }

  return (
    <Animated.View entering={reduce ? FadeIn.duration(250) : FadeInDown.duration(420)} style={{ marginHorizontal: 14, marginTop: 16 }}>
      <Card style={{ padding: 0, borderColor: color.gold }}>
        <View style={styles.head}>
          <Eyebrow>{passedTo ? "Ball passed" : choosing ? BALL_WORDS.passTitle : "You have the ball"}</Eyebrow>
          {passedTo ? (
            <View style={styles.who}>
              <Avatar uri={passedTo.photo} initials={initialsOf(passedTo.name)} size={40} />
              <Label style={{ marginLeft: 12, flex: 1 }}>{passedToLine(firstNameOf(passedTo.name))}</Label>
            </View>
          ) : b.from ? (
            <View style={styles.who}>
              <Avatar uri={b.from.photo} initials={initialsOf(b.from.name)} size={40} />
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Label>{hasBallTitle(firstNameOf(b.from.name))}</Label>
                {!choosing ? (
                  <Body dim size={13.5}>
                    {BALL_WORDS.yourTurn}
                  </Body>
                ) : null}
              </View>
            </View>
          ) : null}
          {choosing ? (
            <Body dim size={13.5} style={{ marginTop: b.from ? 10 : 4 }}>
              {BALL_WORDS.passLine}
            </Body>
          ) : null}
          {chain ? (
            <Body size={13.5} style={{ marginTop: 8, color: color.gold }}>
              {chain}
            </Body>
          ) : null}
        </View>
        {choosing
          ? b.friends.map((f) => {
              const first = firstNameOf(f.name);
              return (
                <View key={f.id}>
                  <Hairline />
                  <View style={styles.row}>
                    <PlayerLink id={f.id} you={false} first={first} said={f.name} style={styles.link}>
                      <Avatar uri={f.photo} initials={initialsOf(f.name)} size={40} />
                      <Label style={{ marginLeft: 12, flex: 1 }} numberOfLines={1}>
                        {f.name}
                      </Label>
                    </PlayerLink>
                    <Press
                      disabled={Boolean(sent)}
                      onPress={() => void pass(f.id)}
                      style={styles.pass}
                      accessibilityRole="button"
                      accessibilityLabel={`Pass the ball to ${first}`}
                    >
                      <Label size={13.5} style={{ color: color.black }}>
                        {BALL_WORDS.button}
                      </Label>
                    </Press>
                  </View>
                </View>
              );
            })
          : null}
      </Card>
      {note ? (
        <Body dim size={13.5} style={{ marginTop: 8 }}>
          {note}
        </Body>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.black },
  bigRing: { padding: 6, borderRadius: 999, borderWidth: 3, borderColor: color.gold },
  head: { padding: 16 },
  who: { flexDirection: "row", alignItems: "center", marginTop: 10 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 10, paddingLeft: 14 },
  link: { flex: 1, flexDirection: "row", alignItems: "center", minHeight: 44 },
  pass: {
    minHeight: 44,
    minWidth: 82,
    paddingHorizontal: 14,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.bone,
    marginRight: 14,
    marginLeft: 10,
  },
});

// THE PROMPT AFTER EVERY SESSION (Coach Yinka, Dec 27 2026: "after every
// session completed you should be prompted to pass the ball to a
// teammate"). Full screen, after the moment a post goes up (app/post.tsx)
// and after a finished Strive Pro session (app/session/[n].tsx), before the
// feed or Home. It reads the ball fresh, since the training was just
// written; when there is nobody to pass to (already passed today, every
// friend trained, no friends, a read that fails) it moves straight on and
// the player never sees it. One pass, then "Kai has the ball now." and on.
// "Not now" moves on; the ball stays passable from the card on Friends.
export function PassBallScreen({ onDone }: { onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [view, setView] = useState<BallView | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [done, setDone] = useState(false);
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
        if (b.canPass && !b.passedTo && b.friends.length > 0) setView(b);
        else leave();
      })
      .catch(() => live && leave());
    return () => {
      live = false;
    };
    // once, when the screen opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!view) return <View style={styles.screen} />;
  const to = sent ? view.friends.find((f) => f.id === sent) : undefined;

  async function pass(id: string) {
    tick();
    setNote(null);
    setSent(id);
    try {
      const res = await passBallTo(id);
      if (!res.ok) {
        setSent(null);
        setNote(res.error ?? BALL_WORDS.failed);
        return;
      }
      feel("drill");
      setDone(true);
      void queryClient.invalidateQueries({ queryKey: ballKey });
      if (!FIXTURES) setTimeout(leave, reduce ? 900 : 1600);
    } catch (e) {
      setSent(null);
      setNote(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }

  const chain = chainLine(done ? view.chain + 1 : view.chain);
  return (
    <View style={[styles.screen, { paddingTop: insets.top + 64, paddingBottom: insets.bottom + 20 }]}>
      <Animated.View entering={reduce ? FadeIn.duration(250) : FadeInDown.duration(420)} style={{ paddingHorizontal: 24 }}>
        <Eyebrow>{BALL_WORDS.passTitle}</Eyebrow>
        <Head size={40} style={{ marginTop: 10 }}>
          {done && to ? hasItNowLine(firstNameOf(to.name)) : BALL_WORDS.promptHead}
        </Head>
        {!done ? (
          <Body dim style={{ marginTop: 12 }}>
            {BALL_WORDS.promptLine}
          </Body>
        ) : null}
        {chain ? (
          <Body size={14} style={{ marginTop: 10, color: color.gold }}>
            {chain}
          </Body>
        ) : null}
      </Animated.View>
      {done && to ? (
        <Animated.View entering={FadeIn.duration(300)} style={{ alignItems: "center", marginTop: 40 }}>
          <View style={styles.bigRing}>
            <Avatar uri={to.photo} initials={initialsOf(to.name)} size={132} />
          </View>
        </Animated.View>
      ) : (
        <ScrollView style={{ flex: 1, marginTop: 22 }} contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 12 }}>
          <Card style={{ padding: 0 }}>
            {view.friends.map((f, i) => {
              const first = firstNameOf(f.name);
              return (
                <View key={f.id}>
                  {i > 0 ? <Hairline /> : null}
                  <View style={styles.row}>
                    <View style={styles.link}>
                      <Avatar uri={f.photo} initials={initialsOf(f.name)} size={44} />
                      <Label style={{ marginLeft: 12, flex: 1 }} numberOfLines={1}>
                        {f.name}
                      </Label>
                    </View>
                    <Press
                      disabled={Boolean(sent)}
                      onPress={() => void pass(f.id)}
                      style={styles.pass}
                      accessibilityRole="button"
                      accessibilityLabel={`Pass the ball to ${first}`}
                    >
                      <Label size={13.5} style={{ color: color.black }}>
                        {BALL_WORDS.button}
                      </Label>
                    </Press>
                  </View>
                </View>
              );
            })}
          </Card>
          {note ? (
            <Body dim size={13.5} style={{ marginTop: 10, paddingHorizontal: 6 }}>
              {note}
            </Body>
          ) : null}
        </ScrollView>
      )}
      <View style={{ flex: done ? 1 : 0 }} />
      <View style={{ paddingHorizontal: 24 }}>
        <Button quiet label={done ? "Keep going" : BALL_WORDS.notNow} onPress={leave} />
      </View>
    </View>
  );
}
