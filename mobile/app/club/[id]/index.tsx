import { useEffect, useState } from "react";
import { Alert, RefreshControl, ScrollView, Share, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import type { AppClubPage, AppClubTile, ClubMemberRow } from "@shared/app-contract";
import { STAR_LABEL, firstNameOf } from "@shared/tracker";
import { CLUB_PHOTO_WORDS, clubPicture } from "@shared/club-photo";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { leaveClub, refreshClubs, reportClub, useClub } from "@/api/clubs";
import { blockPlayer, refreshFree } from "@/api/free";
import { reportClubPhoto } from "@/club-photo";
import { Avatar, MyAvatar, Star } from "@/Avatar";
import { PlayerLink } from "@/ProfileParts";
import { Crest, CrestGlow } from "@/Crest";
import { HERO_SHADE, Shade } from "@/Shade";
import { recordShort } from "@/social-view";
import { CLUB_GAMES_IN_APP } from "@shared/club-games";
import { CHAMPS_MARK } from "@shared/club-matchup-words";
import { MatchupCard } from "@/MatchupCard";
import { PlanCardView } from "@/PlanCards";
import { choose } from "@/sheet";
import { Body, Button, Card, Eyebrow, Hairline, Head, Icon, Label, Press, SettingRow, Skeleton } from "@/ui";
import { useBelowClock } from "@/Screen";
import { OPEN_CLOCK, useClockButton } from "@/ClockRow";
import { PopIn, Rise, useSeenSections } from "@/ClubMotion";
import { FacesRow, StatsStrip } from "@/ClubParts";
import { CLUB_MOTION, clubStats, crestRing, heroScroll, staggerMs } from "@/club-view";
import { color } from "@/theme";

// One club, top to bottom (the walkthrough film's club page, film.html
// #club, with everything the app knows about a club kept):
//   the club's picture, full width: its own photo when its captain set one
//               (a photo of the whole club), otherwise this week's newest
//               training photo the viewer may see, otherwise its colour;
//               the crest beside the name, its county, and its records,
//               each its own number (games, and weeks won in the matchup)
//   THE NUMBERS players, this week's training and the time per player,
//               counting up; the best week under them
//   MEMBERS     the faces, overlapping, and "+N"; then Invite to the club
//   the weekly matchup, its bar filling when it comes into view
//   THIS WEEK   the members ranked by this week's training, with photos
//   NEXT UP     the club's next session or game, who is in, and "I'm in"
//   TRAINING THIS WEEK  the club's training photos as a strip, by the
//               feed's own lock
//   and for the captain one row, Manage
//
// Arriving: the picture settles from 1.12 to 1 over 2.6 s; the crest pops
// in, the name rises, the numbers count up, the faces pop in 60 ms apart,
// the photos rise one after another. Scrolling, the picture falls behind
// the page a little, and a pull past the top leans into it. With Reduce
// Motion nothing travels or grows: things fade in and numbers are numbers.
//
// Positive only: a member with nothing logged yet this week is listed
// with no place and no time, and nothing here says who has not trained.
// When nothing is planned, the captain is offered to plan; everyone else
// is shown nothing at all.
//
// There is no selling on this screen.
const HERO_TALL = 300;
const HERO_PLAIN = 236;

export default function Club() {
  const router = useRouter();
  const clockLabel = useClockButton();
  const insets = useSafeAreaInsets();
  const belowClock = useBelowClock();
  const reduce = useReducedMotion();
  const { id } = useLocalSearchParams<{ id: string }>();
  const club = useClub(id);
  const c = club.data;
  // the club's picture: its own photo when it has one (lib/elite/club-photo.ts),
  // otherwise this week's newest training photo the viewer may see
  const open = c?.photos.find((t) => t.state === "open");
  const heroPhoto = clubPicture(c?.clubPhoto, open && open.state === "open" ? open.photoUrl : null);
  const heroH = heroPhoto ? HERO_TALL : HERO_PLAIN;
  const weeks = recordShort(c?.matchup?.recordLine);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sections = useSeenSections();

  // the page's scroll, for the picture and for what has come into view
  const y = useSharedValue(0);
  const seenTo = useSharedValue(0);
  const onBottom = sections.onBottom;
  const scroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      y.value = e.contentOffset.y;
      const bottom = e.contentOffset.y + e.layoutMeasurement.height;
      if (bottom > seenTo.value + 30) {
        seenTo.value = bottom;
        runOnJS(onBottom)(bottom);
      }
    },
  });
  const onFrame = (e: LayoutChangeEvent) => onBottom(e.nativeEvent.layout.height);

  // the picture settling as the page opens
  const zoom = useSharedValue(reduce ? 1 : CLUB_MOTION.heroZoomFrom);
  useEffect(() => {
    if (!heroPhoto || reduce) return;
    zoom.value = withTiming(1, { duration: CLUB_MOTION.heroZoomMs, easing: Easing.out(Easing.cubic) });
  }, [heroPhoto, reduce, zoom]);
  const picture = useAnimatedStyle(() => {
    if (reduce) return {};
    const s = heroScroll(y.value, heroH);
    return { transform: [{ translateY: s.translateY }, { scale: zoom.value * s.scale }] };
  });

  // One answer for the things that end with leaving this page.
  async function act(run: () => Promise<{ ok: boolean; error?: string }>, after: () => void) {
    setError(null);
    try {
      const res = await run();
      if (!res.ok) return setError(res.error ?? "That didn't go through. Try again.");
      void refreshClubs();
      after();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }

  function more(page: AppClubPage) {
    const others = page.members.filter((m) => !m.you);
    choose({
      message: "You keep the friends you made here. To cut a friend off, block that friend.",
      choices: [
        ...(page.captain
          ? []
          : [
              {
                label: "Report the club's name",
                destructive: true,
                run: () =>
                  Alert.alert("Report the club's name?", "For a name that should not be in the app. A coach looks at it and can rename or close the club. Nobody is told who reported it.", [
                    { text: "Cancel", style: "cancel" },
                    { text: "Send it to the coaches", style: "destructive", onPress: () => void act(() => reportClub(page.id), () => Alert.alert("Sent to the coaches. Thank you.")) },
                  ]),
              },
            ]),
        // a member who is not the captain, and only while there is a club
        // photo to report (the captain changes it or takes it off in Manage)
        ...(page.clubPhoto && !page.captain
          ? [
              {
                label: CLUB_PHOTO_WORDS.report,
                destructive: true,
                run: () =>
                  Alert.alert(CLUB_PHOTO_WORDS.reportAsk, CLUB_PHOTO_WORDS.reportBody, [
                    { text: "Cancel", style: "cancel" },
                    { text: CLUB_PHOTO_WORDS.reportSend, style: "destructive", onPress: () => void act(() => reportClubPhoto(page.id), () => Alert.alert(CLUB_PHOTO_WORDS.reportSent)) },
                  ]),
              },
            ]
          : []),
        ...(others.length
          ? [
              {
                label: "Block a player",
                destructive: true,
                run: () =>
                  choose({
                    title: "Block a player",
                    message: "You stop seeing each other anywhere in the app. The player you block isn't told.",
                    choices: others.map((m) => ({
                      label: m.name,
                      destructive: true,
                      run: () => void act(() => blockPlayer(m.id), () => void refreshFree()),
                    })),
                  }),
              },
            ]
          : []),
        {
          label: "Leave the club",
          destructive: true,
          run: () =>
            Alert.alert(`Leave ${page.name}?`, "You keep the friends you made here. To cut a friend off, block that friend.", [
              { text: "Cancel", style: "cancel" },
              { text: "Leave the club", style: "destructive", onPress: () => void act(() => leaveClub(page.id), () => router.back()) },
            ]),
        },
      ],
    });
  }

  // Back and More sit on the picture, each on a dark disc so they read on
  // any photo; before the club is loaded they sit on the black.
  const top = (
    <View style={styles.bar}>
      <Press onPress={() => router.back()} style={styles.barButton} accessibilityLabel="Back">
        <Icon name="back" />
      </Press>
      {c ? (
        <Press onPress={() => more(c)} style={styles.barButton} accessibilityLabel={`More for ${c.name}`}>
          <View style={{ flexDirection: "row", gap: 3.5 }}>
            <View style={styles.dot} />
            <View style={styles.dot} />
            <View style={styles.dot} />
          </View>
        </Press>
      ) : null}
    </View>
  );

  const stats = c ? clubStats(c) : null;
  const { width } = useWindowDimensions();
  // three photos across the strip, as in the film; more scroll sideways
  const tileW = Math.floor((width - 28 - 12) / 3);

  return (
    <Animated.ScrollView
      style={[{ flex: 1, backgroundColor: color.black }, belowClock]}
      contentContainerStyle={{ paddingBottom: insets.bottom + 48 }}
      contentInsetAdjustmentBehavior="never"
      showsVerticalScrollIndicator={false}
      onScroll={scroll}
      scrollEventThrottle={16}
      onLayout={onFrame}
      refreshControl={
        <RefreshControl
          tintColor={color.bone}
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await refreshClubs().catch(() => undefined);
            setRefreshing(false);
          }}
        />
      }
    >
      {!c || !stats ? (
        <>
          {top}
          {club.isError || club.isPaused ? (
            <View style={{ margin: 20 }}>
              <Body dim>{club.error instanceof ApiError && club.error.status === 404 ? "That club isn't there anymore." : OFFLINE_MESSAGE}</Body>
              <Button quiet style={{ marginTop: 16 }} label="Try again" busy={club.isFetching} onPress={() => void club.refetch()} />
            </View>
          ) : (
            <View style={{ margin: 14, gap: 14 }}>
              <Skeleton height={HERO_TALL - 60} r={24} />
              <Skeleton height={80} r={18} />
              <Skeleton height={240} r={24} />
            </View>
          )}
        </>
      ) : (
        <>
          {/* The club leads with its own picture, full width, the way Train
              leads with today's session: the club photo its captain set,
              else this week's newest training photo the viewer may see, or
              the club's own colour until there is one. Each record is two
              numbers a player says out loud ("4-1"); the plain sentence
              stays what a screen reader says. */}
          <View style={[styles.hero, { height: heroH }]}>
            {heroPhoto ? (
              <>
                <Animated.View style={[StyleSheet.absoluteFill, picture]}>
                  <Image source={{ uri: heroPhoto }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} cachePolicy="disk" />
                </Animated.View>
                <Shade id="club-hero" stops={HERO_SHADE} />
              </>
            ) : (
              <CrestGlow club={c} />
            )}
            <View style={styles.heroTop}>{top}</View>
            <View style={styles.heroIn}>
              <View style={styles.nameRow}>
                <PopIn from={CLUB_MOTION.crestFrom} delay={300} ms={420}>
                  <Crest club={c} size={74} ring={crestRing(c.byCoach)} />
                </PopIn>
                <Rise delay={400} style={{ flex: 1 }}>
                  <Head size={34} numberOfLines={2}>
                    {c.name}
                  </Head>
                  {c.countyName || c.ended ? (
                    <Body size={13.5} style={{ marginTop: 2, color: "rgba(242,239,232,0.8)" }}>
                      {[c.countyName, c.ended ? "Ended" : null].filter(Boolean).join(" · ")}
                    </Body>
                  ) : null}
                  {c.matchup?.champs ? <Eyebrow style={{ marginTop: 8 }}>{CHAMPS_MARK}</Eyebrow> : null}
                </Rise>
              </View>
              {CLUB_GAMES_IN_APP || weeks ? (
                <Rise delay={500} style={styles.chips}>
                  {CLUB_GAMES_IN_APP ? <RecordChip big={c.record} small={c.record === "New" ? "no games yet" : "games won-lost"} says={c.recordLine} /> : null}
                  {weeks ? <RecordChip big={weeks} small="weeks won-lost" says={c.matchup!.recordLine} /> : null}
                </Rise>
              ) : null}
            </View>
          </View>
          {error ? (
            <Body size={13.5} style={{ color: color.danger, marginHorizontal: 20, marginTop: 10 }}>
              {error}
            </Body>
          ) : null}

          <View onLayout={sections.at("stats")}>
            <Rise go={sections.seen("stats")} delay={sections.lead("stats", 550)}>
              <StatsStrip stats={stats} go={sections.seen("stats")} delay={sections.lead("stats", 650)} />
              {c.week.bestLine ? (
                c.week.record ? (
                  <Eyebrow style={styles.best}>{c.week.bestLine}</Eyebrow>
                ) : (
                  <Body dim size={13.5} style={styles.best}>
                    {c.week.bestLine}
                  </Body>
                )
              ) : null}
            </Rise>
          </View>

          <View onLayout={sections.at("faces")}>
            <Eyebrow gold={false} style={styles.section}>
              Members
            </Eyebrow>
            <FacesRow members={c.members} total={c.membersCount} go={sections.seen("faces")} delay={sections.lead("faces", 800)} />
            {c.share ? (
              <Rise go={sections.seen("faces")} delay={sections.lead("faces", 1100)} style={styles.invite}>
                <Button
                  label="Invite to the club"
                  icon={<Icon name="plus" size={20} stroke={color.black} />}
                  style={styles.inviteButton}
                  onPress={() => void Share.share({ message: c.share!.text }).catch(() => undefined)}
                />
                <Body dim size={13} style={{ textAlign: "center", marginTop: 8 }}>
                  {c.byCoach ? "Send the club's code. The coaches let your teammate in." : "Send the club's code. The captain lets your teammate in."}
                </Body>
              </Rise>
            ) : null}
          </View>

          {c.matchup ? (
            <View onLayout={sections.at("matchup")}>
              <Rise go={sections.seen("matchup")} delay={sections.lead("matchup", 1200)}>
                <MatchupCard matchup={c.matchup} seen={sections.seen("matchup")} delay={sections.lead("matchup", 1450)} />
              </Rise>
            </View>
          ) : null}

          <Eyebrow gold={false} style={styles.section}>
            This week
          </Eyebrow>
          <Card style={styles.members}>
            {c.members.map((m, i) => (
              <View key={m.id}>
                {i > 0 ? <Hairline /> : null}
                <MemberRow m={m} />
              </View>
            ))}
          </Card>

          {c.next.length ? (
            <>
              <Eyebrow gold={false} style={styles.section}>
                Next up
              </Eyebrow>
              {c.next.map((p) => (
                <PlanCardView key={p.id} card={p} clubId={c.id} />
              ))}
            </>
          ) : c.captain && !c.ended ? (
            <>
              <Eyebrow gold={false} style={styles.section}>
                Next up
              </Eyebrow>
              <View style={styles.plan}>
                <Button quiet label="Plan a session" onPress={() => router.push(`/club/${c.id}/plan` as Href)} />
                {CLUB_GAMES_IN_APP ? <Button quiet label="Plan a game" onPress={() => router.push(`/club/${c.id}/near` as Href)} /> : null}
              </View>
            </>
          ) : null}

          {CLUB_GAMES_IN_APP && c.results.length ? (
            <>
              <Eyebrow gold={false} style={styles.section}>
                Games
              </Eyebrow>
              {c.results.map((p) => (
                <PlanCardView key={p.id} card={p} clubId={c.id} />
              ))}
            </>
          ) : null}

          <View onLayout={sections.at("photos")}>
            <Eyebrow gold={false} style={styles.section}>
              Training this week
            </Eyebrow>
            {c.photos.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
                {c.photos.map((t, i) => (
                  <Rise key={t.id} go={sections.seen("photos")} delay={sections.lead("photos", 900) + staggerMs(i, CLUB_MOTION.tileStaggerMs, 5)} by={CLUB_MOTION.tileRise} ms={CLUB_MOTION.tileMs}>
                    <Tile tile={t} size={{ width: tileW, height: 150 }} onLocked={() => router.push(OPEN_CLOCK)} />
                  </Rise>
                ))}
              </ScrollView>
            ) : (
              <Body dim style={{ marginHorizontal: 20, marginTop: 8 }}>
                Post your training and your club sees it here.
              </Body>
            )}
            {c.photos.some((t) => t.state === "locked") ? (
              <Body dim size={13.5} style={{ marginHorizontal: 20, marginTop: 10 }}>
                Post your training today to see today&apos;s photos from your club.
              </Body>
            ) : null}
          </View>
          <View style={{ marginHorizontal: 14, marginTop: 14 }}>
            <Button quiet label={clockLabel} onPress={() => router.push(OPEN_CLOCK)} />
          </View>

          {c.captain ? (
            <Card style={styles.rows}>
              <SettingRow label="Manage" detail={manageLine(c)} onPress={() => router.push(`/club/${c.id}/manage` as Href)} />
            </Card>
          ) : null}
        </>
      )}
    </Animated.ScrollView>
  );
}

