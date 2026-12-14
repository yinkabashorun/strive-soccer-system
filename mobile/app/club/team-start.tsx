import { useState } from "react";
import { Share, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AGE_GROUP_MAX, OFFICIAL_WORDS, orgCodeFrom, type AppOfficialAnswer, type OfficialOrgFace } from "@shared/official-teams";
import { CLUB_NAME_MAX } from "@shared/tracker";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { lookupOrg, refreshOfficial, startTeamWith } from "@/api/official";
import { Crest } from "@/Crest";
import { FormScreen } from "@/FormScreen";
import { LabeledField } from "@/LabeledField";
import { OrgLine } from "@/OfficialClubs";
import { BackButton, CreatedHero, LinkCard, StepHead, StepLine, officialInput } from "@/OfficialParts";
import { Body, Button } from "@/ui";
import { color } from "@/theme";

// START A TEAM (a coach, 103): three screens, one job each.
//   1 the club code (filled in when the coach link opened the app with it)
//   2 the club's crest and name, then the team's name and age group
//   3 the moment it exists: the club's crest, the team's name landing under
//     it, and the team link with one button to share it in the team chat
export default function TeamStart() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ org?: string }>();
  const [code, setCode] = useState(typeof params.org === "string" ? params.org.toUpperCase() : "");
  const [org, setOrg] = useState<OfficialOrgFace | null>(null);
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<AppOfficialAnswer | null>(null);

  async function run(fn: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    } finally {
      setBusy(false);
    }
  }

  const find = () =>
    run(async () => {
      const typed = orgCodeFrom(code);
      if (!typed) return setError(OFFICIAL_WORDS.orgCodeNeeded);
      const res = await lookupOrg(typed);
      if (res.ok && res.org) {
        setCode(typed);
        setOrg(res.org);
      } else setError(res.error ?? OFFICIAL_WORDS.orgCodeNone);
    });

  const make = () =>
    run(async () => {
      const res = await startTeamWith(code, name, age);
      if (res.ok && res.id) {
        await refreshOfficial();
        setMade(res);
      } else setError(res.error ?? "That didn't go through. Try again.");
    });

  const pad = { paddingTop: 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 40 };
  const errorLine = error ? (
    <Body size={13.5} style={{ color: color.danger, marginBottom: 10 }}>
      {error}
    </Body>
  ) : null;

  if (made?.id && org) {
    const teamName = name.trim().replace(/\s+/g, " ");
    return (
      <FormScreen safeTop contentStyle={pad}>
        <BackButton onPress={() => router.back()} />
        <StepLine step={3} of={3} />
        <CreatedHero club={org} crest={org.crest} eyebrow={OFFICIAL_WORDS.teamReady} name={teamName} under={OFFICIAL_WORDS.teamMade}>
          {made.share ? <LinkCard title={OFFICIAL_WORDS.teamLinkTitle} link={made.share.link} /> : null}
        </CreatedHero>
        <Button style={{ marginTop: 22 }} label={OFFICIAL_WORDS.shareTeam} onPress={() => void Share.share({ message: made.share?.text ?? "" }).catch(() => undefined)} />
        <Button quiet style={{ marginTop: 10 }} label={OFFICIAL_WORDS.openTeam} onPress={() => router.replace(`/club/team/${made.id}` as Href)} />
      </FormScreen>
    );
  }

  if (org) {
    return (
      <FormScreen
        safeTop
        contentStyle={pad}
        footer={
          <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
            {errorLine}
            <Button label={OFFICIAL_WORDS.teamStartTitle} busy={busy} disabled={!name.trim()} onPress={() => void make()} />
          </View>
        }
      >
        <BackButton onPress={() => setOrg(null)} />
        <StepLine step={2} of={3} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 18 }}>
          <Crest club={org} size={52} ring="gold" photo={org.crest} />
          <OrgLine org={org} />
        </View>
        <StepHead title={OFFICIAL_WORDS.teamNameTitle} line={OFFICIAL_WORDS.teamNameLine} />
        <LabeledField
          label={OFFICIAL_WORDS.teamNameLabel}
          style={{ marginTop: 24 }}
          inputStyle={officialInput}
          value={name}
          onChangeText={(t) => setName(t.slice(0, CLUB_NAME_MAX))}
          maxLength={CLUB_NAME_MAX}
          placeholder={OFFICIAL_WORDS.teamNamePlaceholder}
          autoCapitalize="words"
          autoCorrect={false}
        />
        <LabeledField
          label={OFFICIAL_WORDS.ageLabel}
          style={{ marginTop: 18 }}
          inputStyle={officialInput}
          value={age}
          onChangeText={(t) => setAge(t.slice(0, AGE_GROUP_MAX))}
          maxLength={AGE_GROUP_MAX}
          placeholder={OFFICIAL_WORDS.agePlaceholder}
          autoCapitalize="characters"
          autoCorrect={false}
          returnKeyType="done"
        />
      </FormScreen>
    );
  }

  return (
    <FormScreen
      safeTop
      contentStyle={pad}
      footer={
        <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
          {errorLine}
          <Button label={OFFICIAL_WORDS.next} busy={busy} disabled={!code.trim()} onPress={() => void find()} />
        </View>
      }
    >
      <BackButton onPress={() => router.back()} />
      <StepLine step={1} of={3} />
      <StepHead title={OFFICIAL_WORDS.teamStartTitle} line={OFFICIAL_WORDS.teamStartBody} />
      <LabeledField
        label={OFFICIAL_WORDS.orgCodeLabel}
        style={{ marginTop: 24 }}
        inputStyle={[officialInput, { letterSpacing: 3 }]}
        value={code}
        onChangeText={(t) => setCode(t.toUpperCase().slice(0, 80))}
        placeholder="XXXXXXXX"
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="next"
        onSubmitEditing={() => void find()}
      />
      <Body dim size={13} style={{ marginTop: 12 }}>
        {OFFICIAL_WORDS.teamCodeLine}
      </Body>
    </FormScreen>
  );
}
