import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { TOP_CLUBS_LINK } from "@shared/club-race-words";
import { useRouter, type Href } from "expo-router";
import type { AppCoachingCard } from "@shared/app-contract";
import { COACH_VIEW_CARD } from "@shared/club-coaches";
import { CLUB_CAP_MESSAGE, CLUBS_PER_PLAYER } from "@shared/tracker";
import { clubCrestPhoto } from "@shared/club-photo";
import { OFFLINE_MESSAGE } from "@/api/client";
import { refreshClubs, useClubs } from "@/api/clubs";
import { useMe } from "@/api/queries";
import { refreshOfficial, useOfficial } from "@/api/official";
import { OfficialClubs } from "@/OfficialClubs";
import { TeamTabs } from "@/FeedTabs";
import { useTeamTab } from "@/team-tab";
import { orgPageTitle } from "@shared/club-offer";
import { ClubsTour } from "@/ClubsTour";
import { Avatar } from "@/Avatar";
import { Crest } from "@/Crest";
import { CrewHome } from "@/CrewHome";
import { PopIn } from "@/ClubMotion";
import { CLUB_MOTION, crestRing, staggerMs } from "@/club-view";
import { PAGE_TOP, Screen } from "@/Screen";
import { Body, Button, Card, Eyebrow, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color, radius } from "@/theme";

