import { Share, StyleSheet, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { OFFICIAL_WORDS, type AppOfficial, type AppTeamCard, type OfficialCompetition, type OfficialMessage, type OfficialOrgFace } from "@shared/official-teams";
import { Crest } from "@/Crest";
import { SplitBar } from "@/ClubMotion";
import { MetalText } from "@/MetalText";
import { Body, Button, Card, Eyebrow, Head, Icon, Label, Press } from "@/ui";
import { color, radius } from "@/theme";

// THE OFFICIAL SIDE of the Clubs tab (103): a player's own team and their
// club's weekly race, the teams this account coaches, and the clubs it
// directs. One job a card. Gold only for what was earned and the club code
// the director hands out. No selling.
export function OfficialClubs({ o }: { o: AppOfficial }) {
  const router = useRouter();
  const go = (path: string) => router.push(path as Href);
  const nothing = !o.team && !o.coaching.length && !o.directing.length;
  return (
    <View style={{ gap: 16, marginTop: 16 }}>
      <Body dim size={13.5} style={{ marginHorizontal: 20 }}>
        {OFFICIAL_WORDS.officialLine}
      </Body>

      {o.team ? <TeamCard team={o.team} onPress={() => go(`/club/${o.team!.id}`)} /> : null}
      {o.club ? <ClubRace face={o.club} competition={o.club.competition} share={o.club.coachShare.text} /> : null}

      {o.coaching.length ? (
        <View style={{ gap: 10 }}>
          <Eyebrow style={{ marginHorizontal: 20 }}>Your teams</Eyebrow>
          {o.coaching.map((t) => (
            <Press key={t.id} onPress={() => go(`/club/team/${t.id}`)} style={styles.row} accessibilityLabel={`${t.name}. ${t.players} players. Opens your team.`}>
              <Crest club={{ id: t.org.id, name: t.org.name }} size={48} ring="gold" photo={t.org.crest} />
              <View style={{ flex: 1 }}>
                <Label numberOfLines={2}>{t.name}</Label>
                <Body dim size={13}>
                  {`${t.players} ${t.players === 1 ? "player" : "players"}${t.waiting ? ` · ${t.waiting} asking to join` : ""}`}
                </Body>
                <Body dim size={12.5}>
                  {t.messageSet ? OFFICIAL_WORDS.messageSet : OFFICIAL_WORDS.messageNone}
                </Body>
              </View>
              <Icon name="chevron" />
            </Press>
          ))}
        </View>
      ) : null}

      {o.directing.length ? (
        <View style={{ gap: 10 }}>
          <Eyebrow style={{ marginHorizontal: 20 }}>Your clubs</Eyebrow>
          {o.directing.map((d) => (
            <Press key={d.id} onPress={() => go(`/club/org/${d.id}`)} style={styles.row} accessibilityLabel={`${d.name}. Club code ${d.code}. Opens your club.`}>
              <Crest club={d} size={48} ring="gold" photo={d.crest} />
              <View style={{ flex: 1 }}>
                <Label numberOfLines={2}>{d.name}</Label>
                <Body dim size={13}>
                  {`${d.teams.length} ${d.teams.length === 1 ? "team" : "teams"} · Club code ${d.code}`}
                </Body>
              </View>
              <Icon name="chevron" />
            </Press>
          ))}
        </View>
      ) : null}

      {nothing ? (
        <Card style={{ marginHorizontal: 14, paddingVertical: 26, paddingHorizontal: 22 }}>
          <Head size={26} style={{ textAlign: "center" }}>
            {OFFICIAL_WORDS.emptyTitle}
          </Head>
          <Body dim style={{ textAlign: "center", marginTop: 10 }}>
            {OFFICIAL_WORDS.emptyBody}
          </Body>
        </Card>
      ) : null}

      <View style={{ marginHorizontal: 14, gap: 10 }}>
        {o.canStartTeam ? <Button quiet label={OFFICIAL_WORDS.startTeam} onPress={() => go("/club/team-start")} /> : null}
        {o.canStartOrg ? <Button quiet label={OFFICIAL_WORDS.startOrg} onPress={() => go("/club/org-start")} /> : null}
      </View>
    </View>
  );
}

export function OrgLine({ org }: { org: OfficialOrgFace }) {
  return (
    <Body dim size={13}>
      {org.verified ? `${org.name} · ${OFFICIAL_WORDS.verified}` : org.name}
    </Body>
  );
}

// The coach's pinned message: at the top of the team all week.
export function PinnedMessage({ m, onReport }: { m: OfficialMessage; onReport?: () => void }) {
  return (
    <View style={styles.pin} accessible accessibilityLabel={`${m.header}. ${m.body}${m.progress ? `. ${m.progress.line}` : ""}`}>
      <Eyebrow>{m.header}</Eyebrow>
      <Body style={{ marginTop: 8 }}>{m.body}</Body>
      {m.progress ? (
        <View style={{ marginTop: 12 }}>
          <SplitBar share={m.progress.share} />
          <Body dim size={12.5} style={{ marginTop: 6 }}>
            {m.progress.line}
          </Body>
        </View>
      ) : null}
      {onReport ? (
        <Press onPress={onReport} style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }} accessibilityLabel={OFFICIAL_WORDS.reportMessage}>
          <Label dim size={12.5}>
            {OFFICIAL_WORDS.reportMessage}
          </Label>
        </Press>
      ) : null}
    </View>
  );
}

