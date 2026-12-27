import { StyleSheet, View } from "react-native";
import { FEED_TABS, type FeedKind } from "@shared/tracker";
import { SEARCH_PLACEHOLDER } from "@shared/people-search";
import { BOARD_TABS, type BoardTab } from "@shared/discovery";
import { CLUBS_TABS, orgTabs, type ClubsSegment } from "@shared/official-teams";
import { tick } from "./feel";
import { Icon, Label, Press } from "./ui";
import { color } from "./theme";

// THE TWO FEEDS at the top of Friends, like TikTok's Following and For You
// (Coach Yinka, Nov 30 2026): "Friends · Clubs". Two words; the one on
// screen is bone with a short line under it, the other faint. Calm: no
// pill, no gold (gold is for what was earned).
export function FeedTabs({ tab, onPick }: { tab: FeedKind; onPick: (t: FeedKind) => void }) {
  return <TwoTabs tabs={FEED_TABS} tab={tab} onPick={onPick} said="feed" />;
}

// THE TWO BOARDS on the Week tab, "Friends · Everyone" (Dec 7 2026), drawn
// the same calm way.
export function BoardTabs({ tab, onPick }: { tab: BoardTab; onPick: (t: BoardTab) => void }) {
  return <TwoTabs tabs={BOARD_TABS} tab={tab} onPick={onPick} said="board" style={{ paddingHorizontal: 0, marginTop: 0, marginLeft: -8 }} />;
}

// THE TWO SIDES of the Clubs tab, "Official · Crews" (103): only for a
// player on a team, a team coach or a club director.
export function ClubsTabs({ tab, onPick }: { tab: ClubsSegment; onPick: (t: ClubsSegment) => void }) {
  return <TwoTabs tabs={CLUBS_TABS} tab={tab} onPick={onPick} said="clubs" />;
}

// THE SWITCH AT THE TOP OF THE TEAM TAB, "Team · Crews" (Teams for a
// director or a coach), for an account in an organization only.
export function TeamTabs({ role, tab, onPick }: { role: "staff" | "player"; tab: ClubsSegment; onPick: (t: ClubsSegment) => void }) {
  return <TwoTabs tabs={orgTabs(role)} tab={tab} onPick={onPick} said="" />;
}

function TwoTabs<T extends string>({
  tabs,
  tab,
  onPick,
  said,
  style,
}: {
  tabs: readonly { id: T; label: string }[];
  tab: T;
  onPick: (t: T) => void;
  said: string;
  style?: object;
}) {
  return (
    <View style={[styles.row, style]} accessibilityRole="tablist">
      {tabs.map((t, i) => {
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
              accessibilityLabel={said ? `${t.label} ${said}` : t.label}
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
