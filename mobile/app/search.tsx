import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { SEARCH_EMPTY, SEARCH_NONE, SEARCH_PLACEHOLDER, matchPeople } from "@shared/people-search";
import { OFFLINE_MESSAGE } from "@/api/client";
import { useFriends } from "@/api/free";
import { Avatar } from "@/Avatar";
import { FormScreen } from "@/FormScreen";
import { Body, Hairline, Icon, Label, Press, Skeleton } from "@/ui";
import { color, font } from "@/theme";

// SEARCH YOUR FRIENDS (Coach Yinka, Nov 30 2026: "you can only find new
// people by link but once a friend is added there is a search bar to find
// those added friends"). Opened from the bar on Friends. The keyboard comes
// up at once; the list is the player's ACCEPTED FRIENDS and nobody else
// (the server sends only those, app/api/app/free/friends), matched as it
// is typed on the start of any word of the name or of the @username
// (lib/elite/people-search.ts). A tap opens that friend's profile. New
// people are never found here: they come in by link.
export default function Search() {
  const router = useRouter();
  const friends = useFriends();
  const [query, setQuery] = useState("");
  const all = friends.data?.friends ?? [];
  const found = matchPeople(all, query);

  return (
    <FormScreen safeTop contentStyle={{ paddingHorizontal: 14, paddingBottom: 24 }}>
      <View style={styles.top}>
        <View style={styles.field}>
          <View style={{ width: 18, flexShrink: 0 }}>
            <Icon name="search" size={18} stroke={color.faint} />
          </View>
          <TextInput
            style={styles.input}
            value={query}
            onChangeText={setQuery}
            placeholder={SEARCH_PLACEHOLDER}
            placeholderTextColor={color.faint}
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            autoComplete="off"
            textContentType="none"
            returnKeyType="search"
            accessibilityLabel={SEARCH_PLACEHOLDER}
          />
        </View>
        <Press onPress={() => router.back()} style={styles.cancel} accessibilityLabel="Cancel">
          <Label size={15}>Cancel</Label>
        </Press>
      </View>

      {!friends.data ? (
        friends.isError || friends.isPaused ? (
          <Body dim style={{ marginTop: 20, paddingHorizontal: 6 }}>
            {OFFLINE_MESSAGE}
          </Body>
        ) : (
          <View style={{ marginTop: 18, gap: 12 }}>
            <Skeleton height={56} />
            <Skeleton height={56} />
          </View>
        )
      ) : all.length === 0 ? (
        <Body dim style={{ marginTop: 20, paddingHorizontal: 6 }}>
          {SEARCH_EMPTY}
        </Body>
      ) : found.length === 0 ? (
        <Body dim style={{ marginTop: 20, paddingHorizontal: 6 }}>
          {SEARCH_NONE}
        </Body>
      ) : (
        <View style={{ marginTop: 10 }} accessibilityLabel="Your friends">
          {found.map((p, i) => (
            <View key={p.id}>
              {i > 0 ? <Hairline /> : null}
              <Press
                onPress={() => router.push(`/player/${p.id}` as Href)}
                style={styles.row}
                accessibilityRole="button"
                accessibilityLabel={`${p.name}${p.username ? `, @${p.username}` : ""}. Open ${p.name}'s profile.`}
              >
                <Avatar uri={p.photo} initials={p.initials} size={44} />
                <View style={{ flex: 1 }}>
                  <Label numberOfLines={1}>{p.name}</Label>
                  {p.username ? (
                    <Body dim size={13} numberOfLines={1}>
                      @{p.username}
                    </Body>
                  ) : null}
                </View>
                <Icon name="chevron" size={16} stroke={color.faint} />
              </Press>
            </View>
          ))}
        </View>
      )}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  field: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: color.fill2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
  },
  // 16 or more, so the iPhone never zooms into the field
  input: { flex: 1, minHeight: 44, color: color.bone, fontFamily: font.body, fontSize: 16 },
  cancel: { minHeight: 44, minWidth: 44, paddingHorizontal: 8, justifyContent: "center", alignItems: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingHorizontal: 6 },
});
