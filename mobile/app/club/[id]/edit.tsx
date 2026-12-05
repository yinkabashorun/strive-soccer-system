import { useEffect, useState } from "react";
import { Alert, StyleSheet, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CLUB_BACKDROP_WORDS,
  CLUB_EDIT_WORDS,
  CLUB_PHOTO_WORDS,
  clubBackdropOffered,
  clubImageWords,
  clubPhotoOffered,
  type ClubImageSlot,
} from "@shared/club-photo";
import { CLUB_NAME_MAX } from "@shared/tracker";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { refreshClubs, renameClub, useClub } from "@/api/clubs";
import { pickClubPhoto, removeClubPhoto, saveClubPhoto, sayCameraOff } from "@/club-photo";
import { Crest } from "@/Crest";
import { crestRing } from "@/club-view";
import { FormScreen } from "@/FormScreen";
import { choose } from "@/sheet";
import { Body, Button, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color, font } from "@/theme";

// Edit club (Coach Yinka, Dec 5 2026: "it should be easier to sort out your
// clubs profile and appearance as the capitain ... the club experience
// needs to be premium"): the captain's one place for how the club looks.
//   THE LOGO      big and round, as the club's page draws it; one tap to
//                 take or choose a square picture, or take it off
//   THE BACKDROP  a wide picture across the top of the club's page and its
//                 card; black without one (migration 100: the row is not
//                 shown until the server can keep one)
//   THE NAME      the club's name, and Save
// Each change is the server's to check again (the photo route and
// renameClub both check this is the club's captain). Anyone else who lands
// here is sent back.

// How long the phone's sheet is given to close before the camera or the
// photos are put on top of it: iOS refuses to show one screen while
// another is leaving.
const AFTER_SHEET_MS = 400;
const LOGO = 132;

