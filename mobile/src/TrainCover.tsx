import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import Animated, { FadeIn, FadeInDown, useReducedMotion } from "react-native-reanimated";
import { trainCover } from "@shared/upgrade-card";
import { refreshFree, useFreeWeek } from "@/api/free";
import { MEDIA_BASE } from "@/config";
import { PAGE_TOP, Screen } from "@/Screen";
import { Body, Button, Card, Eyebrow, Head, Icon, Skeleton } from "@/ui";
import { color } from "@/theme";

// A FREE PLAYER'S TRAIN TAB: covered by Strive Pro (Coach Yinka, Dec 1
// 2026: "on the app they should have the training tab but the training tab
// should be covered with strive pro"). The free app's one upgrade prompt
// (lib/elite/upgrade-card.ts decides every word): what is behind the cover,
// four real drills from the bank under a lock, what Strive Pro gives, the
// price from its one constant, and one button. Before the player has rated
// their game the button opens the quiz, and the offer follows it
// (app/onboarding/[step].tsx); after, it opens the offer itself.
//
// Nothing here can be dismissed and nothing pops up: the player opened
// this tab. Strive Pro opens Train (app/(free)/train.tsx).
const STILLS = [
  "ronaldinho-drill",
  "speed-the-cross",
  "weak-foot-pop-and-juggle",
  "strength-v-ups",
].map((f) => `${MEDIA_BASE}/drills/posters/${f}.jpg`);

export function TrainCover() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const week = useFreeWeek();
  const up = week.data?.upgrade;
  const cover = up ? trainCover({ member: false, area: up.area, quiz: up.quiz === true, price: up.price ?? null }) : null;

  return (
    <Screen onRefresh={refreshFree}>
      <View style={{ marginHorizontal: 20, marginTop: PAGE_TOP }}>
        <View style={styles.grid} accessible accessibilityLabel="Strive Pro drills, locked">
          {STILLS.map((uri, i) => (
            <Animated.View key={uri} entering={reduce ? FadeIn.duration(200) : FadeIn.delay(i * 90).duration(420)} style={styles.tile}>
              <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
              <View style={styles.shade} />
            </Animated.View>
          ))}
          <View style={styles.lock} pointerEvents="none">
            <Icon name="lock" size={26} stroke={color.bone} />
          </View>
        </View>

        {cover ? (
          <Animated.View entering={reduce ? FadeIn.duration(200) : FadeInDown.delay(260).duration(420)}>
            <Eyebrow style={{ marginTop: 22 }}>{cover.eyebrow}</Eyebrow>
            <Head size={34} style={{ marginTop: 8 }}>
              {cover.title}
            </Head>
            <Body dim style={{ marginTop: 10 }}>
              {cover.line}
            </Body>
            <Card style={{ marginTop: 18, gap: 12 }}>
              {cover.points.map((p) => (
                <View key={p} style={styles.point}>
                  <Icon name="check" size={18} stroke={color.bone} />
                  <Body size={14.5} style={{ flex: 1 }}>
                    {p}
                  </Body>
                </View>
              ))}
            </Card>
            {cover.price ? (
              <Body dim size={14} style={{ marginTop: 16, textAlign: "center" }}>
                {cover.price}
              </Body>
            ) : null}
            <Button
              style={{ marginTop: 12 }}
              label={cover.action}
              onPress={() => router.push(cover.opens === "quiz" ? "/onboarding" : "/offer")}
            />
            {cover.note ? (
              <Body dim size={13} style={{ marginTop: 10, textAlign: "center" }}>
                {cover.note}
              </Body>
            ) : null}
          </Animated.View>
        ) : (
          <View style={{ marginTop: 22, gap: 10 }}>
            <Skeleton height={34} width="70%" />
            <Skeleton height={160} />
            <Skeleton height={54} />
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 6, borderRadius: 22, overflow: "hidden" },
  tile: { width: "48.9%", aspectRatio: 0.82, backgroundColor: color.fill2, overflow: "hidden" },
  shade: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.55)" },
  lock: {
    position: "absolute",
    alignSelf: "center",
    top: "50%",
    left: "50%",
    width: 60,
    height: 60,
    marginLeft: -30,
    marginTop: -30,
    borderRadius: 30,
    backgroundColor: "rgba(0,0,0,0.75)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  point: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
});
