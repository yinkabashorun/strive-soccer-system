import { StyleSheet, View } from "react-native";
import { FEED_TABS, type FeedKind } from "@shared/tracker";
import { SEARCH_PLACEHOLDER } from "@shared/people-search";
import { tick } from "./feel";
import { Icon, Label, Press } from "./ui";
import { color } from "./theme";

// THE TWO FEEDS at the top of Friends, like TikTok's Following and For You
// (Coach Yinka, Nov 30 2026): "Friends · Clubs". Two words; the one on
// screen is bone with a short line under it, the other faint. Calm: no
// pill, no gold (gold is for what was earned).
export function FeedTabs({ tab, onPick }: { tab: FeedKind; onPick: (t: FeedKind) => void }) {
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {FEED_TABS.map((t, i) => {
        const on = t.id === tab;
        return (
          <View key={t.id} style={styles.item}>
            {i > 0 ? (
              <Label size={15} style={styles.dot}>
                ·
              </Label>
            ) : null}
            <Press
              onPress={() => {
                if (on) return;
                tick();
                onPick(t.id);
              }}
              style={styles.tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${t.label} feed`}
            >
              <Label size={16} style={{ color: on ? color.bone : color.faint, letterSpacing: 0.4 }}>
                {t.label}
              </Label>
              <View style={[styles.under, on ? styles.underOn : null]} />
            </Press>
          </View>
        );
      })}
    </View>
  );
}

// SEARCH YOUR FRIENDS (Nov 30 2026): a bar that looks like a field and
// opens the search screen (app/search.tsx), where the keyboard comes up.
// Only friends are found there; new people come in by link.
export function SearchBar({ onPress }: { onPress: () => void }) {
  return (
    <Press onPress={onPress} style={styles.search} accessibilityRole="search" accessibilityLabel={SEARCH_PLACEHOLDER}>
      <Icon name="search" size={18} stroke={color.faint} />
      <Label size={15} style={{ color: color.faint }}>
        {SEARCH_PLACEHOLDER}
      </Label>
    </Press>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, marginTop: 14 },
  item: { flexDirection: "row", alignItems: "center" },
  // level with the two words (each sits over its short line)
  dot: { color: color.faint, paddingHorizontal: 2, marginBottom: 7 },
  tab: { minHeight: 44, minWidth: 44, paddingHorizontal: 8, justifyContent: "center", alignItems: "center" },
  under: { marginTop: 5, height: 2, width: 18, borderRadius: 1, backgroundColor: "transparent" },
  underOn: { backgroundColor: color.bone },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 14,
    marginTop: 10,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: color.fill2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
  },
});
