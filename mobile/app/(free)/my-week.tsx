import { useEffect, useRef, useState } from "react";
import { Alert, Share, StyleSheet, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from "react-native-reanimated";
import { fmtDuration } from "@shared/time-trained";
import { BOARD_EMPTY_LINE, BOARD_TITLE, STAR_LABEL, firstNameOf, initialsOf, perDayMinutes, raceShare, stripDayLabel, type BoardRow } from "@shared/tracker";
import { KEEP_PRO_BUTTON, KEEP_PRO_NOT_NOW, KEEP_PRO_SAFARI, KEEP_PRO_TITLE, PRO_ENDED_DISMISS, PRO_ENDED_LINE, keepProBody } from "@shared/one-app";
import { NOT_TIMED } from "@shared/training-clock";
import { ClockRow } from "@/ClockRow";
import { OFFLINE_MESSAGE } from "@/api/client";
import { KidWeek } from "@/KidScreens";
import { useMe } from "@/api/queries";
import { hasTrain } from "@/navigation";
import { barShare, inviteShare, standingLine } from "@/social-view";
import { setPref, usePrefs } from "@/prefs";
import { deleteEntry, refreshFree, useFreeWeek, usePublicBoard } from "@/api/free";
import { PUBLIC_BOARD_EMPTY, PUBLIC_BOARD_HIDDEN, PUBLIC_BOARD_NOTE, PUBLIC_BOARD_TITLE } from "@shared/discovery";
import { BoardTabs } from "@/FeedTabs";
import { useBoardTab } from "@/board-tab";
import { Avatar, MyAvatar, Star } from "@/Avatar";
import { PlayerLink } from "@/ProfileParts";
import { PAGE_TOP, Screen } from "@/Screen";
import { StandingLine } from "@/StandingLine";
import { MondayCard } from "@/MondayCard";
import { askForRating } from "@/rating";
import { feel, sfx } from "@/feel";
import { useCountTo, useWhenSeen } from "@/use-when-seen";
import { BOARD_MOTION, boardCountDelay, boardRowDelay, placeRose } from "@/count-up";
import { weekAtTarget } from "@/rating-ask";
import { ShareWeekRow } from "@/ShareWeekRow";
import { useStartPro } from "@/use-start-pro";
import { shareWeekShown } from "@/share-week";
import { Body, Button, Card, Hairline, Head, Label, Press, Ring, Skeleton } from "@/ui";
import { color } from "@/theme";

// Week (the website's /log/week): this week's training against the target
// the player set, the seven days, today's line, what was logged, and the
// board of friends, or, with "Everyone" picked over it, the public board,
// "Top players this week" (Dec 7 2026, lib/elite/discovery.ts). A day with nothing on it is just a day: nothing here
// counts what was not done, and there is no streak.
//
// Training the player said the length of, with no clock, is marked "Not
// timed" in the list: it is on their week and on no board
// (lib/elite/training-clock.ts).
//
// No upgrade prompt here (Dec 1 2026): the free app's one prompt is the
// Strive Elite cover on the Train tab (app/(free)/train.tsx). The days a player
// trains are never asked; a split set before then is still shown.
// KID MODE (116, lib/elite/kid-mode.ts): a kid account's own Week,
// with nothing social on it (src/KidScreens.tsx).
export default function MyWeekTab() {
  const kid = useMe().data?.kid === true;
  return kid ? <KidWeek /> : <MyWeek />;
}

function MyWeek() {
  const week = useFreeWeek();
  const w = week.data;
  const me = useMe();
  const [prefs] = usePrefs();
  // Strive Elite is on: this is a member. Strive Elite ended: one calm line,
  // put away with a tap.
  const train = hasTrain(me.data?.state);
  const ended = me.data?.free?.proEnded === true && !prefs.proEndedSeen;
  // the month that ended was an earned one: "Keep Strive Elite?" (one-app.ts)
  const keep = me.data?.free?.keepPro ?? null;
  const startPro = useStartPro();
  // Strive Elite is on again: if it ever ends again, the line is said again.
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
  // THE PUBLIC BOARD (Dec 7 2026): "Friends · Everyone" over the board, the
  // choice remembered on this phone. Offered only once the server can say
  // who is findable (migration 101); until then the friends board alone.
  const pub = usePublicBoard();
  const [boardTab, setBoardTab] = useBoardTab();
  const everyoneOffered = pub.data?.available === true;
  const everyone = everyoneOffered && boardTab === "everyone";
  // PULL TO REFRESH plays the week again: the ring fills, every time counts
  // up from 0 and the bars grow, once the fresh numbers are in
  const [replay, setReplay] = useState(0);
  const refresh = () => refreshFree().finally(() => setReplay((n) => n + 1));
  // the first look counts up from 0, like the film (src/use-when-seen.ts)
  const counted = useCountTo(minutes, reduce, { replay });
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
  // the player's own row moved up a place while they watched: felt, heard
  // and lit up gold, once (src/count-up.ts placeRose: never on the way
  // down, never on the first look)
  const place = board?.find((r) => r.me)?.place ?? null;
  const lastPlace = useRef<number | null>(null);
  const [passed, setPassed] = useState(0);
  useEffect(() => {
    if (placeRose(lastPlace.current, place)) {
      feel("drill");
      sfx("passed");
      setPassed((n) => n + 1);
    }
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
  const pubTop = Math.max(0, ...(pub.data?.board ?? []).map((x) => x.minutes));
  const invite = () => void Share.share(inviteShare(w)).catch(() => undefined);
  // the line over the board comes in again whenever it says something new
  const stand = standingLine(w.board, perDayMinutes(w.target, w.planDays.length));
  const standKey = stand ? `${stand.strong} ${stand.rest ?? ""}` : "none";

  return (
    <Screen onRefresh={refresh}>
      <View style={{ paddingHorizontal: 20, paddingTop: PAGE_TOP }}>
        <Head size={40}>Your week</Head>
        <Body dim size={13.5} style={{ marginTop: 6 }}>
          {w.label}
        </Body>
      </View>

      {/* the week's card: Sunday noon and Monday, then gone */}
      <MondayCard card={w.weekCard} recap={w.recap} onDismiss={(best) => (best ? void askForRating("best_week") : undefined)} />

      {ended && keep ? (
        // An earned month of Strive Elite ran out (Coach Yinka Dec 1 2026):
        // asked once, "Keep Strive Elite?", and put away for good with "Not now".
        <Card style={styles.ended}>
          <Head size={24}>{KEEP_PRO_TITLE}</Head>
          <Body dim size={14.5} style={{ marginTop: 8 }}>
            {keepProBody(keep.price)}
          </Body>
          {startPro.error ? (
            <Body size={13.5} style={{ marginTop: 10, color: color.danger }}>
              {startPro.error}
            </Body>
          ) : null}
          {startPro.inSafari ? (
            <Body dim size={13.5} style={{ marginTop: 10 }}>
              {KEEP_PRO_SAFARI}
            </Body>
          ) : null}
          <Button style={{ marginTop: 16 }} label={KEEP_PRO_BUTTON} busy={startPro.busy} onPress={() => void startPro.start()} />
          <Press onPress={() => void setPref("proEndedSeen", true)} style={styles.endedGot} accessibilityLabel={KEEP_PRO_NOT_NOW}>
            <Label dim size={14}>
              {KEEP_PRO_NOT_NOW}
            </Label>
          </Press>
        </Card>
      ) : ended ? (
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
        <Ring key={`ring-${replay}`} size={132} stroke={10} value={raceShare(minutes, rows)}>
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
      {w.splitLine ? (
        <View style={styles.planRow}>
          <Body dim size={13.5} style={{ flex: 1 }}>
            {w.splitLine}
          </Body>
        </View>
      ) : null}

      {everyoneOffered ? (
        <View style={{ marginHorizontal: 20, marginTop: 22 }}>
          <BoardTabs tab={boardTab} onPick={setBoardTab} />
        </View>
      ) : null}

      {everyone ? (
        <View style={{ marginHorizontal: 20, marginTop: 10 }}>
          <Label size={17}>{PUBLIC_BOARD_TITLE}</Label>
          <Body dim size={13} style={{ marginTop: 4 }}>
            {PUBLIC_BOARD_NOTE}
          </Body>
          {pub.data!.hidden ? (
            <Body dim size={13.5} style={{ marginTop: 8 }}>
              {PUBLIC_BOARD_HIDDEN}
            </Body>
          ) : null}
          {pub.data!.board.length === 0 ? (
            <Body dim size={13.5} style={{ marginTop: 12 }}>
              {PUBLIC_BOARD_EMPTY}
            </Body>
          ) : (
            <Card style={{ marginTop: 10, padding: 0, overflow: "hidden" }}>
              {pub.data!.board.map((r, i) => {
                return (
                  <Animated.View key={r.id} entering={reduce ? FadeIn.duration(250) : FadeInDown.delay(boardRowDelay(Math.min(i, 8))).duration(BOARD_MOTION.riseMs)}>
                    {i > 0 ? <Hairline /> : null}
                    <FriendRow r={r} i={Math.min(i, 8)} boardTop={pubTop} reduce={reduce} replay={replay} passed={0} />
                  </Animated.View>
                );
              })}
            </Card>
          )}
        </View>
      ) : (
      <View style={{ marginHorizontal: 20, marginTop: everyoneOffered ? 10 : 26 }}>
        <Label size={17}>{BOARD_TITLE}</Label>
        {/* where you stand, and the gap to the next friend: it rises in a
            beat after the board starts, and again whenever it says
            something new ("You're 1 session away from beating ...") */}
        <Animated.View key={standKey} entering={reduce ? FadeIn.duration(250) : FadeInDown.delay(260).duration(420)}>
          <StandingLine board={w.board} perDay={perDayMinutes(w.target, w.planDays.length)} style={{ marginTop: 6 }} />
        </Animated.View>
        <Card style={{ marginTop: 10, padding: 0, overflow: "hidden" }}>
          {rows.map((r, i) => (
            // the rows rise one after another (the film's board); a row
            // that passes a friend slides up into its new place
            <Animated.View
              key={r.id}
              entering={reduce ? FadeIn.duration(250) : FadeInDown.delay(boardRowDelay(i)).duration(BOARD_MOTION.riseMs)}
              layout={moving ? LinearTransition.duration(480).easing(Easing.out(Easing.cubic)) : undefined}
            >
              {i > 0 ? <Hairline /> : null}
              <FriendRow r={r} i={i} boardTop={boardTop} reduce={reduce} replay={replay} passed={r.me ? passed : 0} />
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
      )}

      {/* Share my week: one quiet row, under the board so the board keeps
          the first screen. There once the player has trained this week. */}
      {shareWeekShown(w.minutes) ? <ShareWeekRow /> : null}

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

const GLOW_ALPHA = BOARD_MOTION.glowAlpha;

// The order of the board, as one word: who is where.
const orderOf = (rows: readonly { id: string }[]): string => rows.map((r) => r.id).join(",");

// One row of the friends board, the film's: the player's own is gold (place,
// name, time, and a gold ring around the face), every time counts up from 0
// the first time the board is seen, a row lower down a beat later, and the
// player's own row washes gold when it passes a friend. The screen reader
// hears the time itself, never the count.
function FriendRow({ r, i, boardTop, reduce, replay, passed }: { r: BoardRow; i: number; boardTop: number; reduce: boolean; replay: number; passed: number }) {
  const time = useCountTo(r.minutes, reduce, { ms: BOARD_MOTION.countMs, delay: boardCountDelay(i), replay });
  const tone = r.me ? color.gold : undefined;
  return (
    <PlayerLink id={r.id} you={r.me} first={firstNameOf(r.name)} said={`${r.place}. ${r.me ? "You" : r.name}${r.starred ? `, ${STAR_LABEL}` : ""}. ${r.time}`} style={styles.row}>
      {r.me ? <Glow passed={passed} /> : null}
      <Head size={20} style={{ width: 26, color: tone ?? color.faint }}>
        {String(r.place)}
      </Head>
      <View style={[styles.face, r.me ? styles.faceMe : null]}>
        {r.me ? <MyAvatar uri={r.photo} initials={initialsOf(r.name)} size={46} /> : <Avatar uri={r.photo} initials={initialsOf(r.name)} size={46} />}
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Label numberOfLines={1} style={{ color: tone ?? color.dim }}>
            {r.me ? "You" : r.name}
          </Label>
          {r.starred ? <Star /> : null}
        </View>
        {/* the week side by side: each bar is that player's
            time against the most anyone on the board trained */}
        <View style={styles.track}>
          <Bar share={barShare(r.minutes, boardTop)} me={r.me} still={reduce} delay={boardCountDelay(i)} replay={replay} />
        </View>
      </View>
      <Head size={23} style={tone ? { color: tone } : undefined}>
        {fmtDuration(time)}
      </Head>
    </PlayerLink>
  );
}

// The gold wash on the player's own row when it passes a friend: up and
// away again over a second (src/count-up.ts passGlow). A wash of colour,
// not a move, so it stays with Reduce Motion too.
function Glow({ passed }: { passed: number }) {
  const g = useSharedValue(0);
  useEffect(() => {
    if (passed <= 0) return;
    g.value = withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: BOARD_MOTION.glowMs, easing: Easing.linear }));
  }, [passed, g]);
  // the same curve as passGlow, written out: this runs on the UI thread
  const style = useAnimatedStyle(() => ({ opacity: GLOW_ALPHA * Math.sin(Math.PI * Math.min(1, Math.max(0, g.value))) }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.glow, style]} />;
}

// One bar of the friends board: it grows to its length when the board is
// first drawn, and to its new length when the time behind it changes. The
// player's own is the gold one.
function Bar({ share, me, still, delay = 0, replay = 0 }: { share: number; me: boolean; still: boolean; delay?: number; replay?: number }) {
  const w = useSharedValue(still ? share : 0);
  useEffect(() => {
    w.value = still ? share : withDelay(delay, withTiming(share, { duration: 700, easing: Easing.out(Easing.cubic) }));
  }, [share, still, w, delay]);
  // pull to refresh: the bar grows again from nothing
  const lastReplay = useRef(replay);
  useEffect(() => {
    if (replay === lastReplay.current) return;
    lastReplay.current = replay;
    if (!still) w.value = withSequence(withTiming(0, { duration: 0 }), withDelay(delay, withTiming(share, { duration: 700, easing: Easing.out(Easing.cubic) })));
  }, [replay, still, share, delay, w]);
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
  row: { minHeight: 70, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16 },
  // every face sits in the same box so the names line up; the player's
  // own has the film's ring: a black gap, then gold
  face: { width: 54, height: 54, borderRadius: 27, alignItems: "center", justifyContent: "center" },
  faceMe: { borderWidth: 2, borderColor: color.gold, backgroundColor: color.black },
  glow: { backgroundColor: color.gold },
});
