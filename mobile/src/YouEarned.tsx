import { useCallback } from "react";
import { StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { MEDAL_SHINE, medalShineAt } from "@/film-motion";
import { achievementMark } from "@shared/achievement-rules";
import { fmtDuration, nextMedalLine } from "@shared/time-trained";
import type { AppYou } from "@shared/app-contract";
import { Body, Card, Disc, Hairline, Head, Label, Medal } from "@/ui";
import { color } from "@/theme";

// What a member's sessions have added up to: time by area, the hours
// medals and the badges. ONE component, on the member app's You tab and on
// the You tab of the free tabs once Strive Elite is on (lib/elite/one-app.ts),
// so the two can never say different things. A badge is a medal, not a
// grey tile; nothing here counts what was missed.
export function YouEarned({ y }: { y: AppYou }) {
  return (
    <>
      {y.areas.length ? (
        <View style={{ marginHorizontal: 20, marginTop: 26 }}>
          <Label size={17}>Time by area</Label>
          <Card style={{ marginTop: 10, padding: 0 }}>
            {y.areas.map((a, i) => (
              <View key={a.area}>
                {i > 0 ? <Hairline /> : null}
                <View style={styles.area}>
                  <Label style={{ flex: 1 }}>{a.area}</Label>
                  {a.thisWeek > 0 ? (
                    <Label size={13} style={{ color: color.gold, marginRight: 10 }}>
                      +{fmtDuration(a.thisWeek)} this week
                    </Label>
                  ) : null}
                  <Label dim>{fmtDuration(a.minutes)}</Label>
                </View>
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      <View style={{ marginHorizontal: 20, marginTop: 26 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
          <Label size={17}>Earned</Label>
          {y.next ? (
            <Body dim size={13}>
              {nextMedalLine(y.next.hours, y.next.minutesAway)}
            </Body>
          ) : null}
        </View>
        <View style={styles.medals}>
          {y.medals.map((m, i) => {
            const hours = m.hours === 1 ? "1 hour" : `${m.hours} hours`;
            return (
              <View key={m.hours} style={{ alignItems: "center", flex: 1 }} accessible accessibilityLabel={m.earned ? `Earned: ${hours}` : hours}>
                {m.earned ? (
                  // the film's earned medal: a black gap, then a fine gold ring.
                  // The Medal's box is 1.5 times the disc; it is laid out as the disc.
                  <View style={styles.disc}>
                    <View style={styles.medalBox}>
                      <Medal size={DISC} mark={`${m.hours}H`} />
                    </View>
                    <Shine order={earnedBefore(y.medals, i)} />
                  </View>
                ) : (
                  <View style={styles.disc}>
                    <View style={styles.offRing} />
                    <Disc size={DISC} earned={false}>
                      <Head size={20} style={{ color: color.faint }}>{`${m.hours}H`}</Head>
                    </Disc>
                  </View>
                )}
                <Body dim size={12} style={{ marginTop: 9 }}>
                  {hours}
                </Body>
              </View>
            );
          })}
        </View>
        {y.achievements.length ? (
          <View style={styles.badges}>
            {y.achievements.map((a) => (
              <View key={a.id} style={styles.badge} accessible accessibilityLabel={`Earned: ${a.title}. ${a.detail}`}>
                <Medal size={58} mark={achievementMark(a.title)} />
                <Head size={18} style={styles.badgeTitle}>
                  {a.title}
                </Head>
                <Body dim size={12.5} style={styles.badgeDetail}>
                  {a.detail}
                </Body>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </>
  );
}

const DISC = 72;

const earnedBefore = (medals: { earned: boolean }[], i: number) => medals.slice(0, i).filter((m) => m.earned).length;

// The light the member card catches, carried on to the medals: when the
// tab comes into view, once the band has crossed the card, a narrow warm
// light crosses each earned medal in turn (film-motion.ts medalShineAt).
// Never with Reduce Motion.
function Shine({ order }: { order: number }) {
  const reduce = useReducedMotion();
  const x = useSharedValue(-1);
  useFocusEffect(
    useCallback(() => {
      if (reduce) return;
      x.value = -1;
      x.value = withDelay(medalShineAt(order), withTiming(1, { duration: MEDAL_SHINE.cross, easing: Easing.inOut(Easing.quad) }));
    }, [reduce, x, order])
  );
  const band = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * DISC }, { rotate: "18deg" }] }));
  if (reduce) return null;
  return (
    <View pointerEvents="none" style={styles.shineClip}>
      <Animated.View style={[styles.shineBand, band]} />
    </View>
  );
}

const styles = StyleSheet.create({
  disc: { width: DISC, height: DISC, alignItems: "center", justifyContent: "center" },
  medalBox: { position: "absolute", left: -DISC / 4, top: -DISC / 4 },
  // a not-yet-earned medal: the same gap, the ring in the hairline
  offRing: { position: "absolute", left: -4.5, top: -4.5, width: DISC + 9, height: DISC + 9, borderRadius: (DISC + 9) / 2, borderWidth: 1.5, borderColor: color.line },
  shineClip: { position: "absolute", left: 0, top: 0, width: DISC, height: DISC, borderRadius: DISC / 2, overflow: "hidden" },
  shineBand: { position: "absolute", top: -12, bottom: -12, left: DISC / 2 - 9, width: 18, backgroundColor: "rgba(255,248,225,0.42)" },
  area: { minHeight: 52, flexDirection: "row", alignItems: "center", paddingHorizontal: 16 },
  medals: { flexDirection: "row", marginTop: 14 },
  badges: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10, marginTop: 18 },
  // A badge is a medal, not a grey tile: the gold medal, its name in the
  // headline face and the whole line of what it was for, never cut short.
  badge: {
    width: "48.5%",
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 16,
    paddingHorizontal: 10,
    borderRadius: 22,
    backgroundColor: color.fill,
    borderWidth: 1,
    borderColor: "rgba(200,168,88,0.32)",
  },
  badgeTitle: { textAlign: "center", marginTop: 2 },
  badgeDetail: { textAlign: "center", marginTop: 5 },
});
