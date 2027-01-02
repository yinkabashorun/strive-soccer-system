import { useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PARENT_SEND, parentLinkWith, parentShareText } from "@shared/parent-link";
import { STORY_START, storySpots, type StorySpot } from "@shared/pro-story";
import { OFFLINE_MESSAGE } from "@/api/client";
import { refreshFree, useFreeWeek } from "@/api/free";
import { CodeBox } from "@/CodeBox";
import { openHome } from "@/go-home";
import { openSite } from "@/links";
import { GuestBackdrop, PickBackdrop, PickWork, WeekLoading } from "@/PickWork";
import { useBelowClock } from "@/Screen";
import { Body, Button, Disc, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { SAFARI_LINE, useStartPro } from "@/use-start-pro";
import { color } from "@/theme";

// STARTING STRIVE ELITE IN THE APP (Coach Yinka, Jan 2 2027: "yes build that
// into the app"). It replaces the 12 screen quiz that stood before the card:
// of 288 accounts 15 had finished it. Opened from the Train tab's button and
// from a locked course, over the free app:
//
//   1. pick everything that needs work (src/PickWork.tsx, the website's own
//      six boxes)
//   2. "Loading your week", under four seconds
//   3. start. For an adult, Start and then the quiet "Send to a parent". For
//      a player under 18 the parent comes first and both are full buttons,
//      because the parent is the one with the card.
//
// The picks go with both: with Start to the server, and on the parent's
// link, so the first week is built around them either way. The player quiz
// comes after the card. The words and the price are the server's
// (lib/elite/free-app-server.ts upgrade.start); this file writes no price.
//
// Start opens the card checkout in Safari (a purchase outside the app, Nov
// 29 2026); coming back to the app asks the server whether it was paid
// (src/use-start-pro.ts). The close at the top always goes back to
// the free app. Behind it all: the Sunday guest talking to them.
type Step = "pick" | "loading" | "start";

export default function Offer() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const belowClock = useBelowClock();
  const week = useFreeWeek();
  const up = week.data?.upgrade;
  const s = up?.start;
  const { start, busy, error, inSafari } = useStartPro();
  const [step, setStep] = useState<Step>("pick");
  const [picked, setPicked] = useState<StorySpot[]>([]);
  const spots = storySpots(picked);
  const [shown, setShown] = useState(0);
  // how tall the last screen's words are, so the guest's face sits above them
  const [room, setRoom] = useState(430);

  function close() {
    if (router.canGoBack()) router.back();
    else openHome(router);
  }
  const send = () => {
    if (!s?.parentLink) return;
    void Share.share({ message: parentShareText(parentLinkWith(s.parentLink, picked), s.free) }).catch(() => undefined);
  };

  // while it loads, the screen cuts to each pick as its drills are found
  const first = (step === "loading" ? spots[shown] : null) ?? spots[0];
  const parentFirst = Boolean(s?.parentFirst && s.parentLink);
  return (
    <View style={{ flex: 1, backgroundColor: color.black }}>
      {step === "start" && s?.video ? (
        <GuestBackdrop video={s.video} room={room} top={insets.top + 4} />
      ) : step !== "pick" && first ? (
        <PickBackdrop spot={first.id} lit={step === "loading"} />
      ) : null}
      <View style={[{ flex: 1 }, belowClock]} pointerEvents="box-none">
        <Press onPress={close} style={styles.close} accessibilityLabel="Close">
          <View style={styles.closeDisc}>
            <Icon name="close" />
          </View>
        </Press>

        {step === "pick" ? (
          <PickWork
            picked={picked}
            onToggle={(id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))}
            onDone={() => setStep("loading")}
            bottom={insets.bottom}
          />
        ) : step === "loading" ? (
          <WeekLoading picks={spots} onPick={setShown} onDone={() => setStep("start")} bottom={insets.bottom} />
        ) : (
          <View style={{ flex: 1, justifyContent: "flex-end", paddingHorizontal: 20, paddingBottom: insets.bottom + 6 }} pointerEvents="box-none">
            {s ? (
              <Animated.View entering={FadeInDown.duration(400)} onLayout={(e) => setRoom(Math.ceil(e.nativeEvent.layout.height) + insets.bottom + 6)}>
                <Head size={32}>{s.title}</Head>
                <Press onPress={() => setStep("pick")} style={styles.picks} accessibilityLabel={STORY_START.redo}>
                  {spots.map((p) => (
                    <View key={p.id} style={styles.pick}>
                      <Disc size={20} earned>
                        <Icon name="check" size={10} stroke={color.black} />
                      </Disc>
                      <Label size={14.5}>{p.tile}</Label>
                    </View>
                  ))}
                </Press>

                {up?.affiliate ? (
                  <CodeBox affiliate={up.affiliate} onAdded={refreshFree} />
                ) : (
                  <Label size={13.5} style={{ textAlign: "center" }}>
                    {s.line}
                  </Label>
                )}
                {error ? (
                  <Body size={13.5} style={{ color: color.danger, textAlign: "center", marginTop: 8 }}>
                    {error}
                  </Body>
                ) : null}
                {parentFirst ? (
                  <>
                    <Button style={{ marginTop: 14 }} label={PARENT_SEND} onPress={send} />
                    <Body dim size={13.5} style={{ textAlign: "center", marginTop: 8 }}>
                      {STORY_START.parent}
                    </Body>
                    <Button quiet style={{ marginTop: 12 }} label={s.button} busy={busy} onPress={() => void start(picked)} />
                  </>
                ) : (
                  <>
                    <Button style={{ marginTop: 14 }} label={s.button} busy={busy} onPress={() => void start(picked)} />
                    {s.parentLink ? <Button quiet style={{ marginTop: 10 }} label={PARENT_SEND} onPress={send} /> : null}
                  </>
                )}
                {inSafari ? (
                  <Body dim size={13.5} style={{ textAlign: "center", marginTop: 8 }}>
                    {SAFARI_LINE}
                  </Body>
                ) : null}
                {up?.codeBox ? <CodeBox codeBox onAdded={refreshFree} /> : null}
                <Body dim size={11.5} style={{ textAlign: "center" }}>
                  {s.terms}
                </Body>
                {/* the two documents that line names, one tap each */}
                <View style={styles.links}>
                  <Press onPress={() => void openSite("/terms")} style={styles.link} accessibilityRole="link">
                    <Label dim size={12}>Terms of Service</Label>
                  </Press>
                  <Press onPress={() => void openSite("/privacy")} style={styles.link} accessibilityRole="link">
                    <Label dim size={12}>Privacy Policy</Label>
                  </Press>
                </View>
              </Animated.View>
            ) : week.isError ? (
              <Animated.View entering={FadeIn}>
                <Body dim>{OFFLINE_MESSAGE}</Body>
                <Button quiet style={{ marginTop: 16 }} label="Try again" busy={week.isFetching} onPress={() => void week.refetch()} />
              </Animated.View>
            ) : (
              <View style={{ gap: 12 }}>
                <Skeleton height={70} />
                <Skeleton height={54} />
              </View>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  close: { width: 44, height: 44, justifyContent: "center", marginLeft: 16, marginBottom: 4 },
  // Dark under the X, so it reads over the guest's video too.
  closeDisc: { width: 36, height: 36, borderRadius: 18, marginLeft: -8, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.5)" },
  picks: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 8, minHeight: 44, alignItems: "center", marginBottom: 4 },
  pick: { flexDirection: "row", alignItems: "center", gap: 7 },
  links: { flexDirection: "row", justifyContent: "center", gap: 18 },
  link: { minHeight: 44, justifyContent: "center" },
});
