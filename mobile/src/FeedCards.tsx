import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import Animated, { Easing, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { useRouter, type Href } from "expo-router";
import { CARD_POINTS, CARD_WORDS, cardFace } from "@shared/session-card";
import { seedDay } from "@shared/voice";
import { REPORT_REASONS, STAR_LABEL, propsWho, lockedHeadline, lockedHeadlineLines, friendsTrainedLine, type LockedCard } from "@shared/tracker";
import type { AppOpenCard } from "@shared/app-contract";
import { NOT_TIMED } from "@shared/training-clock";
import { ApiError, OFFLINE_MESSAGE } from "./api/client";
import { blockPlayer, deleteEntry, reportPost } from "./api/free";
import { cardFromFeed, openCard } from "./card-source";
import { Avatar, MyAvatar, Star } from "./Avatar";
import { PlayerLink } from "./ProfileParts";
import { PropsList } from "./PropsList";
import { ScaledCard } from "./SessionCard";
import { CommentButton } from "./CommentButton";
import { feel, sfx, tick } from "./feel";
import { sheet } from "./sheet";
import { Body, Head, Icon, Label, MetalFill, Press } from "./ui";
import { color, radius } from "./theme";
import { usePropsTap } from "./use-props";
import { DOUBLE_TAP_MS, ownPropsLine } from "./social-view";
import { ONE_APP_ROUTE } from "./navigation";
import { CrewShareSheet } from "./CrewShareSheet";
import { CREW_SHARE_WORDS, VIDEO_WORDS } from "@shared/social-batch";

// The two cards of the friends feed (the website's FriendsFeed).
//
// LOCKED: a friend's post from today, before you have posted a photo
// today. It says whose it is and how long they trained, and nothing else:
// the server sends no photo of the post and no note, so there is nothing
// here to peek at.
//
// OPEN, laid out the way BeReal lays out a post (Coach Yinka, Nov 28 2026:
// "replicate how the be real feed works"):
//   - who and when ABOVE the photo, on the page itself, no box around the post
//   - a friend's photo big, nearly the width of the screen, corners rounded
//   - the START photo small in the top corner of the finish photo (the two
//     photos the time was measured between); a tap on it swaps the two
//   - how long on the photo, and one tap of props ON the photo, which pops
//   - the note under it
//   - YOUR OWN post is the small one, centred, at the top of the feed
// The three dots open the iPhone's own sheet: Report this post and Block on
// anyone else's post; Make my card (app/card.tsx) and Delete on your own.
// A report or a block takes the post off this feed at once. A post whose
// length was typed says "Not timed" beside the time.
//
// `reveal`: the feed has just opened because the player posted. Each post
// rises into place, one after the other (app/(free)/friends.tsx).

export function LockedPost({ card, first, friendsToday }: { card: LockedCard; first: boolean; friendsToday: number }) {
  const [a, b] = lockedHeadlineLines(card.first, card.minutes, card.kind);
  return (
    <View style={[styles.locked, { height: first ? 400 : 190 }]} accessible accessibilityLabel={`${lockedHeadline(card.first, card.minutes, card.kind)}. ${first ? friendsTrainedLine(friendsToday) : ""}`}>
      <Avatar uri={card.photo} initials={card.initials} size={64} ring />
      <Head size={first ? 36 : 26} style={{ marginTop: 16, textAlign: "center" }}>
        {a}
      </Head>
      <Head size={first ? 36 : 26} style={{ textAlign: "center" }}>
        {b}
      </Head>
      {first ? (
        <Body dim style={{ marginTop: 10, textAlign: "center" }}>
          {friendsTrainedLine(friendsToday)}
        </Body>
      ) : null}
    </View>
  );
}

// `clubs`: the player is in a club (what "who can see it" says under their
// own post). In the Clubs feed a post says its club beside the time:
// "Renegados FC · 42 min ago" (card.club, from the server).
export function OpenPost({ card, onGone, reveal, alone = false, clubs = false }: { card: AppOpenCard; onGone: () => void; reveal?: number; alone?: boolean; clubs?: boolean }) {
  const router = useRouter();
  // the button shows at once; the server is told the state asked for (src/use-props.ts)
  const { props, set } = usePropsTap(card.id, { count: card.props, on: card.propped });
  const [error, setError] = useState<string | null>(null);
  // the start photo and the finish photo, swapped by a tap on the small one
  // (115) the post opens the way its card was made: the same photo big
  const [swapped, setSwapped] = useState(card.lead === "start");
  // the card is drawn once the width of the feed is known
  const [cardW, setCardW] = useState(0);
  const [listOpen, setListOpen] = useState(false);
  // THE SOCIAL BATCH (122): share this post to a crew, and a video post's sound
  const [crewOpen, setCrewOpen] = useState(false);
  const [sound, setSound] = useState(false);
  const pop = useSharedValue(1);
  const popped = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  // props given: a few gold flecks fly out of the button, once per give
  const [burst, setBurst] = useState(0);
  const reduce = useReducedMotion();

  // props given: the button pops, the flecks fly, and it is heard
  function cheer() {
    pop.value = withSequence(withTiming(1.22, { duration: 90 }), withSpring(1, { damping: 9, stiffness: 220 }));
    sfx("pop");
    if (!reduce) setBurst((n) => n + 1);
  }

  // The button: one tap gives props, another takes them back.
  function give() {
    const on = !props.on;
    set(on);
    feel("drill");
    if (on) cheer();
  }

  // A DOUBLE TAP ON A FRIEND'S PHOTO gives props, the way a double tap likes
  // a post on Instagram: PROPS lands on the photo with the flecks. It never
  // takes props back; a second double tap only plays the moment again.
  const [stamp, setStamp] = useState(0);
  const lastTap = useRef(0);
  function tapPhoto() {
    const now = Date.now();
    if (now - lastTap.current > DOUBLE_TAP_MS) {
      lastTap.current = now;
      return;
    }
    lastTap.current = 0;
    feel("drill");
    if (!props.on) set(true);
    cheer();
    setStamp((n) => n + 1);
  }

  // One answer for the three things that take a post off the feed.
  async function act(run: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    try {
      const res = await run();
      if (!res.ok) return setError(res.error ?? "That didn't go through. Try again.");
      onGone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }

  function report() {
    const labels = REPORT_REASONS.map((r) => r.label);
    sheet(
      {
        title: "What is wrong with it?",
        message: `The post leaves your feed and a coach looks at it. ${card.first} isn't told who reported it.`,
        options: [...labels, "Cancel"],
        cancelButtonIndex: labels.length,
      },
      (i) => {
        const reason = REPORT_REASONS[i];
        if (reason) void act(() => reportPost(card.id, reason.id));
      }
    );
  }

  function block() {
    Alert.alert(
      `Block ${card.first}?`,
      `You stop being friends and you stop seeing each other's training. ${card.first} isn't told, and ${card.first}'s link won't add you again.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: `Block ${card.first}`, style: "destructive", onPress: () => void act(() => blockPlayer(card.ownerId)) },
      ]
    );
  }

  function remove() {
    Alert.alert("Delete your post?", "The photo is deleted and the time comes off your week.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete my post", style: "destructive", onPress: () => void act(() => deleteEntry(card.id)) },
    ]);
  }

  function more() {
    if (card.mine) {
      // your own post: make its training card again (app/card.tsx), share it
      // to a crew (122), or delete it
      return sheet({ options: [CARD_WORDS.make, CREW_SHARE_WORDS.menu, "Delete my post", "Cancel"], destructiveButtonIndex: 2, cancelButtonIndex: 3 }, (i) =>
        i === 0 ? openCard(router, cardFromFeed(card)) : i === 1 ? setCrewOpen(true) : i === 2 ? remove() : undefined
      );
    }
    sheet(
      {
        message: `${card.first} is never told about a report or a block.`,
        options: [CREW_SHARE_WORDS.menu, "Report this post", `Block ${card.first}`, "Cancel"],
        destructiveButtonIndex: [1, 2],
        cancelButtonIndex: 3,
      },
      (i) => (i === 0 ? setCrewOpen(true) : i === 1 ? report() : i === 2 ? block() : undefined)
    );
  }

  const big = swapped && card.startPhotoUrl ? card.startPhotoUrl : card.photoUrl;
  const small = swapped ? card.photoUrl : card.startPhotoUrl;
  const swap = () => {
    tick();
    setSwapped((v) => !v);
  };
  // the card as it was saved: the poster's short name, the day, the time,
  // what they worked on and the quote (lib/elite/session-card.ts cardFace)
  const face = cardFace({ day: card.day, today: seedDay(), name: card.cardName ?? card.name, minutes: card.minutes, kind: card.kind, note: card.caption ?? null, quoteId: card.quoteId ?? null });

  // YOUR OWN POST IS A FULL POST, the way Instagram and TikTok show yours
  // at the top of the feed the moment it is up (Coach Yinka, Nov 29 2026:
  // "after you post youd see your post on the feed ... the friends feed
  // should be where i see the post pop up then obviously on my profile").
  // The same layout as a friend's: your face and name (a tap opens your
  // profile, the You tab), the photo with your time on it, then the props
  // your friends gave you. There is no button to give yourself props, and a
  // double tap on your own photo does nothing.
  const givers = card.propsBy ?? [];
  // a tap on the props row opens everyone who gave props (PropsList)
  const canList = props.count > 0;
  const who = propsWho({ on: props.on, count: props.count, by: givers.map((g) => g.first) });
  const when = card.club ? `${card.club} · ${card.ago}` : card.ago;
  const seenBy = ownPropsLine(props.count, alone, card.audience ?? "all", clubs);
  const post = (
    <View style={styles.open}>
      <View style={styles.who}>
        {/* the face and the name open that player's profile; on your own
            post they open yours, the You tab */}
        {card.mine ? (
          <Press
            style={styles.whoLink}
            onPress={() => router.navigate(ONE_APP_ROUTE.you as Href)}
            accessibilityRole="button"
            accessibilityLabel={`Your post. ${when}. Open your profile.`}
          >
          <Avatar uri={card.photo} initials={card.initials} size={38} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Label numberOfLines={1}>{card.name}</Label>
              {card.starred ? <Star /> : null}
            </View>
            <Body dim size={12.5} numberOfLines={1}>
              {when}
            </Body>
          </View>
          </Press>
        ) : (
          <PlayerLink
            id={card.ownerId}
            you={false}
            first={card.first}
            said={`${card.starred ? `${card.name}. ${STAR_LABEL}` : card.name}. ${when}`}
            style={styles.whoLink}
          >
          <Avatar uri={card.photo} initials={card.initials} size={38} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Label numberOfLines={1}>{card.name}</Label>
              {card.starred ? <Star /> : null}
            </View>
            <Body dim size={12.5} numberOfLines={1}>
              {when}
            </Body>
          </View>
          </PlayerLink>
        )}
        <Press onPress={more} style={styles.more} accessibilityLabel={card.mine ? "Your post: more" : `${card.first}'s post: more`}>
          <View style={styles.dot} />
          <View style={styles.dot} />
          <View style={styles.dot} />
        </Press>
      </View>
      {/* THE CARD (Coach Yinka, Dec 26 2026: "make sure now all the posts on
          the feed are the same cards as the ones that will be saved to your
          phone"): the post is drawn as its training card, with the quote, the
          small photo's corner and the big photo it was made with (115). What
          they worked on is on the card, so it is not said again under it. On
          a friend's, a double tap gives props; a tap on the small photo swaps. */}
      <View onLayout={(e) => setCardW(Math.round(e.nativeEvent.layout.width))} style={styles.cardSlot}>
        {cardW ? (
          <Pressable
            // the card and its small photo are read on their own, not as one button
            accessible={false}
            onPress={card.mine ? undefined : tapPhoto}
            accessibilityHint={card.mine || props.on ? undefined : `Double tap the card to give ${card.first} props`}
          >
            <ScaledCard
              height={(cardW * CARD_POINTS.height) / CARD_POINTS.width}
              maxWidth={cardW}
              face={face}
              photo={big}
              inset={small ?? null}
              insetCorner={card.corner}
              onSwap={small ? swap : undefined}
              quoteStyle={card.quoteStyle ?? null}
              // a video post plays its finish video where the finish photo is big
              video={card.videoUrl && big === card.photoUrl ? card.videoUrl : null}
              videoMuted={!sound}
            />
            {card.videoUrl && big === card.photoUrl ? (
              <Press
                onPress={() => {
                  tick();
                  setSound((v) => !v);
                }}
                style={styles.sound}
                accessibilityRole="button"
                accessibilityLabel={sound ? VIDEO_WORDS.soundOff : VIDEO_WORDS.tapSound}
              >
                <Icon name={sound ? "sound" : "mute"} size={16} />
                <Label size={12}>{sound ? VIDEO_WORDS.soundOn : VIDEO_WORDS.tapSound}</Label>
              </Press>
            ) : null}
            {/* the feed just opened because the player posted: a friend's card
                comes out of the dark as it rises */}
            {reveal !== undefined && !reduce && !card.mine ? <Veil delay={260 + reveal * 110} /> : null}
            {stamp ? <PropsStamp key={stamp} still={reduce} /> : null}
          </Pressable>
        ) : null}
      </View>
      {/* THE FILM'S PROPS ROW: the pill with the bolt (metal gold once given),
          then the faces of the friends who gave props and their names */}
      {card.mine ? (
        // your own post: the props your friends gave you, gold once there are any
        <View style={styles.actions}>
        <Press
          style={styles.ownProps}
          disabled={!canList}
          onPress={() => setListOpen(true)}
          accessibilityRole={canList ? "button" : undefined}
          accessibilityLabel={canList ? `${seenBy}. See who gave you props.` : seenBy}
        >
          <Icon name="bolt" size={18} stroke={props.count > 0 ? color.gold : color.dim} />
          {givers.length ? (
            <View style={{ flexDirection: "row" }}>
              {givers.slice(0, 2).map((g) => (
                <View key={g.id} style={styles.giverFace}>
                  <Avatar uri={g.photo} initials={g.first.slice(0, 1)} size={22} />
                </View>
              ))}
            </View>
          ) : null}
          <Label size={13.5} style={{ flex: 1, color: props.count > 0 ? color.gold : color.dim }}>
            {seenBy}
          </Label>
          {canList ? <Icon name="chevron" size={16} stroke={color.dim} /> : null}
        </Press>
        <CommentButton postId={card.id} count={card.comments} />
        </View>
      ) : (
        <View style={styles.actions}>
          <Animated.View style={popped}>
            {burst ? <Burst key={burst} /> : null}
            <Press
              onPress={give}
              style={[styles.props, props.on ? styles.propsOn : null]}
              accessibilityLabel={props.on ? "Take your props back" : `Give ${card.first} props`}
              accessibilityState={{ selected: props.on }}
            >
              {props.on ? <MetalFill radius={22} /> : null}
              {/* over the metal, in its own layer */}
              <View style={styles.propsInside}>
                <Icon name="bolt" size={18} stroke={props.on ? color.black : color.bone} />
                <Label size={14} style={{ color: props.on ? color.black : color.bone }}>
                  Props
                </Label>
              </View>
            </Press>
          </Animated.View>
          {who ? (
            <Press style={styles.givers} onPress={() => setListOpen(true)} accessibilityRole="button" accessibilityLabel={`Props from ${who}. See who gave props.`}>
              <View style={{ flexDirection: "row" }}>
                {props.on ? <MyAvatar initials="" size={22} ring /> : null}
                {givers.slice(0, props.on ? 1 : 2).map((g) => (
                  <View key={g.id} style={styles.giverFace}>
                    <Avatar uri={g.photo} initials={g.first.slice(0, 1)} size={22} />
                  </View>
                ))}
              </View>
              <Body dim size={12.5} numberOfLines={1} style={{ flex: 1 }}>
                {who}
              </Body>
            </Press>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          <CommentButton postId={card.id} count={card.comments} />
        </View>
      )}
      {card.timed === false || card.together || card.clubLine ? (
        <View style={styles.under}>
          {/* time typed in, not timed by the clock (training-clock.ts) */}
          {card.timed === false ? (
            <Body dim size={13}>
              {NOT_TIMED}
            </Body>
          ) : null}
          {card.together ? (
            <Body dim size={13}>
              {card.together}
            </Body>
          ) : null}
          {/* your own post's time counted for your club this week: earned, so gold */}
          {card.mine && card.clubLine ? (
            <Label size={13} style={{ color: color.gold }}>
              {card.clubLine}
            </Label>
          ) : null}
        </View>
      ) : null}
      {error ? (
        <Body size={13.5} style={{ color: color.danger, paddingHorizontal: 8, paddingBottom: 12 }}>
          {error}
        </Body>
      ) : null}
      <CrewShareSheet postId={card.id} open={crewOpen} onClose={() => setCrewOpen(false)} />
      {canList ? (
        <PropsList
          open={listOpen}
          onClose={() => setListOpen(false)}
          givers={givers}
          count={props.count}
          mine={card.mine}
          first={card.first}
          youGave={props.on}
        />
      ) : null}
    </View>
  );
  // the feed just opened because the player posted: your post lands first and
  // its edge glows gold once (an earned moment); the friends' posts rise in after
  if (reveal === undefined) return post;
  if (card.mine) {
    if (reduce) return post;
    return (
      <Animated.View entering={FadeInDown.springify().damping(15).stiffness(170)}>
        {post}
        <PostedGlow />
      </Animated.View>
    );
  }
  return <Animated.View entering={FadeInDown.delay(120 + reveal * 110).duration(420)}>{post}</Animated.View>;
}

// PROPS landing on a friend's photo after a double tap: it springs in big,
// the flecks fly from the middle, then it fades. Gold, because props mark
// work a friend put in.
function PropsStamp({ still }: { still: boolean }) {
  const s = useSharedValue(still ? 1 : 0.4);
  const o = useSharedValue(1);
  useEffect(() => {
    if (!still) s.value = withSpring(1, { damping: 7, stiffness: 240 });
    o.value = withDelay(650, withTiming(0, { duration: 300 }));
  }, [s, o, still]);
  const style = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ scale: s.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.stamp, style]}>
      {still ? null : <Burst />}
      <Head size={56} style={{ color: color.gold, textShadowColor: "rgba(0,0,0,0.55)", textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 14 }}>
        Props
      </Head>
    </Animated.View>
  );
}

// The gold edge on your own post the moment it lands: in fast, out slow.
function PostedGlow() {
  const g = useSharedValue(0);
  useEffect(() => {
    g.value = withDelay(220, withSequence(withTiming(1, { duration: 260 }), withTiming(0, { duration: 1100, easing: Easing.out(Easing.quad) })));
  }, [g]);
  const style = useAnimatedStyle(() => ({ opacity: g.value }));
  return <Animated.View pointerEvents="none" style={[styles.mineGlow, style]} />;
}

// A friend's photo coming out of the dark: what posting opened.
function Veil({ delay }: { delay: number }) {
  const dark = useSharedValue(0.62);
  useEffect(() => {
    dark.value = withDelay(delay, withTiming(0, { duration: 700, easing: Easing.out(Easing.quad) }));
  }, [dark, delay]);
  const style = useAnimatedStyle(() => ({ opacity: dark.value }));
  return <Animated.View pointerEvents="none" style={[styles.veil, style]} />;
}

// Props given: the film's burst. Eight small metal squares fly out of the
// button at three lengths, spinning as they go, in for a moment and then
// fading (film.src.js, the friends' feed). Gold, because props mark work a
// friend put in.
const BURST = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ i, angle: (i / 8) * Math.PI * 2 + 0.4, far: 46 + (i % 3) * 14 }));
function Burst() {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: 780, easing: Easing.linear });
  }, [p]);
  return (
    <View pointerEvents="none" style={styles.burst}>
      {BURST.map((f) => (
        <Fleck key={f.i} i={f.i} angle={f.angle} far={f.far} p={p} />
      ))}
    </View>
  );
}
function Fleck({ i, angle, far, p }: { i: number; angle: number; far: number; p: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const k = p.value;
    const out = 1 - Math.pow(1 - k, 3);
    const d = far * out;
    const o = k <= 0 || k >= 1 ? 0 : k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8;
    return { opacity: o, transform: [{ translateX: Math.cos(angle) * d }, { translateY: Math.sin(angle) * d }, { rotate: `${i * 40 * k}deg` }] };
  });
  return (
    <Animated.View style={[styles.fleck, style]}>
      <MetalFill radius={2} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // a video post's sound, on the card's lower left (122)
  sound: { position: "absolute", left: 12, top: 12, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, height: 30, borderRadius: 15, backgroundColor: "rgba(0,0,0,0.55)" },
  locked: { marginHorizontal: 14, borderRadius: radius.card, backgroundColor: "#1c1b17", borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center", paddingHorizontal: 30 },
  // no box around a post: who and when sit on the page, the photo carries it
  open: { marginHorizontal: 10 },
  cardSlot: { width: "100%", minHeight: 200 },
  who: { flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 6, minHeight: 56 },
  whoLink: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  more: { width: 44, height: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3.5 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: color.dim },
  // your own post: a small card, the photo on the left
  mineGlow: { position: "absolute", left: 6, right: 6, top: -4, bottom: -4, borderRadius: 30, borderWidth: 1.5, borderColor: color.gold },
  stamp: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  under: { gap: 4, paddingHorizontal: 8, paddingTop: 10 },
  // the film's props row under the photo
  actions: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 6, paddingTop: 12 },
  ownProps: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  givers: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  giverFace: { marginLeft: -6, borderRadius: 13, borderWidth: 2, borderColor: color.black },
  veil: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 22, backgroundColor: color.black },
  burst: { position: "absolute", left: "50%", top: "50%", width: 0, height: 0 },
  // the film's flecks: 8 px metal squares, corners 2
  fleck: { position: "absolute", left: -4, top: -4, width: 8, height: 8, borderRadius: 2, overflow: "hidden" },
  // the film's pill: dark with a hairline, the bolt and "Props"; metal once given
  props: { minHeight: 44, flexDirection: "row", gap: 8, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: color.line, backgroundColor: color.fill2, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  propsOn: { backgroundColor: "transparent", borderColor: "transparent" },
  propsInside: { position: "relative", flexDirection: "row", alignItems: "center", gap: 8 },
});
