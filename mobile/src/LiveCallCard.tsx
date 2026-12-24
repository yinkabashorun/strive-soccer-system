import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import type { AppLive } from "@shared/app-contract";
import { useRouter } from "expo-router";
import { useLive } from "@/api/queries";
import { openLink, openZoom } from "@/links";
import { Body, Button, Eyebrow, Head, Icon, Label, Press } from "@/ui";
import { color, radius } from "@/theme";
import { tick } from "@/feel";
import { countdownTickMs, countdownWords, type LiveFace } from "@shared/sunday-live";
import { REPLAY_WORDS } from "@shared/live-call";
import { Avatar } from "@/Avatar";

// THE SUNDAY LIVE CALL, on the member's Train tab and Home (107, Coach
// Yinka Dec 22 2026). One card, its words all from the server
// (lib/elite/live-call.ts liveCallCard): "Live Sunday 7 PM ET", "with
// Coach Gary, Armenia U19", when it is, and one button only when there is
// something to open: Join on Zoom inside the join window (the server sends
// the link only then), Watch the replay after. Nothing for a member whose
// offer does not include the call, and nothing when no call is set.
// While asking is open (108, lib/elite/live-questions.ts) one row under it,
// "Ask a question" with "3 questions so far", opens the questions screen.
// Past shows (110): with at least one published replay, a quiet "Past shows"
// row opens the library (app/live/replays.tsx).
export function LiveCallCard() {
  const live = useLive();
  const c = live.data;
  if (!c) return null;
  return <LiveCallCardView card={c} />;
}

type Card = NonNullable<AppLive["live"]>;

// Sunday Live in the app (109, @shared/sunday-live): once the stream is set
// up the server sends `watch`, and the one button opens the screen in the
// app instead of Zoom; before the call a countdown moves under the time, and
// the faces of who asked sit on the questions row.
export function LiveCallCardView({ card: c }: { card: Card }) {
  const router = useRouter();
  const join = c.state === "join";
  const ask = c.questions?.open ? c.questions : null;
  const countdown = useCountdown(c.state === "upcoming" ? c.startsAt ?? null : null);
  const watch = c.watch ?? null;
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
          {countdown ? (
            <Label size={13} style={{ marginTop: 4, color: color.gold }}>
              {countdown}
            </Label>
          ) : null}
        </View>
      </View>
      {watch ? (
        <Button
          style={{ marginTop: 14 }}
          label={watch.label}
          icon={<Icon name="play" size={18} fill={color.black} />}
          onPress={() => {
            tick();
            router.push("/live");
          }}
        />
      ) : c.action ? (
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
      {ask ? (
        <Press
          style={styles.ask}
          onPress={() => {
            tick();
            router.push("/live/questions");
          }}
          accessibilityRole="button"
          accessibilityLabel={`${ask.label}. ${c.askers?.line || ask.line}`}
        >
          <View style={{ flex: 1 }}>
            <Label size={14.5}>{ask.label}</Label>
            {c.askers ? (
              <View style={styles.askers}>
                <Faces faces={c.askers.faces} />
                <Body dim size={13} style={{ flex: 1 }} numberOfLines={2}>
                  {c.askers.line}
                </Body>
              </View>
            ) : (
              <Body dim size={13} style={{ marginTop: 2 }}>
                {ask.line}
              </Body>
            )}
          </View>
          <Icon name="chevron" size={18} stroke={color.faint} />
        </Press>
      ) : null}
      {c.pastShows ? (
        <Press
          style={styles.ask}
          onPress={() => {
            tick();
            router.push("/live/replays");
          }}
          accessibilityRole="button"
          accessibilityLabel={`${REPLAY_WORDS.row}. ${REPLAY_WORDS.rowLine(c.pastShows)}`}
        >
          <View style={{ flex: 1 }}>
            <Label size={14.5}>{REPLAY_WORDS.row}</Label>
            <Body dim size={13} style={{ marginTop: 2 }}>
              {REPLAY_WORDS.rowLine(c.pastShows)}
            </Body>
          </View>
          <Icon name="chevron" size={18} stroke={color.faint} />
        </Press>
      ) : null}
    </View>
  );
}

// The countdown under the time, moved on every 15 seconds inside a day.
function useCountdown(startsAt: string | null): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!startsAt) return;
    const id = setInterval(() => setNow(Date.now()), countdownTickMs(startsAt));
    return () => clearInterval(id);
  }, [startsAt]);
  return startsAt ? countdownWords(startsAt, now) : null;
}

// Up to five faces, each a little over the one before.
export function Faces({ faces, size = 26 }: { faces: readonly LiveFace[]; size?: number }) {
  return (
    <View style={{ flexDirection: "row" }} accessible={false} importantForAccessibility="no-hide-descendants">
      {faces.map((f, i) => (
        <View key={f.id} style={{ marginLeft: i === 0 ? 0 : -size * 0.3, borderRadius: size / 2, borderWidth: 2, borderColor: color.fill }}>
          <Avatar uri={f.photo} initials={f.initials} size={size} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  askers: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
  card: { marginHorizontal: 14, marginTop: 18, padding: 18, borderRadius: radius.card, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
  cardLive: { borderColor: color.gold },
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  ask: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line },
  face: { width: 56, height: 56, borderRadius: 28, overflow: "hidden", backgroundColor: color.fill2, alignItems: "center", justifyContent: "center" },
});
