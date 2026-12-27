import { useState } from "react";
import { Alert, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { STAR_LABEL } from "@shared/tracker";
import { PROFILE_PRIVATE_LINE, PROFILE_PRIVATE_TITLE, publicProfileLine, relationLabel, type Relation } from "@shared/discovery";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { blockPlayer, refreshFree, removeFriend, reportProfile, requestFriendById, useProfile } from "@/api/free";
import { refreshClubs } from "@/api/clubs";
import { Star } from "@/Avatar";
import { NudgeButton } from "@/Nudge";
import { feel, sfx, tick } from "@/feel";
import { AskedOnLiveMark, ClubRow, LevelBar, LevelRing, PostGrid, TwoNumbers } from "@/ProfileParts";
import { useBelowClock } from "@/Screen";
import { choose } from "@/sheet";
import { Body, Button, Card, Head, Icon, Label, MetalFill, Press, Skeleton } from "@/ui";
import { color } from "@/theme";
import { usePropsTap } from "@/use-props";
import { noteFriendAnswer, seenRelation, useRequested } from "@/requested";

// A player's profile, opened from their face anywhere in the free app (the
// row of faces, a post, the boards, a club, search): who they are, the level
// their training has earned, this week and all time, their clubs, and the
// training photos you may see.
//
// What the server sends is lib/elite/tracker.ts profileView: the whole
// profile for the player, their friends, clubmates and the coaches; for any
// other player whose owner is findable (Dec 7 2026), the public card and
// clubs with NO photo grid, and an Add friend button (a request the other
// player accepts). Anyone else, and either side of a block, gets nothing
// back, and this screen says so plainly.
//
// No bio, no follower count, no age or grade, and nothing that says a
// player has not trained. Report, take off my friends and Block are behind
// the one menu; the player is never told.
export default function Player() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const belowClock = useBelowClock();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useProfile(id);
  const p = q.data;
  const [note, setNote] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  // the same props as the feed's (src/use-props.ts): shows at once, ends right
  const tap = usePropsTap(p?.propsPost?.id ?? "", { count: 0, on: p?.propsPost?.propped ?? false });
  const propped = tap.props.on;

  const gone = q.error instanceof ApiError && q.error.status === 404;
  // the Add friend button: changes at once on a tap, the server's answer after
  const [asked, setAsked] = useState<Relation | null>(null);
  useRequested(p?.id ?? "");
  const relation: Relation = asked ?? (p?.relation ? seenRelation(p.id, p.relation, q.dataUpdatedAt) : null) ?? (p?.you ? "you" : p?.friend ? "friends" : "none");
  const publicCard = p?.view === "public";

  async function addFriend() {
    if (!p) return;
    tick();
    setNote(null);
    setAsked("requested");
    try {
      const res = await requestFriendById(p.id);
      if (res.ok) {
        setAsked(res.relation);
        noteFriendAnswer(p.id, res.relation);
        setNote(res.line);
        void refreshFree();
      } else {
        setAsked(null);
        setNote(res.error);
      }
    } catch (e) {
      setAsked(null);
      setNote(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }

  // After anything that ends the friendship: the lists that named this
  // player are read again, and this screen closes.
  async function leave(run: () => Promise<{ ok: boolean; error?: string }>) {
    setNote(null);
    try {
      const res = await run();
      if (!res.ok) return setNote(res.error ?? "That didn't go through. Try again.");
      void refreshFree();
      void refreshClubs();
      router.back();
    } catch (e) {
      setNote(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }

  async function report(what: "photo" | "line") {
    if (!p) return;
    setNote(null);
    try {
      const res = await reportProfile(p.id, what);
      setNote(res.ok ? "Sent to the coaches. Thank you." : res.error ?? "That didn't go through. Try again.");
    } catch (e) {
      setNote(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }

  function give() {
    if (!p?.propsPost) return;
    tap.set(!propped);
    feel("drill");
    if (!propped) sfx("pop");
  }

  function more() {
    if (!p || p.you) return;
    const first = p.first;
    choose({
      message: `${first} is never told about a report, a removal or a block.`,
      choices: [
        ...(p.photo ? [{ label: "Report the profile photo", destructive: true, run: () => void report("photo") }] : []),
        ...(p.playingFor ? [{ label: "Report the Playing for line", destructive: true, run: () => void report("line") }] : []),
        ...(p.friend
          ? [
              {
                label: "Remove from my friends",
                run: () =>
                  Alert.alert(`Take ${first} off your friends?`, `You stop seeing each other's training. ${first} isn't told. ${first}'s link can add you again.`, [
                    { text: "Cancel", style: "cancel" },
                    { text: "Remove from my friends", style: "destructive", onPress: () => void leave(() => removeFriend(p.id)) },
                  ]),
              },
            ]
          : []),
        {
          label: `Block ${first}`,
          destructive: true,
          run: () =>
            Alert.alert(
              `Block ${first}?`,
              `You stop being friends and you stop seeing each other's training. ${first} isn't told, and ${first}'s link won't add you again. You can unblock ${first} in Settings.`,
              [
                { text: "Cancel", style: "cancel" },
                { text: `Block ${first}`, style: "destructive", onPress: () => void leave(() => blockPlayer(p.id)) },
              ]
            ),
        },
      ],
    });
  }

  async function pull() {
    setPulling(true);
    try {
      await q.refetch();
    } finally {
      setPulling(false);
    }
  }

  return (
    <ScrollView
      style={[{ flex: 1, backgroundColor: color.black }, belowClock]}
      contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 40 }}
      contentInsetAdjustmentBehavior="never"
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void pull()} tintColor={color.bone} />}
    >
      <View style={styles.bar}>
        <Press onPress={() => router.back()} style={styles.hit} accessibilityLabel="Back">
          <Icon name="back" />
        </Press>
        {p && !p.you ? (
          <Press onPress={more} style={[styles.hit, { alignItems: "flex-end" }]} accessibilityLabel={`More for ${p.first}`}>
            <View style={styles.dots}>
              <View style={styles.dot} />
              <View style={styles.dot} />
              <View style={styles.dot} />
            </View>
          </Press>
        ) : null}
      </View>

      {!p ? (
        gone ? (
          <View style={{ marginHorizontal: 20, marginTop: 20 }}>
            <Head size={30}>{PROFILE_PRIVATE_TITLE}</Head>
            <Body dim style={{ marginTop: 8 }}>
              {PROFILE_PRIVATE_LINE}
            </Body>
          </View>
        ) : q.isError || q.isPaused ? (
          <View style={{ marginHorizontal: 20, marginTop: 20 }}>
            <Body dim>{OFFLINE_MESSAGE}</Body>
            <Button quiet style={{ marginTop: 16 }} label="Try again" busy={q.isFetching} onPress={() => void q.refetch()} />
          </View>
        ) : (
          <View style={{ marginHorizontal: 14, marginTop: 10 }}>
            <Skeleton height={300} r={30} />
          </View>
        )
      ) : (
        <>
          <Card style={styles.card}>
            <View style={styles.who}>
              {/* the film's ring: it closes, then the level pops onto its foot */}
              <LevelRing aura={p.aura} photo={p.photo} initials={p.initials} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }} accessible accessibilityLabel={p.starred ? `${p.name}. ${STAR_LABEL}` : p.name}>
                  <Head size={28} numberOfLines={1}>
                    {p.name}
                  </Head>
                  {p.starred ? <Star size={16} pop /> : null}
                </View>
                {p.username ? (
                  <Body dim size={14} style={{ marginTop: 2 }}>
                    @{p.username}
                  </Body>
                ) : null}
                <AskedOnLiveMark on={p.askedOnLive} />
                {p.level ? (
                  <Body dim size={13.5} style={{ marginTop: 6 }}>
                    {p.level}
                  </Body>
                ) : null}
                {p.playingFor ? (
                  <Body size={13.5} style={{ marginTop: 2 }} numberOfLines={2}>
                    Playing for {p.playingFor}
                  </Body>
                ) : null}
              </View>
            </View>
            {/* Add friend, right under the name (Dec 9 2026, Coach Yinka:
                "a clear obvious button to send friend request") */}
            {relation === "add" || relation === "requested" ? (
              <Press
                onPress={() => void addFriend()}
                disabled={relation !== "add"}
                style={[styles.addBtn, relation === "add" ? styles.addOn : null]}
                accessibilityRole="button"
                accessibilityLabel={relation === "add" ? `Add ${p.first} as a friend` : `${p.first}: ${relationLabel(relation)}`}
              >
                {relation === "add" ? <Icon name="addFriend" size={19} stroke={color.black} /> : null}
                <Label size={15.5} style={relation === "add" ? { color: color.black } : { color: color.dim }}>
                  {relationLabel(relation, true)}
                </Label>
              </Press>
            ) : null}
            {/* Nudge (Dec 27 2026) */}
            {p.friend && !p.you ? <NudgeButton id={p.id} first={p.first} /> : null}
            <LevelBar aura={p.aura} />
            <TwoNumbers weekMinutes={p.weekMinutes} allMinutes={p.allMinutes} mine={p.you} count />
          </Card>

          {p.propsPost && !p.you ? (
            <Press
              onPress={give}
              style={[styles.props, propped ? styles.propsOn : null]}
              accessibilityRole="button"
              accessibilityLabel={propped ? "Take your props back" : `Give ${p.first} props on ${p.first}'s latest training`}
            >
              {/* the film's props: the bolt, metal gold once given */}
              {propped ? <MetalFill radius={18} /> : null}
              <View style={{ position: "relative", flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Icon name="bolt" size={18} stroke={propped ? color.black : color.bone} />
                <Label size={15} style={propped ? { color: color.black } : null}>
                  {propped ? "Props given" : `Give ${p.first} props`}
                </Label>
              </View>
            </Press>
          ) : null}
          {note ? (
            <Body dim size={13.5} style={{ marginHorizontal: 20, marginTop: 12 }}>
              {note}
            </Body>
          ) : null}

          <ClubRow clubs={p.clubs} />
          {publicCard || (p.view === "open" && p.posts.length === 0) ? (
            // the public card, or open posts with none for Everyone yet:
            // the line says how to see more
            <Body dim size={14} style={{ marginHorizontal: 20, marginTop: 22 }}>
              {publicProfileLine(p.first)}
            </Body>
          ) : (
            <PostGrid posts={p.posts} first={p.first} mine={p.you} lead />
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20 },
  hit: { width: 44, height: 44, justifyContent: "center" },
  dots: { flexDirection: "row", gap: 4 },
  dot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: color.bone },
  card: { marginHorizontal: 14, marginTop: 6, padding: 20, overflow: "hidden", borderColor: "rgba(200,168,88,0.28)" },
  who: { flexDirection: "row", alignItems: "center", gap: 16 },
  props: {
    marginHorizontal: 14,
    marginTop: 14,
    minHeight: 50,
    flexDirection: "row",
    gap: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.fill2,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  propsOn: { backgroundColor: "transparent", borderColor: "transparent" },
  addBtn: {
    marginTop: 16,
    minHeight: 50,
    flexDirection: "row",
    gap: 8,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.fill2,
    alignItems: "center",
    justifyContent: "center",
  },
  // Add friend: white, something to do (gold is for what was earned)
  addOn: { backgroundColor: color.bone, borderColor: color.bone },
});
