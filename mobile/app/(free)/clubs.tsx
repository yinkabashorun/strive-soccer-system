import { StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { CHAMPS_MARK } from "@shared/club-matchup-words";
import { TOP_CLUBS_LINK, clubAuraLabel, leagueBadge } from "@shared/club-race-words";
import { LeagueChip, RaceBoard } from "@/RaceBoard";
import { Image } from "expo-image";
import { useRouter, type Href } from "expo-router";
import type { AppClubCard, AppCoachingCard } from "@shared/app-contract";
import { COACH_VIEW_CARD } from "@shared/club-coaches";
import { CLUB_CAP_MESSAGE, CLUBS_PER_PLAYER } from "@shared/tracker";
import { clubBackdrop, clubCrestPhoto } from "@shared/club-photo";
import { fmtDuration } from "@shared/time-trained";
import { OFFLINE_MESSAGE } from "@/api/client";
import { refreshClubs, useClubs } from "@/api/clubs";
import { useMe } from "@/api/queries";
import { refreshOfficial, useOfficial } from "@/api/official";
import { OfficialClubs } from "@/OfficialClubs";
import { TeamTabs } from "@/FeedTabs";
import { crewNameSize } from "@/layout-rules";
import { useTeamTab } from "@/team-tab";
import { orgPageTitle } from "@shared/club-offer";
import { ClubsTour } from "@/ClubsTour";
import { Avatar, MyAvatar } from "@/Avatar";
import { Crest } from "@/Crest";
import { PopIn, SplitBar, useCountIn } from "@/ClubMotion";
import { CLUB_MOTION, crestRing, staggerMs } from "@/club-view";
import { PAGE_TOP, Screen } from "@/Screen";
import { Shade } from "@/Shade";
import { matchupSplit } from "@/social-view";
import { Body, Button, Card, Eyebrow, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color, radius } from "@/theme";

// Clubs (the free app's middle tab): your clubs, three at most, each one
// alive at a glance: its crest and name, how much the club has trained
// this week, the faces of the members who trained today, what is next and
// this week's matchup. Then Start a club, and Have a club code.
//
// Behind each card is the club's picture: the club photo its captain set
// (a photo of the whole club, lib/elite/club-photo.ts), else this week's
// newest training photo, else the club's own colour.
//
// Arriving (the walkthrough film's Clubs screen, film.src.js clubs()): the
// title, then each card pops in from 0.82 with a small overshoot, 80 ms
// after the one before it; then each club's week counts up and its matchup
// bar fills. Once, when the tab first draws. With Reduce Motion the cards
// fade in and every number is simply its number. A club a coach made wears
// the gold ring around its crest, the way the coaches' club does in the
// film; every other crest has the quiet dark one.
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

      {/* the Top 10 clubs this week (114): shown once the race is on */}
      {c?.clubs.some((k) => k.clubRace) ? (
        <Press onPress={() => router.push("/club/top" as Href)} style={styles.top} accessibilityLabel={TOP_CLUBS_LINK}>
          <Icon name="grid" size={18} stroke={color.gold} />
          <Label size={15} style={{ flex: 1 }}>
            {TOP_CLUBS_LINK}
          </Label>
          <Icon name="chevron" size={16} stroke={color.faint} />
        </Press>
      ) : null}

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
          <View style={{ gap: 14, marginTop: 16 }}>
            {c.clubs.map((club, i) => (
              <PopIn key={club.id} delay={staggerMs(i, CLUB_MOTION.cardStaggerMs)}>
                <ClubCard club={club} order={i} onPress={() => router.push(`/club/${club.id}` as Href)} />
              </PopIn>
            ))}
          </View>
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

// Dark from the top, so the name reads, and darker again under the faces.
const CLUB_SHADE: [number, number][] = [
  [0, 0.72],
  [0.5, 0.62],
  [1, 0.9],
];

function ClubCard({ club, order, onPress }: { club: AppClubCard; order: number; onPress: () => void }) {
  const reduce = useReducedMotion();
  // the week counts up a beat after the card lands; a server from before
  // weekMinutes sends only the words, and they are shown as they are
  const after = staggerMs(order, CLUB_MOTION.cardStaggerMs) + 220;
  const minutes = club.weekMinutes;
  const counted = useCountIn(minutes ?? 0, { go: minutes !== undefined, still: reduce || minutes === undefined, delay: after });
  const week = minutes === undefined || counted === minutes ? club.weekTime : fmtDuration(counted);
  const who = club.today.map((f) => f.first).join(", ");
  // the backdrop the captain set, else the card's own black (Dec 5 2026);
  // the logo leads, in the crest
  const picture = clubBackdrop(club.clubBackdrop);
  return (
    <Press
      onPress={onPress}
      style={styles.card}
      accessibilityLabel={`${club.name}.${club.champs ? ` ${CHAMPS_MARK}.` : ""} ${club.weekTime} trained this week.${who ? ` Trained today: ${who}.` : ""}${club.clubRace ? ` ${leagueBadge(club.clubRace.league)}. ${club.clubRace.line}` : club.race ? ` This week against ${club.race.other}. ${club.race.line}` : club.matchup ? ` ${club.matchup}` : ""}`}
    >
      {picture ? (
        <>
          <Image source={{ uri: picture }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} cachePolicy="disk" />
          <Shade id={`crew-${club.id}`} stops={CLUB_SHADE} />
        </>
      ) : null}
      <View style={styles.head}>
        <Crest club={club} size={68} ring={crestRing(club.byCoach)} photo={clubCrestPhoto(club.clubPhoto)} />
        <View style={{ flex: 1 }}>
          <Head size={crewNameSize(club.name)} numberOfLines={2}>
            {club.name}
          </Head>
          <Body dim size={13}>
            {`${club.members} ${club.members === 1 ? "player" : "players"}${club.ended ? " · Ended" : ""}`}
          </Body>
          {/* earned last week, so it is gold: the club won its matchup */}
          {club.champs ? <Eyebrow style={{ marginTop: 6 }}>{CHAMPS_MARK}</Eyebrow> : null}
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Head size={30}>{week}</Head>
          <Body dim size={12.5}>
            this week
          </Body>
        </View>
      </View>

      {/* the race (114): the club's league and its club aura */}
      {club.league ? (
        <View style={styles.league}>
          <LeagueChip league={club.league} />
          {club.aura ? (
            <Body dim size={13}>
              {clubAuraLabel(club.aura)}
            </Body>
          ) : null}
        </View>
      ) : null}

      {club.today.length ? (
        <View style={styles.today}>
          <Eyebrow>Trained today</Eyebrow>
          <View style={styles.faces}>
            {club.today.slice(0, 7).map((f) =>
              f.you ? <MyAvatar key={f.id} uri={f.photo} initials={f.initials} size={36} ring /> : <Avatar key={f.id} uri={f.photo} initials={f.initials} size={36} ring />
            )}
            {club.today.length > 7 ? (
              <Label dim size={13} style={{ marginLeft: 6 }}>
                {`and ${club.today.length - 7} more`}
              </Label>
            ) : null}
          </View>
        </View>
      ) : null}

      {club.next || club.matchup || club.race || club.clubRace || club.waiting ? (
        <View style={styles.lines}>
          {/* THE RACE (114): the 5 clubs, your club in gold. Before it,
              this week's matchup as a score: each crew's time per player,
              this club's share of the two as one bar that fills, and who
              is ahead */}
          {club.clubRace && club.clubRace.rows.length ? (
            <RaceBoard race={club.clubRace} compact clubPhoto={clubCrestPhoto(club.clubPhoto)} />
          ) : club.clubRace ? (
            <Body size={13.5}>{club.clubRace.line}</Body>
          ) : club.race ? (
            <View>
              <Eyebrow gold={false}>{`This week vs ${club.race.other}`}</Eyebrow>
              <View style={styles.race}>
                <Head size={22}>{club.race.mineTime}</Head>
                <SplitBar share={matchupSplit(club.race.mine, club.race.theirs)} delay={after + 120} style={{ flex: 1 }} />
                <Head size={22} style={{ color: color.dim }}>
                  {club.race.theirsTime}
                </Head>
              </View>
              <Body size={13.5}>{club.race.line}</Body>
            </View>
          ) : club.matchup ? (
            <Body size={13.5}>{club.matchup}</Body>
          ) : null}
          {club.next ? (
            <Body dim size={13.5}>
              {`Next up: ${club.next}`}
            </Body>
          ) : null}
          {club.waiting ? <Label size={13.5}>{club.waiting === 1 ? "1 answer waiting on you" : `${club.waiting} answers waiting on you`}</Label> : null}
        </View>
      ) : null}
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
  code: { minHeight: 44, alignSelf: "center", justifyContent: "center" },
  coaching: { marginHorizontal: 14, minHeight: 76, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.tile, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
});
