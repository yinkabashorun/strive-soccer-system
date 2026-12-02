import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AppBankDrill } from "@shared/app-contract";
import { ALL_AREAS, areaChips, countLine, emptyLine, filterBank, rowLine } from "@shared/drill-bank-view";
import { OFFLINE_MESSAGE } from "@/api/client";
import { useDrillBank, useMe } from "@/api/queries";
import { ClockFooter } from "@/ClockRow";
import { useClockView } from "@/clock";
import { FormScreen } from "@/FormScreen";
import { homeOf } from "@/navigation";
import { tick } from "@/feel";
import { Body, Button, Head, Icon, Label, Press, SettingRow, Skeleton } from "@/ui";
import { color, font, radius } from "@/theme";

// The drill bank (Coach Yinka, Nov 30 2026: "it adds a lot of value for
// the players who are paying ... nice and organized in the most helpful
// practical way"): every filmed drill, by area, easier first. Search by
// name, pick an area, and by default only the drills your setup allows.
// Tap one to watch it, read how, and train it (app/drills/[id].tsx).
// The rules are lib/elite/drill-bank.ts and drill-bank-view.ts.
export default function DrillBank() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const bank = useDrillBank();
  // a clock is running: it stays pinned under the bank, one tap from the post
  const clockOn = useClockView().clock !== null;
  const [query, setQuery] = useState("");
  const [area, setArea] = useState(ALL_AREAS);
  const [onlyFits, setOnlyFits] = useState(true);
  const groups = useMemo(() => bank.data?.groups ?? [], [bank.data]);
  const chips = useMemo(() => areaChips(groups), [groups]);
  const filter = { query, area, onlyFits };
  const shown = useMemo(() => filterBank(groups, { query, area, onlyFits }), [groups, query, area, onlyFits]);
  const everyFit = useMemo(() => filterBank(groups, { query, area, onlyFits: false }), [groups, query, area]);
  const count = (g: { drills: unknown[] }[]) => g.reduce((n, x) => n + x.drills.length, 0);
  const hiddenByFit = count(everyFit) - count(shown);
  const back = () => (router.canGoBack() ? router.back() : router.replace(homeOf(me.data?.state) as Href));

  const header = (
    <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
      <View style={styles.topRow}>
        <Press onPress={back} style={styles.back} accessibilityLabel="Back">
          <Icon name="back" />
        </Press>
        <Head size={30} style={{ flex: 1 }}>
          Drill bank
        </Head>
      </View>
      <View style={styles.search}>
        <Icon name="search" size={18} stroke={color.dim} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search drills"
          placeholderTextColor={color.faint}
          style={styles.searchBox}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
          accessibilityLabel="Search drills"
        />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
        {chips.map((c) => {
          const on = c.key === area;
          return (
            <Press
              key={c.key}
              onPress={() => {
                tick();
                setArea(c.key);
              }}
              style={[styles.chip, on ? styles.chipOn : null]}
              accessibilityState={{ selected: on }}
              accessibilityLabel={c.label}
            >
              <Label size={14} style={{ color: on ? color.black : color.dim }}>
                {c.label}
              </Label>
            </Press>
          );
        })}
      </ScrollView>
    </View>
  );

  return (
    <FormScreen header={header} footer={clockOn ? <ClockFooter /> : undefined} scrollKey={area} contentStyle={{ paddingBottom: clockOn ? 24 : insets.bottom + 40 }}>
      <View style={styles.fits}>
        <SettingRow label="Only drills I can do" detail="Hides the ones that need a wall, a goal or more room than you have." value={onlyFits} onValue={setOnlyFits} />
      </View>
      {!bank.data ? (
        bank.isError || bank.isPaused ? (
          <View style={{ paddingHorizontal: 20, marginTop: 24 }}>
            <Body dim>{OFFLINE_MESSAGE}</Body>
            <Button quiet style={{ marginTop: 16 }} label="Try again" busy={bank.isFetching} onPress={() => void bank.refetch()} />
          </View>
        ) : (
          <View style={{ paddingHorizontal: 14, gap: 10, marginTop: 18 }}>
            <Skeleton height={20} width="40%" r={8} />
            <Skeleton height={80} />
            <Skeleton height={80} />
            <Skeleton height={80} />
          </View>
        )
      ) : shown.length === 0 ? (
        <Body dim style={{ paddingHorizontal: 20, marginTop: 24 }}>
          {emptyLine(filter, hiddenByFit)}
        </Body>
      ) : (
        shown.map((g) => (
          <View key={g.key} style={styles.group}>
            <View style={styles.groupHead}>
              <Head size={22}>{g.label}</Head>
              <Body dim size={13}>
                {countLine(g.drills.length)}
              </Body>
            </View>
            {g.drills.map((d) => (
              <Row key={d.id} drill={d} onPress={() => router.push(`/drills/${d.id}` as Href)} />
            ))}
          </View>
        ))
      )}
    </FormScreen>
  );
}

function Row({ drill, onPress }: { drill: AppBankDrill; onPress: () => void }) {
  const line = rowLine(drill);
  return (
    <Press onPress={onPress} style={styles.row} accessibilityLabel={`${drill.title}, ${drill.minutes} minutes`}>
      <View style={styles.still}>
        {drill.poster ? <Image source={{ uri: drill.poster }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Label numberOfLines={2}>{drill.title}</Label>
        <Body dim size={12.5} numberOfLines={2}>
          {line}
        </Body>
      </View>
      <Icon name="chevron" size={16} stroke={color.faint} />
    </Press>
  );
}

const styles = StyleSheet.create({
  header: { backgroundColor: color.black, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(255,255,255,0.1)" },
  topRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10 },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  search: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 14, marginTop: 10, paddingHorizontal: 14, minHeight: 46, borderRadius: radius.chip, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
  searchBox: { flex: 1, minHeight: 44, color: color.bone, fontFamily: font.body, fontSize: 16 },
  chips: { gap: 8, paddingHorizontal: 14, paddingTop: 12 },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center" },
  chipOn: { backgroundColor: color.bone, borderColor: color.bone },
  fits: { marginHorizontal: 14, marginTop: 14, borderRadius: radius.tile, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, overflow: "hidden" },
  group: { marginTop: 22, paddingHorizontal: 14 },
  groupHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: 6, marginBottom: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 80, marginTop: 8, padding: 10, borderRadius: 18, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
  still: { width: 60, height: 60, borderRadius: 12, overflow: "hidden", backgroundColor: color.fill2 },
});
