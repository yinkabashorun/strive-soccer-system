import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  INVITED_BODY,
  INVITED_CODE,
  INVITED_DONE,
  INVITED_PICK,
  INVITED_PLACEHOLDER,
  INVITED_SKIP,
  INVITED_SKIP_SHORT,
  INVITED_TITLE,
} from "@shared/free-door";
import { searchQuery } from "@shared/people-search";
import { SEARCH_MIN_CHARS } from "@shared/discovery";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { nameInviter, refreshFree, useSearch } from "@/api/free";
import { Avatar } from "@/Avatar";
import { FormScreen } from "@/FormScreen";
import { tick } from "@/feel";
import { Body, Button, Hairline, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color, font } from "@/theme";

// WHO INVITED YOU? (Coach Yinka, Dec 12 2026: "How can we make it so the
// players actually get credited", lib/elite/free-door.ts). Asked once, on
// its own screen, the first time Friends opens in a new player's first days
// (app/(free)/friends.tsx). The player searches the friend by name or
// @username and taps "Invited me": a friend request, and the friend gets the
// credit for bringing them in. A player who has the code from the invite
// pastes it on the code screen (long-press, Paste: no clipboard permission
// asked). Skip (in the corner and at the bottom) closes it for good on this
// phone. Done or Skip goes on to inviting friends from contacts
// (app/friend/contacts.tsx?first=1), which has its own Skip.
export default function Invited() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const typed = searchQuery(query).length >= SEARCH_MIN_CHARS;
  const found = useSearch(query);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // on to inviting friends from contacts, with Skip in its corner; the
  // contacts page goes back to Friends (this screen is replaced, not stacked)
  const leave = () => {
    void refreshFree();
    router.replace("/friend/contacts?first=1");
  };

  async function pick(id: string) {
    tick();
    setError(null);
    setBusy(id);
    try {
      const res = await nameInviter(id);
      if (res.ok) setDone(res.line);
      else setError(res.error);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    } finally {
      setBusy(null);
    }
  }

  if (done) {
    return (
      <FormScreen safeTop contentStyle={{ paddingHorizontal: 24, paddingTop: 40, paddingBottom: insets.bottom + 40 }}>
        <Head size={34}>{done}</Head>
        <Body dim style={{ marginTop: 10 }}>
          Once your friend accepts, you see each other's training.
        </Body>
        <Button style={{ marginTop: 28 }} label={INVITED_DONE} onPress={leave} />
      </FormScreen>
    );
  }

  return (
    <FormScreen safeTop contentStyle={{ paddingHorizontal: 14, paddingBottom: insets.bottom + 32 }}>
      <Press onPress={leave} style={styles.skip} accessibilityLabel={INVITED_SKIP_SHORT}>
        <Label size={15}>{INVITED_SKIP_SHORT}</Label>
      </Press>
      <View style={{ paddingHorizontal: 10, paddingTop: 4 }}>
        <Head size={34}>{INVITED_TITLE}</Head>
        <Body dim style={{ marginTop: 8 }}>
          {INVITED_BODY}
        </Body>
      </View>

      <View style={[styles.field, { marginTop: 20 }]}>
        <View style={{ width: 18, flexShrink: 0 }}>
          <Icon name="search" size={18} stroke={color.faint} />
        </View>
        <TextInput
          style={styles.input}
          value={query}
          onChangeText={setQuery}
          placeholder={INVITED_PLACEHOLDER}
          placeholderTextColor={color.faint}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="off"
          textContentType="none"
          returnKeyType="search"
          accessibilityLabel={INVITED_PLACEHOLDER}
        />
      </View>

      {error ? (
        <Body size={13.5} style={{ marginTop: 12, paddingHorizontal: 10, color: color.danger }}>
          {error}
        </Body>
      ) : null}

      {typed ? (
        !found.data ? (
          found.isError || found.isPaused ? (
            <Body dim style={{ marginTop: 20, paddingHorizontal: 10 }}>
              {OFFLINE_MESSAGE}
            </Body>
          ) : (
            <View style={{ marginTop: 18, gap: 12 }}>
              <Skeleton height={56} />
              <Skeleton height={56} />
            </View>
          )
        ) : found.data.results.length === 0 ? (
          <Body dim style={{ marginTop: 20, paddingHorizontal: 10 }}>
            No player by that name yet. Check the spelling, or paste the code from your invite.
          </Body>
        ) : (
          <View style={{ marginTop: 14 }}>
            {found.data.results.map((p, i) => (
              <View key={p.id}>
                {i > 0 ? <Hairline /> : null}
                <View style={styles.row}>
                  <Avatar uri={p.photo} initials={p.initials} size={44} />
                  <View style={{ flex: 1 }}>
                    <Label numberOfLines={1}>{p.name}</Label>
                    {p.username ? (
                      <Body dim size={13} numberOfLines={1}>
                        @{p.username}
                      </Body>
                    ) : null}
                  </View>
                  <Press
                    disabled={busy !== null}
                    onPress={() => void pick(p.id)}
                    style={styles.pick}
                    accessibilityRole="button"
                    accessibilityLabel={`${p.name} invited me`}
                  >
                    <Label size={14} style={{ color: color.black }}>
                      {busy === p.id ? "..." : INVITED_PICK}
                    </Label>
                  </Press>
                </View>
              </View>
            ))}
          </View>
        )
      ) : null}

      <View style={{ marginTop: 28, gap: 10 }}>
        <Button quiet label={INVITED_CODE} onPress={() => router.replace("/friend/enter-code")} />
        <Button quiet label={INVITED_SKIP} onPress={leave} />
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  field: {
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
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingHorizontal: 6 },
  skip: { alignSelf: "flex-end", minHeight: 44, minWidth: 44, paddingHorizontal: 10, justifyContent: "center", alignItems: "center" },
  pick: { minHeight: 44, minWidth: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: color.bone, alignItems: "center", justifyContent: "center" },
});
