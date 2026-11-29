import { useEffect, useRef, useState } from "react";
import { Alert, Share, StyleSheet, View } from "react-native";
import Animated, { Easing, LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useRouter } from "expo-router";
import { fmtDuration } from "@shared/time-trained";
import { BOARD_EMPTY_LINE, BOARD_TITLE, STAR_LABEL, firstNameOf, initialsOf, perDayMinutes, raceShare, stripDayLabel } from "@shared/tracker";
import { PRO_ENDED_DISMISS, PRO_ENDED_LINE } from "@shared/one-app";
import { NOT_TIMED } from "@shared/training-clock";
import { ClockRow } from "@/ClockRow";
import { OFFLINE_MESSAGE } from "@/api/client";
import { useMe } from "@/api/queries";
import { hasTrain } from "@/navigation";
import { barShare, inviteShare } from "@/social-view";
import { setPref, usePrefs } from "@/prefs";
import { deleteEntry, refreshFree, useFreeWeek } from "@/api/free";
import { Avatar, MyAvatar, Star } from "@/Avatar";
import { PlayerLink } from "@/ProfileParts";
import { PAGE_TOP, Screen } from "@/Screen";
import { UpgradeCard } from "@/UpgradeCard";
import { StandingLine } from "@/StandingLine";
import { MondayCard } from "@/MondayCard";
import { askForRating } from "@/rating";
import { feel } from "@/feel";
import { useCountTo, useWhenSeen } from "@/use-when-seen";
import { weekAtTarget } from "@/rating-ask";
import { ShareWeekRow } from "@/ShareWeekRow";
import { shareWeekShown } from "@/share-week";
import { Body, Button, Card, Hairline, Head, Label, Press, Ring, Skeleton } from "@/ui";
import { color } from "@/theme";

