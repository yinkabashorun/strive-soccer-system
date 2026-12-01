import { useEffect, useState } from "react";
import { Modal, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FREE_TOUR, TOUR_LAST, TOUR_LATER, TOUR_NEXT, TOUR_SKIP, tourDue, type TourCard } from "@shared/free-tour";
import { FIXTURES } from "@/config";
import { fixtureTour } from "@/api/fixtures";
import { loadPrefs, prefsNow, setPref } from "@/prefs";
import { tick } from "@/feel";
import { Body, Button, Head, Icon, Label, Press, type IconName } from "@/ui";
import { color } from "@/theme";

// THE FIRST-RUN TOUR (lib/elite/free-tour.ts decides every word): three
// cards over Friends the first time a new free player lands there, one tap
// each. Card one can send the player's link right there; the last card's
// button starts the training clock. Skip and Not now put it away for good
// on this phone (prefs.tourSeen, by email). Never for a member, never
// again once seen.
const ICONS: Record<TourCard["key"], IconName> = { friends: "addFriend", board: "bolt", post: "timer" };

export function FreeTour({ free, email, onInvite, onPost }: { free: boolean; email: string | null | undefined; onInvite: () => void; onPost: () => void }) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  useEffect(() => {
    let alive = true;
    void loadPrefs().then(() => {
      if (!alive) return;
      setLoaded(true);
      const due = FIXTURES ? fixtureTour() && prefsNow().tourSeen === "" : tourDue({ free, email, seen: prefsNow().tourSeen });
      setOpen(due);
    });
    return () => {
      alive = false;
    };
  }, [free, email]);
  if (!loaded || !open) return null;

  const card = FREE_TOUR[i];
  const last = i === FREE_TOUR.length - 1;
  function close() {
    setOpen(false);
    void setPref("tourSeen", (email ?? "").trim().toLowerCase() || "seen");
  }
  function next() {
    tick();
    if (!last) return setI(i + 1);
    close();
    onPost();
  }

  return (
    <Modal visible animationType={reduce ? "none" : "fade"} presentationStyle="fullScreen" onRequestClose={close}>
      <View style={[styles.fill, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 20 }]}>
        <View style={styles.top}>
          <View style={styles.dots} accessible accessibilityLabel={`${i + 1} of ${FREE_TOUR.length}`}>
            {FREE_TOUR.map((c, n) => (
              <View key={c.key} style={[styles.dot, n === i ? styles.dotOn : null]} />
            ))}
          </View>
          {!last ? (
            <Press onPress={close} style={styles.skip} accessibilityLabel={TOUR_SKIP}>
              <Label dim size={15}>
                {TOUR_SKIP}
              </Label>
            </Press>
          ) : null}
        </View>

        <Animated.View key={card.key} entering={reduce ? FadeIn.duration(200) : FadeInDown.duration(380)} style={styles.body}>
          <View style={styles.badge}>
            <Icon name={ICONS[card.key]} size={34} />
          </View>
          <Head size={38} style={{ marginTop: 28 }}>
            {card.title}
          </Head>
          <Body dim style={{ marginTop: 12 }}>
            {card.line}
          </Body>
          {card.extra ? <Button quiet style={{ marginTop: 22 }} label={card.extra} onPress={onInvite} /> : null}
        </Animated.View>

        <Button label={last ? TOUR_LAST : TOUR_NEXT} onPress={next} />
        {last ? (
          <Press onPress={close} style={styles.later} accessibilityLabel={TOUR_LATER}>
            <Label dim size={15}>
              {TOUR_LATER}
            </Label>
          </Press>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: color.black, paddingHorizontal: 24 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44 },
  dots: { flexDirection: "row", gap: 6 },
  dot: { width: 22, height: 4, borderRadius: 2, backgroundColor: color.fill2 },
  dotOn: { backgroundColor: color.bone },
  skip: { minHeight: 44, minWidth: 44, alignItems: "flex-end", justifyContent: "center" },
  body: { flex: 1, justifyContent: "center" },
  badge: { width: 76, height: 76, borderRadius: 38, borderWidth: 1, borderColor: color.line, backgroundColor: color.fill, alignItems: "center", justifyContent: "center" },
  later: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 4 },
});
