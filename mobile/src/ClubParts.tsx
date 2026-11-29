import { StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import type { ClubMemberRow } from "@shared/app-contract";
import { fmtDuration } from "@shared/time-trained";
import { Avatar, MyAvatar } from "./Avatar";
import { PopIn, useCountIn } from "./ClubMotion";
import { CLUB_MOTION, facesStack, staggerMs, type ClubStats } from "./club-view";
import { Body, Head } from "./ui";
import { color, metal } from "./theme";

// Two pieces of a club's page, from the walkthrough film (film.html .kstat
// and .kavs): the club's numbers in one strip, and its members' faces in
// one overlapping row.

// THE NUMBERS: players, the club's training this week and its time per
// player, each counting up over a second once the strip is in view
// (`go`). A week that has passed every week before it is earned, so its
// number is the gold one. A screen reader is told the real numbers.
export function StatsStrip({ stats, go, delay = 0 }: { stats: ClubStats; go: boolean; delay?: number }) {
  const reduce = useReducedMotion();
  const players = useCountIn(stats.players, { go, still: reduce, delay });
  const week = useCountIn(stats.weekMinutes, { go, still: reduce, delay: delay + 90 });
  const per = useCountIn(stats.perPlayer, { go, still: reduce, delay: delay + 180 });
  return (
    <View style={styles.strip}>
      <Cell big={String(players)} small={stats.players === 1 ? "player" : "players"} says={`${stats.players} ${stats.players === 1 ? "player" : "players"}`} />
      <Cell big={fmtDuration(week)} small="trained this week" says={`${fmtDuration(stats.weekMinutes)} trained this week`} gold={stats.record} last={false} />
      <Cell big={fmtDuration(per)} small="per player" says={`${fmtDuration(stats.perPlayer)} per player this week`} last />
    </View>
  );
}

function Cell({ big, small, says, gold = false, last = false }: { big: string; small: string; says: string; gold?: boolean; last?: boolean }) {
  return (
    <View style={[styles.cell, last ? null : styles.cellLine]} accessible accessibilityLabel={says}>
      <Head size={28} numberOfLines={1} style={gold ? { color: metal.from } : null}>
        {big}
      </Head>
      <Body dim size={12} numberOfLines={2} style={{ textAlign: "center" }}>
        {small}
      </Body>
    </View>
  );
}

// THE FACES: the first members, 40 points, overlapping, popping in 60 ms
// apart; "+N" for everyone else on the club. The ranked list under it
// names every member, so this row is a picture of the club, not a list.
export function FacesRow({ members, total, go, delay = 0 }: { members: readonly ClubMemberRow[]; total: number; go: boolean; delay?: number }) {
  const { shown, more } = facesStack(members, total);
  const firsts = shown.map((m) => (m.you ? "You" : m.name.split(" ")[0])).join(", ");
  return (
    <View style={styles.faces} accessible accessibilityLabel={`${firsts}${more ? `, and ${more} more` : ""}`}>
      {shown.map((m, i) => (
        <PopIn key={m.id} go={go} delay={delay + staggerMs(i, CLUB_MOTION.faceStaggerMs, 12)} from={CLUB_MOTION.faceFrom} ms={CLUB_MOTION.faceMs} style={[styles.face, { zIndex: shown.length - i }]}>
          {m.you ? <MyAvatar uri={m.photo} initials={m.initials} size={40} /> : <Avatar uri={m.photo} initials={m.initials} size={40} />}
        </PopIn>
      ))}
      {more ? (
        <PopIn go={go} delay={delay + staggerMs(shown.length, CLUB_MOTION.faceStaggerMs, 12)} from={CLUB_MOTION.faceFrom} ms={CLUB_MOTION.faceMs}>
          <Head size={20} style={styles.more}>{`+${more}`}</Head>
        </PopIn>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: "row", marginHorizontal: 14, marginTop: 14, backgroundColor: color.fill, borderRadius: 18, borderWidth: 1, borderColor: color.line, paddingVertical: 15 },
  cell: { flex: 1, alignItems: "center", paddingHorizontal: 6 },
  cellLine: { borderRightWidth: 1, borderRightColor: color.line },
  faces: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, marginTop: 10 },
  // each face sits on a black ring and 10 points into the one before it
  face: { marginRight: -10, borderRadius: 23, borderWidth: 3, borderColor: color.black },
  more: { marginLeft: 20, color: color.dim },
});
