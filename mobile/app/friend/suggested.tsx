import { useState } from "react";
import { FlatList, RefreshControl, Share, StyleSheet, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AppSuggestion } from "@shared/app-contract";
import {
  ADD_ALL_MAX,
  ADD_FRIENDS_TITLE,
  FIND_CONTACTS,
  FIND_CONTACTS_LINE,
  FROM_CONTACTS,
  HIDE_SUGGESTION,
  MAY_KNOW,
  NO_CONTACT_MATCHES,
  SUGGESTIONS_EMPTY,
  SUGGESTIONS_END,
  TILE_CODE,
  TILE_CONTACTS,
  TILE_LINK,
  TILE_QR,
  addAllLabel,
} from "@shared/suggestions";
import { SEARCH_PLACEHOLDER } from "@shared/people-search";
import { OFFLINE_MESSAGE } from "@/api/client";
import { refreshFree, requestFriendById, useFeed } from "@/api/free";
import { hideSuggestion, markSuggestionRequested, refreshSuggestions } from "@/api/suggestions";
import { useSuggestionList } from "@/SuggestedRow";
import { AddFriendPill } from "@/AddFriendPill";
import { Avatar } from "@/Avatar";
import { markRequested, wasRequested } from "@/requested";
import { inviteShare } from "@/social-view";
import { useBelowClock } from "@/Screen";
import { tick } from "@/feel";
import { Body, Button, Hairline, Head, Icon, Label, Press, Skeleton, type IconName } from "@/ui";
import { color, font } from "@/theme";

// ADD FRIENDS (Coach Yinka, Dec 26 2026: "the add button at the top right is
// kinda ass ... not instagram level ... add creative fixes", and "the
// suggested list needs to be like infinite and easy to refresh"). The add
// button at the top of Friends and See all both open this one screen:
//   the search for any player
//   four round tiles: Contacts, Share link, QR code, Have a code?
//   From your contacts (players already on the app), with "Add all"
//   People you may know, a page at a time as the screen scrolls, and the
//   server's list goes on past the people in common (new players, everyone
//   training this week, everyone else), so it does not run dry
// Pull down reads it all again.
type Row =
  | { kind: "head"; title: string; addAll?: AppSuggestion[] }
  | { kind: "note"; text: string }
  | { kind: "ask" }
  | { kind: "person"; s: AppSuggestion; first: boolean };

function Tile({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} style={styles.tile} accessibilityRole="button" accessibilityLabel={label}>
      <View style={styles.tileRound}>
        <Icon name={icon} size={24} />
      </View>
      <Label size={12.5} numberOfLines={1} style={{ marginTop: 8 }}>
        {label}
      </Label>
    </Press>
  );
}