// Week (the website's /log/week): this week's training against the target
// the player set, the seven days, today's line, what was logged, and the
// board of friends. A day with nothing on it is just a day: nothing here
// counts what was not done, and there is no streak.
//
// Training the player said the length of, with no clock, is marked "Not
// timed" in the list: it is on their week and on no board
// (lib/elite/training-clock.ts).
//
// The ONE upgrade prompt of the free app sits on this screen, under the
// friends board (src/UpgradeCard.tsx; lib/elite/upgrade-card.ts decides whether it
// shows). There is none anywhere else.
export default function MyWeek() {
  const router = useRouter();
  const week = useFreeWeek();
  const w = week.data;
  const me = useMe();
  const [prefs] = usePrefs();
  // Strive Pro is on: this is a member, and the one upgrade card is not
  // for them. Strive Pro ended: one calm line, put away with a tap.
  const train = hasTrain(me.data?.state);
  const ended = me.data?.free?.proEnded === true && !prefs.proEndedSeen;
  // Strive Pro is on again: if it ever ends again, the line is said again.
  useEffect(() => {
    if (train && prefs.proEndedSeen) void setPref("proEndedSeen", false);
  }, [train, prefs.proEndedSeen]);
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  // THE RING AND THE BOARD MOVE IN FRONT OF THE PLAYER (src/use-when-seen.ts):
  // after a post made from another screen, the time counts up, the ring
  // fills, the bars grow and the player's row climbs past a friend once
  // this tab is in view, never behind another one.
  const reduce = useReducedMotion();
  const minutes = useWhenSeen(w?.minutes ?? 0);
  const seenBoard = useWhenSeen(w?.board);
  const counted = useCountTo(minutes, reduce);
  // A ROW CLIMBS only when the order of the board really changed: the rows
  // are told to slide one beat before the new order is drawn, and told to
  // stop after it, so nothing else that moves the page ever slides a row.
  const [board, setBoard] = useState(seenBoard);
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    if (seenBoard === board) return;
    if (reduce || !seenBoard || !board || orderOf(seenBoard) === orderOf(board)) return setBoard(seenBoard);
    setMoving(true);
    const id = setTimeout(() => setBoard(seenBoard), 40);
    return () => clearTimeout(id);
  }, [seenBoard, board, reduce]);
  useEffect(() => {
    if (!moving) return;
    const id = setTimeout(() => setMoving(false), 800);
    return () => clearTimeout(id);
  }, [moving]);
  // the player's own row moved up a place while they watched: felt, once
  const place = board?.find((r) => r.me)?.place ?? null;
  const lastPlace = useRef<number | null>(null);
  useEffect(() => {
    if (place !== null && lastPlace.current !== null && place < lastPlace.current) feel("drill");
    lastPlace.current = place;
  }, [place]);
  // the week reached its target: one of the good moments to ask for an App
  // Store rating (src/rating-ask.ts says whether it may)
  const atTarget = w ? weekAtTarget(w.minutes, w.target) : false;
  useEffect(() => {
    if (atTarget) void askForRating("week_target");
  }, [atTarget]);

  function remove(id: string) {
    Alert.alert("Delete this entry?", "The time comes off your week.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          void deleteEntry(id)
            .then((r) => {
              if (!r.ok) return;
              setGone((g) => new Set([...g, id]));
              return refreshFree();
            })
            .catch(() => undefined),
      },
    ]);
  }

  if (!w) {
    return (
      <Screen onRefresh={refreshFree}>
        <View style={{ paddingHorizontal: 20, paddingTop: PAGE_TOP }}>
          <Head size={40}>Your week</Head>
        </View>
        {week.isError || week.isPaused ? (
          <View style={{ margin: 20 }}>
            <Body dim>{OFFLINE_MESSAGE}</Body>
            <Button quiet style={{ marginTop: 16 }} label="Try again" busy={week.isFetching} onPress={() => void week.refetch()} />
          </View>
        ) : (
          <View style={{ margin: 20, gap: 14 }}>
            <Skeleton height={150} />
            <Skeleton height={90} />
          </View>
        )}
      </Screen>
    );
  }

  const entries = w.entries.filter((e) => !gone.has(e.id));
  const rows = board ?? w.board;
  const boardTop = Math.max(0, ...rows.map((r) => r.minutes));
  const alone = rows.length <= 1;
  const invite = () => void Share.share(inviteShare(w)).catch(() => undefined);

  return (
    <Screen onRefresh={refreshFree}>
      <View style={{ paddingHorizontal: 20, paddingTop: PAGE_TOP }}>
        <Head size={40}>Your week</Head>
        <Body dim size={13.5} style={{ marginTop: 6 }}>
          {w.label}
        </Body>
      </View>

      {/* the week's card: Sunday noon and Monday, then gone */}
      <MondayCard card={w.weekCard} recap={w.recap} onDismiss={(best) => (best ? void askForRating("best_week") : undefined)} />

      {ended ? (
        <Card style={styles.ended}>
          <Body size={14.5}>{PRO_ENDED_LINE}</Body>
          <Press onPress={() => void setPref("proEndedSeen", true)} style={styles.endedGot} accessibilityLabel={PRO_ENDED_DISMISS}>
            <Label dim size={14}>
              {PRO_ENDED_DISMISS}
            </Label>
          </Press>
        </Card>
      ) : null}

      {/* a clock that is running or ready to post, always in sight */}
      <ClockRow />

      <View style={styles.ringRow}>
        {/* gold against the friend with the most time this week, full on top
            of the board; the target is never shown (Nov 29 2026) */}
        <Ring size={132} stroke={10} value={raceShare(minutes, rows)}>
          <Head size={28}>{fmtDuration(counted)}</Head>
          <Body dim size={11.5}>this week</Body>
        </Ring>
        <View style={{ flex: 1 }}>
          {w.todayLine ? (
            <>
              {w.todayLine.strong ? <Label size={17}>{w.todayLine.strong}</Label> : null}
              {w.todayLine.rest ? (
                <Body dim size={14} style={{ marginTop: 4 }}>
                  {w.todayLine.rest}
                </Body>
              ) : null}
            </>
          ) : null}
          {w.gymLine ? (
            <Body dim size={14} style={{ marginTop: 6 }}>
              {w.gymLine}
            </Body>
          ) : null}
        </View>
      </View>

      <View style={styles.strip}>
        {w.strip.map((d) => (
          <View key={d.day} style={styles.day} accessible accessibilityLabel={stripDayLabel(d)}>
            <Label size={12} style={{ color: d.today ? color.bone : color.faint }}>
              {d.letter}
            </Label>
            <View style={[styles.mark, d.trained ? styles.trained : d.planned ? styles.planned : null]} />
          </View>
        ))}
      </View>
      <View style={styles.planRow}>
        <Body dim size={13.5} style={{ flex: 1 }}>
          {w.splitLine ?? ""}
        </Body>
        <Press onPress={() => router.push("/week-plan")} style={{ minHeight: 44, justifyContent: "center" }} accessibilityLabel="Change your target and days">
          <Label dim size={14}>
            Change
          </Label>
        </Press>
      </View>

      <View style={{ marginHorizontal: 20, marginTop: 26 }}>
        <Label size={17}>{BOARD_TITLE}</Label>
        {/* where you stand, and the gap to the next friend */}
        <StandingLine board={w.board} perDay={perDayMinutes(w.target, w.planDays.length)} style={{ marginTop: 6 }} />
        <Card style={{ marginTop: 10, padding: 0 }}>
          {rows.map((r, i) => (
            // a row that passes a friend slides up into its new place
            <Animated.View key={r.id} layout={moving ? LinearTransition.duration(480).easing(Easing.out(Easing.cubic)) : undefined}>
              {i > 0 ? <Hairline /> : null}
              <PlayerLink id={r.id} you={r.me} first={firstNameOf(r.name)} said={`${r.place}. ${r.me ? "You" : r.name}${r.starred ? `, ${STAR_LABEL}` : ""}. ${r.time}`} style={styles.row}>
                <Head size={20} style={{ width: 24, color: r.me ? color.bone : color.faint }}>
                  {String(r.place)}
                </Head>
                {r.me ? <MyAvatar uri={r.photo} initials={initialsOf(r.name)} size={40} /> : <Avatar uri={r.photo} initials={initialsOf(r.name)} size={40} />}
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Label numberOfLines={1} style={{ color: r.me ? color.bone : color.dim }}>
                      {r.me ? "You" : r.name}
                    </Label>
                    {r.starred ? <Star /> : null}
                  </View>
                  {/* the week side by side: each bar is that player's
                      time against the most anyone on the board trained */}
                  <View style={styles.track}>
                    <Bar share={barShare(r.minutes, boardTop)} me={r.me} still={reduce} />
                  </View>
                </View>
                <Head size={20}>{r.time}</Head>
              </PlayerLink>
            </Animated.View>
          ))}
        </Card>
        {alone ? (
          <>
            <Body dim size={13.5} style={{ marginTop: 10 }}>
              {BOARD_EMPTY_LINE}
            </Body>
            <Button quiet style={{ marginTop: 12 }} label="Send my link" onPress={invite} />
          </>
        ) : null}
      </View>

      {/* Share my week: one quiet row, under the board so the board keeps
          the first screen. There once the player has trained this week. */}
      {shareWeekShown(w.minutes) ? <ShareWeekRow /> : null}

      {/* the ONE upgrade prompt: under the board, so the board keeps the
          first screen and the friends come before the offer */}
      <UpgradeCard place="week" member={train} area={w.upgrade.area} sessions={w.upgrade.sessions} quiz={w.upgrade.quiz === true} />

      {entries.length ? (
        <View style={{ marginHorizontal: 20, marginTop: 26 }}>
          <Label size={17}>Logged this week</Label>
          <Card style={{ marginTop: 10, padding: 0 }}>
            {entries.map((e, i) => (
              <View key={e.id}>
                {i > 0 ? <Hairline /> : null}
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Label>{e.label}</Label>
                    <Body dim size={12.5}>
                      {[e.kind === "gym" ? "Gym" : "Training", e.photo ? "posted" : null, e.timed === false ? NOT_TIMED : null].filter(Boolean).join(", ")}
                    </Body>
                  </View>
                  <Label>{fmtDuration(e.minutes)}</Label>
                  <Press onPress={() => remove(e.id)} style={{ minHeight: 44, minWidth: 44, alignItems: "flex-end", justifyContent: "center" }} accessibilityLabel={`Delete ${e.label}, ${fmtDuration(e.minutes)}`}>
                    <Label dim size={13}>
                      Delete
                    </Label>
                  </Press>
                </View>
              </View>
            ))}
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}

// The order of the board, as one word: who is where.
const orderOf = (rows: readonly { id: string }[]): string => rows.map((r) => r.id).join(",");

// One bar of the friends board: it grows to its length when the board is
// first drawn, and to its new length when the time behind it changes. The
// player's own is the gold one.
function Bar({ share, me, still }: { share: number; me: boolean; still: boolean }) {
  const w = useSharedValue(still ? share : 0);
  useEffect(() => {
    w.value = still ? share : withTiming(share, { duration: 700, easing: Easing.out(Easing.cubic) });
  }, [share, still, w]);
  const style = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return <Animated.View style={[styles.bar, me ? styles.barMe : null, style]} />;
}

const styles = StyleSheet.create({
  ringRow: { flexDirection: "row", alignItems: "center", gap: 18, marginHorizontal: 20, marginTop: 22 },
  strip: { flexDirection: "row", marginHorizontal: 20, marginTop: 22 },
  day: { flex: 1, alignItems: "center", gap: 8 },
  mark: { width: 22, height: 22, borderRadius: 11, backgroundColor: color.fill2 },
  planned: { backgroundColor: "transparent", borderWidth: 1.5, borderColor: "rgba(242,239,232,0.45)" },
  trained: { backgroundColor: color.gold },
  planRow: { flexDirection: "row", alignItems: "center", marginHorizontal: 20, marginTop: 8 },
  ended: { marginHorizontal: 20, marginTop: 18, padding: 16 },
  endedGot: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", marginTop: 4 },
  track: { height: 5, borderRadius: 3, backgroundColor: color.fill2, marginTop: 7, overflow: "hidden" },
  bar: { height: 5, borderRadius: 3, backgroundColor: "rgba(242,239,232,0.42)" },
  // their own time is the gold one, like the ring above it
  barMe: { backgroundColor: color.gold },
  row: { minHeight: 66, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16 },
});
