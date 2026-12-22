import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import type { LiveCallCard as Card } from "@shared/live-call";
import { useLive } from "@/api/queries";
import { openLink, openZoom } from "@/links";
import { Body, Button, Eyebrow, Head, Icon } from "@/ui";
import { color, radius } from "@/theme";
import { tick } from "@/feel";

// THE SUNDAY LIVE CALL, on the member's Train tab and Home (107, Coach
// Yinka Dec 22 2026). One card, its words all from the server
// (lib/elite/live-call.ts liveCallCard): "Live Sunday 7 PM ET", "with
// Coach Gary, Armenia U19", when it is, and one button only when there is
// something to open: Join on Zoom inside the join window (the server sends
// the link only then), Watch the replay after. Nothing for a member whose
// offer does not include the call, and nothing when no call is set.
export function LiveCallCard() {
  const live = useLive();
  const c = live.data;
  if (!c) return null;
  return <LiveCallCardView card={c} />;
}

export function LiveCallCardView({ card: c }: { card: Card }) {
  const join = c.state === "join";
  return (
    <View style={[styles.card, join ? styles.cardLive : null]} accessible={!c.action} accessibilityLabel={`${c.eyebrow}. ${c.title}. ${c.when}`}>
      <View style={styles.row}>
        <View style={styles.face}>
          {c.photo ? (
            <Image source={{ uri: c.photo }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
          ) : (
            <Icon name="play" size={18} fill={color.gold} />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Eyebrow>{c.eyebrow}</Eyebrow>
          <Head size={22} style={{ marginTop: 4 }} numberOfLines={2}>
            {c.title}
          </Head>
          <Body dim={!join} size={13.5} style={[{ marginTop: 4 }, join ? { color: color.gold } : null]}>
            {c.when}
          </Body>
        </View>
      </View>
      {c.action ? (
        <Button
          style={{ marginTop: 14 }}
          quiet={!join}
          label={c.action.label}
          icon={join ? <Icon name="play" size={18} fill={color.black} /> : undefined}
          onPress={() => {
            tick();
            void (join ? openZoom(c.action!.url) : openLink(c.action!.url));
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 14, marginTop: 18, padding: 18, borderRadius: radius.card, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
  cardLive: { borderColor: color.gold },
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  face: { width: 56, height: 56, borderRadius: 28, overflow: "hidden", backgroundColor: color.fill2, alignItems: "center", justifyContent: "center" },
});
