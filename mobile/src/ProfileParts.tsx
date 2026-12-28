import { useEffect, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { useRouter, type Href } from "expo-router";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { fmtDuration } from "@shared/time-trained";
import { nyToday } from "@shared/time";
import type { AppProfile, AppTaggedPost } from "@shared/app-contract";
import { Avatar } from "@/Avatar";
import { Crest } from "@/Crest";
import { PhotoViewer, type ViewedPhoto, type ViewerAction } from "@/PhotoViewer";
import { CrewShareSheet } from "@/CrewShareSheet";
import { leaveTaggedPost, pinPost } from "@/api/social";
import { CREW_SHARE_WORDS, PIN_WORDS, TAG_WORDS, withPinsFirst } from "@shared/social-batch";
import { tick } from "@/feel";
import { deleteEntry, refreshFree, reportPost } from "@/api/free";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { Shade } from "@/Shade";
import { cardFromProfile, openCard } from "@/card-source";
import { levelPill, postFullWhen, postStamp, postWhen, PROFILE_BEATS } from "@/film-motion";
import { useCountUp } from "@/use-count-up";
import { Body, Eyebrow, Head, Icon, Label, MetalFill, Press, Ring } from "@/ui";
import { SUNDAY_LIVE_WORDS } from "@shared/sunday-live";
import { color } from "@/theme";

// The pieces a profile is made of, shared by the You tab (your own) and a
// friend's profile (app/player/[id].tsx), so the two can never drift.

// A player, wherever they are shown (the row of faces, a post, the friends
// board, a club): a tap opens their profile. Your own face is not a link;
// your profile is the You tab. `said` is what a screen reader says of the
// row, and the link adds what the tap does.
export function PlayerLink({ id, you, first, said, style, children }: { id: string; you: boolean; first: string; said: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const router = useRouter();
  if (you || !id) {
    return (
      <View style={style} accessible accessibilityLabel={said}>
        {children}
      </View>
    );
  }
  return (
    <Press style={style} onPress={() => router.push(`/player/${id}` as Href)} accessibilityRole="button" accessibilityLabel={`${said}. Open ${first}'s profile.`}>
      {children}
    </Press>
  );
}

// "Asked on Sunday Live" (109): one quiet mark under the name when one of
// the player's questions was asked on a live call. One mark, not one per call.
export function AskedOnLiveMark({ on }: { on?: boolean }) {
  if (!on) return null;
  return (
    <View style={styles.asked} accessible accessibilityLabel={SUNDAY_LIVE_WORDS.asked}>
      <Icon name="play" size={10} fill={color.gold} />
      <Label size={12} style={{ color: color.gold }}>
        {SUNDAY_LIVE_WORDS.asked}
      </Label>
    </View>
  );
}

// The level a player's training has earned. It only goes up. What the next
// level takes is said only to the player themselves.
export function LevelBar({ aura }: { aura: AppProfile["aura"] }) {
  return (
    <View style={styles.level} accessible accessibilityLabel={[aura.label, aura.next].filter(Boolean).join(". ")}>
      <Eyebrow>{aura.label}</Eyebrow>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.round(Math.min(1, Math.max(0, aura.progress)) * 100)}%` }]} />
      </View>
      {aura.next ? (
        <Body dim size={12.5} style={{ marginTop: 7 }}>
          {aura.next}
        </Body>
      ) : null}
    </View>
  );
}

// The photo in the level ring, with the level their training has earned
// on a metal pill across the ring's foot (the film's "LVL"). The ring
// closes first; the pill pops in as it lands, a little big and settling.
// With Reduce Motion the pill is simply there.
export function LevelRing({ aura, photo, initials }: { aura: AppProfile["aura"]; photo: string | null; initials: string }) {
  const reduce = useReducedMotion();
  const pop = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) {
      pop.value = 1;
      return;
    }
    pop.value = 0;
    pop.value = withDelay(PROFILE_BEATS.pill, withTiming(1, { duration: 400, easing: Easing.out(Easing.back(1.8)) }));
  }, [aura.level, reduce, pop]);
  const pill = useAnimatedStyle(() => ({ opacity: Math.min(1, pop.value * 2.5), transform: [{ scale: 0.5 + 0.5 * pop.value }] }));
  return (
    <View style={styles.ringBox}>
      <Ring size={104} stroke={5} value={aura.progress} duration={PROFILE_BEATS.ring}>
        <Avatar uri={photo} initials={initials} size={88} />
      </Ring>
      <View style={styles.pillRow} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={[styles.pill, pill]}>
          <MetalFill radius={10} />
          <Head size={14} style={styles.pillText}>
            {levelPill(aura.level)}
          </Head>
        </Animated.View>
      </View>
    </View>
  );
}

// Training this week, and all time. On a friend's profile (`count`) the two
// numbers count up to their real values over a second as the ring closes.
export function TwoNumbers({ weekMinutes, allMinutes, mine, count = false }: { weekMinutes: number; allMinutes: number; mine: boolean; count?: boolean }) {
  const opts = { run: count, delay: PROFILE_BEATS.countFrom, duration: PROFILE_BEATS.countFor };
  const week = useCountUp(weekMinutes, opts);
  const all = useCountUp(allMinutes, opts);
  return (
    <View style={styles.numbers}>
      <View style={styles.number} accessible accessibilityLabel={`${fmtDuration(weekMinutes)} this week`}>
        <Head size={36}>{fmtDuration(week)}</Head>
        <Body dim size={13}>
          this week
        </Body>
      </View>
      <View style={styles.divider} />
      <View style={styles.number} accessible accessibilityLabel={`${fmtDuration(allMinutes)} all time`}>
        <Head size={36}>{fmtDuration(all)}</Head>
        <Body dim size={13}>
          {mine ? "all time. It only ever goes up." : "all time"}
        </Body>
      </View>
    </View>
  );
}

// A player's clubs, side by side. A club the viewer is in too opens its
// page; any other is only named (its page is its members').
export function ClubRow({ clubs }: { clubs: AppProfile["clubs"] }) {
  const router = useRouter();
  if (clubs.length === 0) return null;
  return (
    <View style={{ marginTop: 26 }}>
      <Label dim size={12} style={styles.section}>
        Clubs
      </Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 18 }} style={{ marginTop: 12 }}>
        {clubs.map((c) => {
          const inside = (
            <>
              <Crest club={c} size={64} />
              <Label size={12.5} numberOfLines={2} style={{ textAlign: "center", marginTop: 8 }}>
                {c.name}
              </Label>
            </>
          );
          return c.mine ? (
            <Press key={c.id} style={styles.club} onPress={() => router.push(`/club/${c.id}` as Href)} accessibilityRole="button" accessibilityLabel={`${c.name}. Open the crew.`}>
              {inside}
            </Press>
          ) : (
            <View key={c.id} style={styles.club} accessible accessibilityLabel={c.name}>
              {inside}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

// Their training photos, newest first, three across, each with the day and
// time it was posted and how long it was ("Mon, 6:42 PM" over "45m"). A
// tap opens the photo full screen (src/PhotoViewer.tsx).
// Only the photos the viewer may see are ever sent (today's stay locked
// until the viewer has posted today), and when there is none to show the
// grid is simply not there: nobody is ever shown as not having trained.
//
// `lead` (a friend's profile): the newest photo comes first, big, with its
// kind and day in gold and its time over it, and the rest sit in the grid.
export function PostGrid({
  posts,
  first,
  mine,
  lead = false,
  pinned = [],
  tagged = [],
}: {
  posts: AppProfile["posts"];
  first: string;
  mine: boolean;
  lead?: boolean;
  // PINNED POSTS (122): the ids shown first, in pin order
  pinned?: string[];
  // TRAINED TOGETHER (122): posts other players made with this player tagged
  tagged?: AppTaggedPost[];
}) {
  const { width } = useWindowDimensions();
  const router = useRouter();
  type Post = AppProfile["posts"][number];
  const [open, setOpen] = useState<(ViewedPhoto & { post: Post; tag?: AppTaggedPost }) | null>(null);
  const [crewFor, setCrewFor] = useState<string | null>(null);
  if (posts.length === 0 && tagged.length === 0) return null;
  const gap = 3;
  const side = Math.floor((width - gap * 2) / 3);
  const today = nyToday();
  const { pinned: pins, rest: unpinned } = withPinsFirst(posts, pinned);
  const pinnedIds = new Set(pins.map((p) => p.id));
  const big = lead && pins.length === 0 ? unpinned[0] : null;
  const rest = big ? unpinned.slice(1) : unpinned;
  const saidOf = (p: Post) => `${mine ? "Your" : `${first}'s`} ${p.kind === "gym" ? "gym" : "training"} ${p.videoUrl ? "video" : "photo"}, ${fmtDuration(p.minutes)}`;
  const view = (p: Post, said: string) => ({ uri: p.photoUrl, said, time: fmtDuration(p.minutes), kind: p.kind, when: postFullWhen(p.day, p.at), video: p.videoUrl ?? null, post: p });

  // what the photo, opened full screen, can do (122): pin your own, share
  // any to a crew, and take yourself off a post you were tagged on
  const actions: ViewerAction[] = [];
  if (open) {
    const post = open.post;
    if (mine && !open.tag) {
      const on = pinnedIds.has(post.id);
      actions.push({
        label: on ? PIN_WORDS.unpin : PIN_WORDS.pin,
        run: async () => {
          try {
            const res = await pinPost(post.id, !on);
            if (!res.ok) return res.error;
            tick();
            setOpen(null);
            return null;
          } catch (e) {
            return e instanceof ApiError ? e.message : OFFLINE_MESSAGE;
          }
        },
      });
    }
    actions.push({
      label: CREW_SHARE_WORDS.menu,
      run: () => {
        setOpen(null);
        setCrewFor(post.id);
      },
    });
    if (open.tag?.youTagged) {
      actions.push({
        label: TAG_WORDS.leave,
        run: async () => {
          try {
            const res = await leaveTaggedPost(post.id);
            if (!res.ok) return res.error ?? "That didn't go through. Try again.";
            setOpen(null);
            return null;
          } catch (e) {
            return e instanceof ApiError ? e.message : OFFLINE_MESSAGE;
          }
        },
      });
    }
  }

  const tile = (p: Post, w: number, h: number, extra?: { pinned?: boolean; withLine?: string; tag?: AppTaggedPost }) => {
    const time = fmtDuration(p.minutes);
    const when = postWhen(p.day, today, p.at);
    const base = extra?.withLine ? `${saidOf(p)}, ${extra.withLine}` : saidOf(p);
    const said = when ? `${base}, ${when}` : base;
    return (
      <Press
        key={`${extra?.tag ? "t" : "p"}:${p.id}`}
        style={{ width: w, height: h, backgroundColor: color.fill2 }}
        onPress={() => setOpen({ ...view(p, said), ...(extra?.tag ? { tag: extra.tag } : {}) })}
        accessibilityRole="imagebutton"
        accessibilityLabel={`${extra?.pinned ? "Pinned. " : ""}${said}. Open the ${p.videoUrl ? "video" : "photo"}.`}
      >
        <Image source={{ uri: p.photoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="disk" />
        <View style={styles.tileFade} pointerEvents="none" />
        {extra?.pinned || p.videoUrl ? (
          <View style={styles.badges} pointerEvents="none">
            {extra?.pinned ? <Icon name="pin" size={15} stroke={color.gold} /> : null}
            {p.videoUrl ? <Icon name="video" size={15} /> : null}
          </View>
        ) : null}
        <View style={styles.time}>
          {extra?.withLine ? (
            <Label size={11} numberOfLines={1} style={{ color: color.gold }}>
              {extra.withLine}
            </Label>
          ) : when ? (
            <Label size={11} numberOfLines={1} style={styles.when}>
              {when}
            </Label>
          ) : null}
          <Label size={12}>{time}</Label>
        </View>
      </Press>
    );
  };

  return (
    <View style={{ marginTop: 28 }}>
      {pins.length ? (
        <>
          <Label dim size={12} style={styles.section}>
            {PIN_WORDS.section}
          </Label>
          <View style={[styles.grid, { gap }]}>{pins.map((p) => tile(p, side, Math.round(side * 1.45), { pinned: true }))}</View>
        </>
      ) : null}
      {big ? <LatestPost post={big} said={saidOf(big)} onOpen={() => setOpen(view(big, saidOf(big)))} /> : null}
      {rest.length ? (
        <Label dim size={12} style={[styles.section, big || pins.length ? { marginTop: 26 } : null]}>
          {big || pins.length ? "More training" : mine ? "Your training photos" : "Training photos"}
        </Label>
      ) : null}
      <View style={[styles.grid, { gap }]}>{rest.map((p) => tile(p, side, side))}</View>
      {tagged.length ? (
        <>
          <Label dim size={12} style={[styles.section, { marginTop: 26 }]}>
            {TAG_WORDS.onProfile}
          </Label>
          <View style={[styles.grid, { gap }]}>
            {tagged.map((t) => tile({ id: t.id, day: t.day, at: t.at, minutes: t.minutes, kind: t.kind, photoUrl: t.photoUrl, videoUrl: t.videoUrl ?? null }, side, side, { withLine: t.withLine, tag: t }))}
          </View>
        </>
      ) : null}
      <CrewShareSheet postId={crewFor ?? ""} open={crewFor !== null} onClose={() => setCrewFor(null)} />
      <PhotoViewer
        photo={open}
        onClose={() => setOpen(null)}
        comments={open ? { postId: open.post.id, count: open.post.comments } : undefined}
        actions={actions}
        // your own photo makes your training card (app/card.tsx); a friend's never does
        // your own post: delete it from here too, wherever it is shown
        onDelete={
          mine && open && !open.tag
            ? async () => {
                try {
                  const res = await deleteEntry(open.post.id);
                  if (!res.ok) return res.error ?? "That didn't go through. Try again.";
                  await refreshFree();
                  return null;
                } catch (e) {
                  return e instanceof ApiError ? e.message : OFFLINE_MESSAGE;
                }
              }
            : undefined
        }
        onReport={
          (!mine || open?.tag) && open && !open.tag?.youTagged
            ? async (reason) => {
                try {
                  const res = await reportPost(open.post.id, reason);
                  if (!res.ok) return res.error ?? "That didn't go through. Try again.";
                  void refreshFree();
                  return null;
                } catch (e) {
                  return e instanceof ApiError ? e.message : OFFLINE_MESSAGE;
                }
              }
            : undefined
        }
        onMakeCard={
          mine && open && !open.tag
            ? () => {
                const post = open.post;
                setOpen(null);
                openCard(router, cardFromProfile(post));
              }
            : undefined
        }
      />
    </View>
  );
}

// The newest photo, big (the film's 330 tall): the photo's kind and day in
// small gold letters ("TRAINING · TODAY") over its time. The photo rises in
// a beat after the profile card. A tap opens it full screen.
function LatestPost({ post, said, onOpen }: { post: AppProfile["posts"][number]; said: string; onOpen: () => void }) {
  const reduce = useReducedMotion();
  const up = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!reduce) up.value = withDelay(450, withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) }));
  }, [reduce, up]);
  const rise = useAnimatedStyle(() => ({ opacity: up.value, transform: [{ translateY: (1 - up.value) * 30 }] }));
  const stamp = postStamp(post.kind, post.day, nyToday(), post.at);
  return (
    <Animated.View style={rise}>
      <Press style={styles.latest} onPress={onOpen} accessibilityRole="imagebutton" accessibilityLabel={`Latest. ${said}, ${stamp}. Open the photo.`}>
        <Image source={{ uri: post.photoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="disk" />
        <Shade id="latest" stops={LATEST_SHADE} />
        <View style={styles.latestWords}>
          <Label size={12} style={styles.stamp}>
            {stamp}
          </Label>
          <Head size={40}>{fmtDuration(post.minutes)}</Head>
        </View>
      </Press>
    </Animated.View>
  );
}

const LATEST_SHADE: [number, number][] = [
  [0.45, 0],
  [0.8, 0.6],
  [1, 0.85],
];

const styles = StyleSheet.create({
  level: { marginTop: 20 },
  asked: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 6 },
  track: { height: 6, borderRadius: 3, backgroundColor: color.fill2, marginTop: 9, overflow: "hidden" },
  // earned by training and by nothing else: gold
  fill: { height: 6, borderRadius: 3, backgroundColor: color.gold },
  numbers: { flexDirection: "row", alignItems: "stretch", marginTop: 20, paddingTop: 18, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line },
  number: { flex: 1 },
  divider: { width: StyleSheet.hairlineWidth, backgroundColor: color.line, marginHorizontal: 16 },
  section: { letterSpacing: 1.6, textTransform: "uppercase", marginHorizontal: 20 },
  club: { width: 84, minHeight: 44, alignItems: "center" },
  ringBox: { width: 104, height: 104 },
  pillRow: { position: "absolute", left: -20, right: -20, bottom: -10, alignItems: "center" },
  // the metal pill across the ring's foot, a black edge cutting it from the ring
  pill: { paddingHorizontal: 9, borderRadius: 10, borderWidth: 2.5, borderColor: color.black, overflow: "hidden" },
  pillText: { color: color.black, letterSpacing: 0.6 },
  latest: { marginHorizontal: 10, height: 330, borderRadius: 22, overflow: "hidden", backgroundColor: color.fill2 },
  latestWords: { position: "absolute", left: 16, right: 16, bottom: 12 },
  stamp: { color: color.gold, letterSpacing: 2, textTransform: "uppercase", marginBottom: 2 },
  grid: { flexDirection: "row", flexWrap: "wrap", marginTop: 12 },
  // the day and time over how long, on a soft dark fall so both read on any photo
  tileFade: { position: "absolute", left: 0, right: 0, bottom: 0, height: "48%", backgroundColor: "rgba(0,0,0,0.42)" },
  time: { position: "absolute", left: 7, right: 7, bottom: 6 },
  badges: { position: "absolute", top: 6, right: 6, flexDirection: "row", gap: 4 },
  when: { color: "rgba(255,255,255,0.86)" },
});
