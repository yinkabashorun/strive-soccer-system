import { useState } from "react";
import { Alert, Share, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { OFFICIAL_WORDS } from "@shared/official-teams";
import { TEAM_DRILLS_WORDS } from "@shared/team-drills";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { answerTeamRequest, endTeam, newTeamCode, refreshOfficial, removeTeamPlayer, useTeamManage } from "@/api/official";
import { Avatar } from "@/Avatar";
import { Crest } from "@/Crest";
import { FormScreen } from "@/FormScreen";
import { OrgLine } from "@/OfficialClubs";
import { BackButton, LinkCard } from "@/OfficialParts";
import { choose } from "@/sheet";
import { Body, Button, Eyebrow, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color, radius } from "@/theme";

// THE COACH'S TEAM (103): one screen to run the team. The main button sends
// the team link to the team chat. Then this week's pinned message, who is
// asking to join, the players, and the coach view of their training.
// The coach is never one of the players.
export default function TeamManage() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useTeamManage(id);
  const t = q.data;
  const [error, setError] = useState<string | null>(null);

  async function act(run: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) {
    setError(null);
    try {
      const res = await run();
      if (!res.ok) return setError(res.error ?? "That didn't go through. Try again.");
      await Promise.all([refreshOfficial(), q.refetch()]);
      after?.();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }

  const pad = { paddingTop: 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 40 };
  if (!t) {
    return (
      <FormScreen safeTop contentStyle={pad}>
        <BackButton onPress={() => router.back()} />
        {q.isError ? (
          <View style={{ marginTop: 20 }}>
            <Body dim>{OFFLINE_MESSAGE}</Body>
            <Button quiet style={{ marginTop: 16 }} label="Try again" onPress={() => void q.refetch()} />
          </View>
        ) : (
          <Skeleton height={260} style={{ marginTop: 20 }} />
        )}
      </FormScreen>
    );
  }

  const more = () =>
    choose({
      title: t.name,
      choices: [
        { label: "Make a new team link", run: () => void act(() => newTeamCode(t.id)) },
        {
          label: "End the team",
          destructive: true,
          run: () =>
            Alert.alert("End the team?", OFFICIAL_WORDS.removeTeamAsk, [
              { text: "Keep it", style: "cancel" },
              { text: "End it", style: "destructive", onPress: () => void act(() => endTeam(t.id), () => router.back()) },
            ]),
        },
      ],
    });

  return (
    <FormScreen safeTop contentStyle={pad}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <BackButton onPress={() => router.back()} />
        <Press onPress={more} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }} accessibilityLabel="More">
          <Label dim size={14}>
            More
          </Label>
        </Press>
      </View>
      <View style={{ alignItems: "center", marginTop: 10 }}>
        <Crest club={t.org} size={96} ring="gold" photo={t.org.crest} />
        <Head size={34} style={{ textAlign: "center", marginTop: 16 }}>
          {t.name}
        </Head>
        <OrgLine org={t.org} />
        {t.ageGroup ? (
          <Body dim size={13}>
            {t.ageGroup}
          </Body>
        ) : null}
      </View>

      <LinkCard title={OFFICIAL_WORDS.teamLinkTitle} link={t.share.link} />
      <Button style={{ marginTop: 16 }} label={OFFICIAL_WORDS.shareTeam} onPress={() => void Share.share({ message: t.share.text }).catch(() => undefined)} />
      {error ? (
        <Body size={13.5} style={{ color: color.danger, marginTop: 12 }}>
          {error}
        </Body>
      ) : null}

      <Press onPress={() => router.push(`/club/pin/${t.id}` as Href)} style={styles.row} accessibilityLabel={OFFICIAL_WORDS.pinTitle}>
        <View style={{ flex: 1 }}>
          <Label>{OFFICIAL_WORDS.pinTitle}</Label>
          <Body dim size={13} numberOfLines={2}>
            {t.message ? t.message.body : OFFICIAL_WORDS.messageNone}
          </Body>
        </View>
        <Icon name="chevron" />
      </Press>
      <Press onPress={() => router.push(`/club/team-drills/${t.id}` as Href)} style={styles.row} accessibilityLabel={TEAM_DRILLS_WORDS.coachRow}>
        <View style={{ flex: 1 }}>
          <Label>{TEAM_DRILLS_WORDS.coachRow}</Label>
          <Body dim size={13} numberOfLines={2}>
            {TEAM_DRILLS_WORDS.coachLine}
          </Body>
        </View>
        <Icon name="chevron" />
      </Press>
      <Press onPress={() => router.push(`/club/${t.id}/coach` as Href)} style={styles.row} accessibilityLabel={OFFICIAL_WORDS.coachView}>
        <Label style={{ flex: 1 }}>{OFFICIAL_WORDS.coachView}</Label>
        <Icon name="chevron" />
      </Press>

      {t.requests.length ? (
        <View style={{ marginTop: 24 }}>
          <Eyebrow>Asking to join</Eyebrow>
          {t.requests.map((r) => (
            <View key={r.id} style={styles.person}>
              <Avatar uri={null} initials={r.initials} size={40} />
              <Label style={{ flex: 1 }}>{r.name}</Label>
              <Press onPress={() => void act(() => answerTeamRequest(t.id, r.id, false))} style={styles.small} accessibilityLabel={`Decline ${r.name}`}>
                <Label dim size={14}>
                  Decline
                </Label>
              </Press>
              <Press onPress={() => void act(() => answerTeamRequest(t.id, r.id, true))} style={[styles.small, styles.letIn]} accessibilityLabel={`Let ${r.name} in`}>
                <Label size={14} style={{ color: color.black }}>
                  Let in
                </Label>
              </Press>
            </View>
          ))}
        </View>
      ) : null}

      <View style={{ marginTop: 24 }}>
        <Eyebrow gold={false}>{`${t.players.length} ${t.players.length === 1 ? "player" : "players"}`}</Eyebrow>
        {t.players.length === 0 ? (
          <Body dim style={{ marginTop: 8 }}>
            Share the team link. Your players show up here.
          </Body>
        ) : (
          t.players.map((p) => (
            <Press
              key={p.id}
              style={styles.person}
              onPress={() =>
                choose({
                  title: p.name,
                  choices: [{ label: `Take ${p.name} off the team`, destructive: true, run: () => void act(() => removeTeamPlayer(t.id, p.id)) }],
                })
              }
              accessibilityLabel={`${p.name}. Options.`}
            >
              <Avatar uri={p.photo} initials={p.initials} size={40} />
              <Label style={{ flex: 1 }}>{p.name}</Label>
            </Press>
          ))
        )}
      </View>
      <Body dim size={12.5} style={{ marginTop: 20 }}>
        {OFFICIAL_WORDS.coachNotMember}
      </Body>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  row: { marginTop: 12, minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.tile, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
  small: { minHeight: 44, minWidth: 64, paddingHorizontal: 12, alignItems: "center", justifyContent: "center", borderRadius: radius.chip },
  letIn: { backgroundColor: color.bone },
  person: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line },
});
