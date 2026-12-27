import { Share, StyleSheet, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { type AppCoachTeam, type AppDirectedOrg } from "@shared/official-teams";
import { CLUB_OFFER_WORDS as W, type AppOrgDashboard, type AppOrgTeamRow, type Award, type NeedRow } from "@shared/club-offer";
import { Crest } from "@/Crest";
import { openInSafari } from "@/links";
import { Body, Button, Card, Eyebrow, Head, Icon, Label, Press } from "@/ui";
import { color, radius } from "@/theme";

// THE DIRECTOR'S VIEW, the Organization tab (Coach Yinka, Dec 27 2026: "Fix
// the club directors view to make more sense and more practical"). Top to
// bottom, each part only when it has something: the club and its plan with
// one button, this week in three numbers, what needs the director (three
// rows at most, each one tap to fix), the teams, getting teams on, last
// week's Monday awards, the money. Never names a player who didn't train.
// Every word is the shared file's (lib/elite/club-offer.ts).
export function OrgDirector({ d, named = true }: { d: AppDirectedOrg; named?: boolean }) {
  const router = useRouter();
  const v = d.dashboard;
  const share = () => void Share.share({ message: d.share.text }).catch(() => undefined);
  const upgrade = () => v?.upgradeUrl && void openInSafari(v.upgradeUrl).catch(() => undefined);
  const fix = (n: NeedRow) => {
    if (n.action === "coach_link") share();
    else if (n.action === "drills" && n.teamId) router.push(`/club/team-drills/${n.teamId}` as Href);
    else upgrade();
  };
  return (
    <View style={{ gap: 14 }}>
      {/* 1. the club, its plan, one button */}
      <Card style={styles.card}>
        <View style={styles.head}>
          <Crest club={d} size={64} ring="gold" photo={d.crest} />
          <View style={{ flex: 1 }}>
            {/* the page's title is the name when there is one organization */}
            {named ? (
              <Head size={24} numberOfLines={2}>
                {d.name}
              </Head>
            ) : (
              <Eyebrow>{W.plan}</Eyebrow>
            )}
            {v ? (
              <Body dim={named} size={named ? 13.5 : 16}>
                {v.planLine}
              </Body>
            ) : null}
          </View>
        </View>
        {v?.button ? <Button style={{ marginTop: 14 }} label={v.button.label} onPress={upgrade} /> : null}
      </Card>

      {/* 2. this week, three numbers */}
      {v && v.week.teams ? (
        <View style={styles.numbers} accessible accessibilityLabel={`This week: ${v.week.trainedLine} ${W.playersTrained}, ${v.week.time} ${W.hoursTrained}, ${v.week.drillsLine} ${W.drillsSet}.`}>
          <Number big={v.week.trainedLine} small={W.playersTrained} />
          <Number big={v.week.time} small={W.hoursTrained} />
          <Number big={v.week.drillsLine} small={W.drillsSet} />
        </View>
      ) : null}

      {/* 3. needs you */}
      {v && v.needs.length ? (
        <View style={{ gap: 8 }}>
          <Eyebrow style={{ marginHorizontal: 20 }}>{W.needsYou}</Eyebrow>
          {v.needs.map((n) => (
            <Press key={n.key} onPress={() => fix(n)} style={styles.row} accessibilityLabel={n.line}>
              <Label size={14} style={{ flex: 1 }}>
                {n.line}
              </Label>
              <Icon name="chevron" />
            </Press>
          ))}
        </View>
      ) : null}

      {/* 4. the teams */}
      {v && v.teams.length ? (
        <View style={{ gap: 8 }}>
          <Eyebrow style={{ marginHorizontal: 20 }}>{W.teams}</Eyebrow>
          {v.teams.map((t) => (
            <TeamRow key={t.id} t={t} onPress={() => router.push(`/club/team-drills/${t.id}` as Href)} />
          ))}
        </View>
      ) : (
        <Body dim size={13.5} style={{ marginHorizontal: 20 }}>
          {W.noTeams}
        </Body>
      )}

      {/* 5. get teams on */}
      <Card style={styles.card}>
        <Eyebrow>{W.addTeam}</Eyebrow>
        <Body dim size={13} style={{ marginTop: 4 }}>
          {W.addTeamLine}
        </Body>
        <View style={styles.codeRow}>
          <View style={{ flex: 1 }} accessible accessibilityLabel={`${W.orgCode} ${d.code.split("").join(" ")}`}>
            <Label dim size={12}>
              {W.orgCode}
            </Label>
            <Head size={24} numberOfLines={1}>
              {d.code}
            </Head>
          </View>
          <Button quiet style={{ paddingHorizontal: 18 }} label={W.shareCode} onPress={share} />
        </View>
      </Card>

      {/* 6. last week's Monday awards */}
      {v && v.awards.length ? <Awards rows={v.awards} /> : null}

      {/* 7. the money (the director only) */}
      {v?.money ? (
        <Card style={styles.card}>
          <Eyebrow gold={false}>{W.money}</Eyebrow>
          <Head size={22} style={{ marginTop: 6 }}>
            {v.money.line}
          </Head>
          {v.money.detail ? (
            <Body dim size={13.5} style={{ marginTop: 6 }}>
              {v.money.detail}
            </Body>
          ) : null}
        </Card>
      ) : null}
    </View>
  );
}

// A coach who is not the director: only the teams they coach, each with
// this week's numbers. A tap opens the team, where the week's drills are.
export function CoachTeams({ teams }: { teams: AppCoachTeam[] }) {
  const router = useRouter();
  return (
    <View style={{ gap: 8 }}>
      <Eyebrow style={{ marginHorizontal: 20 }}>Your teams</Eyebrow>
      {teams.map((t) =>
        t.facts ? (
          <TeamRow key={t.id} t={t.facts} onPress={() => router.push(`/club/team/${t.id}` as Href)} />
        ) : (
          <Press key={t.id} onPress={() => router.push(`/club/team/${t.id}` as Href)} style={styles.row} accessibilityLabel={`${t.name}. ${t.players} players.`}>
            <Label style={{ flex: 1 }}>{t.name}</Label>
            <Icon name="chevron" />
          </Press>
        )
      )}
      {teams.some((t) => t.waiting) ? (
        <Body dim size={13} style={{ marginHorizontal: 20 }}>
          {teams.filter((t) => t.waiting).map((t) => `${t.waiting} asking to join ${t.name}`).join(". ")}
        </Body>
      ) : null}
    </View>
  );
}

export function Awards({ rows }: { rows: { teamId: string; team: string; awards: Award[] }[] }) {
  return (
    <Card style={styles.card}>
      <Eyebrow>{W.awards}</Eyebrow>
      <Body dim size={13} style={{ marginTop: 4 }}>
        {W.awardsLine}
      </Body>
      {rows.map((r) => (
        <View key={r.teamId} style={{ marginTop: 12 }}>
          {rows.length > 1 ? <Label size={14}>{r.team}</Label> : null}
          {r.awards.map((a) => (
            <View key={a.kind} style={styles.award} accessible accessibilityLabel={`${a.title}: ${a.winners.map((w) => w.name).join(", ")}. ${a.line}.`}>
              <Label size={13.5} style={{ color: color.gold, width: 130 }}>
                {a.title}
              </Label>
              <Body size={13.5} style={{ flex: 1 }} numberOfLines={2}>
                {a.winners.map((w) => w.name).join(", ")}
              </Body>
            </View>
          ))}
        </View>
      ))}
    </Card>
  );
}

function TeamRow({ t, onPress }: { t: AppOrgTeamRow; onPress: () => void }) {
  return (
    <Press onPress={onPress} style={styles.team} accessibilityLabel={`${t.name}. ${t.line}. ${t.trainedLine}. ${t.drillsLine}.`}>
      <View style={{ flex: 1 }}>
        <Label numberOfLines={1}>{t.name}</Label>
        <Body dim size={12.5}>
          {t.line}
        </Body>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Label size={13.5}>{t.trainedLine}</Label>
        <Body dim size={12}>
          {t.drillsLine}
        </Body>
      </View>
      <Icon name="chevron" />
    </Press>
  );
}

function Number({ big, small }: { big: string; small: string }) {
  return (
    <View style={styles.number}>
      <Head size={24}>{big}</Head>
      <Body dim size={11.5} style={{ textAlign: "center" }}>
        {small}
      </Body>
    </View>
  );
}

export function dashboardOf(d: AppDirectedOrg): AppOrgDashboard | null {
  return d.dashboard ?? null;
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 14, padding: 18 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  numbers: { marginHorizontal: 14, flexDirection: "row", gap: 8 },
  number: { flex: 1, alignItems: "center", paddingVertical: 12, paddingHorizontal: 6, borderRadius: radius.tile, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
  row: { marginHorizontal: 14, minHeight: 52, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderRadius: radius.tile, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
  team: { marginHorizontal: 14, minHeight: 60, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderRadius: radius.tile, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
  codeRow: { flexDirection: "row", alignItems: "center", gap: 12, justifyContent: "space-between", marginTop: 12 },
  award: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 },
});