// Crews (the free app's middle tab). THE CREW HOME (Coach Yinka, Dec 28
// 2026: the tab "should be like a home / sanctuary", the emphasis on YOUR
// crew): the tab opens into your crew (src/CrewHome.tsx: its top, its
// people, the crew goal, the crew chat, the race in one line). In 2 or 3
// crews a small switcher at the top. With no crew: Start a crew, and Have a
// crew code. The top crews and the race boards sit in one small row
// lower down; the crew page (app/club/[id]) keeps the full board, the
// members and the captain's tools.
//
// Arriving: the switcher's crews pop in from 0.82 with a small overshoot,
// 80 ms after the one before it (ClubMotion.tsx PopIn; a fade with Reduce
// Motion). A club a coach made wears the gold ring around its crest.
//
// Positive only: a member who has not trained today is simply not in the
// row of faces, and nothing here says who did not.
//
// There is no selling on this screen.
export default function Clubs() {
  const router = useRouter();
  const clubs = useClubs();
  const c = clubs.data;
  const start = () => router.push("/club/start" as Href);
  const join = () => router.push("/club/join" as Href);
  const me = useMe().data;
  const email = me?.viewer.email;
  // CREWS, TEAM OR ORGANIZATION (Coach Yinka, Dec 27 2026: "hidden as much
  // as possible unless you sign up with an organization code"; the server
  // decides, club-offer.ts orgRoleOf). Someone in no organization sees
  // crews only: no Official side, no Start a team, no club prompts. A
  // team's player sees their team first, a director or a coach their
  // organization first; their crews follow, under "Your crews".
  const role = me?.org ?? null;
  const official = useOfficial();
  const o = role ? official.data : undefined;
  // a director's or coach's page is titled with the organization's name
  // the switch at the top, "Team · Crews" (Dec 27 2026): one side at a time
  const [side, setSide] = useTeamTab();
  const showTeam = !!role && side === "official";
  const showCrews = !role || side === "crews";
  // the crew the home is showing: the one picked, else the first
  const [crewId, setCrewId] = useState<string | null>(null);
  const crew = c?.clubs.find((k) => k.id === crewId) ?? c?.clubs[0] ?? null;
  const title = orgPageTitle(role, [...(o?.directing ?? []).map((d) => d.name), ...(o?.coaching ?? []).map((t) => t.org.name)]);

  return (
    <Screen onRefresh={() => Promise.all([refreshClubs(), refreshOfficial()])}>
      {/* the first look at Clubs: three cards, once, the first time here */}
      <ClubsTour email={email} onStart={start} onCode={join} />
      <View style={{ paddingHorizontal: 20, paddingTop: PAGE_TOP }}>
        <Head size={title.length > 12 ? 34 : 46} numberOfLines={2}>
          {title}
        </Head>
        <Body dim size={13.5}>
          {role === "staff" ? "Your teams, your coaches and your week." : role === "player" ? "Your team, your awards and your crews." : "Your crews, in one place."}
        </Body>
      </View>

      {/* the switch at the top, for an account in an organization */}
      {role ? <TeamTabs role={role} tab={side} onPick={setSide} /> : null}

      {/* the team or the organization (OfficialClubs.tsx, OrgTab.tsx) */}
      {showTeam && o?.available ? <OfficialClubs o={o} /> : null}
      {showTeam && !o ? (
        <View style={{ margin: 14, gap: 14 }}>
          <Skeleton height={190} r={radius.card} />
        </View>
      ) : null}

      {showCrews ? (
        <>

      {/* CREW INVITES (120): a friend added this player to a crew; one tap
          opens it, and Join there is instant */}
      {c?.invites?.length ? (
        <View style={{ gap: 10, marginTop: 16 }}>
          {c.invites.map((iv) => (
            <PopIn key={iv.clubId}>
              <Press
                onPress={() => router.push(`/club/invited/${iv.clubId}` as Href)}
                style={styles.invited}
                accessibilityLabel={`${iv.from} added you to ${iv.crew}. Opens the invite.`}
              >
                <Avatar uri={iv.photo} initials={iv.initials} size={48} />
                <View style={{ flex: 1 }}>
                  <Label size={15.5} numberOfLines={2}>
                    {`${iv.from} added you to ${iv.crew}`}
                  </Label>
                  <Body dim size={13}>
                    One tap and you're in.
                  </Body>
                </View>
                <View style={styles.invitedPill}>
                  <Label size={13.5} style={{ color: color.black }}>
                    View
                  </Label>
                </View>
              </Press>
            </PopIn>
          ))}
        </View>
      ) : null}

      {!c ? (
        clubs.isError || clubs.isPaused ? (
          <View style={{ margin: 20 }}>
            <Body dim>{OFFLINE_MESSAGE}</Body>
            <Button quiet style={{ marginTop: 16 }} label="Try again" busy={clubs.isFetching} onPress={() => void clubs.refetch()} />
          </View>
        ) : (
          <View style={{ margin: 14, gap: 14 }}>
            <Skeleton height={190} r={radius.card} />
            <Skeleton height={190} r={radius.card} />
          </View>
        )
      ) : c.clubs.length === 0 ? (
        <PopIn>
          <Card style={styles.empty}>
            <Head size={28} style={{ textAlign: "center" }}>
              Your crew lives here
            </Head>
            <Body dim style={{ textAlign: "center", marginTop: 10 }}>
              {`Your pickup squad. Your friends from anywhere. The players you train with. Start a crew, or join one with your captain's code. You can be in ${CLUBS_PER_PLAYER} crews.`}
            </Body>
            <Button style={{ marginTop: 20 }} label="Start a crew" onPress={start} />
            <Button quiet style={{ marginTop: 10 }} label="Have a crew code?" onPress={join} />
          </Card>
        </PopIn>
      ) : (
        <>
          {/* THE CREW HOME (Dec 28 2026): the tab opens into YOUR crew. In 2
              or 3 crews, a small switcher at the top; a dot on a crew with
              something new in its chat */}
          {c.clubs.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.switcher}>
              {c.clubs.map((club, i) => (
                <PopIn key={club.id} delay={staggerMs(i, CLUB_MOTION.cardStaggerMs)}>
                  <Press
                    onPress={() => setCrewId(club.id)}
                    style={[styles.chip, club.id === crew?.id ? styles.chipOn : null]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: club.id === crew?.id }}
                    accessibilityLabel={`${club.name}${club.unread ? ". New messages" : ""}`}
                  >
                    <Crest club={club} size={26} photo={clubCrestPhoto(club.clubPhoto)} />
                    <Label size={14} numberOfLines={1} style={{ maxWidth: 150, color: club.id === crew?.id ? color.black : color.bone }}>
                      {club.name}
                    </Label>
                    {club.unread ? <View style={styles.dot} /> : null}
                  </Press>
                </PopIn>
              ))}
            </ScrollView>
          ) : null}
          {crew ? <CrewHome key={crew.id} club={crew} /> : null}

          {/* the top crews and the race boards, one small row */}
          {c.clubs.some((k) => k.clubRace) ? (
            <Press onPress={() => router.push("/club/top" as Href)} style={styles.top} accessibilityLabel={TOP_CLUBS_LINK}>
              <Icon name="grid" size={18} stroke={color.gold} />
              <Label size={15} style={{ flex: 1 }}>
                {TOP_CLUBS_LINK}
              </Label>
              <Icon name="chevron" size={16} stroke={color.faint} />
            </Press>
          ) : null}
          <View style={{ marginHorizontal: 14, marginTop: 20, gap: 10 }}>
            {c.canStart ? (
              <Button quiet label="Start a crew" onPress={start} />
            ) : (
              <Body dim size={13.5} style={{ textAlign: "center" }}>
                {CLUB_CAP_MESSAGE}
              </Body>
            )}
            <Press onPress={join} style={styles.code} accessibilityLabel="Have a crew code?">
              <Label dim size={14}>
                Have a crew code?
              </Label>
            </Press>
          </View>
        </>
      )}

      {/* COACH VIEW (102): the clubs this account coaches, added by Strive
          at the club's request. Not this player's own clubs: a tap opens
          the club's training time, nothing else. */}
      {c?.coaching?.length ? (
        <View style={{ marginTop: 26 }}>
          <Eyebrow style={{ marginHorizontal: 20, marginBottom: 10 }}>Coach view</Eyebrow>
          <View style={{ gap: 10 }}>
            {c.coaching.map((k) => (
              <CoachingCard key={k.id} club={k} onPress={() => router.push(`/club/${k.id}/coach` as Href)} />
            ))}
          </View>
        </View>
      ) : null}
        </>
      ) : null}

      {/* START YOUR ORGANIZATION (his word, Dec 27 2026): one quiet line
          at the very bottom, for an account in no organization; everything
          about organizations stays out of sight until then. */}
      {!role ? (
        <Press onPress={() => router.push("/club/org-start" as Href)} style={styles.orgStart} accessibilityLabel="Run a soccer club? Start your organization">
          <Label dim size={13.5}>
            Run a soccer club? <Label size={13.5}>Start your organization</Label>
          </Label>
        </Press>
      ) : null}
    </Screen>
  );
}

