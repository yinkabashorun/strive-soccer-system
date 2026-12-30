import { useNotifyAsk } from "./notify-ask";
import { FIXTURES } from "./config";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TeamDrillsCard } from "@/TeamDrillsCard";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";
import { dropDue, shortDate, todayName } from "@shared/experience";
import { fmtDuration } from "@shared/time-trained";
import { AFTER_WEEK_MORE } from "@shared/session-flow";
import type { AppSession, AppWeek } from "@shared/app-contract";
import { keys, useMe, useWeek } from "@/api/queries";
import { queryClient } from "@/api/queryClient";
import { seenWeek } from "@/prefs";
import { PAGE_TOP, Screen } from "@/Screen";
import { useMyPhoto } from "@/usePhoto";
import { HERO_SHADE, Shade, wordsShade } from "@/Shade";
import { Body, Button, Card, Disc, Eyebrow, Head, Icon, Label, Press, Ring, Skeleton } from "@/ui";
import { color, radius } from "@/theme";
import { tick } from "@/feel";
import { CoursesList } from "@/CoursesList";
import { ONE_APP_ROUTE } from "@/navigation";
import { useRefused, useTicks } from "@/outbox";
import { REFUSED_LINE, UNSENT_LINE } from "@/outbox-core";
import { useCountTo, useWhenSeen } from "@/use-when-seen";
import { HOME_MOTION, doneKey, doneSet, newlyDone } from "@/count-up";
import { PopIn } from "@/PopIn";
import { LiveCallCard } from "@/LiveCallCard";

