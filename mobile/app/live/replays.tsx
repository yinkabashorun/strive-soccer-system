import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Image } from "expo-image";
import { REPLAY_WORDS as R, type PastShow } from "@shared/live-call";
import { OFFLINE_MESSAGE } from "@/api/client";
import { useLiveReplays } from "@/api/queries";
import { useBelowClock } from "@/Screen";
import { tick } from "@/feel";
import { Body, Button, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color, radius } from "@/theme";

// PAST SHOWS (110; Coach Yinka, Dec 24 2026). Every Sunday Live a coach has
// published, newest first: the guest's photo, name, line and the date. A tap
// opens the live screen in replay mode for that show (/live?call=<id>), which
// plays it with its jump points. Opened from the quiet "Past shows" row under
// the Sunday Live card. Drafts never reach this list (the server's rule,
// lib/elite/live-call.ts hasReplay).
export default function PastShows() {
  const router = useRouter();
  const below = useBelowClock();
  const q = useLiveReplays();
  const rows = q.data;
  return (
    <View style={[{ flex: 1, backgroundColor: color.black }, below]}>
      <View style={styles.top}>
        <Press onPress={() => router.back()} style={styles.back} accessibilityLabel="Back">
          <Icon name="back" />
        </Press>
      </View>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 80 }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => void q.refetch()} tintColor={color.bone} />}
      >
        <Head size={30}>{R.title}</Head>
        {!rows ? (
          q.isError || q.isPaused ? (
            <View style={{ marginTop: 16 }}>
              <Body dim>{OFFLINE_MESSAGE}</Body>
              <Button quiet style={{ marginTop: 16 }} label="Try again" busy={q.isFetching} onPress={() => void q.refetch()} />
            </View>
          ) : (
            <Skeleton height={84} style={{ marginTop: 16 }} />
          )
        ) : rows.length === 0 ? (
          <Body dim style={{ marginTop: 14 }}>
            {R.empty}
          </Body>
        ) : (
          <View style={{ marginTop: 16, gap: 10 }}>
            {rows.map((s) => (
              <ShowRow key={s.id} show={s} onPress={() => router.push({ pathname: "/live", params: { call: s.id } })} />
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function ShowRow({ show: s, onPress }: { show: PastShow; onPress: () => void }) {
  return (
    <Press
      onPress={() => {
        tick();
        onPress();
      }}
      style={styles.row}
      accessibilityRole="button"
      accessibilityLabel={`${s.guest}${s.line ? `, ${s.line}` : ""}. ${s.date}`}
    >
      <View style={styles.face}>
        {s.photo ? <Image source={{ uri: s.photo }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" /> : <Icon name="play" size={18} fill={color.gold} />}
      </View>
      <View style={{ flex: 1 }}>
        <Label size={15.5} numberOfLines={1}>
          {s.guest}
        </Label>
        {s.line ? (
          <Body dim size={13.5} numberOfLines={1} style={{ marginTop: 2 }}>
            {s.line}
          </Body>
        ) : null}
        <Body dim size={13} style={{ marginTop: 2 }}>
          {s.date}
        </Body>
      </View>
      <Icon name="play" size={16} fill={color.gold} />
    </Press>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, height: 48 },
  back: { width: 44, height: 44, justifyContent: "center", alignItems: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 72, padding: 14, borderRadius: radius.card, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
  face: { width: 52, height: 52, borderRadius: 26, overflow: "hidden", backgroundColor: color.fill2, alignItems: "center", justifyContent: "center" },
});