function CoachingCard({ club, onPress }: { club: AppCoachingCard; onPress: () => void }) {
  const players = `${club.members} ${club.members === 1 ? "player" : "players"}`;
  return (
    <Press onPress={onPress} style={styles.coaching} accessibilityLabel={`${COACH_VIEW_CARD(club.name)}. ${players}. Opens the crew's training time.`}>
      <Crest club={club} size={48} ring={crestRing(club.byCoach)} photo={clubCrestPhoto(club.clubPhoto)} />
      <View style={{ flex: 1 }}>
        <Label numberOfLines={2}>{COACH_VIEW_CARD(club.name)}</Label>
        <Body dim size={13}>
          {players}
        </Body>
      </View>
      <Icon name="chevron" />
    </Press>
  );
}

const styles = StyleSheet.create({
  invited: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 14, padding: 14, borderRadius: 20, backgroundColor: color.fill, borderWidth: 1, borderColor: "rgba(200,168,88,0.35)" },
  invitedPill: { minHeight: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: color.bone, alignItems: "center", justifyContent: "center" },
  card: { marginHorizontal: 14, borderRadius: radius.card, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, overflow: "hidden", padding: 18 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  today: { marginTop: 18 },
  faces: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },
  lines: { marginTop: 16, gap: 4 },
  race: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 6, marginBottom: 4 },
  league: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14 },
  top: { marginHorizontal: 14, marginTop: 14, minHeight: 50, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, borderRadius: radius.tile, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
  empty: { marginHorizontal: 14, marginTop: 16, paddingVertical: 30, paddingHorizontal: 22 },
  orgStart: { minHeight: 44, alignSelf: "center", justifyContent: "center", marginTop: 30, paddingHorizontal: 20 },
  switcher: { paddingHorizontal: 14, paddingTop: 14, gap: 8 },
  chip: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 12, borderRadius: 22, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
  chipOn: { backgroundColor: color.bone, borderColor: color.bone },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.gold },
  code: { minHeight: 44, alignSelf: "center", justifyContent: "center" },
  coaching: { marginHorizontal: 14, minHeight: 76, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.tile, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
});
