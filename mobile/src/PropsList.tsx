import { Modal, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter, type Href } from "expo-router";
import { propsListLine, type PropsGiver } from "@shared/tracker";
import { Avatar, MyAvatar } from "./Avatar";
import { Body, Head, Icon, Label, Press } from "./ui";
import { color } from "./theme";

// Who gave props (Coach Yinka, Dec 4 2026: "make it so you can see exactly
// who gives props on your post"). A tap on a post's props row opens this:
// every friend or clubmate who gave props, newest first, the player's own
// props first on a friend's post; a tap on a face opens that profile. A
// giver the viewer may not see is counted in the line at the top, never
// named (tracker.ts propsListLine).
export function PropsList({
  open,
  onClose,
  givers,
  count,
  mine,
  first,
  youGave,
}: {
  open: boolean;
  onClose: () => void;
  givers: readonly PropsGiver[];
  count: number;
  mine: boolean;
  first: string;
  youGave: boolean;
}) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const shown = givers.length + (youGave && !mine ? 1 : 0);
  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: color.fill }}>
        <View style={styles.head}>
          <Head size={24}>Props</Head>
          <Press onPress={onClose} style={styles.close} accessibilityLabel="Close">
            <Icon name="close" />
          </Press>
        </View>
        <Body dim size={14} style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
          {propsListLine(count, shown, mine, first)}
        </Body>
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
          {youGave && !mine ? (
            <View style={styles.row} accessible accessibilityLabel="You gave props">
              <MyAvatar initials="" size={44} ring />
              <Label style={{ flex: 1 }}>You</Label>
              <Icon name="bolt" size={18} stroke={color.gold} />
            </View>
          ) : null}
          {givers.map((g) => (
            <Press
              key={g.id}
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel={`${g.name ?? g.first} gave props. Open ${g.first}'s profile.`}
              onPress={() => {
                onClose();
                router.push(`/player/${g.id}` as Href);
              }}
            >
              <Avatar uri={g.photo} initials={g.first.slice(0, 1)} size={44} />
              <Label style={{ flex: 1 }} numberOfLines={1}>
                {g.name ?? g.first}
              </Label>
              <Icon name="bolt" size={18} stroke={color.gold} />
            </Press>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  close: { width: 44, height: 44, justifyContent: "center", alignItems: "center" },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 20, paddingRight: 8, paddingTop: 14, paddingBottom: 4 },
  row: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingVertical: 8 },
});
