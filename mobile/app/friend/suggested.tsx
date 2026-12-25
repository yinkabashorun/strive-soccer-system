import { FlatList, StyleSheet, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AppSuggestion } from "@shared/app-contract";
import { FIND_CONTACTS, FIND_CONTACTS_LINE, FROM_CONTACTS, HIDE_SUGGESTION, MAY_KNOW, NO_CONTACT_MATCHES, SUGGESTED_TITLE, SUGGESTIONS_EMPTY } from "@shared/suggestions";
import { OFFLINE_MESSAGE } from "@/api/client";
import { hideSuggestion } from "@/api/suggestions";
import { useSuggestionList } from "@/SuggestedRow";
import { AddFriendPill } from "@/AddFriendPill";
import { Avatar } from "@/Avatar";
import { useBelowClock } from "@/Screen";
import { Body, Button, Hairline, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color } from "@/theme";

// SEE ALL (Suggested for you, 111): "From your contacts" first (players in
// the phone's contacts who already have the app), then "People you may
// know", more loading as the page is scrolled. Each row: the photo, the
// name, the gold reason, Add (then Requested), and the x that hides that
// player for good.
type Row = { kind: "head"; title: string } | { kind: "note"; text: string } | { kind: "ask" } | { kind: "person"; s: AppSuggestion; first: boolean };

export default function SuggestedAll() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const belowClock = useBelowClock();
  const s = useSuggestionList();

  const rows: Row[] = [{ kind: "head", title: FROM_CONTACTS }];
  if (!s.allowed) rows.push({ kind: "ask" });
  else if (s.contacts.isPending) rows.push({ kind: "note", text: "" });
  else if (s.fromContacts.length === 0) rows.push({ kind: "note", text: NO_CONTACT_MATCHES });
  else s.fromContacts.forEach((x, i) => rows.push({ kind: "person", s: x, first: i === 0 }));
  rows.push({ kind: "head", title: MAY_KNOW });
  if (s.list.isPending) rows.push({ kind: "note", text: "" });
  else if (s.list.isError && s.mayKnow.length === 0) rows.push({ kind: "note", text: OFFLINE_MESSAGE });
  else if (s.mayKnow.length === 0) rows.push({ kind: "note", text: SUGGESTIONS_EMPTY });
  else s.mayKnow.forEach((x, i) => rows.push({ kind: "person", s: x, first: i === 0 }));

  return (
    <View style={[{ flex: 1, backgroundColor: color.black }, belowClock]}>
      <FlatList
        data={rows}
        keyExtractor={(r, i) => (r.kind === "person" ? r.s.id : `${r.kind}-${i}`)}
        contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: insets.bottom + 40 }}
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (s.list.hasNextPage && !s.list.isFetchingNextPage) void s.list.fetchNextPage();
        }}
        ListHeaderComponent={
          <View style={{ paddingTop: 8 }}>
            <Press onPress={() => router.back()} style={styles.back} accessibilityLabel="Back">
              <Icon name="back" />
            </Press>
            <Head size={36} style={{ marginTop: 6, marginLeft: 6 }}>
              {SUGGESTED_TITLE}
            </Head>
          </View>
        }
        ListFooterComponent={s.list.isFetchingNextPage ? <Skeleton height={64} /> : undefined}
        renderItem={({ item }) => {
          if (item.kind === "head") {
            return (
              <Label dim size={13} style={{ marginLeft: 6, marginTop: 24, marginBottom: 4 }}>
                {item.title}
              </Label>
            );
          }
          if (item.kind === "note") {
            return item.text ? (
              <Body dim size={14} style={{ paddingHorizontal: 6, marginTop: 8 }}>
                {item.text}
              </Body>
            ) : (
              <Skeleton height={64} />
            );
          }
          if (item.kind === "ask") {
            return (
              <View style={{ paddingHorizontal: 6, marginTop: 6 }}>
                <Body dim size={14}>
                  {FIND_CONTACTS_LINE}
                </Body>
                <Button style={{ marginTop: 14 }} label={FIND_CONTACTS} onPress={() => void s.ask()} />
              </View>
            );
          }
          const p = item.s;
          return (
            <View>
              {item.first ? null : <Hairline />}
              <View style={styles.row}>
                <Press
                  onPress={() => router.push(`/player/${p.id}` as Href)}
                  style={styles.who}
                  accessibilityRole="button"
                  accessibilityLabel={`${p.name}, ${p.line}. Open ${p.first}'s profile.`}
                >
                  <Avatar uri={p.photo} initials={p.initials} size={52} />
                  <View style={{ flex: 1 }}>
                    <Label numberOfLines={1}>{p.name}</Label>
                    {p.username ? (
                      <Body dim size={12.5} numberOfLines={1}>
                        @{p.username}
                      </Body>
                    ) : null}
                    <Label size={12.5} numberOfLines={1} style={{ color: color.gold, marginTop: 2 }}>
                      {p.line}
                    </Label>
                  </View>
                </Press>
                <AddFriendPill id={p.id} first={p.first} relation={p.relation} />
                <Press onPress={() => void hideSuggestion(p.id)} style={styles.x} accessibilityRole="button" accessibilityLabel={`${HIDE_SUGGESTION} ${p.first}`}>
                  <Icon name="close" size={16} stroke={color.faint} />
                </Press>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  back: { width: 44, height: 44, justifyContent: "center", marginLeft: 6 },
  row: { flexDirection: "row", alignItems: "center", minHeight: 76, paddingLeft: 6 },
  who: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 72 },
  x: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginLeft: -8 },
});
