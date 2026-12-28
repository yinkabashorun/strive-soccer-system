import { useMemo, useRef, useState } from "react";
import { Alert, Share, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CREW_INVITE_WORDS as W, INVITE_SEARCH_FROM, crewStatLine, matchesSearch, type InviteFriendRow } from "@shared/crew-invite";
import { clubCrestPhoto } from "@shared/club-photo";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { inviteFriendToCrew, refreshClubs, useClub, useCrewInviteList } from "@/api/clubs";
import { Avatar } from "@/Avatar";
import { Crest } from "@/Crest";
import { ScaledCrewCard } from "@/CrewInviteCard";
import { FormScreen } from "@/FormScreen";
import { shareCrewCard, type Shared } from "@/card-share";
import type { CardView } from "@/SessionCard";
import { tick } from "@/feel";
import { useInstagram } from "@/use-instagram";
import { Body, Button, Eyebrow, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color, font } from "@/theme";

// INVITE TO THE CREW (120, Coach Yinka Dec 28 2026: "make it 100x more
// aesthetic and Instagram level and simple, less friction to invite people
// to your crew"). One screen, three ways, the easiest first:
//   YOUR FRIENDS         every accepted friend, a big face and one pill:
//                        Invite (one push to the friend, who joins with one
//                        tap), Invited, or In the crew
//   SHARE TO YOUR STORY  the crew's story card (src/CrewInviteCard.tsx):
//                        to Instagram, or saved to Photos
//   SEND A LINK          the share sheet with the crew's link and code;
//                        anyone with it asks the captain, as before
// Any member of the crew opens it. Nothing is sent by opening it.
export default function CrewInvite() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const club = useClub(id);
  const list = useCrewInviteList(id);
  const c = club.data;
  const instagram = useInstagram();
  const cardRef = useRef<CardView | null>(null);
  const [q, setQ] = useState("");
  const [mine, setMine] = useState<Record<string, "invited" | "sending">>({});
  const [shared, setShared] = useState<Shared | null>(null);
  const [busy, setBusy] = useState<"story" | "save" | null>(null);

  const friends = list.data?.friends ?? [];
  const shown = useMemo(() => friends.filter((f) => matchesSearch(f.name, q)), [friends, q]);
  const canInvite = friends.some((f) => f.state === "invite");

  async function invite(f: InviteFriendRow) {
    if (!id) return;
    tick();
    setMine((m) => ({ ...m, [f.id]: "sending" }));
    try {
      const res = await inviteFriendToCrew(id, f.id);
      if (!res.ok) throw new ApiError(400, null, res.error ?? OFFLINE_MESSAGE);
      setMine((m) => ({ ...m, [f.id]: "invited" }));
    } catch (e) {
      setMine((m) => {
        const next = { ...m };
        delete next[f.id];
        return next;
      });
      Alert.alert("", e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }

  async function share(instagramToo: boolean) {
    if (!c) return;
    setBusy(instagramToo ? "story" : "save");
    const r = await shareCrewCard({ view: cardRef, key: `${c.id}:${c.membersCount}:${c.week.minutes}`, instagram: instagramToo });
    setShared(r);
    setBusy(null);
  }

  const faces = (c?.members ?? [])
    .slice()
    .sort((a, b) => Number(Boolean(b.photo)) - Number(Boolean(a.photo)))
    .map((m) => ({ id: m.id, initials: m.initials, photo: m.photo ?? null }));
  const stat = c ? crewStatLine(c.membersCount, c.week.minutes) : "";
  const cardH = Math.min(520, Math.round(height * 0.56));

  return (
    <FormScreen safeTop contentStyle={{ paddingTop: 4, paddingBottom: insets.bottom + 48 }}>
      <View style={styles.bar}>
        <Press onPress={() => router.back()} style={styles.close} accessibilityLabel="Close">
          <Icon name="close" />
        </Press>
      </View>

      {!c ? (
        <View style={{ padding: 20, gap: 14 }}>
          <Skeleton height={84} width={84} r={42} />
          <Skeleton height={40} />
          <Skeleton height={260} r={24} />
        </View>
      ) : (
        <>
          <View style={styles.head}>
            <Crest club={c} size={84} ring="gold" photo={clubCrestPhoto(c.clubPhoto)} />
            <Head size={30} numberOfLines={2} style={{ textAlign: "center", marginTop: 14 }}>
              {W.title}
            </Head>
            <Body dim size={14.5} style={{ textAlign: "center", marginTop: 4 }}>
              {c.name} · {stat}
            </Body>
          </View>

          {/* YOUR FRIENDS: the one tap */}
          <Eyebrow gold={false} style={styles.section}>
            {W.friendsEyebrow}
          </Eyebrow>
          {list.data && !list.data.available ? (
            <Body dim style={styles.note}>
              {W.notReady}
            </Body>
          ) : !list.data ? (
            <View style={{ marginHorizontal: 20, marginTop: 12, gap: 10 }}>
              <Skeleton height={56} />
              <Skeleton height={56} />
            </View>
          ) : friends.length === 0 ? (
            <Body dim style={styles.note}>
              {W.friendsNone}
            </Body>
          ) : (
            <>
              {friends.length >= INVITE_SEARCH_FROM ? (
                <View style={styles.searchBox}>
                  <Icon name="search" size={18} stroke={color.faint} />
                  <TextInput
                    style={styles.search}
                    placeholder={W.search}
                    placeholderTextColor={color.faint}
                    value={q}
                    onChangeText={setQ}
                    autoCorrect={false}
                    autoCapitalize="none"
                    clearButtonMode="while-editing"
                    accessibilityLabel={W.search}
                  />
                </View>
              ) : null}
              {!canInvite ? (
                <Body dim size={13.5} style={styles.note}>
                  {W.friendsAllIn}
                </Body>
              ) : null}
              <View style={{ marginTop: 6 }}>
                {shown.map((f) => (
                  <FriendRow key={f.id} f={f} mine={mine[f.id]} onInvite={() => void invite(f)} />
                ))}
              </View>
            </>
          )}

          {/* SHARE TO YOUR STORY */}
          <Eyebrow gold={false} style={styles.section}>
            {W.storyEyebrow}
          </Eyebrow>
          <View style={{ marginTop: 14 }}>
            <ScaledCrewCard
              height={cardH}
              maxWidth={width - 80}
              crew={{ id: c.id, name: c.name, photo: clubCrestPhoto(c.clubPhoto) ?? null }}
              faces={faces}
              stat={stat}
              link={c.share?.link ?? "https://thestriveapp.com/join"}
              cardRef={cardRef}
            />
          </View>
          <View style={styles.actions}>
            {instagram ? (
              <Button label={W.story} busy={busy === "story"} onPress={() => void share(true)} style={styles.big} />
            ) : null}
            <Button quiet label={W.save} icon={<Icon name="download" size={19} />} busy={busy === "save"} onPress={() => void share(false)} style={styles.big} />
            {shared === "saved" || shared === "already" ? (
              <View accessibilityLiveRegion="polite" style={styles.saved}>
                <Icon name="check" size={16} stroke={color.gold} />
                <Label size={13.5} style={{ color: color.gold }}>
                  {W.saved}
                </Label>
              </View>
            ) : shared === "refused" || shared === "failed" ? (
              <Body dim size={13} style={{ textAlign: "center" }}>
                {shared === "refused" ? "Photos is turned off for Strive Soccer. Turn it on in Settings." : "That didn't save. Try again."}
              </Body>
            ) : null}
          </View>

          {/* SEND A LINK: anyone with it asks the captain */}
          {c.share ? (
            <>
              <Eyebrow gold={false} style={styles.section}>
                {W.linkEyebrow}
              </Eyebrow>
              <Press onPress={() => void Share.share({ message: c.share!.text }).catch(() => undefined)} style={styles.linkRow} accessibilityRole="button" accessibilityLabel={W.link}>
                <View style={styles.linkIcon}>
                  <Icon name="link" size={20} />
                </View>
                <View style={{ flex: 1 }}>
                  <Label size={16}>{W.link}</Label>
                  <Body dim size={13} style={{ marginTop: 2 }}>
                    {W.linkLine}
                  </Body>
                </View>
                <Icon name="chevron" size={18} stroke={color.faint} />
              </Press>
            </>
          ) : null}
        </>
      )}
    </FormScreen>
  );
}

function FriendRow({ f, mine, onInvite }: { f: InviteFriendRow; mine?: "invited" | "sending"; onInvite: () => void }) {
  const state = mine === "invited" || mine === "sending" ? "invited" : f.state;
  const first = f.name.split(" ")[0];
  const label = state === "invite" ? W.invite : state === "invited" ? W.invited : W.inCrew;
  return (
    <View style={styles.row}>
      <Avatar uri={f.photo} initials={f.initials} size={52} lit={state !== "in"} />
      <Label size={16} numberOfLines={1} style={{ flex: 1, opacity: state === "in" ? 0.6 : 1 }}>
        {f.name}
      </Label>
      <Press
        disabled={state !== "invite"}
        onPress={onInvite}
        style={[styles.pill, state === "invite" ? styles.pillOn : null]}
        accessibilityRole="button"
        accessibilityLabel={state === "invite" ? `Invite ${first} to the crew` : `${first}: ${label}`}
      >
        {state === "invited" ? <Icon name="check" size={15} stroke={color.dim} /> : null}
        <Label size={14} style={{ color: state === "invite" ? color.black : color.dim }}>
          {label}
        </Label>
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", paddingHorizontal: 12 },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  head: { alignItems: "center", paddingHorizontal: 24, marginTop: 4 },
  section: { marginHorizontal: 20, marginTop: 32 },
  note: { marginHorizontal: 20, marginTop: 10 },
  searchBox: {
    marginHorizontal: 20,
    marginTop: 12,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: color.fill2,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  search: { flex: 1, minHeight: 46, color: color.bone, fontFamily: font.body, fontSize: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 70, paddingHorizontal: 20 },
  pill: {
    minHeight: 44,
    minWidth: 104,
    paddingHorizontal: 16,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
  },
  pillOn: { backgroundColor: color.bone, borderColor: color.bone },
  actions: { marginHorizontal: 20, marginTop: 18, gap: 10 },
  big: { minHeight: 54, borderRadius: 16 },
  saved: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 2 },
  linkRow: { flexDirection: "row", alignItems: "center", gap: 14, marginHorizontal: 14, marginTop: 10, padding: 14, borderRadius: 18, backgroundColor: color.fill },
  linkIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.fill2, alignItems: "center", justifyContent: "center" },
});