export default function EditClub() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const club = useClub(id);
  const c = club.data;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // a picture just picked, shown at once while it is on its way
  const [picked, setPicked] = useState<{ logo: string | null; backdrop: string | null }>({ logo: null, backdrop: null });

  // Not this club's captain (or not any more): this screen is not theirs.
  const notCaptain = Boolean(c && (!c.captain || c.ended));
  useEffect(() => {
    if (notCaptain) router.back();
  }, [notCaptain, router]);

  async function act(key: string, run: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) {
    setError(null);
    setBusy(key);
    try {
      const res = await run();
      if (res.ok) {
        await refreshClubs();
        after?.();
      } else setError(res.error ?? "That didn't go through. Try again.");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    } finally {
      setBusy(null);
    }
  }

  if (!c || !c.captain || c.ended) {
    return (
      <FormScreen safeTop contentStyle={{ paddingTop: 8, paddingHorizontal: 20 }}>
        <Back onPress={() => router.back()} />
        {club.isError || club.isPaused ? (
          <View style={{ marginTop: 20 }}>
            <Body dim>{OFFLINE_MESSAGE}</Body>
            <Button quiet style={{ marginTop: 16 }} label="Try again" busy={club.isFetching} onPress={() => void club.refetch()} />
          </View>
        ) : (
          <Skeleton height={260} style={{ marginTop: 20 }} />
        )}
      </FormScreen>
    );
  }

  async function setImage(slot: ClubImageSlot, camera: boolean) {
    setError(null);
    const got = await pickClubPhoto(camera, slot);
    if (!got) return;
    if ("off" in got) return sayCameraOff();
    if ("failed" in got) return setError(got.failed);
    setPicked((p) => ({ ...p, [slot]: got.photo.uri }));
    await act(slot, () => saveClubPhoto(c!.id, got.photo, slot));
    setPicked((p) => ({ ...p, [slot]: null }));
  }
  const has = (slot: ClubImageSlot) => Boolean(slot === "logo" ? c.clubPhoto : c.clubBackdrop);
  const pick = (slot: ClubImageSlot) => {
    const words = clubImageWords(slot);
    choose({
      title: words.title,
      message: words.line,
      choices: [
        { label: CLUB_PHOTO_WORDS.take, run: () => void setTimeout(() => void setImage(slot, true), AFTER_SHEET_MS) },
        { label: CLUB_PHOTO_WORDS.choose, run: () => void setTimeout(() => void setImage(slot, false), AFTER_SHEET_MS) },
        ...(has(slot)
          ? [
              {
                label: words.remove,
                destructive: true,
                run: () =>
                  Alert.alert(words.removeAsk, words.removeBody, [
                    { text: "Cancel", style: "cancel" },
                    { text: words.remove, style: "destructive", onPress: () => void act(`${slot}-off`, () => removeClubPhoto(c.id, slot)) },
                  ]),
              },
            ]
          : []),
      ],
    });
  };

  const logo = picked.logo ?? c.clubPhoto ?? null;
  const backdrop = picked.backdrop ?? c.clubBackdrop ?? null;
  const logoBusy = busy === "logo" || busy === "logo-off";
  const backdropBusy = busy === "backdrop" || busy === "backdrop-off";
  const typed = name ?? c.name;
  const nameChanged = typed.trim() !== c.name && typed.trim().length > 0;

  return (
    <FormScreen safeTop contentStyle={{ paddingTop: 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 48 }}>
      <Back onPress={() => router.back()} />
      <Head size={40} style={{ marginTop: 8 }}>
        {CLUB_EDIT_WORDS.title}
      </Head>
      {error ? (
        <Body size={13.5} style={{ color: color.danger, marginTop: 12 }}>
          {error}
        </Body>
      ) : null}

      {/* The logo leads, the way the club's page leads with it. */}
      {clubPhotoOffered(c) ? (
        <View style={styles.logoBlock}>
          <Press
            onPress={logoBusy ? undefined : () => pick("logo")}
            accessibilityRole="button"
            accessibilityLabel={logo ? `${CLUB_EDIT_WORDS.changeLogo} of ${c.name}` : CLUB_EDIT_WORDS.addLogo}
          >
            <Crest club={c} size={LOGO} ring={crestRing(c.byCoach)} photo={logo} />
            <View style={styles.camera} pointerEvents="none">
              <Icon name="plus" size={18} stroke={color.black} />
            </View>
          </Press>
          <Button
            quiet
            label={busy === "logo" ? CLUB_PHOTO_WORDS.saving : logo ? CLUB_EDIT_WORDS.changeLogo : CLUB_EDIT_WORDS.addLogo}
            style={styles.small}
            disabled={logoBusy}
            onPress={() => pick("logo")}
          />
          <Body dim size={13} style={{ textAlign: "center", marginTop: 6 }}>
            {CLUB_EDIT_WORDS.logoHint}
          </Body>
        </View>
      ) : null}

      {/* The backdrop: a wide picture across the top of the club's page,
          black without one. Not offered until the server can keep one. */}
      {clubBackdropOffered(c) ? (
        <View style={{ marginTop: 28 }}>
          <Label dim size={13} style={styles.section}>
            {CLUB_BACKDROP_WORDS.row}
          </Label>
          <Press
            onPress={backdropBusy ? undefined : () => pick("backdrop")}
            style={styles.backdrop}
            accessibilityRole="button"
            accessibilityLabel={backdrop ? CLUB_BACKDROP_WORDS.change : CLUB_BACKDROP_WORDS.add}
          >
            {backdrop ? (
              <Image source={{ uri: backdrop }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} accessibilityLabel={`The backdrop of ${c.name}`} />
            ) : (
              <View style={styles.backdropEmpty}>
                <Icon name="plus" size={22} />
                <Body dim size={13.5} style={{ marginTop: 6, textAlign: "center", paddingHorizontal: 24 }}>
                  {CLUB_BACKDROP_WORDS.none}
                </Body>
              </View>
            )}
          </Press>
          <Button
            quiet
            label={busy === "backdrop" ? CLUB_BACKDROP_WORDS.saving : backdrop ? CLUB_BACKDROP_WORDS.change : CLUB_BACKDROP_WORDS.add}
            style={[styles.small, { alignSelf: "flex-start" }]}
            disabled={backdropBusy}
            onPress={() => pick("backdrop")}
          />
        </View>
      ) : null}

      <View style={{ marginTop: 28 }}>
        <Label dim size={13} style={styles.section}>
          {CLUB_EDIT_WORDS.name}
        </Label>
        <TextInput
          style={styles.input}
          value={typed}
          onChangeText={(t) => {
            setSaved(false);
            setName(t.slice(0, CLUB_NAME_MAX));
          }}
          maxLength={CLUB_NAME_MAX}
          placeholder={CLUB_EDIT_WORDS.name}
          placeholderTextColor={color.faint}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          accessibilityLabel={CLUB_EDIT_WORDS.name}
        />
        <Button
          style={{ marginTop: 12 }}
          label={saved ? CLUB_EDIT_WORDS.saved : CLUB_EDIT_WORDS.saveName}
          busy={busy === "rename"}
          disabled={!nameChanged}
          onPress={() =>
            void act("rename", () => renameClub(c.id, typed), () => {
              setName(null);
              setSaved(true);
            })
          }
        />
      </View>
    </FormScreen>
  );
}

function Back({ onPress }: { onPress: () => void }) {
  return (
    <Press onPress={onPress} style={{ width: 44, height: 44, justifyContent: "center" }} accessibilityLabel="Back">
      <Icon name="back" />
    </Press>
  );
}

const styles = StyleSheet.create({
  logoBlock: { alignItems: "center", marginTop: 22 },
  camera: {
    position: "absolute",
    right: 4,
    bottom: 4,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: color.bone,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: color.black,
  },
  small: { marginTop: 14, minHeight: 40, paddingHorizontal: 22, borderRadius: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.22)", alignSelf: "center" },
  section: { marginBottom: 8, marginLeft: 4 },
  backdrop: { height: 150, borderRadius: 18, overflow: "hidden", backgroundColor: color.black, borderWidth: 1, borderColor: color.line },
  backdropEmpty: { flex: 1, alignItems: "center", justifyContent: "center" },
  input: {
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: color.fill,
    borderWidth: 1,
    borderColor: color.line,
    paddingHorizontal: 16,
    color: color.bone,
    fontFamily: font.body,
    fontSize: 16,
  },
});
