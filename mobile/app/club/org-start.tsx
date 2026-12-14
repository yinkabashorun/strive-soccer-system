import { useState } from "react";
import { Share, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { OFFICIAL_WORDS, type AppOfficialAnswer } from "@shared/official-teams";
import { CLUB_NAME_MAX } from "@shared/tracker";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { refreshOfficial, saveOrgCrest, startOrg } from "@/api/official";
import { pickClubPhoto, sayCameraOff } from "@/club-photo";
import { FormScreen } from "@/FormScreen";
import { LabeledField } from "@/LabeledField";
import { BackButton, CodeCard, CreatedHero, StepHead, StepLine, officialInput } from "@/OfficialParts";
import { Body, Button } from "@/ui";
import { color } from "@/theme";

// START YOUR CLUB (the club director, 103): one screen for the name, then
// the moment it exists: the crest springs in inside the gold ring, the club
// code lands big in the metal gold, and one button sends it to the coaches.
// An optional crest from the phone's photos; until then, the club's letters.
export default function OrgStart() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<AppOfficialAnswer | null>(null);
  const [crest, setCrest] = useState<string | null>(null);

  async function start() {
    setError(null);
    setBusy(true);
    try {
      const res = await startOrg(name);
      if (res.ok && res.id && res.code) {
        await refreshOfficial();
        setMade(res);
      } else setError(res.error ?? "That didn't go through. Try again.");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    } finally {
      setBusy(false);
    }
  }

  async function addCrest() {
    if (!made?.id) return;
    const got = await pickClubPhoto(false, "logo");
    if (!got) return;
    if ("off" in got) return sayCameraOff();
    if ("failed" in got) return setError(got.failed);
    setCrest(got.photo.uri);
    try {
      const res = await saveOrgCrest(made.id, got.photo);
      if (!res.ok) setError(res.error ?? "That didn't go through. Try again.");
      await refreshOfficial();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }

  const pad = { paddingTop: 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 40 };

  if (made?.id && made.code) {
    const clubName = made.org?.name ?? name.trim();
    return (
      <FormScreen safeTop contentStyle={pad}>
        <BackButton onPress={() => router.back()} />
        <StepLine step={2} of={2} />
        <CreatedHero club={{ id: made.id, name: clubName }} crest={crest} eyebrow={OFFICIAL_WORDS.orgReady} name={clubName} under={OFFICIAL_WORDS.orgCodeLine}>
          <CodeCard label={OFFICIAL_WORDS.orgCodeLabel} code={made.code} />
        </CreatedHero>
        {error ? (
          <Body size={13.5} style={{ color: color.danger, marginTop: 14 }}>
            {error}
          </Body>
        ) : null}
        <Button style={{ marginTop: 22 }} label={OFFICIAL_WORDS.sendCoaches} onPress={() => void Share.share({ message: made.share?.text ?? made.code! }).catch(() => undefined)} />
        <Button quiet style={{ marginTop: 10 }} label={crest ? OFFICIAL_WORDS.changeCrest : OFFICIAL_WORDS.addCrest} onPress={() => void addCrest()} />
        <Button quiet style={{ marginTop: 10 }} label={OFFICIAL_WORDS.openClub} onPress={() => router.replace(`/club/org/${made.id}` as Href)} />
      </FormScreen>
    );
  }

  return (
    <FormScreen
      safeTop
      contentStyle={pad}
      footer={
        <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
          {error ? (
            <Body size={13.5} style={{ color: color.danger, marginBottom: 10 }}>
              {error}
            </Body>
          ) : null}
          <Button label={OFFICIAL_WORDS.orgStartTitle} busy={busy} disabled={!name.trim()} onPress={() => void start()} />
        </View>
      }
    >
      <BackButton onPress={() => router.back()} />
      <StepLine step={1} of={2} />
      <StepHead title={OFFICIAL_WORDS.orgStartTitle} line={OFFICIAL_WORDS.orgStartBody} />
      <LabeledField
        label={OFFICIAL_WORDS.orgNameLabel}
        style={{ marginTop: 24 }}
        inputStyle={officialInput}
        value={name}
        onChangeText={(t) => setName(t.slice(0, CLUB_NAME_MAX))}
        maxLength={CLUB_NAME_MAX}
        placeholder={OFFICIAL_WORDS.orgNamePlaceholder}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
      />
    </FormScreen>
  );
}
