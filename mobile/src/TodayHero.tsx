import { StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { HERO_SHADE, Shade } from "@/Shade";
import { Body, Button, Eyebrow, Head } from "@/ui";
import { color, radius } from "@/theme";

// Friends opens the way Train does: ONE card, ONE button (the social half
// polished to the training loop's standard, Nov 24 2026), when there is
// nothing in the feed yet. Once a friend has posted, their post is open
// (the lock is gone, Nov 30 2026) and the Start training button sits above
// the feed instead (app/(free)/friends.tsx).
//
// The button opens the training clock (app/post.tsx) and says where the
// clock stands: "Start training", "Finish my training", "Post my training".

export function TodayHero({ label, onPost }: { label: string; onPost: () => void }) {
  return (
    <Animated.View entering={FadeIn.duration(300)} style={styles.hero}>
      <Shade id="today-hero" stops={HERO_SHADE} />
      <View style={styles.in} accessible accessibilityLabel={`${TODAY_OPEN_HEAD}. ${TODAY_OPEN_LINE}`}>
        <Eyebrow style={{ marginTop: 16 }}>Today</Eyebrow>
        <Head size={36} style={{ marginTop: 8 }}>
          {TODAY_OPEN_HEAD}
        </Head>
        <Body style={{ marginTop: 8, color: "rgba(242,239,232,0.8)" }}>{TODAY_OPEN_LINE}</Body>
      </View>
      <View style={styles.cta}>
        <Button label={label} onPress={onPost} />
      </View>
    </Animated.View>
  );
}

export const TODAY_OPEN_HEAD = "Be the first to post today";
export const TODAY_OPEN_LINE = "Start the clock with a photo. Your friends see your training when you finish.";

const styles = StyleSheet.create({
  hero: {
    marginHorizontal: 14,
    marginTop: 18,
    minHeight: 388,
    borderRadius: radius.card,
    overflow: "hidden",
    backgroundColor: "#16140f",
    borderWidth: 1,
    borderColor: color.line,
    justifyContent: "flex-end",
  },
  in: { paddingHorizontal: 20 },
  cta: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 20 },
});
