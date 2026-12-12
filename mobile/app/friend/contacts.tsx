import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Share, StyleSheet, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Contacts from "expo-contacts/legacy";
import * as SMS from "expo-sms";
import {
  CONTACTS_ALLOW,
  CONTACTS_ASK_BODY,
  CONTACTS_ASK_TITLE,
  CONTACTS_BODY,
  CONTACTS_DONE,
  CONTACTS_INVITE,
  CONTACTS_INVITED,
  CONTACTS_MORE,
  CONTACTS_NONE,
  CONTACTS_OFF,
  CONTACTS_PICK_ONE,
  CONTACTS_PRIVATE,
  CONTACTS_SEARCH,
  CONTACTS_SEARCH_MORE,
  CONTACTS_SKIP,
  CONTACTS_TITLE,
  contactRows,
  searchContacts,
  type InviteContact,
} from "@shared/contact-invite";
import { FIXTURES } from "@/config";
import { useFeed } from "@/api/free";
import { fixtureContacts } from "@/api/fixtures";
import { useBelowClock } from "@/Screen";
import { FormScreen } from "@/FormScreen";
import { openHome } from "@/go-home";
import { tick } from "@/feel";
import { Body, Button, Head, Icon, Label, Press } from "@/ui";
import { color, font } from "@/theme";

// INVITE FROM CONTACTS (lib/elite/contact-invite.ts). The player's contacts
// are read HERE, on the phone, and never leave it: nothing on this screen
// calls our server except reading the player's own invite text (the feed
// they already have). Invite opens Messages to that one person with the
// player's link and code written in; the player sends it themselves. A
// player who says no to contacts can still pick one contact at a time
// (the iPhone's own picker, which needs no permission).
type Stage = "loading" | "ask" | "off" | "list";

