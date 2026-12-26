import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { SEARCH_ALL_TITLE, SEARCH_EMPTY, SEARCH_FRIENDS_TITLE, SEARCH_NONE, SEARCH_PLACEHOLDER, SEARCH_SUGGESTED_TITLE, SUGGESTED_MAX, matchPeople, searchQuery } from "@shared/people-search";
import { initialsOf } from "@shared/tracker";
import { AddFriendPill } from "@/AddFriendPill";
import { SEARCH_MIN_CHARS, relationLabel, type Relation } from "@shared/discovery";
import { fmtDuration } from "@shared/time-trained";
import { OFFLINE_MESSAGE } from "@/api/client";
import { refreshFree, requestFriendById, useFriends, usePublicBoard, useSearch } from "@/api/free";
import { Avatar } from "@/Avatar";
import { FormScreen } from "@/FormScreen";
import { tick } from "@/feel";
import { noteFriendAnswer, seenRelation, useRequestedVersion } from "@/requested";
import { Body, Hairline, Icon, Label, Press, Skeleton } from "@/ui";
import { color, font } from "@/theme";

// SEARCH (Coach Yinka, Nov 30 2026 for friends, then Dec 7 2026: "players
// should be able to look up friends names and add by search"). Opened from
// the bar on Friends; the keyboard comes up at once.
//   - fewer than two letters: the player's own friends, matched on the phone
//     (lib/elite/people-search.ts), a tap opens a profile
//   - two letters or more: every findable player, from the server
//     (lib/elite/discovery.ts: friends first, never across a block, never a
//     player who switched discovery off, 20 at most), each with this week's
//     timed training and Add / Requested / Friends. Add sends a friend
//     request; the other player still accepts.
export default function Search() {
  const router = useRouter();
  const friends = useFriends();
  const [query, setQuery] = useState("");
  const typed = searchQuery(query).length >= SEARCH_MIN_CHARS;
  const found = useSearch(query);
  // an Add made on another screen shows here too
  useRequestedVersion();
  // a tap on Add changes that row at once; the server's answer stands after
  const [changed, setChanged] = useState<Record<string, Relation>>({});
  const [note, setNote] = useState<string | null>(null);
  const all = friends.data?.friends ?? [];
  const mine = matchPeople(all, query);

  async function add(id: string) {
    tick();
    setNote(null);
    setChanged((c) => ({ ...c, [id]: "requested" }));
    try {
      const res = await requestFriendById(id);
      if (res.ok) {
        setChanged((c) => ({ ...c, [id]: res.relation }));
        noteFriendAnswer(id, res.relation);
        setNote(res.line);
        void refreshFree();
      } else {
        setChanged((c) => ({ ...c, [id]: "add" }));
        setNote(res.error);
      }
    } catch {
      setChanged((c) => ({ ...c, [id]: "add" }));
      setNote(OFFLINE_MESSAGE);
    }
  }

  const open = (id: string) => router.push(`/player/${id}` as Href);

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

      {note ? (
        <Body dim size={13.5} style={{ marginTop: 12, paddingHorizontal: 6 }}>
          {note}
        </Body>
      ) : null}

      {typed ? (
        !found.data ? (
          found.isError || found.isPaused ? (
            <Body dim style={{ marginTop: 20, paddingHorizontal: 6 }}>
              {OFFLINE_MESSAGE}
            </Body>
          ) : (
            <View style={{ marginTop: 18, gap: 12 }}>
              <Skeleton height={56} />
              <Skeleton height={56} />
            </View>
          )
        ) : found.data.results.length === 0 ? (
          <Body dim style={{ marginTop: 20, paddingHorizontal: 6 }}>
            {SEARCH_NONE}
          </Body>
        ) : (
          <View style={{ marginTop: 14 }} accessibilityLabel={SEARCH_ALL_TITLE}>
            <Label dim size={13} style={{ marginLeft: 6, marginBottom: 4 }}>
              {SEARCH_ALL_TITLE}
            </Label>
            {found.data.results.map((p, i) => {
              const relation = changed[p.id] ?? seenRelation(p.id, p.relation, found.dataUpdatedAt);
              const label = relationLabel(relation);
              return (
                <View key={p.id}>
                  {i > 0 ? <Hairline /> : null}
                  <View style={styles.row}>
                    <Press
                      onPress={() => open(p.id)}
                      style={styles.who}
                      accessibilityRole="button"
                      accessibilityLabel={`${p.name}${p.username ? `, @${p.username}` : ""}, ${fmtDuration(p.weekMinutes)} this week. Open ${p.name}'s profile.`}
                    >
                      <Avatar uri={p.photo} initials={p.initials} size={44} />
                      <View style={{ flex: 1 }}>
                        <Label numberOfLines={1}>{p.name}</Label>
                        <Body dim size={13} numberOfLines={1}>
                          {[p.username ? `@${p.username}` : null, `${fmtDuration(p.weekMinutes)} this week`].filter(Boolean).join(" · ")}
                        </Body>
                      </View>
                    </Press>
                    {label ? (
                      <Press
                        disabled={relation !== "add"}
                        onPress={() => void add(p.id)}
                        style={[styles.add, relation === "add" ? styles.addOn : null]}
                        accessibilityRole="button"
                        accessibilityLabel={relation === "add" ? `Add ${p.name} as a friend` : `${p.name}: ${label}`}
                      >
                        <Label size={14} style={relation === "add" ? { color: color.black } : { color: color.dim }}>
                          {label}
                        </Label>
                      </Press>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        )
      ) : !friends.data ? (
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
      ) : all.length === 0 || mine.length === 0 ? (
        <Body dim style={{ marginTop: 20, paddingHorizontal: 6 }}>
          {SEARCH_EMPTY}
        </Body>
      ) : (
        <View style={{ marginTop: 14 }} accessibilityLabel={SEARCH_FRIENDS_TITLE}>
          <Label dim size={13} style={{ marginLeft: 6, marginBottom: 4 }}>
            {SEARCH_FRIENDS_TITLE}
          </Label>
          {mine.map((p, i) => (
            <View key={p.id}>
              {i > 0 ? <Hairline /> : null}
              <Press
                onPress={() => open(p.id)}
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
      {!typed ? <Suggested exclude={new Set(all.map((f) => f.id))} onOpen={open} onNote={setNote} /> : null}
    </FormScreen>
  );
}

// SUGGESTED (Coach Yinka, Dec 10 2026: "it needs to be easier to search ...
// feel more like Instagram and open"): before anything is typed, the players
// at the top of this week's public board who are not you or your friends
// yet, each one tap from their profile or a friend request.
function Suggested({ exclude, onOpen, onNote }: { exclude: ReadonlySet<string>; onOpen: (id: string) => void; onNote: (line: string) => void }) {
  const board = usePublicBoard();
  const rows = (board.data?.board ?? []).filter((r) => !r.me && !exclude.has(r.id)).slice(0, SUGGESTED_MAX);
  if (rows.length === 0) return null;
  return (
    <View style={{ marginTop: 22 }} accessibilityLabel={SEARCH_SUGGESTED_TITLE}>
      <Label dim size={13} style={{ marginLeft: 6, marginBottom: 4 }}>
        {SEARCH_SUGGESTED_TITLE}
      </Label>
      {rows.map((p, i) => (
        <View key={p.id}>
          {i > 0 ? <Hairline /> : null}
          <View style={styles.row}>
            <Press
              onPress={() => onOpen(p.id)}
              style={styles.who}
              accessibilityRole="button"
              accessibilityLabel={`${p.name}, ${p.time} this week. Open ${p.name}'s profile.`}
            >
              <Avatar uri={p.photo ?? null} initials={initialsOf(p.name)} size={44} />
              <View style={{ flex: 1 }}>
                <Label numberOfLines={1}>{p.name}</Label>
                <Body dim size={13} numberOfLines={1}>
                  {`${p.time} this week`}
                </Body>
              </View>
            </Press>
            <AddFriendPill id={p.id} first={p.name.split(" ")[0] ?? p.name} relation="add" onNote={onNote} />
          </View>
        </View>
      ))}
    </View>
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
  who: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64 },
  // the one action on a row: white when it is something to do (gold is for
  // what was earned, never a button), quiet once it is done
  add: { minHeight: 44, minWidth: 92, paddingHorizontal: 14, borderRadius: 22, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: color.line },
  addOn: { backgroundColor: color.bone, borderColor: color.bone },
});
