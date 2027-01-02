import { ScrollView, Share, StyleSheet, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import Animated, { FadeIn, FadeInDown, useReducedMotion } from "react-native-reanimated";
import { TRAIN_DRILL_TILES, TRAIN_WEEK_STILL, trainCover, type TrainSection } from "@shared/upgrade-card";
import { refreshFree, useFreeWeek } from "@/api/free";
import { useCourses } from "@/api/queries";
import { MEDIA_BASE } from "@/config";
import { PAGE_TOP, Screen } from "@/Screen";
import { Body, Button, Eyebrow, Head, Icon, Label, Skeleton } from "@/ui";
import { CodeBox } from "@/CodeBox";
import { EliteVideo } from "@/EliteVideo";
import { TeamDrillsCard } from "@/TeamDrillsCard";
import { SUNDAY_LIVE_WORDS } from "@shared/sunday-live";
import { courseNameSize, drillTileSize } from "@/layout-rules";
import { color } from "@/theme";

// A FREE PLAYER'S TRAIN TAB, LOCKED (Coach Yinka, Dec 1 2026: "it should
// show the value a bit better like have weekly sessions planned and access
// to our courses and drill bank ... they shouldn't have to click to see it,
// the page should just be showing what they are missing but with a locked
// screen and an option to join for the 29 a month").
//
// One page, nothing to tap to see it: what Strive Elite opens, laid out the
// way a member sees it, each part under a lock. The week (a session card
// and the week's sessions), the courses (the real shelf, locked, from the
// server), the drill bank (the best-looking stills, no drill named). The
// words are the one shared rule (lib/elite/upgrade-card.ts). Since Dec 12
// 2026 the button is "Start my 3 days free" for an account that can still
// have its trial. Since Jan 2 2027 it opens pick, load, start (app/offer.tsx):
// what needs work, the week loading, then the card or a parent, and no quiz
// before paying. Under 18, "Send to a parent" sits right under the button.
//
// Nothing pops up and nothing can be dismissed: the player opened this tab.
const poster = (f: string) => `${MEDIA_BASE}/drills/posters/${f}.jpg`;

function Lock({ size = 15 }: { size?: number }) {
  return (
    <View style={[styles.lockPill, { width: size + 17, height: size + 17, borderRadius: (size + 17) / 2 }]}>
      <Icon name="lock" size={size} stroke={color.bone} />
    </View>
  );
}

function SectionHead({ s }: { s: TrainSection }) {
  return (
    <View style={{ marginTop: 30, marginBottom: 12 }}>
      <Eyebrow>{s.label}</Eyebrow>
      <Head size={24} style={{ marginTop: 6 }}>
        {s.title}
      </Head>
      <Body dim size={14} style={{ marginTop: 4 }}>
        {s.line}
      </Body>
    </View>
  );
}

export function TrainCover() {
  const reduce = useReducedMotion();
  const { width } = useWindowDimensions();
  const tile = drillTileSize(width);
  const week = useFreeWeek();
  const courses = useCourses();
  const router = useRouter();
  const up = week.data?.upgrade;
  const cover = up ? trainCover({ member: false, area: up.area, sessions: up.sessions, price: up.price ?? null }) : null;
  const shelf = (courses.data?.courses ?? []).filter((c) => c.cover).slice(0, 8);
  const sessions = cover?.week.sessions ?? 4;
  const enter = (i: number) => (reduce ? FadeIn.duration(200) : FadeInDown.delay(80 + i * 70).duration(420));

  // with an affiliate's code on the account the button says the price with
  // it, and the code box sits under it (lib/elite/affiliate.ts)
  // the 3 free days, when this account can still have them (Dec 12 2026)
  const joinLabel = up?.trial?.button ?? up?.affiliate?.join ?? cover?.action ?? "Join Strive Elite";
  const join = (
    <View style={{ marginTop: 18 }}>
      <Button label={joinLabel} onPress={() => router.push("/offer")} />
      <Body dim size={13} style={{ marginTop: 8, textAlign: "center" }}>
        {up?.trial?.line ?? cover?.cancel}
      </Body>
    </View>
  );

  if (!cover) {
    return (
      <Screen onRefresh={refreshFree}>
        <View style={{ marginHorizontal: 20, marginTop: PAGE_TOP, gap: 12 }}>
          <Skeleton height={34} width="70%" />
          <Skeleton height={220} />
          <Skeleton height={54} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen onRefresh={refreshFree}>
      <View style={{ marginHorizontal: 20, marginTop: PAGE_TOP }}>
        {/* the team's coach's drills this week (117): free for every team
            player, above what Strive Elite opens */}
        <TeamDrillsCard />
        <Animated.View entering={enter(0)}>
          <Eyebrow>{cover.eyebrow}</Eyebrow>
          <Head size={34} style={{ marginTop: 8 }}>
            {cover.title}
          </Head>
          <Body dim style={{ marginTop: 10 }}>
            {cover.line}
          </Body>
          {/* it ends on "start below", so the button stays right under it */}
          <EliteVideo />
          {join}
          {up?.start?.parentFirst && up.parent ? (
            <Button quiet style={{ marginTop: 12 }} label={up.parent.label} onPress={() => void Share.share({ message: up.parent!.text }).catch(() => undefined)} />
          ) : null}
          <CodeBox affiliate={up?.affiliate} codeBox={up?.codeBox} onAdded={refreshFree} />
        </Animated.View>

        {/* EVERY SUNDAY, LIVE (107, Dec 22 2026): the guest and when, from
            the server; never a link, a free player is not on the call */}
        {/* LIVE NOW (109): while a call is live in the app, a blurred still
            (the guest's photo, only once one is uploaded; never the stream, never a count)
            and the guest, then the same trial button */}
        {up?.live?.now ? (
          <Animated.View entering={enter(1)}>
            <View style={styles.liveNow} accessible accessibilityLabel={up.live.now.line}>
              {up.live.now.still ? <Image source={{ uri: up.live.now.still }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={24} /> : null}
              <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.55)" }]} />
              <View style={styles.liveNowPill}>
                <Label size={11.5} style={{ color: "#fff", letterSpacing: 1.2 }}>
                  {SUNDAY_LIVE_WORDS.live}
                </Label>
              </View>
              <Head size={20} style={{ marginTop: 10 }}>
                {up.live.now.line}
              </Head>
              <Body dim size={14} style={{ marginTop: 6 }}>
                {up.live.members}
              </Body>
            </View>
            {join}
          </Animated.View>
        ) : up?.live ? (
          <Animated.View entering={enter(1)}>
            <View style={styles.live} accessible accessibilityLabel={`${up.live.label}. ${up.live.line} ${up.live.members}`}>
              <Eyebrow>{up.live.label}</Eyebrow>
              <Head size={22} style={{ marginTop: 6 }}>
                {up.live.line}
              </Head>
              <Body dim size={14} style={{ marginTop: 6 }}>
                {up.live.members}
              </Body>
            </View>
          </Animated.View>
        ) : null}

        {/* YOUR WEEK: a session card the way a member sees it, locked */}
        <Animated.View entering={enter(1)}>
          <SectionHead s={cover.week} />
          <View style={styles.session} accessible accessibilityLabel={`${cover.week.title}. ${cover.week.line} Locked.`}>
            <Image source={{ uri: poster(TRAIN_WEEK_STILL) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
            <View style={styles.sessionShade} />
            <View style={styles.cornerLock}>
              <Lock />
            </View>
            <View style={styles.sessionWords}>
              <Label size={13} style={{ color: color.gold, letterSpacing: 1.2 }}>
                {`SESSION 1 OF ${sessions}`}
              </Label>
              <Head size={28} style={{ marginTop: 4 }}>
                Speed work, 1v1 skills, strength
              </Head>
              <View style={styles.dots}>
                {Array.from({ length: sessions }, (_, i) => (
                  <View key={i} style={[styles.dot, i === 0 ? styles.dotOn : null]}>
                    <Icon name="lock" size={11} stroke={i === 0 ? "#1a1408" : color.dim} />
                  </View>
                ))}
              </View>
            </View>
          </View>
        </Animated.View>

        {/* COURSES: the real shelf, every course locked */}
        <Animated.View entering={enter(2)}>
          <SectionHead s={cover.courses} />
        </Animated.View>
      </View>
      {shelf.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}>
          {shelf.map((c) => (
            <View key={c.slug} style={styles.course} accessible accessibilityLabel={`${c.name}, locked`}>
              <Image source={{ uri: c.cover as string }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
              <View style={styles.courseShade} />
              <View style={styles.cornerLock}>
                <Lock size={12} />
              </View>
              <View style={styles.courseWords}>
                <Head size={courseNameSize(c.name)} numberOfLines={3}>
                  {c.name}
                </Head>
              </View>
            </View>
          ))}
        </ScrollView>
      ) : (
        <View style={{ marginHorizontal: 20 }}>
          <Skeleton height={190} />
        </View>
      )}

      <View style={{ marginHorizontal: 20 }}>
        {/* THE DRILL BANK: the best-looking stills, no drill named */}
        <Animated.View entering={enter(3)}>
          <SectionHead s={cover.drills} />
          <View style={styles.grid}>
            {TRAIN_DRILL_TILES.map((t) => (
              <View key={t.still} style={[styles.tile, tile]} accessible accessibilityLabel={`${t.area} drill, locked`}>
                <Image source={{ uri: poster(t.still) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
                <View style={styles.tileShade} />
                <View style={styles.cornerLock}>
                  <Lock size={11} />
                </View>
                <Label size={12} style={styles.tileArea}>
                  {t.area}
                </Label>
              </View>
            ))}
          </View>
        </Animated.View>

        <Body dim size={14} style={{ marginTop: 26, textAlign: "center" }}>
          {cover.keep}
        </Body>
        {join}
        {up?.parent ? (
          <Button
            quiet
            style={{ marginTop: 10 }}
            label={up.parent.label}
            onPress={() => void Share.share({ message: up.parent!.text }).catch(() => undefined)}
          />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  lockPill: {
    backgroundColor: "rgba(0,0,0,0.72)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  cornerLock: { position: "absolute", top: 10, right: 10 },
  liveNow: { marginTop: 26, padding: 18, minHeight: 150, borderRadius: 24, overflow: "hidden", justifyContent: "flex-end", borderWidth: 1, borderColor: "#E5322D" },
  liveNowPill: { alignSelf: "flex-start", backgroundColor: "#E5322D", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  live: { marginTop: 26, padding: 18, borderRadius: 24, backgroundColor: color.fill, borderWidth: 1, borderColor: color.gold },
  session: { height: 250, borderRadius: 24, overflow: "hidden", backgroundColor: color.fill2 },
  sessionShade: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.42)" },
  sessionWords: { position: "absolute", left: 18, right: 18, bottom: 18 },
  dots: { flexDirection: "row", gap: 8, marginTop: 14 },
  dot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  dotOn: { backgroundColor: color.gold, borderColor: color.gold },
  course: { width: 148, height: 196, borderRadius: 20, overflow: "hidden", backgroundColor: color.fill2 },
  courseShade: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.38)" },
  courseWords: { position: "absolute", left: 12, right: 12, bottom: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tile: { borderRadius: 16, overflow: "hidden", backgroundColor: color.fill2 },
  tileShade: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.3)" },
  tileArea: { position: "absolute", left: 8, bottom: 8, right: 8, color: color.bone },
});
