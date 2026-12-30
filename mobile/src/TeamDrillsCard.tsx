import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { useRouter, type Href } from "expo-router";
import { TEAM_DRILLS_WORDS, doneLine } from "@shared/team-drills";
import { useTeamDrills } from "@/api/team-drills";
import { useTeamTicks } from "@/team-outbox";
import { Body, Button, Disc, Eyebrow, Head, Icon } from "@/ui";
import { color, radius } from "@/theme";

// THE "FROM COACH" CARD (117): at the top of Train for every player on an
// official team whose coach picked drills this week, above the locked
// Strive Elite cover for a free player and above today's session for a
// Strive Elite member. The coach's name, the week's drills as stills, how many
// are done, one button. Nothing at all with no team or no drills.
// A Done still on its way from this phone already counts here.
export const TEAM_DRILLS_SHOWN = 4; // stills on the card; the rest are "+N"

export function TeamDrillsCard() {
  const router = useRouter();
  const q = useTeamDrills();
  const ticks = useTeamTicks();
  const card = q.data;
  if (!card || !card.drills.length) return null;
  const sent = new Set(ticks.map((t) => t.id));
  const drills = card.drills.map((d) => (sent.has(d.id) ? { ...d, done: true } : d));
  const done = drills.filter((d) => d.done).length;
  const total = drills.length;
  const finished = done >= total;
  const more = total - TEAM_DRILLS_SHOWN;
  return (
    <View style={styles.card} accessibilityLabel={`${card.header}. ${card.teamName}. ${doneLine(done, total)}.`}>
      <Eyebrow>{card.header}</Eyebrow>
      <Head size={26} style={{ marginTop: 6 }} numberOfLines={2}>
        {TEAM_DRILLS_WORDS.title}
      </Head>
      <Body dim size={13.5} style={{ marginTop: 2 }} numberOfLines={1}>
        {card.teamName}
      </Body>
      <View style={styles.stills}>
        {drills.slice(0, TEAM_DRILLS_SHOWN).map((d) => (
          <View key={d.id} style={styles.still}>
            {d.poster ? <Image source={{ uri: d.poster }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
            {d.done ? (
              <View style={styles.tick}>
                <Disc size={22} earned>
                  <Icon name="check" size={12} stroke="#1a1408" />
                </Disc>
              </View>
            ) : null}
          </View>
        ))}
        {more > 0 ? (
          <View style={[styles.still, styles.more]}>
            <Head size={20}>{`+${more}`}</Head>
          </View>
        ) : null}
      </View>
      <Body size={14} style={{ marginTop: 12, color: finished ? color.gold : color.bone }}>
        {doneLine(done, total)}
      </Body>
      {finished ? null : (
        <Button
          style={{ marginTop: 14 }}
          label={done ? TEAM_DRILLS_WORDS.keepGoing : TEAM_DRILLS_WORDS.start}
          onPress={() => router.push("/club/drills" as Href)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: color.fill, borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(200,168,88,0.35)", padding: 20, marginBottom: 18 },
  stills: { flexDirection: "row", gap: 8, marginTop: 14 },
  still: { width: 64, height: 80, borderRadius: 14, overflow: "hidden", backgroundColor: color.fill2 },
  more: { alignItems: "center", justifyContent: "center" },
  tick: { position: "absolute", right: 5, bottom: 5 },
});
