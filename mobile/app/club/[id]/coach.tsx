import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { CoachPeriod, CoachRow } from "@shared/app-contract";
import { COACH_PERIODS, COACH_VIEW_EMPTY, sessionsWord } from "@shared/club-coaches";
import { TEAM_DRILLS_WORDS } from "@shared/team-drills";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { useCoachView } from "@/api/clubs";
import { Avatar } from "@/Avatar";
import { Body, Button, Card, Eyebrow, Hairline, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { useBelowClock } from "@/Screen";
import { color } from "@/theme";

// THE COACH VIEW of one club (migration 102, lib/elite/club-coaches.ts):
// for one of the club's coaches, added by Strive at the club's request.
// Every member of the club, the most timed training first: their profile
// photo and short name, sessions and time for the period, a bar against the
// club's top player, and the last day they trained.
//
// Training time only. NEVER a training photo, a post, a note or props, and
// a row opens nothing: the coach sees what the club's own players see of
// each other's time, and no more. A member with no timed training reads
// "No timed training yet", never a word that shames them.
//
// Reached from the Clubs tab ("You coach <club>") and from the club's page
// when the coach is also on the club. Anyone else is told only that the
// view is for the club's coaches (the server answers 403).
export default function CoachView() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const belowClock = useBelowClock();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [period, setPeriod] = useState<CoachPeriod>("week");
  const view = useCoachView(id, period);
  const v = view.data;
  const [refreshing, setRefreshing] = useState(false);

  return (
    <ScrollView
      style={[{ flex: 1, backgroundColor: color.black }, belowClock]}
      contentContainerStyle={{ paddingTop: 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 40 }}
      contentInsetAdjustmentBehavior="never"
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          tintColor={color.bone}
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await view.refetch().catch(() => undefined);
            setRefreshing(false);
          }}
        />
      }
    >
      <Press onPress={() => router.back()} style={{ width: 44, height: 44, justifyContent: "center" }} accessibilityLabel="Back">
        <Icon name="back" />
      </Press>

      {!v ? (
        view.isError || view.isPaused ? (
          <View style={{ marginTop: 20 }}>
            <Body dim>{view.error instanceof ApiError && (view.error.status === 403 || view.error.status === 404) ? "This view is for the club's coaches." : OFFLINE_MESSAGE}</Body>
            <Button quiet style={{ marginTop: 16 }} label="Try again" busy={view.isFetching} onPress={() => void view.refetch()} />
          </View>
        ) : (
          <View style={{ marginTop: 12, gap: 14 }}>
            <Skeleton height={48} />
            <Skeleton height={80} />
            <Skeleton height={300} />
          </View>
        )
      ) : (
        <>
          <Head size={38} numberOfLines={2} style={{ marginTop: 8 }}>
            {v.name}
          </Head>
          <Body dim size={13.5} style={{ marginTop: 6 }}>
            {v.line}
          </Body>

          {/* This week · Last 4 weeks */}
          <View style={styles.toggle} accessibilityRole="tablist">
            {COACH_PERIODS.map((p) => {
              const on = period === p.id;
              return (
                <Press
                  key={p.id}
                  onPress={() => setPeriod(p.id)}
                  style={[styles.tab, on && styles.tabOn]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={p.label}
                >
                  <Label size={14} style={{ color: on ? color.black : color.dim }}>
                    {p.label}
                  </Label>
                </Press>
              );
            })}
          </View>

          <View style={styles.stats}>
            <Stat big={String(v.totals.players)} small={v.totals.players === 1 ? "player" : "players"} />
            <Stat big={String(v.totals.trained)} small="trained" />
            <Stat big={v.totals.total} small="total time" />
            <Stat big={v.totals.perPlayer} small="per player" />
          </View>

          {/* a team (117): this week's drills and who did them */}
          {v.teamDrills ? (
            <Card style={{ marginTop: 18 }}>
              <Eyebrow>{TEAM_DRILLS_WORDS.title}</Eyebrow>
              <Body size={14} style={{ marginTop: 6 }}>
                {v.teamDrills.line}
              </Body>
              {v.teamDrills.drills.map((d) => (
                <View key={d.id} style={styles.drillRow} accessible accessibilityLabel={`${d.title}. ${TEAM_DRILLS_WORDS.finished(d.finished, v.teamDrills!.players)}`}>
                  <Label numberOfLines={1} style={{ flex: 1 }}>
                    {d.title}
                  </Label>
                  <Label size={13.5} dim>
                    {TEAM_DRILLS_WORDS.finished(d.finished, v.teamDrills!.players)}
                  </Label>
                </View>
              ))}
              <Press onPress={() => router.push(`/club/team-drills/${v.id}` as Href)} style={styles.drillRow} accessibilityLabel={TEAM_DRILLS_WORDS.coachRow}>
                <Label style={{ flex: 1, color: color.gold }}>See every player</Label>
                <Icon name="chevron" />
              </Press>
            </Card>
          ) : null}

          {v.rows.length === 0 ? (
            <Body dim style={{ marginTop: 28, textAlign: "center" }}>
              {COACH_VIEW_EMPTY}
            </Body>
          ) : (
            <Card style={{ padding: 0, marginTop: 18 }}>
              {v.rows.map((r, i) => (
                <View key={r.id}>
                  {i > 0 ? <Hairline /> : null}
                  <Row row={r} />
                </View>
              ))}
            </Card>
          )}
        </>
      )}
    </ScrollView>
  );
}

function Stat({ big, small }: { big: string; small: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${big} ${small}`}>
      <Head size={22}>{big}</Head>
      <Body dim size={11.5}>
        {small}
      </Body>
    </View>
  );
}

// One member. Read as one line by a screen reader; tapping does nothing.
function Row({ row }: { row: CoachRow }) {
  const what = row.minutes > 0 ? `${sessionsWord(row.sessions)} · ${row.time}` : row.time;
  return (
    <View style={styles.row} accessible accessibilityLabel={`${row.name}. ${what}. ${row.last}.`}>
      <Avatar uri={row.photo} initials={row.initials} size={44} />
      <View style={{ flex: 1 }}>
        <View style={styles.rowTop}>
          <Label numberOfLines={1} style={{ flex: 1 }}>
            {row.name}
          </Label>
          <Label size={13.5} style={{ color: row.minutes > 0 ? color.bone : color.dim }}>
            {what}
          </Label>
        </View>
        <View style={styles.track}>
          <View style={[styles.bar, { width: `${Math.round(row.share * 100)}%` }]} />
        </View>
        <Body dim size={12.5}>
          {row.last}
        </Body>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: { flexDirection: "row", alignSelf: "flex-start", marginTop: 16, padding: 4, borderRadius: 14, backgroundColor: color.fill2 },
  tab: { minHeight: 44, paddingHorizontal: 16, borderRadius: 11, justifyContent: "center" },
  tabOn: { backgroundColor: color.bone },
  stats: { flexDirection: "row", gap: 8, marginTop: 16 },
  stat: { flex: 1, paddingVertical: 12, borderRadius: 16, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, alignItems: "center" },
  row: { minHeight: 76, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  track: { height: 6, borderRadius: 3, backgroundColor: color.line, overflow: "hidden", marginTop: 6, marginBottom: 4 },
  bar: { height: 6, borderRadius: 3, backgroundColor: color.gold },
  drillRow: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
});
