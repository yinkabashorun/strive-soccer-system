import { matchupSplit } from "@/social-view";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useReducedMotion } from "react-native-reanimated";
import type { MatchupView } from "@shared/app-contract";
import { MATCHUP_HOW_LINK, MATCHUP_LAST_WEEK, MATCHUP_PER_PLAYER, matchupTitle } from "@shared/club-matchup-words";
import { fmtDuration } from "@shared/time-trained";
import { Crest } from "./Crest";
import { SplitBar, useCountIn } from "./ClubMotion";
import { Body, Card, Eyebrow, Head, Icon, Label, Press } from "./ui";
import { color } from "./theme";

type MatchupSide = NonNullable<MatchupView["mine"]>;

// The weekly club matchup (083), right under the club's week: both crests
// and names, each club's time per player as two big numbers, and one plain
// line that says who is ahead (or, once the week is over, who won it).
//
// Every word is the server's or lib/elite/club-matchup-words.ts's, the one
// file the website's card reads too, written so a 9 year old understands it
// the first time. "How it works" opens the explanation. Positive only:
// nothing here names a player or says who has not trained.
//
// `seen`: the card has come into view on the club's page. Then the two
// times count up and this club's share of the bar fills, the way the race
// is felt. Until then (and always with Reduce Motion) nothing moves; a
// screen reader is told the real times either way.
export function MatchupCard({ matchup, seen = true, delay = 0 }: { matchup: MatchupView; seen?: boolean; delay?: number }) {
  const router = useRouter();
  const sides = matchup.mine && matchup.theirs ? [matchup.mine, matchup.theirs] : null;
  return (
    <Card style={styles.card}>
      <Eyebrow gold={false}>{matchupTitle(matchup.state)}</Eyebrow>
      {sides ? (
        <View style={styles.sides}>
          {sides.map((side, i) => (
            <Side key={side.id} side={side} seen={seen} delay={delay + i * 120} />
          ))}
        </View>
      ) : null}
      {/* the race at a glance: this club's share of the two times */}
      {matchup.mine && matchup.theirs ? (
        <SplitBar share={matchupSplit(matchup.mine.minutes, matchup.theirs.minutes)} go={seen} delay={delay + 150} style={{ marginTop: 14 }} />
      ) : null}
      <Label size={15.5} style={{ marginTop: sides ? 14 : 10, lineHeight: 21 }}>
        {matchup.line}
      </Label>
      {matchup.last ? (
        <Body dim size={13} style={{ marginTop: 6 }}>
          {`${MATCHUP_LAST_WEEK}: ${matchup.last}`}
        </Body>
      ) : null}
      <Press onPress={() => router.push("/club/how")} style={styles.how} accessibilityLabel={MATCHUP_HOW_LINK}>
        <Label dim size={14}>
          {MATCHUP_HOW_LINK}
        </Label>
        <Icon name="chevron" size={16} stroke={color.faint} />
      </Press>
    </Card>
  );
}

function Side({ side, seen, delay }: { side: MatchupSide; seen: boolean; delay: number }) {
  const reduce = useReducedMotion();
  const counted = useCountIn(side.minutes, { go: seen, still: reduce, delay });
  return (
    <View style={{ flex: 1 }} accessible accessibilityLabel={`${side.name}: ${side.time} ${MATCHUP_PER_PLAYER}`}>
      <View style={styles.who}>
        <Crest club={side} size={34} />
        <Label size={14} numberOfLines={2} style={{ flex: 1 }}>
          {side.name}
        </Label>
      </View>
      <Head size={38} style={{ marginTop: 10 }}>
        {counted === side.minutes ? side.time : fmtDuration(counted)}
      </Head>
      <Body dim size={12.5}>
        {MATCHUP_PER_PLAYER}
      </Body>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 14, marginTop: 14, paddingBottom: 4 },
  sides: { flexDirection: "row", gap: 14, marginTop: 14 },
  who: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 36 },
  how: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 },
});