function TeamCard({ team, onPress }: { team: AppTeamCard; onPress: () => void }) {
  return (
    <Press onPress={onPress} style={styles.card} accessibilityLabel={`${team.name}. ${team.org.name}. ${team.weekTime} trained this week. Opens your team.`}>
      <Eyebrow>Your team</Eyebrow>
      <View style={styles.head}>
        <Crest club={{ id: team.org.id, name: team.org.name }} size={60} ring="gold" photo={team.org.crest} />
        <View style={{ flex: 1 }}>
          <Head size={24} numberOfLines={2}>
            {team.name}
          </Head>
          <OrgLine org={team.org} />
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Head size={26}>{team.weekTime}</Head>
          <Body dim size={12.5}>
            this week
          </Body>
        </View>
      </View>
      {team.message ? <View style={{ marginTop: 14 }}><PinnedMessage m={team.message} /></View> : null}
      {team.place ? (
        <Label size={13.5} style={{ marginTop: 12 }}>
          {team.place}
        </Label>
      ) : null}
    </Press>
  );
}

function ClubRace({ face, competition, share }: { face: OfficialOrgFace; competition: OfficialCompetition; share: string }) {
  return (
    <Card style={{ marginHorizontal: 14, padding: 18 }}>
      <Eyebrow>{OFFICIAL_WORDS.competitionTitle}</Eyebrow>
      <Head size={22} style={{ marginTop: 6 }}>
        {face.name}
      </Head>
      <Body dim size={13.5} style={{ marginTop: 6 }}>
        {competition.line}
      </Body>
      {competition.on ? (
        <View style={{ marginTop: 12 }}>
          {competition.rows.map((r) => (
            <View key={r.id} style={styles.rank} accessible accessibilityLabel={`${r.place}. ${r.name}. ${r.time} per player`}>
              <Head size={18} style={{ width: 26, color: r.mine ? color.gold : color.dim }}>
                {String(r.place)}
              </Head>
              <Label numberOfLines={1} style={{ flex: 1, color: r.mine ? color.gold : color.bone }}>
                {r.name}
              </Label>
              <Label size={14}>{`${r.time} per player`}</Label>
            </View>
          ))}
        </View>
      ) : (
        <Button quiet style={{ marginTop: 14 }} label="Send the coach link" onPress={() => void Share.share({ message: share }).catch(() => undefined)} />
      )}
    </Card>
  );
}

// The club code, big, in the metal gold: what a director hands out.
export function BigCode({ code, width }: { code: string; width: number }) {
  return <MetalText text={code} size={46} width={width} label={`Club code ${code.split("").join(" ")}`} />;
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 14, borderRadius: radius.card, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, padding: 18 },
  head: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 10 },
  row: { marginHorizontal: 14, minHeight: 76, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.tile, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
  pin: { borderRadius: radius.tile, borderWidth: 1, borderColor: color.line, padding: 14, backgroundColor: color.fill2 },
  rank: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line },
});
