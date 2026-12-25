import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { TopClubRow } from "@shared/app-contract";
import {
  RACE_PER_PLAYER,
  TOP_CLUBS_EMPTY,
  TOP_CLUBS_HOW,
  TOP_CLUBS_NO_ZIP,
  TOP_CLUBS_TITLE,
  TOP_CLUBS_WORLDWIDE,
  clubAuraLabel,
  topClubsPlayers,
} from "@shared/club-race-words";
import { OFFLINE_MESSAGE } from "@/api/client";
import { useTopClubs } from "@/api/clubs";
import { Crest } from "@/Crest";
import { LeagueChip } from "@/RaceBoard";
import { useBelowClock } from "@/Screen";
import { Body, Button, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color, radius } from "@/theme";

// TOP CLUBS THIS WEEK (114): the Top 10 clubs, worldwide and in the
// player's own state (from their zip; with no zip, worldwide only and one
// line on where to add it). Ranked by league, then this week's time per
// player. A club shows its crest, name, league, club aura, players and
// time per player; never a member. A club of your own is in gold and
// opens its page.
export default function TopClubs() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const belowClock = useBelowClock();
  const q = useTopClubs();
  const t = q.data;
  const [tab, setTab] = useState<"world" | "state">("world");
  const rows = tab === "state" && t?.local ? t.local : t?.worldwide;
  return (
    <ScrollView
      style={[{ flex: 1, backgroundColor: color.black }, belowClock]}
      contentContainerStyle={{ paddingTop: 8, paddingHorizontal: 16, paddingBottom: insets.bottom + 40 }}
      contentInsetAdjustmentBehavior="never"
      showsVerticalScrollIndicator={false}
    >
      <Press onPress={() => router.back()} style={{ width: 44, height: 44, justifyContent: "center" }} accessibilityLabel="Back">
        <Icon name="back" />
      </Press>
      <Head size={40} style={{ marginTop: 8 }}>
        {TOP_CLUBS_TITLE}
      </Head>
      <Body dim size={13.5} style={{ marginTop: 6 }}>
        {TOP_CLUBS_HOW}
      </Body>
      <View style={styles.tabs} accessibilityRole="tablist">
        <Tab label={TOP_CLUBS_WORLDWIDE} on={tab === "world"} onPress={() => setTab("world")} />
        {t?.state ? <Tab label={t.state} on={tab === "state"} onPress={() => setTab("state")} /> : null}
      </View>
      {t && !t.state ? (
        <Body dim size={13} style={{ marginTop: 4 }}>
          {TOP_CLUBS_NO_ZIP}
        </Body>
      ) : null}
      {!t ? (
        q.isError || q.isPaused ? (
          <View style={{ marginTop: 20 }}>
            <Body dim>{OFFLINE_MESSAGE}</Body>
            <Button quiet style={{ marginTop: 16 }} label="Try again" busy={q.isFetching} onPress={() => void q.refetch()} />
          </View>
        ) : (
          <View style={{ marginTop: 16, gap: 8 }}>
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} height={68} r={radius.tile} />
            ))}
          </View>
        )
      ) : !rows?.length ? (
        <Body dim style={{ marginTop: 20 }}>
          {TOP_CLUBS_EMPTY}
        </Body>
      ) : (
        <View style={{ marginTop: 14, gap: 8 }}>
          {rows.map((r) => (
            <TopRow key={r.id} row={r} onPress={r.you ? () => router.push(`/club/${r.id}` as Href) : undefined} />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function Tab({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Press onPress={onPress} style={[styles.tab, on && styles.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label}>
      <Label size={14} style={{ color: on ? color.black : color.dim }}>
        {label}
      </Label>
    </Press>
  );
}

function TopRow({ row, onPress }: { row: TopClubRow; onPress?: () => void }) {
  const said = `${row.place}. ${row.name}. ${row.leagueName} league. ${clubAuraLabel(row.aura)}. ${topClubsPlayers(row.players)}. ${row.time} ${RACE_PER_PLAYER}.`;
  const inner = (
    <>
      <Head size={22} style={[styles.place, row.you && { color: color.gold }]}>
        {row.place}
      </Head>
      <Crest club={row} size={40} />
      <View style={{ flex: 1, gap: 3 }}>
        <Label size={15} numberOfLines={1} style={row.you ? { color: color.gold } : undefined}>
          {row.name}
        </Label>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <LeagueChip league={row.league} />
          <Body dim size={12}>{`${clubAuraLabel(row.aura)} · ${topClubsPlayers(row.players)}`}</Body>
        </View>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Head size={20} style={row.you ? { color: color.gold } : undefined}>
          {row.time}
        </Head>
        <Body dim size={11.5}>
          {RACE_PER_PLAYER}
        </Body>
      </View>
    </>
  );
  return onPress ? (
    <Press onPress={onPress} style={[styles.row, row.you && styles.you]} accessibilityLabel={said}>
      {inner}
    </Press>
  ) : (
    <View style={[styles.row, row.you && styles.you]} accessible accessibilityLabel={said}>
      {inner}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: "row", gap: 8, marginTop: 16, marginBottom: 6 },
  tab: { minHeight: 36, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: color.line, justifyContent: "center" },
  tabOn: { backgroundColor: color.bone, borderColor: color.bone },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 68, paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.tile, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
  you: { borderColor: color.gold, backgroundColor: "rgba(200,168,88,0.10)" },
  place: { width: 26, textAlign: "center" },
});