// Home (approved mock v4): one photo card, one button. The day and the
// week at the top, today's session as the card with why it matters (the
// goal ladder) and Start, then the week's sessions as circles and the time
// trained, all time. Nothing counts what was missed.
//
// ONE screen, two places (lib/elite/one-app.ts):
//   - the member app's Home tab (app/(tabs)/index.tsx)
//   - the Train tab Strive Elite adds to the free tabs (app/(free)/train.tsx,
//     `train`). There the member's Week and Courses tabs do not exist, so
//     this screen also carries what they said: the week's line, the truth
//     about saving, and the Courses shelf under the week.
export function HomeScreen({ train = false }: { train?: boolean }) {
  const router = useRouter();
  const me = useMe();
  const week = useWeek();
  const photo = useMyPhoto();
  const w = week.data;
  // the truth about saving, said once (the member app says it on Week)
  const unsent = useTicks().length > 0;
  const refused = useRefused();
  const notSaved = Boolean(w?.sessions.some((s) => s.drills.some((d) => refused.includes(d.id))));
  // NOTIFICATIONS (Dec 30 2026, src/notify-ask.ts): a member with no
  // friends tab is asked here; a Strive Elite player with Friends is asked there
  useNotifyAsk(!train && Boolean(me.data) && !FIXTURES);

  // The Monday drop, once per new week, before anything in it is done.
  useFocusEffect(
    useCallback(() => {
      const pid = me.data?.player?.id;
      if (!w || !pid || w.onBreak) return;
      const plan = w.sessions.filter((s) => !s.extra);
      const anyDone = w.sessions.some((s) => s.done > 0);
      void seenWeek(pid).then((seen) => {
        if (dropDue({ seenWeek: seen, week: w.week, sessions: plan.length, anyDone })) router.push("/drop");
      });
    }, [w, me.data?.player?.id, router])
  );

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.week }),
      queryClient.invalidateQueries({ queryKey: keys.live }),
      train ? queryClient.invalidateQueries({ queryKey: keys.courses }) : null,
    ]);
  const firstName = me.data?.viewer.firstName ?? "";
  const unread = (me.data?.unread ?? 0) > 0;
  const planSessions = w?.sessions.filter((s) => !s.extra) ?? [];
  const doneShare = planSessions.length ? planSessions.filter((s) => s.complete).length / planSessions.length : 0;
  const current = w?.sessions.find((s) => s.n === w.current) ?? null;

  // AFTER A SESSION, IN FRONT OF THE PLAYER (the film, Home at 42 s): the
  // ring fills, the time trained counts up and the dot of the session just
  // done pops in gold. Each number is held until Home is in view
  // (src/use-when-seen.ts), and remembered past this screen for this
  // player's week, so it moves when it changed since the player last saw
  // it, and never on an ordinary visit or the first look.
  const reduce = useReducedMotion();
  const pid = me.data?.player?.id;
  const seenKey = pid && w && w.week > 0 ? `home:${pid}:${w.week}` : null;
  const shownShare = useWhenSeen(w ? doneShare : undefined, seenKey && `${seenKey}:ring`) ?? 0;
  const shownTotal = useWhenSeen(w ? w.totalMinutes : undefined, seenKey && `${seenKey}:total`) ?? 0;
  const shownDone = useWhenSeen(w ? doneKey(planSessions) : undefined, seenKey && `${seenKey}:done`);
  const lastDone = useRef(shownDone);
  const popped = useMemo(() => newlyDone(lastDone.current, shownDone), [shownDone]);
  useEffect(() => {
    lastDone.current = shownDone;
  }, [shownDone]);
  const doneNow = new Set(doneSet(shownDone));

  return (
    <Screen onRefresh={refresh}>
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Head size={40}>{todayName()}</Head>
          <Body dim size={13.5} style={{ marginTop: 6 }}>
            {w && w.week > 0 ? `Week ${w.week} · ` : ""}
            {shortDate()}
          </Body>
          {/* the countdown on an earned month of Strive Elite (Dec 1 2026) */}
          {me.data?.free?.countdown ? (
            <Label size={13} style={{ marginTop: 6, color: color.gold }}>
              {me.data.free.countdown}
            </Label>
          ) : null}
        </View>
        {/* The Inbox: a small bell, and a quiet gold dot while a note has
            not been read. Never a red number. */}
        <Press
          onPress={() => router.push("/inbox")}
          style={styles.bell}
          accessibilityLabel={unread ? "Inbox, something new" : "Inbox"}
        >
          <Icon name="bell" size={22} stroke={color.dim} />
          {unread ? <View style={styles.bellDot} /> : null}
        </Press>
        <Press onPress={() => router.navigate((train ? ONE_APP_ROUTE.you : "/you") as Href)} accessibilityLabel="You">
          {/* drawn again once the week is in, starting where it stands */}
          <Ring key={w ? "week" : "none"} size={58} stroke={4} value={shownShare} from={shownShare} duration={HOME_MOTION.ringMs}>
            <View style={styles.initials}>
              {photo ? (
                <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" />
              ) : (
                <Label size={14}>{initials(me.data?.viewer.name ?? "")}</Label>
              )}
            </View>
          </Ring>
        </Press>
      </View>

      {/* the team's coach's drills this week (117), above today's session */}
      {train ? (
        <View style={{ marginHorizontal: 14, marginTop: 18 }}>
          <TeamDrillsCard />
        </View>
      ) : null}

      {!w ? (
        <View style={{ marginHorizontal: 14, marginTop: 18, gap: 14 }}>
          <Skeleton height={452} r={radius.card} />
          <Skeleton height={46} width="70%" r={23} />
        </View>
      ) : w.onBreak ? (
        <Card style={styles.note}>
          <Head size={28}>{w.onBreak.line}</Head>
          <Body dim style={{ marginTop: 10 }}>
            Everything you have trained is saved. Your week picks back up when you are back.
          </Body>
        </Card>
      ) : w.week === 0 ? (
        <Card style={styles.note}>
          <Head size={30}>Your first week is coming, {firstName}</Head>
          <Body dim style={{ marginTop: 12 }}>
            It is being built around your answers. It shows up right here the moment it is ready.
          </Body>
        </Card>
      ) : current ? (
        <Animated.View entering={FadeIn.duration(300)}>
          <Hero week={w} session={current} onStart={() => router.push(`/session/${current.n}`)} />
        </Animated.View>
      ) : (
        <WeekComplete week={w} onCheckin={() => router.push("/checkin")} />
      )}

      {w && w.week > 0 && !w.onBreak ? (
        <View style={styles.weekline}>
          <View style={styles.dots}>
            {planSessions.map((s) => (
              <Press key={s.n} onPress={() => router.push(`/session/${s.n}`)} accessibilityLabel={`${s.name}${s.complete ? ", done" : ""}`}>
                {doneNow.has(s.n) ? (
                  <PopIn pop={popped.includes(s.n)} still={reduce}>
                    <Disc size={46} earned>
                      <Icon name="check" size={18} stroke="#1a1408" />
                    </Disc>
                  </PopIn>
                ) : (
                  <View style={[styles.dot, s.n === w.current ? styles.dotNow : null]}>
                    <Head size={17} style={{ color: s.n === w.current ? color.bone : color.faint }}>
                      {String(s.n)}
                    </Head>
                  </View>
                )}
              </Press>
            ))}
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <AllTime minutes={shownTotal} still={reduce} />
            <Body dim size={12.5}>trained, all time</Body>
          </View>
        </View>
      ) : null}

      {/* The Sunday live call (107): under today's session, for a member
          whose offer includes it (the server sends nothing otherwise) */}
      {w ? <LiveCallCard /> : null}

      {train && w && w.week > 0 && !w.onBreak && (w.focus || notSaved || unsent) ? (
        <View style={{ marginHorizontal: 20, marginTop: 18, gap: 6 }}>
          {w.focus ? <Body style={{ fontSize: 16, lineHeight: 22 }}>{w.focus}</Body> : null}
          {notSaved || unsent ? (
            <Body dim={!notSaved} size={13}>
              {notSaved ? REFUSED_LINE : UNSENT_LINE}
            </Body>
          ) : null}
        </View>
      ) : null}

      {w && w.week > 0 && !w.onBreak ? (
        <View style={styles.more}>
          {w.oneMore ? (
            <Body dim size={14} style={{ textAlign: "center", marginBottom: 4 }}>
              {w.oneMore}
            </Body>
          ) : null}
          {w.weekDone ? (
            <Body dim size={14} style={{ textAlign: "center", marginBottom: 4 }}>
              {AFTER_WEEK_MORE}
            </Body>
          ) : null}
          <Press
            onPress={() => {
              tick();
              router.push("/extra");
            }}
            style={styles.quietRow}
            accessibilityLabel="Extra work"
          >
            <Icon name="plus" size={18} />
            <Label style={{ flex: 1 }}>Extra work</Label>
            <Icon name="chevron" size={16} stroke={color.faint} />
          </Press>
          {w.weekDone && !train ? (
            <Press
              onPress={() => {
                tick();
                router.push("/courses");
              }}
              style={styles.quietRow}
              accessibilityLabel="Courses"
            >
              <Icon name="play" size={16} fill={color.bone} />
              <Label style={{ flex: 1 }}>Courses</Label>
              <Icon name="chevron" size={16} stroke={color.faint} />
            </Press>
          ) : null}
        </View>
      ) : null}

      {/* The drill bank: every filmed drill, on video, for a paying member
          to watch and train (app/drills). Shown whatever the week holds. */}
      {w ? (
        <View style={[styles.more, w.week > 0 && !w.onBreak ? { marginTop: 8 } : null]}>
          <Press
            onPress={() => {
              tick();
              router.push("/drills" as Href);
            }}
            style={styles.quietRow}
            accessibilityLabel="Drill bank. Every drill, on video."
          >
            <Icon name="grid" size={18} />
            <View style={{ flex: 1, paddingVertical: 10 }}>
              <Label>Drill bank</Label>
              <Body dim size={13}>
                Every drill, on video.
              </Body>
            </View>
            <Icon name="chevron" size={16} stroke={color.faint} />
          </Press>
        </View>
      ) : null}

      {train ? (
        <View style={{ marginTop: 30 }}>
          <View style={{ paddingHorizontal: 20 }}>
            <Head size={28}>Courses</Head>
            <Body dim size={13.5} style={{ marginTop: 4 }}>
              On top of your week. Open one, watch the step, go do it.
            </Body>
          </View>
          <CoursesList />
        </View>
      ) : null}
    </Screen>
  );
}

