import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import type { AppSuggestion } from "@shared/app-contract";
import { FIND_CONTACTS, FIND_CONTACTS_LINE, HIDE_SUGGESTION, SEE_ALL, SUGGESTED_TITLE, SUGGESTION_ROW_MAX, suggestionPlace, type RowPlace } from "@shared/suggestions";
import { refreshSuggestions, hideSuggestion, markSuggestionsSeen, useContactSuggestions, useSuggestions } from "@/api/suggestions";
import { askAndMatch, contactsAllowed } from "@/contact-match";
import { prefsNow, usePrefs } from "@/prefs";
import { AddFriendPill } from "@/AddFriendPill";
import { Avatar } from "@/Avatar";
import { tick } from "@/feel";
import { Body, Icon, Label, Press } from "@/ui";
import { color, font } from "@/theme";

// SUGGESTED FOR YOU (111, lib/elite/suggestions.ts): who to add, best first.
// Contacts already on the app lead, then the rest of the ranked list. One
// list for the row on Friends and the See all page.
export function useSuggestionList() {
  const [p] = usePrefs();
  const [allowed, setAllowed] = useState(p.contactsMatched);
  // contacts already allowed (the invite screen asked before): matched on
  // their own, no tap needed
  useEffect(() => {
    if (p.contactsMatched) return setAllowed(true);
    void contactsAllowed().then((ok) => ok && setAllowed(true));
  }, [p.contactsMatched]);
  const list = useSuggestions();
  const contacts = useContactSuggestions(allowed);
  const hidden = useMemo(() => new Set(p.suggestionsHidden), [p.suggestionsHidden]);
  const fromContacts = (contacts.data?.items ?? []).filter((x) => !hidden.has(x.id));
  const contactIds = new Set(fromContacts.map((x) => x.id));
  // one card per player even if two pages ever overlap
  const seenIds = new Set<string>(contactIds);
  const mayKnow = (list.data?.pages ?? [])
    .flatMap((pg) => pg.items)
    .filter((x) => {
      if (hidden.has(x.id) || seenIds.has(x.id)) return false;
      seenIds.add(x.id);
      return true;
    });
  const available = list.data?.pages[0]?.available ?? false;
  async function ask() {
    tick();
    if (await askAndMatch()) {
      setAllowed(true);
      void refreshSuggestions();
    }
  }
  const fetchedAt = Math.min(list.dataUpdatedAt || 0, allowed ? contacts.dataUpdatedAt || 0 : Infinity);
  return { list, contacts, fromContacts, mayKnow, available, allowed, contactsDone: allowed && contacts.isSuccess, ask, fetchedAt };
}

const CARD_W = 158;

// One suggestion: the photo big, the name, the @username, the gold reason,
// Add (then Requested), and the x that hides this player for good.
export function SuggestionCard({ s, onHide, fetchedAt = 0 }: { s: AppSuggestion; onHide: (id: string) => void; fetchedAt?: number }) {
  const router = useRouter();
  return (
    <View style={styles.card}>
      <Press
        onPress={() => onHide(s.id)}
        style={styles.x}
        accessibilityRole="button"
        accessibilityLabel={`${HIDE_SUGGESTION} ${s.first}`}
      >
        <Icon name="close" size={16} stroke={color.faint} />
      </Press>
      <Press onPress={() => router.push(`/player/${s.id}` as Href)} style={styles.who} accessibilityRole="button" accessibilityLabel={`${s.name}, ${s.line}. Open ${s.first}'s profile.`}>
        <Avatar uri={s.photo} initials={s.initials} size={92} />
        <Label size={15} numberOfLines={1} style={{ marginTop: 12 }}>
          {s.name}
        </Label>
        {s.username ? (
          <Body dim size={12.5} numberOfLines={1} style={{ marginTop: 2 }}>
            @{s.username}
          </Body>
        ) : null}
        <Label size={12.5} numberOfLines={2} style={styles.reason}>
          {s.line}
        </Label>
      </Press>
      <AddFriendPill id={s.id} first={s.first} relation={s.relation} fetchedAt={fetchedAt} wide />
    </View>
  );
}