export default function AddFriends() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const belowClock = useBelowClock();
  const s = useSuggestionList();
  const f = useFeed().data;
  const [pulling, setPulling] = useState(false);
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const canAdd = (x: AppSuggestion) => x.relation === "add" && !wasRequested(x.id);
  async function addAll(list: AppSuggestion[]) {
    if (adding) return;
    tick();
    setAdding(true);
    setNote(null);
    for (const x of list.filter(canAdd).slice(0, ADD_ALL_MAX)) {
      try {
        const res = await requestFriendById(x.id);
        if (!res.ok) {
          setNote(res.error);
          break;
        }
        if (res.relation === "requested") markRequested(x.id);
        if (res.relation === "requested" || res.relation === "friends") markSuggestionRequested(x.id, res.relation);
      } catch {
        setNote(OFFLINE_MESSAGE);
        break;
      }
    }
    setAdding(false);
    void refreshFree();
  }
  async function pull() {
    setPulling(true);
    await Promise.all([refreshSuggestions(), refreshFree()]).catch(() => undefined);
    setPulling(false);
  }
  const share = () => {
    tick();
    if (f) void Share.share(inviteShare(f)).catch(() => undefined);
  };

  const rows: Row[] = [];
  const toAdd = s.fromContacts.filter(canAdd);
  rows.push({ kind: "head", title: FROM_CONTACTS, addAll: toAdd.length > 1 ? toAdd : undefined });
  if (!s.allowed) rows.push({ kind: "ask" });
  else if (s.contacts.isPending) rows.push({ kind: "note", text: "" });
  else if (s.fromContacts.length === 0) rows.push({ kind: "note", text: NO_CONTACT_MATCHES });
  else s.fromContacts.forEach((x, i) => rows.push({ kind: "person", s: x, first: i === 0 }));
  rows.push({ kind: "head", title: MAY_KNOW });
  if (s.list.isPending) rows.push({ kind: "note", text: "" });
  else if (s.list.isError && s.mayKnow.length === 0) rows.push({ kind: "note", text: OFFLINE_MESSAGE });
  else if (s.mayKnow.length === 0) rows.push({ kind: "note", text: SUGGESTIONS_EMPTY });
  else s.mayKnow.forEach((x, i) => rows.push({ kind: "person", s: x, first: i === 0 }));

  const atEnd = !s.list.isPending && !s.list.hasNextPage && s.mayKnow.length > 0;

  return (
    <View style={[{ flex: 1, backgroundColor: color.black }, belowClock]}>
      <FlatList
        data={rows}
        keyExtractor={(r, i) => (r.kind === "person" ? r.s.id : `${r.kind}-${i}`)}
        contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: insets.bottom + 40 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void pull()} tintColor={color.gold} />}
        onEndReachedThreshold={0.8}
        onEndReached={() => {
          if (s.list.hasNextPage && !s.list.isFetchingNextPage) void s.list.fetchNextPage();
        }}
        ListHeaderComponent={
          <View style={{ paddingTop: 8 }}>
            <Press onPress={() => router.back()} style={styles.back} accessibilityLabel="Back">
              <Icon name="back" />
            </Press>
            <Head size={36} style={{ marginTop: 6, marginLeft: 6 }}>
              {ADD_FRIENDS_TITLE}
            </Head>
            <Press onPress={() => router.push("/search")} style={styles.search} accessibilityRole="search" accessibilityLabel={SEARCH_PLACEHOLDER}>
              <Icon name="search" size={18} stroke={color.faint} />
              <Label size={15} style={{ color: color.faint }}>
                {SEARCH_PLACEHOLDER}
              </Label>
            </Press>
            <View style={styles.tiles}>
              <Tile icon="contacts" label={TILE_CONTACTS} onPress={() => router.push("/friend/contacts")} />
              <Tile icon="link" label={TILE_LINK} onPress={share} />
              <Tile icon="qr" label={TILE_QR} onPress={() => router.push("/friend/code")} />
              <Tile icon="hash" label={TILE_CODE} onPress={() => router.push("/friend/enter-code")} />
            </View>
            {note ? (
              <Body size={13.5} style={{ color: color.gold, marginTop: 14, marginLeft: 6 }}>
                {note}
              </Body>
            ) : null}
          </View>
        }
        ListFooterComponent={
          s.list.isFetchingNextPage ? (
            <Skeleton height={64} />
          ) : atEnd ? (
            <Body dim size={13.5} style={{ textAlign: "center", marginTop: 24 }}>
              {SUGGESTIONS_END}
            </Body>
          ) : undefined
        }
        renderItem={({ item }) => {
          if (item.kind === "head") {
            return (
              <View style={styles.headRow}>
                <Label dim size={13} style={{ flex: 1 }}>
                  {item.title}
                </Label>
                {item.addAll ? (
                  <Press onPress={() => void addAll(item.addAll!)} disabled={adding} style={styles.addAll} accessibilityRole="button">
                    <Label size={13.5} style={{ color: color.black, fontFamily: font.label }}>
                      {addAllLabel(item.addAll.length)}
                    </Label>
                  </Press>
                ) : null}
              </View>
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
                <AddFriendPill id={p.id} first={p.first} relation={p.relation} onNote={setNote} />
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
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 16,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: color.fill,
    borderWidth: 1,
    borderColor: color.line,
  },
  tiles: { flexDirection: "row", justifyContent: "space-between", marginTop: 20, paddingHorizontal: 4 },
  tile: { width: 76, alignItems: "center", minHeight: 44 },
  tileRound: { width: 60, height: 60, borderRadius: 30, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center" },
  headRow: { flexDirection: "row", alignItems: "center", marginTop: 24, marginBottom: 4, marginLeft: 6, minHeight: 44 },
  addAll: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: color.bone, justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", minHeight: 76, paddingLeft: 6 },
  who: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 72 },
  x: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginLeft: -8 },
});