// One number of the club's record on its picture.
function RecordChip({ big, small, says }: { big: string; small: string; says: string }) {
  return (
    <View style={styles.chip} accessible accessibilityLabel={says}>
      <Head size={22}>{big}</Head>
      <Body size={11.5} style={{ color: "rgba(242,239,232,0.72)" }}>
        {small}
      </Body>
    </View>
  );
}

// What waits on the captain, in words, or what Manage holds.
function manageLine(c: AppClubPage): string {
  const requests = c.manage?.requests.length ?? 0;
  const games = c.manage?.games.length ?? 0;
  const scores = c.results.filter((p) => p.result?.canEnter || p.result?.canAnswer).length;
  const parts = [
    requests ? `${requests} asking to join` : null,
    games ? (games === 1 ? "1 game request" : `${games} game requests`) : null,
    scores ? (scores === 1 ? "1 score to settle" : `${scores} scores to settle`) : null,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "Requests, plans, your county, the club's code";
}

function MemberRow({ m }: { m: ClubMemberRow }) {
  const name = m.you ? "You" : m.name;
  const said = [m.place ? `Number ${m.place}` : null, name, m.captain ? "captain" : null, m.starred ? STAR_LABEL : null, m.time ? `${m.time} this week` : null, m.today ? "trained today" : null]
    .filter(Boolean)
    .join(", ");
  return (
    <PlayerLink id={m.id} you={m.you} first={firstNameOf(m.name)} said={said} style={styles.member}>
      <Label dim size={14} style={styles.place}>
        {m.place ?? ""}
      </Label>
      {m.you ? <MyAvatar uri={m.photo} initials={m.initials} size={42} /> : <Avatar uri={m.photo} initials={m.initials} size={42} />}
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Label numberOfLines={1} style={{ flexShrink: 1 }}>
            {name}
          </Label>
          {m.starred ? <Star /> : null}
          {m.captain ? (
            <View style={styles.captain}>
              <Label size={11} style={{ color: color.black, letterSpacing: 1.1, textTransform: "uppercase" }}>
                Captain
              </Label>
            </View>
          ) : null}
        </View>
        {m.today ? (
          <Body dim size={12.5}>
            Trained today
          </Body>
        ) : null}
      </View>
      {m.time ? <Head size={22} style={m.you ? { color: color.gold } : null}>{m.time}</Head> : null}
    </PlayerLink>
  );
}

// One training photo. A locked one (a teammate's post from today, before
// you have posted a photo today) is given no photo of the post to draw:
// whose it is, how long, and a lock. A tap goes to posting your own.
function Tile({ tile, size, onLocked }: { tile: AppClubTile; size: { width: number; height: number }; onLocked: () => void }) {
  if (tile.state === "locked") {
    return (
      <Press onPress={onLocked} style={[styles.tile, size, styles.lockedTile]} accessibilityLabel={`${tile.first} trained ${tile.time} today. Post yours to see the photo.`}>
        <Avatar uri={tile.photo} initials={tile.initials} size={40} ring />
        <Label size={13} style={{ marginTop: 8 }}>
          {tile.time}
        </Label>
        <View style={{ position: "absolute", top: 8, right: 8 }}>
          <Icon name="lock" size={15} stroke={color.dim} />
        </View>
      </Press>
    );
  }
  return (
    <View style={[styles.tile, size]} accessible accessibilityLabel={`${tile.mine ? "Your" : `${tile.first}'s`} training photo, ${tile.time}`}>
      <Image source={{ uri: tile.photoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
      <View style={styles.tileTime}>
        <Label size={12.5}>{tile.time}</Label>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 12, paddingTop: 6 },
  barButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: color.bone },
  // the picture runs the full width of the phone; what it draws past its
  // frame (the settle, a pull past the top) is cut at the frame
  hero: { overflow: "hidden", backgroundColor: "#111", justifyContent: "flex-end" },
  heroTop: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 2 },
  heroIn: { paddingHorizontal: 18, paddingBottom: 16 },
  nameRow: { flexDirection: "row", alignItems: "flex-end", gap: 14 },
  chips: { flexDirection: "row", gap: 8, marginTop: 14 },
  chip: { minWidth: 96, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 16, backgroundColor: "rgba(0,0,0,0.46)", borderWidth: 1, borderColor: "rgba(255,255,255,0.14)" },
  best: { marginHorizontal: 20, marginTop: 10, lineHeight: 18 },
  invite: { marginHorizontal: 14, marginTop: 16 },
  inviteButton: { minHeight: 52, borderRadius: 16 },
  members: { marginHorizontal: 14, marginTop: 10, padding: 0 },
  member: { minHeight: 62, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14 },
  place: { width: 18, textAlign: "center" },
  captain: { backgroundColor: color.bone, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  section: { marginHorizontal: 20, marginTop: 28 },
  plan: { gap: 10, marginHorizontal: 14, marginTop: 10 },
  strip: { gap: 6, paddingHorizontal: 14, marginTop: 10 },
  tile: { borderRadius: 14, overflow: "hidden", backgroundColor: color.fill2 },
  lockedTile: { alignItems: "center", justifyContent: "center", backgroundColor: "#1c1b17", borderWidth: 1, borderColor: color.line },
  tileTime: { position: "absolute", left: 6, bottom: 6, backgroundColor: "rgba(0,0,0,0.6)", borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3 },
  rows: { marginHorizontal: 14, marginTop: 28, padding: 0 },
});
