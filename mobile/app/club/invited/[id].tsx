import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeInDown, useReducedMotion } from "react-native-reanimated";
import { CREW_JOIN_WORDS as J } from "@shared/crew-invite";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { answerCrewInvite, refreshClubs, useCrewInvite } from "@/api/clubs";
import { useMe } from "@/api/queries";
import { Avatar } from "@/Avatar";
import { Crest } from "@/Crest";
import { homeOf } from "@/navigation";
import { useBelowClock } from "@/Screen";
import { feel, tick } from "@/feel";
import { Body, Button, Eyebrow, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color } from "@/theme";

// YOU'RE INVITED (120, Coach Yinka Dec 28 2026): what the push "Diego added
// you to Renegados FC" and the invite on the Clubs tab open. The crew's
// logo big, its name, its faces, "14 players · 14h 20m this week", who
// invited this player, and ONE big button: Join. An invite from a friend
// joins at once (no captain). "Not now" takes the invite back.
//
// No invite standing (the friend left the crew, it ended, it was answered):
// it says so, and joining is the crew's code, which asks the captain.
// Nothing is joined by opening this screen; the join is the button.
export default function CrewInvited() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const belowClock = useBelowClock();
  const reduce = useReducedMotion();
  const me = useMe();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useCrewInvite(id);
  const v = q.data;
  const [busy, setBusy] = useState<"join" | "no" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState(false);

  const close = () => (router.canGoBack() ? router.back() : router.replace(homeOf(me.data?.state) as Href));

  async function answer(join: boolean) {
    if (!id) return;
    setError(null);
    setBusy(join ? "join" : "no");
    if (join) tick();
    try {
      const res = await answerCrewInvite(id, join);
      if (!res.ok) return setError(res.error ?? OFFLINE_MESSAGE);
      void refreshClubs();
      if (join) {
        feel("session");
        setJoined(true);
      } else close();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    } finally {
      setBusy(null);
    }
  }

  const rise = (i: number) => (reduce ? undefined : FadeInDown.delay(80 + i * 70).duration(420));
  const state = joined ? "joined" : v?.state;

  return (
    <ScrollView
      style={[{ flex: 1, backgroundColor: color.black }, belowClock]}
      contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingBottom: insets.bottom + 28 }}
      contentInsetAdjustmentBehavior="never"
      showsVerticalScrollIndicator={false}
    >
      <Press onPress={close} style={styles.close} accessibilityLabel="Close">
        <Icon name="close" />
      </Press>

      {!v ? (
        q.isError ? (
          <View style={{ marginTop: 40 }}>
            <Head size={28}>{q.error instanceof ApiError && q.error.status === 404 ? J.gone : OFFLINE_MESSAGE}</Head>
            <Button quiet style={{ marginTop: 20 }} label="Try again" busy={q.isFetching} onPress={() => void q.refetch()} />
          </View>
        ) : (
          <View style={{ alignItems: "center", marginTop: 40, gap: 16 }}>
            <Skeleton height={140} width={140} r={70} />
            <Skeleton height={44} width={220} />
            <Skeleton height={20} width={180} />
          </View>
        )
      ) : (
        <View style={styles.body}>
          <Animated.View entering={rise(0)} style={{ alignItems: "center" }}>
            <Crest club={v.crew} size={148} ring="gold" photo={v.crew.photo} />
          </Animated.View>
          <Animated.View entering={rise(1)} style={{ alignItems: "center", alignSelf: "stretch" }}>
            <Eyebrow style={{ marginTop: 26, textAlign: "center" }}>{state === "joined" ? "You're in" : J.eyebrow}</Eyebrow>
            <Head size={40} numberOfLines={2} style={{ marginTop: 8, textAlign: "center" }}>
              {v.crew.name}
            </Head>
            <Body dim size={15} style={{ marginTop: 8, textAlign: "center" }}>
              {v.crew.stat}
            </Body>
          </Animated.View>
          {v.crew.faces.length ? (
            <Animated.View entering={rise(2)} style={styles.faces}>
              {v.crew.faces.map((f, i) => (
                <View key={f.id} style={[styles.face, i > 0 ? { marginLeft: -14 } : null, { zIndex: 10 - i }]}>
                  <Avatar uri={f.photo} initials={f.initials} size={52} />
                </View>
              ))}
            </Animated.View>
          ) : null}
          {v.from && state !== "gone" ? (
            <Animated.View entering={rise(3)} style={styles.from}>
              <Avatar uri={v.from.photo} initials={v.from.initials} size={36} />
              <Label size={15} style={{ flexShrink: 1 }}>
                {state === "joined" ? J.joined(v.crew.name) : J.invitedBy(v.from.first)}
              </Label>
            </Animated.View>
          ) : state === "gone" ? (
            <Body dim style={{ marginTop: 28, textAlign: "center" }}>
              {J.gone}
            </Body>
          ) : null}
        </View>
      )}

      {v ? (
        <View style={styles.foot}>
          {error ? (
            <View accessibilityLiveRegion="polite">
              <Body size={13.5} style={{ color: color.danger, textAlign: "center", marginBottom: 12 }}>
                {error}
              </Body>
            </View>
          ) : null}
          {state === "join" ? (
            <>
              <Button label={J.join(v.crew.name)} busy={busy === "join"} onPress={() => void answer(true)} style={styles.big} />
              <Button quiet label={J.notNow} busy={busy === "no"} onPress={() => void answer(false)} style={[styles.big, { marginTop: 10 }]} />
            </>
          ) : state === "joined" ? (
            <Button label={J.open} onPress={() => router.replace(`/club/${v.crew.id}` as Href)} style={styles.big} />
          ) : (
            <Button quiet label="Done" onPress={close} style={styles.big} />
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  close: { width: 44, height: 44, justifyContent: "center", marginLeft: -8 },
  body: { alignItems: "center", marginTop: 28 },
  faces: { flexDirection: "row", marginTop: 26 },
  face: { borderRadius: 30, borderWidth: 3, borderColor: color.black },
  from: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 26, paddingVertical: 10, paddingLeft: 10, paddingRight: 18, borderRadius: 28, backgroundColor: color.fill2 },
  foot: { marginTop: "auto", paddingTop: 32 },
  big: { minHeight: 56, borderRadius: 18 },
});