// Time trained, all time. Drawn only once the week is in, so it starts at
// what the player last saw and counts only when that changed (never from 0
// on an ordinary visit).
function AllTime({ minutes, still }: { minutes: number; still: boolean }) {
  const shown = useCountTo(minutes, still, { first: false, ms: HOME_MOTION.countMs });
  return <Head size={28}>{fmtDuration(shown)}</Head>;
}

function initials(name: string): string {
  const p = name.trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}

// the photo card is this tall; the shade is worked out against it
const HERO_HEIGHT = 452;

function Hero({ week, session, onStart }: { week: AppWeek; session: AppSession; onStart: () => void }) {
  const plan = week.sessions.filter((s) => !s.extra);
  const index = plan.findIndex((s) => s.n === session.n);
  const eyebrow = session.extra ? "Today · Extra session" : `Today · Session ${index + 1} of ${plan.length}`;
  const ladder = week.ladder.filter((r) => r.key !== "week");
  // where the words start on the card, so the photo is already dark there
  const [wordsTop, setWordsTop] = useState<number | null>(null);
  return (
    <View style={styles.hero}>
      {session.image ? <Image source={{ uri: session.image }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} /> : null}
      <Shade id="hero" stops={wordsTop == null ? HERO_SHADE : wordsShade(wordsTop)} />
      <View style={styles.heroIn} onLayout={(e) => setWordsTop(e.nativeEvent.layout.y / HERO_HEIGHT)}>
        <Eyebrow>{eyebrow}</Eyebrow>
        <Head size={36} style={{ marginTop: 10 }} numberOfLines={2}>
          {session.headline ?? "Today's session"}
        </Head>
        {ladder.length ? (
          <View style={{ marginTop: 10, gap: 3 }}>
            {ladder.map((r) => (
              <Body key={r.key} size={13} numberOfLines={1} style={{ color: "rgba(242,239,232,0.8)" }}>
                <Body size={13} dim>{`${r.label}  `}</Body>
                {r.value}
              </Body>
            ))}
          </View>
        ) : null}
        <View style={styles.chips}>
          <Chip text={`${session.minutesTotal} min`} />
          <Chip text={`${session.total} drills`} />
          {session.done > 0 ? <Chip text={`${session.done} done`} /> : null}
        </View>
        <View style={styles.thumbs}>
          {session.drills.slice(0, 4).map((d) => (
            <View key={d.id} style={styles.thumb}>
              {d.poster ? <Image source={{ uri: d.poster }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
              {d.kind === "warmup" ? (
                <Label size={11} style={styles.thumbLabel}>
                  Warm-up
                </Label>
              ) : null}
            </View>
          ))}
        </View>
        <Button
          style={{ marginTop: 16 }}
          label={session.done > 0 ? "Keep going" : "Start session"}
          icon={<Icon name="play" size={20} fill={color.black} />}
          onPress={onStart}
        />
      </View>
    </View>
  );
}

function Chip({ text }: { text: string }) {
  return (
    <View style={styles.chip}>
      <Label size={12.5}>{text}</Label>
    </View>
  );
}

function WeekComplete({ week, onCheckin }: { week: AppWeek; onCheckin: () => void }) {
  return (
    <Card style={[styles.note, { alignItems: "center" }]}>
      <Ring size={150} stroke={10} value={1}>
        <Head size={30}>{`Week ${week.week}`}</Head>
      </Ring>
      <Head size={32} style={{ marginTop: 18, textAlign: "center" }}>
        Week complete
      </Head>
      <Body dim style={{ marginTop: 8, textAlign: "center" }}>
        {week.nextWeekLine}
      </Body>
      <Button style={{ marginTop: 18, alignSelf: "stretch" }} quiet label="Weekly check-in" onPress={onCheckin} />
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "flex-end", paddingHorizontal: 20, paddingTop: PAGE_TOP },
  bell: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginRight: 6, marginBottom: 7 },
  bellDot: { position: "absolute", top: 9, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: color.gold },
  initials: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#1c1c1c", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  hero: { marginHorizontal: 14, marginTop: 18, height: HERO_HEIGHT, borderRadius: radius.card, overflow: "hidden", backgroundColor: color.fill },
  heroIn: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 20 },
  chips: { flexDirection: "row", gap: 8, marginTop: 12 },
  chip: { height: 28, paddingHorizontal: 12, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.12)", justifyContent: "center" },
  thumbs: { flexDirection: "row", gap: 8, marginTop: 16 },
  thumb: { flex: 1, height: 64, borderRadius: 14, overflow: "hidden", backgroundColor: color.fill2 },
  thumbLabel: { position: "absolute", left: 6, bottom: 5, textShadowColor: "#000", textShadowRadius: 4 },
  weekline: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginHorizontal: 20, marginTop: 18 },
  dots: { flexDirection: "row", gap: 8 },
  dot: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: color.fill2, borderWidth: 1, borderColor: color.line },
  dotNow: { backgroundColor: color.black, borderWidth: 2.5, borderColor: color.bone },
  note: { marginHorizontal: 14, marginTop: 18, padding: 24 },
  more: { marginHorizontal: 14, marginTop: 22, gap: 8 },
  quietRow: { minHeight: 56, borderRadius: 18, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18 },
});