export default function InviteContacts() {
  const router = useRouter();
  // ?first=1: opened right after "Who invited you?" in a new player's first
  // run (app/friend/invited.tsx). Skip in the corner instead of Back; Done
  // once a friend is invited. Either way back to Friends.
  const first = useLocalSearchParams<{ first?: string }>().first === "1";
  const insets = useSafeAreaInsets();
  const belowClock = useBelowClock();
  const feed = useFeed();
  const f = feed.data;
  const text = f ? (f.inviteText ?? f.invite) : null;
  const [stage, setStage] = useState<Stage>("loading");
  const [limited, setLimited] = useState(false);
  const [rows, setRows] = useState<InviteContact[]>([]);
  const [q, setQ] = useState("");
  const [invited, setInvited] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    if (FIXTURES) {
      setRows(contactRows(fixtureContacts()));
      return setStage("list");
    }
    try {
      const { data } = await Contacts.getContactsAsync({
        fields: [Contacts.Fields.Name, Contacts.Fields.FirstName, Contacts.Fields.LastName, Contacts.Fields.PhoneNumbers],
      });
      setRows(contactRows(data));
      setStage("list");
    } catch {
      setStage("off");
    }
  }, []);

  // where permission stands when the screen opens: asked already, or not
  useEffect(() => {
    if (FIXTURES) return void load();
    void Contacts.getPermissionsAsync()
      .then((p) => {
        setLimited(p.accessPrivileges === "limited");
        if (p.granted) return load();
        setStage(p.canAskAgain ? "ask" : "off");
      })
      .catch(() => setStage("ask"));
  }, [load]);

  async function allow() {
    try {
      const p = await Contacts.requestPermissionsAsync();
      setLimited(p.accessPrivileges === "limited");
      if (p.granted) await load();
      else setStage("off");
    } catch {
      setStage("off");
    }
  }

  // iOS 18: a player who shared only some contacts can add more
  async function more() {
    try {
      await Contacts.presentAccessPickerAsync();
      await load();
    } catch {
      /* closed: the list stays as it was */
    }
  }

  async function invite(c: InviteContact) {
    if (!text) return;
    tick();
    try {
      if (await SMS.isAvailableAsync()) {
        const res = await SMS.sendSMSAsync([c.phone], text);
        if (res.result !== "cancelled") setInvited((s) => new Set(s).add(c.id));
        return;
      }
      // no Messages on this phone (or the simulator): the share sheet
      const res = await Share.share({ message: text });
      if (res.action === Share.sharedAction) setInvited((s) => new Set(s).add(c.id));
    } catch {
      /* nothing was sent */
    }
  }

  // one contact, picked in the iPhone's own picker: no permission asked
  async function pickOne() {
    try {
      const picked = await Contacts.presentContactPickerAsync();
      const row = picked ? contactRows([picked])[0] : null;
      if (row) await invite(row);
    } catch {
      /* closed */
    }
  }

  const leave = () => {
    if (router.canGoBack()) router.back();
    else openHome(router);
  };

  const shown = useMemo(() => searchContacts(rows, q), [rows, q]);

  const top = (
    <View style={{ paddingHorizontal: 20 }}>
      {first ? (
        <Press onPress={leave} style={{ minHeight: 44, alignSelf: "flex-end", justifyContent: "center", paddingHorizontal: 4 }} accessibilityLabel={invited.size > 0 ? CONTACTS_DONE : CONTACTS_SKIP}>
          <Label size={15}>{invited.size > 0 ? CONTACTS_DONE : CONTACTS_SKIP}</Label>
        </Press>
      ) : (
        <Press onPress={() => router.back()} style={{ width: 44, height: 44, justifyContent: "center" }} accessibilityLabel="Back">
          <Icon name="back" />
        </Press>
      )}
      <Head size={36} style={{ marginTop: 8 }}>
        {stage === "list" ? CONTACTS_TITLE : CONTACTS_ASK_TITLE}
      </Head>
    </View>
  );

  if (stage === "loading" || !f) {
    return (
      <View style={[styles.page, belowClock]}>
        {top}
        <ActivityIndicator color={color.bone} style={{ marginTop: 40 }} />
      </View>
    );
  }

  if (stage !== "list") {
    return (
      <View style={[styles.page, belowClock, { paddingBottom: insets.bottom + 24 }]}>
        {top}
        <View style={{ paddingHorizontal: 20 }}>
          <Body dim style={{ marginTop: 12 }}>
            {stage === "ask" ? CONTACTS_ASK_BODY : CONTACTS_OFF}
          </Body>
          {stage === "ask" ? (
            <Button style={{ marginTop: 24 }} label={CONTACTS_ALLOW} onPress={() => void allow()} />
          ) : (
            <Button style={{ marginTop: 24 }} label="Open Settings" onPress={() => void Linking.openSettings()} />
          )}
          <Button style={{ marginTop: 12 }} quiet label={CONTACTS_PICK_ONE} onPress={() => void pickOne()} />
        </View>
      </View>
    );
  }

  // the first 200 by name; the search finds the rest (a phone can hold
  // thousands, and a page of thousands is slow to draw)
  const listed = shown.slice(0, LIST_MAX);
  return (
    <FormScreen safeTop contentStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 40 }}>
      {top}
      <View style={{ paddingHorizontal: 20 }}>
        <Body dim style={{ marginTop: 8 }}>
          {CONTACTS_BODY}
        </Body>
        <Body dim size={13} style={{ marginTop: 6 }}>
          {CONTACTS_PRIVATE}
        </Body>
        <TextInput
          style={styles.search}
          placeholder={CONTACTS_SEARCH}
          placeholderTextColor={color.faint}
          value={q}
          onChangeText={setQ}
          autoCorrect={false}
          clearButtonMode="while-editing"
          accessibilityLabel={CONTACTS_SEARCH}
        />
        {limited ? (
          <Press onPress={() => void more()} style={styles.more} accessibilityRole="button">
            <Label size={14} style={{ color: color.gold }}>
              {CONTACTS_MORE}
            </Label>
          </Press>
        ) : null}
      </View>
      <View style={{ marginTop: 8 }}>
        {listed.length === 0 ? (
          <Body dim style={{ marginTop: 24, paddingHorizontal: 20 }}>
            {CONTACTS_NONE}
          </Body>
        ) : (
          listed.map((item) => {
            const done = invited.has(item.id);
            return (
              <View key={item.id} style={styles.row}>
                <View style={styles.initial}>
                  <Label size={15}>{item.name.slice(0, 1).toUpperCase()}</Label>
                </View>
                <Label size={16} numberOfLines={1} style={{ flex: 1 }}>
                  {item.name}
                </Label>
                <Press
                  onPress={() => void invite(item)}
                  disabled={done}
                  style={[styles.invite, done ? styles.invited : null]}
                  accessibilityLabel={done ? `${item.name}, ${CONTACTS_INVITED}` : `${CONTACTS_INVITE} ${item.name}`}
                >
                  <Label size={14} style={{ color: done ? color.dim : color.black }}>
                    {done ? CONTACTS_INVITED : CONTACTS_INVITE}
                  </Label>
                </Press>
              </View>
            );
          })
        )}
        {shown.length > LIST_MAX ? (
          <Body dim size={13} style={{ marginTop: 16, paddingHorizontal: 20 }}>
            {CONTACTS_SEARCH_MORE}
          </Body>
        ) : null}
      </View>
    </FormScreen>
  );
}

const LIST_MAX = 200;

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.black },
  search: {
    marginTop: 16,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: color.fill,
    borderWidth: 1,
    borderColor: color.line,
    paddingHorizontal: 14,
    color: color.bone,
    fontFamily: font.body,
    fontSize: 16,
  },
  more: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", marginTop: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: color.line },
  initial: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.fill2, alignItems: "center", justifyContent: "center" },
  invite: { minHeight: 44, minWidth: 80, paddingHorizontal: 16, borderRadius: 18, backgroundColor: color.bone, alignItems: "center", justifyContent: "center" },
  invited: { backgroundColor: "transparent", borderWidth: 1, borderColor: color.line },
});
