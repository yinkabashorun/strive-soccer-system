import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TAG_MAX, TAG_WORDS, withNames } from "@shared/social-batch";
import { useFriends } from "./api/free";
import { Avatar } from "./Avatar";
import { tick } from "./feel";
import { Body, Button, Hairline, Head, Icon, Label, Press } from "./ui";
import { color } from "./theme";

// TRAINED TOGETHER (122): on the post screen of a timed post, tag up to 8
// friends who trained with you. The post shows on their profile too ("with
// Marcus") and each one hears once; the time counts for you alone. Friends
// only (the server checks it again, and blocks, and kid accounts).
export function TagRow({ picked, onOpen }: { picked: string[]; onOpen: () => void }) {
  const friends = useFriends().data?.friends ?? [];
  const names = picked.flatMap((id) => {
    const f = friends.find((x) => x.id === id);
    return f ? [f.name.split(" ")[0]] : [];
  });
  const line = withNames(names);
  return (
    <Press onPress={onOpen} style={styles.row} accessibilityRole="button" accessibilityLabel={line ? `${TAG_WORDS.row}: ${line}` : TAG_WORDS.rowEmpty}>
      <Icon name="addFriend" size={20} stroke={picked.length ? color.gold : color.dim} />
      <View style={{ flex: 1 }}>
        <Label size={14}>{TAG_WORDS.row}</Label>
        <Body dim size={13} numberOfLines={1}>
          {line ?? TAG_WORDS.rowEmpty}
        </Body>
      </View>
      <Icon name="chevron" size={16} stroke={color.dim} />
    </Press>
  );
}

export function TagFriendsSheet({ open, picked, onChange, onClose }: { open: boolean; picked: string[]; onChange: (ids: string[]) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const friends = useFriends().data?.friends ?? [];
  const full = picked.length >= TAG_MAX;
  function flip(id: string) {
    tick();
    if (picked.includes(id)) onChange(picked.filter((x) => x !== id));
    else if (!full) onChange([...picked, id]);
  }
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.dim} onPress={onClose} accessibilityLabel={TAG_WORDS.done} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.handle} />
        <Head size={26}>{TAG_WORDS.pickTitle}</Head>
        <Body dim size={14} style={{ marginTop: 6 }}>
          {TAG_WORDS.pickBody}
        </Body>
        {friends.length === 0 ? (
          <Body dim style={{ marginTop: 20 }}>
            {TAG_WORDS.noFriends}
          </Body>
        ) : (
          <ScrollView style={{ maxHeight: 360, marginTop: 14 }}>
            {friends.map((f, i) => {
              const on = picked.includes(f.id);
              return (
                <View key={f.id}>
                  {i > 0 ? <Hairline /> : null}
                  <Press
                    onPress={() => flip(f.id)}
                    disabled={!on && full}
                    style={styles.friend}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on, disabled: !on && full }}
                    accessibilityLabel={f.name}
                  >
                    <Avatar uri={f.photo} initials={f.initials} size={38} />
                    <View style={{ flex: 1 }}>
                      <Label numberOfLines={1}>{f.name}</Label>
                      {f.username ? (
                        <Body dim size={12.5}>
                          @{f.username}
                        </Body>
                      ) : null}
                    </View>
                    <View style={[styles.box, on ? styles.boxOn : null]}>{on ? <Icon name="check" size={14} stroke={color.black} /> : null}</View>
                  </Press>
                </View>
              );
            })}
          </ScrollView>
        )}
        {full ? (
          <Body dim size={13} style={{ marginTop: 10 }}>
            {TAG_WORDS.full}
          </Body>
        ) : null}
        <Button style={{ marginTop: 16 }} label={TAG_WORDS.done} onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, minHeight: 56 },
  dim: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  sheet: { backgroundColor: color.fill, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 22, paddingTop: 10 },
  handle: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: color.line, marginBottom: 14 },
  friend: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: color.dim, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: color.gold, borderColor: color.gold },
});