// The ask, once: contacts are read only after this tap.
function ContactsCard({ onAsk }: { onAsk: () => void }) {
  return (
    <Press onPress={onAsk} style={[styles.card, styles.ask]} accessibilityRole="button" accessibilityLabel={`${FIND_CONTACTS}. ${FIND_CONTACTS_LINE}`}>
      <View style={styles.askIcon}>
        <Icon name="addFriend" size={30} />
      </View>
      <Label size={15} style={{ textAlign: "center", marginTop: 12 }}>
        {FIND_CONTACTS}
      </Label>
      <Body dim size={12.5} style={{ textAlign: "center", marginTop: 6 }}>
        {FIND_CONTACTS_LINE}
      </Body>
    </Press>
  );
}

// The swipe row on Friends: "Suggested for you" and See all. Where it sits
// is one rule (lib/elite/suggestions.ts suggestionPlace): fewer than 5
// friends, always under Start training ("top"); 5 or more, between the feed's
// posts ("feed") and only when someone in it is new to this phone. The
// Friends tab draws it in both places; each draws only when it is its place.
export function SuggestedRow({ slot, friendCount, style }: { slot: RowPlace; friendCount: number; style?: object }) {
  const router = useRouter();
  const s = useSuggestionList();
  // who this phone had already shown when the tab opened (kept for the
  // visit, so the row does not vanish the moment it is marked seen)
  const seenAtOpen = useRef<Set<string> | null>(null);
  if (seenAtOpen.current === null) seenAtOpen.current = new Set(prefsNow().suggestionsSeen);
  const items = [...s.fromContacts, ...s.mayKnow].slice(0, SUGGESTION_ROW_MAX);
  const unseen = items.filter((x) => !seenAtOpen.current!.has(x.id)).length;
  // the ask for contacts is something to show while it is not answered, but
  // never "new": with 5+ friends the row needs a new player in it
  const shown = items.length + (s.allowed ? 0 : 1);
  const place = s.available ? suggestionPlace(friendCount, shown, unseen) : "none";
  const visible = place === slot;
  const ids = visible ? items.map((x) => x.id).join(",") : "";
  useEffect(() => {
    if (ids) markSuggestionsSeen(ids.split(","));
  }, [ids]);
  if (!visible) return null;
  return (
    <View style={[{ marginTop: 22 }, style]}>
      <View style={styles.head}>
        <Label size={17} style={{ fontFamily: font.label }}>
          {SUGGESTED_TITLE}
        </Label>
        <Press onPress={() => router.push("/friend/suggested" as Href)} style={styles.seeAll} accessibilityRole="link" accessibilityLabel={SEE_ALL}>
          <Label size={14} style={{ color: color.gold }}>
            {SEE_ALL}
          </Label>
        </Press>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityLabel={SUGGESTED_TITLE}>
        {!s.allowed ? <ContactsCard onAsk={() => void s.ask()} /> : null}
        {items.map((x) => (
          <SuggestionCard key={x.id} s={x} fetchedAt={s.fetchedAt} onHide={(id) => void hideSuggestion(id)} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 20, paddingRight: 8 },
  seeAll: { minHeight: 44, paddingHorizontal: 12, justifyContent: "center" },
  row: { paddingHorizontal: 14, gap: 10, paddingTop: 6 },
  card: {
    width: CARD_W,
    borderRadius: 24,
    backgroundColor: color.fill,
    borderWidth: 1,
    borderColor: color.line,
    paddingTop: 20,
    paddingBottom: 14,
    paddingHorizontal: 12,
    alignItems: "center",
  },
  who: { alignItems: "center", alignSelf: "stretch", marginBottom: 12 },
  reason: { color: color.gold, textAlign: "center", marginTop: 6, minHeight: 32 },
  x: { position: "absolute", top: 0, right: 0, width: 44, height: 44, alignItems: "center", justifyContent: "center", zIndex: 2 },
  ask: { justifyContent: "center" },
  askIcon: { width: 92, height: 92, borderRadius: 46, backgroundColor: color.fill2, alignItems: "center", justifyContent: "center" },
});
