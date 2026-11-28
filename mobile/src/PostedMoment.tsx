import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MyAvatar } from "./Avatar";
import { FIXTURES } from "./config";
import { feel, sfx } from "./feel";
import { POSTED_BEATS, countAt, type PostedView } from "./social-view";
import { Sparks } from "./Sparks";
import { Body, Eyebrow, Head, Ring } from "./ui";
import { color } from "./theme";

// THE MOMENT A POST GOES UP (Coach Yinka, Nov 28 2026, on build 11: "What
// happened about making the app satisfying? The app feels nothing like the
// video we made", then "animations after posting and noises to actually
// make the vibe feel like the video").
//
// The video's "Session done" beat, for a post: a soft flash and a rush of
// air; the player's week ring fills from where it stood to where it stands
// now while the minutes this post added count up in gold; the gold flecks
// arrive; then the line slams in ("You just passed Nico.") with the haptic
// and a short run of notes; then how many friends trained today. About
// three seconds, then the Friends feed. A tap anywhere moves on at once.
//
// Shown inside the post screen (app/post.tsx), which is full screen, so
// nothing navigates while it plays.
//
// Every number on it is the server's (src/posted-now.ts). A finished
// session's photo added no minutes, so there the ring holds the player's
// photo instead of a number.
//
// Reduce Motion: nothing moves, nothing counts and no flecks; the screen
// shows its final state and moves on a little sooner. The sounds follow the
// phone's silent switch and the Sounds switch in Settings (src/feel.ts).
//
// The example build (the simulator, the browser preview) holds this screen
// until it is tapped, so it can be pictured.
export function PostedMoment({ view, photo, initials, onDone }: { view: PostedView; photo?: string | null; initials: string; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? view.added : 0);
  const [filled, setFilled] = useState(reduce);
  const left = useRef(false);
  const flash = useSharedValue(reduce ? 0 : 0.5);
  const line = useSharedValue(reduce ? 1 : 0);
  const friends = useSharedValue(reduce ? 1 : 0);

  const leave = () => {
    if (left.current) return;
    left.current = true;
    onDone();
  };

  useEffect(() => {
    sfx("posted");
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, run: () => void) => timers.push(setTimeout(run, ms));
    // the line lands: felt and heard
    at(reduce ? 0 : POSTED_BEATS.line, () => {
      feel("session");
      sfx(view.passed ? "passed" : "landed");
    });
    if (!FIXTURES) at(reduce ? POSTED_BEATS.doneStill : POSTED_BEATS.done, leave);
    let counting: ReturnType<typeof setInterval> | null = null;
    if (!reduce) {
      flash.value = withTiming(0, { duration: 420, easing: Easing.out(Easing.quad) });
      line.value = withDelay(POSTED_BEATS.line, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }));
      friends.value = withDelay(POSTED_BEATS.friends, withTiming(1, { duration: 380 }));
      at(POSTED_BEATS.count, () => {
        setFilled(true);
        const start = Date.now();
        counting = setInterval(() => {
          const k = Math.min(1, (Date.now() - start) / POSTED_BEATS.countFor);
          setShown(countAt(view.added, k));
          if (k >= 1 && counting) clearInterval(counting);
        }, 33);
      });
    }
    return () => {
      timers.forEach(clearTimeout);
      if (counting) clearInterval(counting);
    };
    // once, when the moment opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));
  // the caption's ease from the video: a little big, a little low, then home
  const lineStyle = useAnimatedStyle(() => ({ opacity: line.value, transform: [{ translateY: (1 - line.value) * 10 }, { scale: 1.08 - 0.08 * line.value }] }));
  const friendsStyle = useAnimatedStyle(() => ({ opacity: friends.value }));

  const said = [view.added > 0 ? `Plus ${view.added} ${view.added === 1 ? "minute" : "minutes"}.` : "Posted.", view.line, view.friends, "Tap to keep going"].filter(Boolean).join(" ");
  return (
    <Pressable onPress={leave} style={styles.fill} accessibilityRole="button" accessibilityLabel={said}>
      {!reduce ? <Sparks delay={POSTED_BEATS.count + 250} /> : null}
      <View style={{ alignItems: "center", marginTop: insets.top + 84 }}>
        <Eyebrow>Posted</Eyebrow>
        <View style={{ marginTop: 18 }}>
          <Ring size={232} stroke={12} from={view.from} value={filled ? view.to : view.from} track="rgba(200,168,88,0.16)" duration={POSTED_BEATS.countFor}>
            {view.added > 0 ? (
              <>
                <Head size={72} style={{ color: color.gold }}>{`+${shown}`}</Head>
                <Eyebrow gold={false}>{view.added === 1 ? "Minute" : "Minutes"}</Eyebrow>
              </>
            ) : (
              <MyAvatar uri={photo} initials={initials} size={168} />
            )}
          </Ring>
        </View>
        <Animated.View style={[{ alignItems: "center", paddingHorizontal: 24, marginTop: 30 }, lineStyle]}>
          <Head size={40} style={{ textAlign: "center" }}>
            {view.line}
          </Head>
        </Animated.View>
        {view.friends ? (
          <Animated.View style={[{ paddingHorizontal: 28, marginTop: 14 }, friendsStyle]}>
            <Body dim style={{ textAlign: "center" }}>
              {view.friends}
            </Body>
          </Animated.View>
        ) : null}
      </View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color.bone }, flashStyle]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: "#050403" },
});
