import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { STRENGTH_AREA, findDrill, levelWord } from "@shared/drill-bank-view";
import { CLOCK_WORDS } from "@shared/training-clock";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { keys, useAddExtra, useDrillBank, useInApp, useIsKid } from "@/api/queries";
import { queryClient } from "@/api/queryClient";
import { useClockView } from "@/clock";
import { ClockRow } from "@/ClockRow";
import { DrillVideo } from "@/DrillVideo";
import { repsTiles } from "@/drill-view";
import { tick } from "@/feel";
import { usePrefs } from "@/prefs";
import { useBelowClock } from "@/Screen";
import { Body, Button, Eyebrow, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color, radius } from "@/theme";

// One drill from the drill bank: its clip, its name, the sets, how to do
// it, the cues, and "Train this drill". Training it is the Extra Work
// picker's own action with this one drill (POST /api/app/extra), so the
// warm-up goes first and every rule there holds; the new session opens in
// the player, the way app/extra.tsx opens one. A drill that is not trained
// on its own (a warm-up, a course drill, one that needs a wall) says why
// in one line instead of the button.
export default function BankDrill() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const belowClock = useBelowClock();
  const bank = useDrillBank();
  const add = useAddExtra();
  // a clock is running: this drill is trained on the clock's time, never
  // started as a session of its own as well (the time would count twice)
  const onClock = ["running", "capped"].includes(useClockView().view.at);
  // kid mode (116): a kid trains on the clock; "Train this drill" is the
  // member's Extra Work, which a kid account has only with Strive Elite
  const isKid = useIsKid();
  const member = useInApp();
  const kid = isKid && !member;
  const [prefs] = usePrefs();
  const [playing, setPlaying] = useState(prefs.autoplay);
  const [error, setError] = useState<string | null>(null);
  const found = bank.data && typeof id === "string" ? findDrill(bank.data.groups, id) : null;
  const back = () => (router.canGoBack() ? router.back() : router.replace("/drills" as Href));

  async function train() {
    if (!found) return;
    tick();
    setError(null);
    try {
      const res = await add.mutateAsync({ drillIds: [found.drill.id] });
      if (!res.ok) {
        setError(res.error ?? "That didn't work. Try again.");
        return;
      }
      // the new session is in the week before the player opens it
      await queryClient.refetchQueries({ queryKey: keys.week });
      void queryClient.invalidateQueries({ queryKey: keys.drills });
      if (res.session) router.replace(`/session/${res.session}`);
      else router.back();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That didn't work. Try again.");
    }
  }

  const top = (
    <View style={styles.topRow}>
      <Press onPress={back} style={styles.back} accessibilityLabel="Back to the drill bank">
        <Icon name="back" />
      </Press>
    </View>
  );

  if (!found) {
    return (
      <View style={[styles.fill, belowClock]}>
        {top}
        <View style={{ paddingHorizontal: 20, marginTop: 8 }}>
          {bank.data ? (
            <>
              <Head size={30}>Not in the drill bank any more</Head>
              <Body dim style={{ marginTop: 10 }}>
                This drill was taken out. Every other drill is still in the drill bank.
              </Body>
              <Button style={{ marginTop: 22 }} label="Back to the drill bank" onPress={back} />
            </>
          ) : bank.isError || bank.isPaused ? (
            <>
              <Body dim>{OFFLINE_MESSAGE}</Body>
              <Button quiet style={{ marginTop: 16 }} label="Try again" busy={bank.isFetching} onPress={() => void bank.refetch()} />
            </>
          ) : (
            <View style={{ gap: 12 }}>
              <Skeleton height={420} r={radius.tile} />
              <Skeleton height={40} width="70%" r={12} />
              <Skeleton height={70} r={18} />
            </View>
          )}
        </View>
      </View>
    );
  }

  const { drill, areaLabel } = found;
  const tiles = repsTiles(drill.reps, drill.minutes);
  const level = levelWord(drill.level);
  const bookends = drill.area === STRENGTH_AREA ? bank.data?.bookends.strength : bank.data?.bookends.skill;
  const eyebrow = [areaLabel, level, `${drill.minutes} min`].filter(Boolean).join(" · ");

  return (
    <View style={styles.fill}>
      <ScrollView style={[styles.fill, belowClock]} contentContainerStyle={{ paddingBottom: insets.bottom + (onClock ? 230 : 170) }} showsVerticalScrollIndicator={false}>
        {top}
        <Press
          onPress={() => setPlaying((p) => !p)}
          style={styles.clip}
          accessibilityLabel={`${playing ? "Pause" : "Play"} ${drill.title}`}
        >
          {playing ? (
            <DrillVideo src={drill.video} poster={drill.poster} autoplay />
          ) : (
            <>
              {drill.poster ? <Image source={{ uri: drill.poster }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
              <View style={styles.play}>
                <Icon name="play" size={20} fill={color.black} />
              </View>
            </>
          )}
        </Press>
        <View style={styles.words}>
          <Eyebrow gold={false}>{eyebrow}</Eyebrow>
          <Head size={32} style={{ marginTop: 8 }}>
            {drill.title}
          </Head>
          {drill.tags.length || drill.doneBefore ? (
            <View style={styles.tags}>
              {drill.tags.map((t) => (
                <View key={t} style={styles.tag}>
                  <Label size={12} style={{ color: color.dim }}>
                    {t}
                  </Label>
                </View>
              ))}
              {drill.doneBefore ? (
                <Body dim size={13}>
                  Done before
                </Body>
              ) : null}
            </View>
          ) : null}
          <View style={styles.tiles}>
            {tiles.map((t) => (
              <View key={t.small} style={styles.tile}>
                <Head size={t.big.length > 14 ? 17 : 24} numberOfLines={2}>
                  {t.big}
                </Head>
                <Body dim size={12}>
                  {t.small}
                </Body>
              </View>
            ))}
          </View>
          <Section title="How to do it" text={drill.how} />
          <Section title="Key cues" text={drill.cues} />
          <Section title="Make it harder" text={drill.harder} />
        </View>
      </ScrollView>
      <View style={[styles.cta, { paddingBottom: insets.bottom + 16 }]}>
        {onClock ? (
          <>
            <Body dim size={13} style={{ textAlign: "center" }}>
              {CLOCK_WORDS.drillsOnClock}
            </Body>
            <View style={{ marginHorizontal: -14, marginTop: -6 }}>
              <ClockRow />
            </View>
          </>
        ) : drill.trainable && !kid ? (
          <>
            <Button
              label="Train this drill"
              icon={<Icon name="play" size={20} fill={color.black} />}
              busy={add.isPending}
              onPress={() => void train()}
            />
            {error ? (
              <Body size={14} style={{ color: color.danger, marginTop: 10, textAlign: "center" }}>
                {error}
              </Body>
            ) : bookends ? (
              <Body dim size={13} style={{ marginTop: 10, textAlign: "center" }}>
                {bookends}
              </Body>
            ) : null}
          </>
        ) : drill.why ? (
          <Body dim size={14} style={{ textAlign: "center" }}>
            {drill.why}
          </Body>
        ) : null}
      </View>
    </View>
  );
}

function Section({ title, text }: { title: string; text: string | null }) {
  if (!text) return null;
  return (
    <View style={{ marginTop: 22 }}>
      <Eyebrow gold={false} style={styles.heading}>
        {title}
      </Eyebrow>
      <Body size={16} style={styles.reading}>
        {text}
      </Body>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: color.black },
  topRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 10, paddingTop: 6 },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  clip: { marginHorizontal: 14, marginTop: 6, aspectRatio: 4 / 5, borderRadius: radius.tile, overflow: "hidden", backgroundColor: color.fill2, alignItems: "center", justifyContent: "center" },
  play: { width: 56, height: 56, borderRadius: 28, backgroundColor: color.bone, alignItems: "center", justifyContent: "center" },
  words: { paddingHorizontal: 20, marginTop: 20 },
  tags: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 12 },
  tag: { height: 26, paddingHorizontal: 10, borderRadius: 13, borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", justifyContent: "center" },
  tiles: { flexDirection: "row", gap: 10, marginTop: 18 },
  tile: { flex: 1, minHeight: 70, borderRadius: 18, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, paddingHorizontal: 14, paddingVertical: 12 },
  heading: { fontSize: 12, letterSpacing: 1.8, color: color.bone },
  reading: { marginTop: 8, lineHeight: 25, color: "rgba(242,239,232,0.84)" },
  cta: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, backgroundColor: color.black, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.1)" },
});
