import { useState } from "react";
import { Alert, Share, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { OFFICIAL_WORDS, orgWeekTitle } from "@shared/official-teams";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { newOrgCode, refreshOfficial, removeOrgTeam, renameOrg, saveOrgCrest, useOfficial } from "@/api/official";
import { pickClubPhoto, sayCameraOff } from "@/club-photo";
import { Crest } from "@/Crest";
import { FormScreen } from "@/FormScreen";
import { BackButton, CodeCard } from "@/OfficialParts";
import { choose } from "@/sheet";
import { Body, Button, Eyebrow, Head, Label, Press, Skeleton } from "@/ui";
import { color, radius } from "@/theme";

// THE DIRECTOR'S CLUB (103): the club code, big, and one button that sends
// it to the coaches. Then the club's teams, its weekly race once a second
// team joins, and what a verified club earns. More: the crest, the name, a
// new code. Each change is the server's to check again.
export default function OrgScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOfficial();
  const d = q.data?.directing.find((x) => x.id === id);
  const [error, setError] = useState<string | null>(null);

  async function act(run: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    try {
      const res = await run();
      if (!res.ok) setError(res.error ?? "That didn't go through. Try again.");
      await refreshOfficial();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }

  const pad = { paddingTop: 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 40 };
  if (!d) {
    return (
      <FormScreen safeTop contentStyle={pad}>
        <BackButton onPress={() => router.back()} />
        {q.isError ? <Body dim style={{ marginTop: 20 }}>{OFFLINE_MESSAGE}</Body> : <Skeleton height={260} style={{ marginTop: 20 }} />}
      </FormScreen>
    );
  }

  const crest = async () => {
    const got = await pickClubPhoto(false, "logo");
    if (!got) return;
    if ("off" in got) return sayCameraOff();
    if ("failed" in got) return setError(got.failed);
    await act(() => saveOrgCrest(d.id, got.photo));
  };
  const more = () =>
    choose({
      title: d.name,
      choices: [
        { label: d.crest ? OFFICIAL_WORDS.changeCrest : OFFICIAL_WORDS.addCrest, run: () => void crest() },
        {
          label: "Rename the organization",
          run: () => Alert.prompt("Rename the organization", undefined, (name) => void act(() => renameOrg(d.id, name)), "plain-text", d.name),
        },
        {
          label: OFFICIAL_WORDS.newCode,
          run: () =>
            Alert.alert(OFFICIAL_WORDS.newCode, OFFICIAL_WORDS.newCodeAsk, [
              { text: "Keep this one", style: "cancel" },
              { text: "Make a new code", onPress: () => void act(() => newOrgCode(d.id)) },
            ]),
        },
      ],
    });

  return (
    <FormScreen safeTop contentStyle={pad}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <BackButton onPress={() => router.back()} />
        <Press onPress={more} style={{ minWidth: 44, height: 44, alignItems: "center", justifyContent: "center" }} accessibilityLabel="More">
          <Label dim size={14}>
            More
          </Label>
        </Press>
      </View>
      <View style={{ alignItems: "center", marginTop: 10 }}>
        <Crest club={d} size={110} ring="gold" photo={d.crest} />
        <Head size={36} style={{ textAlign: "center", marginTop: 16 }}>
          {d.name}
        </Head>
        <Body dim size={13}>
          {d.verified ? OFFICIAL_WORDS.verified : OFFICIAL_WORDS.orgNotVerified}
        </Body>
      </View>
      <CodeCard label={OFFICIAL_WORDS.orgCodeLabel} code={d.code} />
      <Body dim size={13.5} style={{ marginTop: 10, textAlign: "center" }}>
        {OFFICIAL_WORDS.orgCodeLine}
      </Body>
      <Button style={{ marginTop: 18 }} label={OFFICIAL_WORDS.sendCoaches} onPress={() => void Share.share({ message: d.share.text }).catch(() => undefined)} />
      {error ? (
        <Body size={13.5} style={{ color: color.danger, marginTop: 12 }}>
          {error}
        </Body>
      ) : null}

      <View style={{ marginTop: 26 }}>
        <Eyebrow>{orgWeekTitle(d.name)}</Eyebrow>
        <Body dim size={13.5} style={{ marginTop: 6 }}>
          {d.competition.line}
        </Body>
        {d.teams.length === 0 ? (
          <Body dim style={{ marginTop: 10 }}>
            {OFFICIAL_WORDS.noTeamsYet}
          </Body>
        ) : (
          (d.competition.on ? d.competition.rows : d.teams.map((t, i) => ({ ...t, place: i + 1, time: "" }))).map((t) => {
            const team = d.teams.find((x) => x.id === t.id);
            return (
              <Press
                key={t.id}
                style={styles.row}
                onPress={() =>
                  choose({
                    title: t.name,
                    choices: [
                      {
                        label: OFFICIAL_WORDS.removeTeam,
                        destructive: true,
                        run: () =>
                          Alert.alert(OFFICIAL_WORDS.removeTeam, OFFICIAL_WORDS.removeTeamAsk, [
                            { text: "Keep it", style: "cancel" },
                            { text: "Remove", style: "destructive", onPress: () => void act(() => removeOrgTeam(d.id, t.id)) },
                          ]),
                      },
                    ],
                  })
                }
                accessibilityLabel={`${t.name}. ${team?.players ?? 0} players.${t.time ? ` ${t.time} per player` : ""}`}
              >
                {d.competition.on ? (
                  <Head size={18} style={{ width: 26, color: color.dim }}>
                    {String(t.place)}
                  </Head>
                ) : null}
                <View style={{ flex: 1 }}>
                  <Label numberOfLines={1}>{t.name}</Label>
                  <Body dim size={12.5}>{`${team?.players ?? 0} players${team?.ageGroup ? ` · ${team.ageGroup}` : ""}`}</Body>
                </View>
                {t.time ? <Label size={14}>{`${t.time} per player`}</Label> : null}
              </Press>
            );
          })
        )}
      </View>
      <Body dim size={12.5} style={{ marginTop: 22 }}>
        {d.earnsLine}
      </Body>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 58, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line, borderRadius: radius.chip },
});
