import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DAY_NAMES, DAY_SHORT, splitLine } from "@shared/tracker";
import { useMe } from "@/api/queries";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { freeKeys, refreshFree, rereadMe, savePlan, usePlan } from "@/api/free";
import { queryClient } from "@/api/queryClient";
import { tick } from "@/feel";
import { openHome } from "@/go-home";
import { Body, Button, Eyebrow, Head, Icon, Label, Press } from "@/ui";
import { useBelowClock } from "@/Screen";
import { color } from "@/theme";

// Your week: the days you train. It opens after the offer the first time
// (saving it is what opens the free app), and again from the Week tab.
//
// NO TARGET IS ASKED OR SHOWN (Coach Yinka, Nov 29 2026: "you don't have to
// show how many they need to train. No need to demotivate"). The weekly
// target is what the player already had, else the coaches' recommendation
// for the season, saved behind the scenes. A day that is not picked is not
// a day missed: nothing here or after it counts what was not done.
export default function WeekPlan() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const belowClock = useBelowClock();
  const me = useMe();
  const plan = usePlan();
  const first = me.data?.state.kind === "free" && me.data.state.stage === "offer";
  // the weekly target, kept behind the scenes and never shown
  const [target, setTarget] = useState<number | null>(null);
  const [days, setDays] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // What is set now (or the recommendation), once it is read.
  const loaded = plan.data;
  useEffect(() => {
    if (!loaded || target !== null) return;
    setTarget(loaded.target ?? loaded.recommended);
    setDays(loaded.days);
  }, [loaded, target]);

  function toggle(day: number) {
    tick();
    setDays((d) => (d.includes(day) ? d.filter((x) => x !== day) : [...d, day].sort((x, y) => x - y)));
  }

  async function save() {
    if (target === null) return;
    setError(null);
    setBusy(true);
    // Read before the save: once this account is read again it is in the
    // free app, and `first` is no longer true.
    const opening = first;
    try {
      const res = await savePlan(target, days);
      if (!res.ok) return setError(res.error ?? "That didn't save. Try again.");
      await queryClient.invalidateQueries({ queryKey: freeKeys.plan });
      await refreshFree();
      if (!opening) return router.back();
      // The first save is what opens the free app: go there (src/go-home.ts).
      await rereadMe();
      openHome(router);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    } finally {
      setBusy(false);
    }
  }

  const split = splitLine(days.length);

  return (
    <View style={{ flex: 1, backgroundColor: color.black }}>
      <ScrollView
        style={[{ flex: 1 }, belowClock]}
        contentContainerStyle={{ paddingTop: 8, paddingHorizontal: 24, paddingBottom: 24 }}
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
      >
        <Press onPress={() => router.back()} style={{ width: 44, height: 44, justifyContent: "center" }} accessibilityLabel="Back">
          <Icon name="back" />
        </Press>
        <Eyebrow style={{ marginTop: 14 }}>Your week</Eyebrow>
        <Head size={36} style={{ marginTop: 10 }}>
          Which days do you train?
        </Head>
        <Body dim style={{ marginTop: 10 }}>
          Pick your days. Your friends see your time, not a target.
        </Body>

        <View style={styles.days}>
          {DAY_SHORT.map((d, i) => {
            const on = days.includes(i);
            return (
              <Press
                key={DAY_NAMES[i]}
                style={[styles.day, on ? styles.dayOn : null]}
                onPress={() => toggle(i)}
                accessibilityLabel={DAY_NAMES[i]}
                accessibilityState={{ selected: on }}
              >
                <Label size={13} style={{ color: on ? color.black : color.bone }}>
                  {d}
                </Label>
              </Press>
            );
          })}
        </View>
        {split ? (
          <Body dim style={{ marginTop: 14 }}>
            {split}
          </Body>
        ) : null}
        {plan.isError && !loaded ? (
          <View style={{ marginTop: 20 }}>
            <Body dim>{OFFLINE_MESSAGE}</Body>
            <Button quiet style={{ marginTop: 12 }} label="Try again" busy={plan.isFetching} onPress={() => void plan.refetch()} />
          </View>
        ) : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: insets.bottom + 16 }}>
        {error ? (
          <Body size={13.5} style={{ color: color.danger, marginBottom: 10 }}>
            {error}
          </Body>
        ) : null}
        <Button label={first ? "Start my week" : "Save"} busy={busy} disabled={target === null || days.length === 0} onPress={() => void save()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: "row", gap: 6, marginTop: 16 },
  day: { flex: 1, minHeight: 52, borderRadius: 14, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center" },
  dayOn: { backgroundColor: color.bone, borderColor: color.bone },
});
