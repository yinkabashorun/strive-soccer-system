import { StyleSheet, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import type { RaceRow, RaceView } from "@shared/app-contract";
import { RACE_HOW_LINK, RACE_LAST_WEEK, RACE_PER_PLAYER, clubAuraLabel, leagueBadge, raceTitle } from "@shared/club-race-words";
import { Crest } from "./Crest";
import { Body, Card, Eyebrow, Head, Icon, Label, Press } from "./ui";
import { color, radius } from "./theme";

// THE WEEKLY CLUB RACE (114): the 5 clubs of this week's race, most time
// per player first. Your club in gold. The places that move up have a
// small up arrow and the line under the board ("Top 2 move up to Gold");
// last place has a down arrow and its line ("Last place drops to Bronze").
//
// Every word is the server's or lib/elite/club-race-words.ts's. Other clubs
// show their crest, never their logo (a logo is for a club's own members).
// `compact`: the card on the Clubs tab (no title, no link).
export function RaceBoard({ race, compact = false, aura, clubPhoto }: { race: RaceView; compact?: boolean; aura?: number | null; clubPhoto?: string | null }) {
  const router = useRouter();
  const body = (
    <>
      {compact ? null : (
        <View style={styles.top}>
          <Eyebrow gold={false}>{raceTitle(race.state)}</Eyebrow>
          <LeagueChip league={race.league} />
        </View>
      )}
      {race.rows.length ? (
        <View style={{ marginTop: compact ? 0 : 12, gap: 6 }} accessibilityRole="list">
          {race.rows.map((r) => (
            <Row key={r.id} row={r} compact={compact} photo={r.you ? clubPhoto ?? null : null} />
          ))}
        </View>
      ) : null}
      {race.rows.length && (race.upLine || race.downLine) ? (
        <View style={styles.zones}>
          {race.upLine ? (
            <View style={styles.zone}>
              <Arrow up />
              <Body size={12.5} style={{ color: color.gold, flex: 1 }}>
                {race.upLine}
              </Body>
            </View>
          ) : null}
          {race.downLine ? (
            <View style={styles.zone}>
              <Arrow />
              <Body dim size={12.5} style={{ flex: 1 }}>
                {race.downLine}
              </Body>
            </View>
          ) : null}
        </View>
      ) : null}
      <Label size={compact ? 13.5 : 15.5} style={{ marginTop: 10, lineHeight: compact ? 19 : 21 }}>
        {race.line}
      </Label>
      {race.last && !compact ? (
        <Body dim size={13} style={{ marginTop: 6 }}>
          {`${RACE_LAST_WEEK}: ${race.last}`}
        </Body>
      ) : null}
      {!compact && aura ? (
        <Body dim size={13} style={{ marginTop: 6 }}>
          {clubAuraLabel(aura)}
        </Body>
      ) : null}
      {compact ? null : (
        <Press onPress={() => router.push("/club/race-how" as Href)} style={styles.how} accessibilityLabel={RACE_HOW_LINK}>
          <Label dim size={14}>
            {RACE_HOW_LINK}
          </Label>
          <Icon name="chevron" size={16} stroke={color.faint} />
        </Press>
      )}
    </>
  );
  return compact ? <View>{body}</View> : <Card style={styles.card}>{body}</Card>;
}

export function LeagueChip({ league }: { league: number }) {
  return (
    <View style={styles.chip} accessibilityLabel={leagueBadge(league)}>
      <Label size={12} style={{ color: color.gold, letterSpacing: 0.6 }}>
        {leagueBadge(league).toUpperCase()}
      </Label>
    </View>
  );
}

function Row({ row, compact, photo }: { row: RaceRow; compact: boolean; photo: string | null }) {
  const size = compact ? 24 : 30;
  return (
    <View
      style={[styles.row, row.you && styles.you, compact && { minHeight: 36, paddingVertical: 4 }]}
      accessible
      accessibilityLabel={`${row.place}. ${row.name}: ${row.time} ${RACE_PER_PLAYER}.${row.zone === "up" ? " Moving up." : row.zone === "down" ? " Dropping." : ""}`}
    >
      <Label size={compact ? 13 : 15} style={[styles.place, row.you && { color: color.gold }]}>
        {row.place}
      </Label>
      <Crest club={row} size={size} photo={photo} />
      <Label size={compact ? 13.5 : 15} numberOfLines={1} style={[{ flex: 1 }, row.you && { color: color.gold }]}>
        {row.name}
      </Label>
      {row.zone === "up" ? <Arrow up /> : row.zone === "down" ? <Arrow /> : <View style={{ width: 14 }} />}
      <Head size={compact ? 17 : 21} style={row.you ? { color: color.gold } : undefined}>
        {row.time}
      </Head>
    </View>
  );
}

// the chevron icon points right; turned to point up or down
function Arrow({ up = false }: { up?: boolean }) {
  return (
    <View style={{ transform: [{ rotate: up ? "-90deg" : "90deg" }] }}>
      <Icon name="chevron" size={14} stroke={up ? color.gold : color.faint} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 14, marginTop: 14, paddingBottom: 4 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  chip: { borderWidth: 1, borderColor: color.gold, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.tile, backgroundColor: color.fill2 },
  you: { borderWidth: 1, borderColor: color.gold, backgroundColor: "rgba(200,168,88,0.10)" },
  place: { width: 18, textAlign: "center" },
  zones: { marginTop: 10, gap: 4 },
  zone: { flexDirection: "row", alignItems: "center", gap: 6 },
  how: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 },
});
