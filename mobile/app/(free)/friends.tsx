import { useNotifyAsk } from "@/notify-ask";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { ScrollView, Share, StyleSheet, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from "expo-router";
import { fmtDuration } from "@shared/time-trained";
import { ADD_FRIEND_TITLE, ADD_MY_CODE } from "@shared/friend-add";
import { CONTACTS_ROW } from "@shared/contact-invite";
import { FRIENDS_EMPTY_LINE, FRIENDS_EMPTY_TITLE, perDayMinutes, raceShare } from "@shared/tracker";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { answerFriend, refreshFree, useFeed, useFreeWeek } from "@/api/free";
import { FIRST_POST_INVITE, FIRST_POST_INVITE_LINK, inviteShare, squadRow } from "@/social-view";
import { Avatar, MyAvatar, Star } from "@/Avatar";
import { PlayerLink } from "@/ProfileParts";
import { LockedPost, OpenPost } from "@/FeedCards";
import { TodayHero } from "@/TodayHero";
import { ClockRow, OPEN_CLOCK, useClockButton } from "@/ClockRow";
import { BallCard } from "@/Ball";
import { PAGE_TOP, Screen } from "@/Screen";
import { Body, Button, Card, Eyebrow, Hairline, Head, Icon, Label, Press, Ring, Skeleton } from "@/ui";
import { color } from "@/theme";
import { CODE_ROW } from "@shared/free-door";
import { SquadCard } from "@/SquadCard";
import { FirstDaysCard } from "@/FirstDaysCard";
import { StandingLine } from "@/StandingLine";
import { takePosted } from "@/just-posted";
import { FeedTabs, SearchBar } from "@/FeedTabs";
import { useFeedTab } from "@/feed-tab";
import { useGrowing } from "@/use-growing";
import { claimFirstPostInvite } from "@/first-post-invite";
import { useRiseOrder } from "@/seen-posts";
import { sfx } from "@/feel";
import { useMe } from "@/api/queries";
import { FreeTour } from "@/FreeTour";
import { prefsNow, setPref } from "@/prefs";
import { FIXTURES } from "@/config";
import { fixtureAsksInviter } from "@/api/fixtures";
import { SuggestedRow } from "@/SuggestedRow";
import { LiveRing } from "@/LiveRing";
import { refreshSuggestions } from "@/api/suggestions";

// Friends (the free app's first tab; the website's /log): who trained
// today, friend requests, and the feed. Every friend's post is open the
// moment it is up, whether or not you have posted today (Coach Yinka, Nov
// 30 2026: "make it so you can see friends post even if you haven't
// posted"). Until your post is up, the Start training button sits first.
//
// Training is timed between two photos (app/post.tsx): the one button here
// opens the clock, and says where the clock stands ("Start training",
// "Finish my training", "Post my training"). While a clock is running its
// row sits at the top of the page.
//
// AFTER A POST the player lands here (Coach Yinka, Nov 28 2026: "When I post
// it should take me directly to the friends feed where I see my post"): the
// page is at its top, their own post is the first thing in the feed (the
// small one, centred, the way BeReal shows yours), and the friends' posts,
// open now, rise into place one after the other (src/just-posted.ts,
// src/FeedCards.tsx).
//
// TWO FEEDS (Coach Yinka, Nov 30 2026, like TikTok's Following and For
// You): "Friends · Clubs" at the top. Friends is your friends' posts and
// your own; Clubs is your clubmates' posts, each saying its club, and your
// own. Which feed a post is in is decided by who it is for (the server:
// lib/elite/tracker.ts inFeed). The app remembers the last one chosen
// (src/feed-tab.ts). Joining a club makes no friends; a clubmate's face
// opens their profile, where a friend request can be sent.
//
// SEARCH YOUR FRIENDS: a bar under the two feeds once there is a friend;
// it opens app/search.tsx, which finds accepted friends only. New people
// come in by link only (Send my link, or the QR code that carries it).
//
// THE QUIETER INVITE: no new screen, nothing pops up. With one or two
// friends the squad card is one row under the feed; right after a first
// post, one line under it, "Show your squad. Send my link.", once ever.
//
// SUGGESTED FOR YOU (Dec 24 2026, 111): a swipe row of players to add, as
// easy to find as the button to train: always right under Start training,
// whenever there is anyone to suggest (Dec 28 2026; src/SuggestedRow.tsx,
// lib/elite/suggestions.ts suggestionPlace).
//
// There is no upgrade wording on this screen.
export default function Friends() {
  const router = useRouter();
  const feed = useFeed();
  const viewer = useMe().data;
  const f = feed.data;
  const [tab, setTab] = useFeedTab();
  // a link may open one of the two feeds (/(free)/friends?feed=clubs)
  const { feed: feedParam } = useLocalSearchParams<{ feed?: string }>();
  useEffect(() => {
    if (feedParam === "clubs" || feedParam === "friends") setTab(feedParam);
  }, [feedParam, setTab]);
  // the feed as it is now, for the moment a post lands (read in the focus effect)
  const latest = useRef(f);
  latest.current = f;
  // "Show your squad. Send my link." under a first post, once ever
  const [squadNudge, setSquadNudge] = useState(false);
  // a post just went up: back to the top, and the feed opens with some life
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [fresh, setFresh] = useState(0);
  useFocusEffect(
    useCallback(() => {
      if (!takePosted()) return;
      scroll.current?.scrollTo({ y: 0, animated: false });
      setFresh(Date.now());
      // the friends' training opens: a light sweep of air as the posts rise
      sfx("open");
      const cur = latest.current;
      const own = new Set([...(cur?.cards ?? []), ...(cur?.clubCards ?? [])].filter((c) => c.state === "open" && c.mine).map((c) => c.id));
      void claimFirstPostInvite({ justPosted: true, ownPosts: own.size }).then((show) => show && setSquadNudge(true));
    }, [])
  );
  // WHO INVITED YOU? (Dec 12 2026, app/friend/invited.tsx): asked once on
  // this phone, the first time Friends opens while the server says the
  // credit can still be given (a new account's first days, nobody named).
  // (the example build asks only in its "invited" state, so no other run is interrupted)
  const askInviter = Boolean(f?.askCode) && viewer?.state.kind === "free" && (!FIXTURES || fixtureAsksInviter());
  useEffect(() => {
    if (!askInviter) return;
    const who = (viewer?.viewer.email ?? "").trim().toLowerCase() || "asked";
    if (prefsNow().invitedAsked === who) return;
    void setPref("invitedAsked", who);
    router.push("/friend/invited");
  }, [askInviter, viewer?.viewer.email, router]);
  // NOTIFICATIONS (Dec 30 2026, src/notify-ask.ts): asked on open until the
  // phone allows them; waits its turn behind Who invited you?
  const inviterFirst = askInviter && prefsNow().invitedAsked !== ((viewer?.viewer.email ?? "").trim().toLowerCase() || "asked");
  useNotifyAsk(Boolean(viewer) && !FIXTURES, inviterFirst);
  // the friends board, for the one line that says where you stand this week
  const myWeek = useFreeWeek().data;
  const board = myWeek?.board ?? null;
  // one of the player's own sessions: a planned day's length
  const perDay = myWeek ? perDayMinutes(myWeek.target, myWeek.planDays.length) : null;
  const clockLabel = useClockButton();
  // posts taken off the feed here (reported, blocked, deleted) and requests
  // answered, until the next read says the same
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [requestError, setRequestError] = useState<string | null>(null);
  const hide = (id: string) => {
    setGone((g) => new Set([...g, id]));
    void refreshFree();
  };

  async function answer(id: string, accept: boolean) {
    setRequestError(null);
    try {
      const res = await answerFriend(id, accept);
      if (!res.ok) return setRequestError(res.error ?? "That didn't go through. Try again.");
      hide(`r:${id}`);
      // a new friend brings new friends of friends
      if (accept) void refreshSuggestions();
    } catch (e) {
      setRequestError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }

  const post = () => router.push(OPEN_CLOCK);
  // new friends come in by link only: the QR code carries the same link
  const showCode = () => router.push("/friend/code");
  // invite from contacts: read on the phone, sent by the player in Messages
  const showContacts = () => router.push("/friend/contacts");
  // ADD A FRIEND, ALWAYS ONE TAP AWAY (Coach Yinka, Nov 30 2026: "make it a
  // bit more accessible to share to a friend"): the icon at the top of both
  // feeds, the way Instagram puts it in its header. New people only come in
  // by the link or the QR code, so those are the two choices.
  const enterCode = () => router.push("/friend/enter-code");
  // ADD FRIENDS (Dec 26 2026, his "not instagram level"): a whole screen,
  // not a menu: search, Contacts, Share link, QR code, Have a code?, and the
  // suggestions that never run dry (app/friend/suggested.tsx).
  const addFriendSheet = () => router.push("/friend/suggested");
  const invite = () => f && void Share.share(inviteShare(f)).catch(() => undefined);
  // the feed on screen: Friends, or Clubs (a server from before Clubs sends none)
  const clubsFeed = tab === "clubs" && f?.clubCards !== undefined;
  const shown = f ? (clubsFeed ? f.clubCards ?? [] : f.cards) : [];
  // opening the app to the feed: posts this phone hasn't shown yet rise in
  // one after the other (src/seen-posts.ts); a locked post never counts
  const rise = useRiseOrder(shown.filter((c) => c.state === "open").map((c) => c.id));
  // a long feed draws a few cards first (src/use-growing.ts)
  const drawnUpTo = useGrowing(shown.length);

  if (!f) {
    return (
      <Screen onRefresh={refreshFree}>
        <View style={{ paddingHorizontal: 20, paddingTop: PAGE_TOP }}>
          <Head size={40}>Today</Head>
        </View>
        {feed.isError || feed.isPaused ? (
          <View style={{ margin: 20 }}>
            <Body dim>{OFFLINE_MESSAGE}</Body>
            <Button quiet style={{ marginTop: 16 }} label="Try again" busy={feed.isFetching} onPress={() => void feed.refetch()} />
          </View>
        ) : (
          <View style={{ margin: 14, gap: 14 }}>
            <Skeleton height={84} />
            <Skeleton height={388} r={30} />
          </View>
        )}
      </Screen>
    );
  }

  const cards = shown.filter((c) => !gone.has(c.id));
  const requests = clubsFeed ? [] : f.requests.filter((r) => !gone.has(`r:${r.id}`));
  const feedCards = cards.slice(0, drawnUpTo);
  const me = f.faces.find((x) => x.you);
  const nowIds = new Set((f.trainingNow ?? []).map((t) => t.id));
  const inClub = (f.clubCount ?? 0) > 0;
  // NO FRIENDS YET: one card, "Bring your teammates in", with the link and
  // the QR code in it. The first-days list, the squad card and the QR row
  // stay away until there is a friend (an earned month still shows). All of
  // it lives on the Friends feed; the Clubs feed is the clubs' training.
  const alone = f.friendCount === 0;
  const squadReady = Boolean(f.squad && f.squad.ready > 0);
  // one or two friends: the squad card is one quiet row under the feed
  const squadLine = squadRow(f.squad, f.friendCount);
  const firstDays = f.firstDays && !alone && !clubsFeed ? (
    <FirstDaysCard list={f.firstDays} onPost={post} onInvite={invite} onClubs={() => router.navigate("/clubs")} />
  ) : null;
  const listAfterFirstPost = feedCards.length > 0;

  // The first-days list sits under the first friend's post (or under the
  // player's own, when it is the only one), never between them.
  const extrasAfter = feedCards.length > 1 && feedCards[0].state === "open" && feedCards[0].mine ? 1 : 0;

  const refreshAll = () => Promise.all([refreshFree(), refreshSuggestions()]);
  // with 5+ friends the row sits after the third post (or the last, when
  // there are fewer)

  return (
    <Screen onRefresh={refreshAll} scrollRef={scroll}>
      {/* the first-run tour: three cards, once, for a new free player */}
      <FreeTour free={viewer?.state.kind === "free"} email={viewer?.viewer.email} me={me ? { photo: me.photo, initials: me.initials } : null} onInvite={invite} onPost={post} />
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Head size={40}>Today</Head>
          <Body dim size={13.5} style={{ marginTop: 6 }}>
            {f.date}
          </Body>
          {/* where you stand this week; it says a session wins it, so a tap starts one */}
          {board ? <StandingLine board={board} perDay={perDay} onPress={post} style={{ marginTop: 2 }} /> : null}
        </View>
        <Press onPress={addFriendSheet} accessibilityLabel={ADD_FRIEND_TITLE} style={styles.addFriend}>
          <Icon name="addFriend" size={24} />
        </Press>
        <Press
          onPress={() => router.navigate("/(free)/my-week")}
          accessibilityLabel={`Your week: ${fmtDuration(f.week.minutes)}`}
          style={{ minWidth: 52, minHeight: 52, alignItems: "center", justifyContent: "center" }}
        >
          <Ring size={52} stroke={3} value={raceShare(f.week.minutes, board)}>
            <MyAvatar uri={me?.photo} initials={me?.initials ?? ""} size={40} />
          </Ring>
        </Press>
      </View>

      {/* the two feeds, and the search for any player, friends or not */}
      {f.clubCards !== undefined ? <FeedTabs tab={tab} onPick={setTab} /> : null}
      {!clubsFeed ? <SearchBar onPress={() => router.push("/search")} /> : null}

      {/* TRAINING NOW (122): friends with a running clock, one line, a tap
          opens the first one's profile; their faces lead the row in gold */}
      {f.trainingNowLine && f.trainingNow?.length && !clubsFeed ? (
        <Press
          onPress={() => router.push(`/player/${f.trainingNow![0].id}` as Href)}
          style={styles.now}
          accessibilityRole="button"
          accessibilityLabel={`${f.trainingNowLine}. Open ${f.trainingNow[0].first}'s profile.`}
        >
          <View style={styles.liveDot} />
          <Label size={14} style={{ color: color.gold, flex: 1 }} numberOfLines={1}>
            {f.trainingNowLine}
          </Label>
        </Press>
      ) : null}
      {f.faces.length > 1 && !clubsFeed ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.faces} accessibilityLabel="Who trained today">
          {/* every face at full brightness (Dec 28 2026, Coach Yinka: "why are
              the friends pfps dark? They shouldn't be"); a friend who trained
              today gets a light ring, nobody is dimmed */}
          {[...f.faces].sort((a, b) => Number(b.you) - Number(a.you) || Number(nowIds.has(b.id)) - Number(nowIds.has(a.id))).map((x) => {
            const live = nowIds.has(x.id);
            return (
              <PlayerLink key={x.id} id={x.id} you={x.you} first={x.first} said={`${x.first}${live ? ", training now" : x.active ? ", trained today" : ""}`} style={styles.face}>
                {x.you ? (
                  <MyAvatar uri={x.photo} initials={x.initials} size={56} />
                ) : live ? (
                  <LiveRing size={50}>
                    <Avatar uri={x.photo} initials={x.initials} size={50} />
                  </LiveRing>
                ) : (
                  <Avatar uri={x.photo} initials={x.initials} size={56} ring={x.active} />
                )}
                <View style={{ flexDirection: "row", alignItems: "center", gap: 3, marginTop: 6 }}>
                  <Label size={12} numberOfLines={1} style={live ? { color: color.gold } : undefined}>
                    {x.first}
                  </Label>
                  {x.starred && !live ? <Star size={10} /> : null}
                </View>
              </PlayerLink>
            );
          })}
        </ScrollView>
      ) : null}

      {/* a clock that is running or ready to post, always in sight */}
      <ClockRow />

      {/* THE BUTTON TO TRAIN IS ALWAYS AT THE TOP (Coach Yinka, Dec 12 2026:
          "after your feed is full, the post training button can be hard to
          find and not at the top where it should be"). Before and after
          today's post, above the feed; the big card only when the Friends
          feed is empty. */}
      {feedCards.length > 0 || clubsFeed || f.unlocked ? (
        <View style={{ marginHorizontal: 14, marginTop: 16 }}>
          <Button label={clockLabel} onPress={post} />
        </View>
      ) : (
        <TodayHero label={clockLabel} onPost={post} />
      )}

      {/* Suggested for you: always right under Start training (Dec 28 2026) */}
      {!clubsFeed ? <SuggestedRow slot="top" friendCount={f.friendCount} /> : null}

      {/* PASS THE BALL (Dec 27 2026): who passed it to you, and once you
          posted today, one friend to pass it to */}
      {!clubsFeed ? <BallCard /> : null}

      {requests.length ? (
        <Card style={{ marginHorizontal: 14, marginTop: 16, padding: 0 }}>
          <Eyebrow style={{ marginLeft: 16, marginTop: 14 }}>{requests.length === 1 ? "Request" : "Requests"}</Eyebrow>
          {requests.map((r, i) => (
            <View key={r.id}>
              {i > 0 ? <Hairline /> : null}
              <View style={styles.request}>
                <Avatar initials={r.initials} size={40} />
                <View style={{ flex: 1 }}>
                  <Label numberOfLines={1}>{r.name}</Label>
                  <Body dim size={12.5}>
                    Wants to be friends
                  </Body>
                </View>
                <Press onPress={() => void answer(r.id, false)} style={styles.answer} accessibilityLabel={`Decline ${r.name}`}>
                  <Label dim size={14}>
                    Decline
                  </Label>
                </Press>
                <Press onPress={() => void answer(r.id, true)} style={[styles.answer, styles.accept]} accessibilityLabel={`Accept ${r.name}`}>
                  <Label size={14} style={{ color: color.black }}>
                    Accept
                  </Label>
                </Press>
              </View>
            </View>
          ))}
          {requestError ? (
            <Body size={13.5} style={{ color: color.danger, paddingHorizontal: 16, paddingBottom: 12 }}>
              {requestError}
            </Body>
          ) : null}
        </Card>
      ) : null}

      {/* The first-days list is a new player's to-do: right under the top
          while they have no feed yet, and under the first post once they
          do, so the photos are never pushed off the first screen. */}
      {firstDays && !listAfterFirstPost ? firstDays : null}

      {/* THE FEED, the player's own post included, whether or not they have
          friends yet (build 13 hid the post of a player with no friends:
          "after you post youd see your post on the feed like how insta and
          tiktok works") */}
      {feedCards.length > 0 ? (
        <View style={{ gap: 22, marginTop: 16 }}>
          {feedCards.map((c, i) => (
            // `fresh` in the key: after a post, the posts are drawn anew so each one rises in
            <View key={`${c.id}:${fresh}`} style={{ gap: 18 }}>
              {c.state === "locked" ? (
                <LockedPost card={c} first={false} friendsToday={f.friendsToday} />
              ) : (
                <OpenPost card={c} onGone={() => hide(c.id)} reveal={fresh && i < 4 ? i : rise.get(c.id)} alone={f.friendCount === 0} clubs={inClub} />
              )}
              {/* right after a first post: one quiet line under it, once ever */}
              {c.state === "open" && c.mine && squadNudge ? (
                <Press onPress={invite} style={styles.nudge} accessibilityLabel={`${FIRST_POST_INVITE} ${FIRST_POST_INVITE_LINK}`}>
                  <Body dim size={14}>
                    {FIRST_POST_INVITE}{" "}
                    <Body size={14}>{FIRST_POST_INVITE_LINK}</Body>
                  </Body>
                </Press>
              ) : null}
              {i === extrasAfter && listAfterFirstPost ? firstDays : null}
              {/* Suggested for you, with 5+ friends: only when someone is new */}
            </View>
          ))}
        </View>
      ) : clubsFeed && !inClub ? (
        // the Clubs feed with no club yet: where clubs are
        <Card style={styles.empty}>
          <Head size={28} style={{ textAlign: "center" }}>
            No crew yet
          </Head>
          <Body dim style={{ textAlign: "center", marginTop: 10 }}>
            Join a crew or start one. Your crew's training shows up here.
          </Body>
          <Button quiet style={{ marginTop: 20 }} label="Go to Crews" onPress={() => router.navigate("/clubs")} />
        </Card>
      ) : (clubsFeed ? inClub : f.friendCount > 0) && cards.length === 0 ? (
        <Card style={styles.empty}>
          <Head size={28} style={{ textAlign: "center" }}>
            {clubsFeed ? "Nobody in your crews has posted this week" : "Nobody has posted this week"}
          </Head>
          <Body dim style={{ textAlign: "center", marginTop: 10 }}>
            Be the first. Start the clock and train.
          </Body>
        </Card>
      ) : null}

      {/* no friends yet: ONE card, under the player's own post */}
      {alone && !clubsFeed ? (
        <Card style={styles.empty}>
          <Head size={28} style={{ textAlign: "center" }}>
            {FRIENDS_EMPTY_TITLE}
          </Head>
          <Body dim style={{ textAlign: "center", marginTop: 10 }}>
            {FRIENDS_EMPTY_LINE}
          </Body>
          {f.squad && f.squad.canEarnMore && !squadReady ? (
            <Label size={14} style={{ textAlign: "center", marginTop: 10, color: color.gold }}>
              {f.squad.title}
            </Label>
          ) : null}
          <Button style={{ marginTop: 20 }} label={CONTACTS_ROW} onPress={showContacts} />
          <Button quiet style={{ marginTop: 10 }} label="Send my link" onPress={invite} />
          <Button quiet style={{ marginTop: 10 }} label={ADD_MY_CODE} onPress={showCode} />
          {/* a new account nobody has brought in yet: the friend who sent
              the invite still counts (app/friend/enter-code.tsx) */}
          {f.askCode ? <Button quiet style={{ marginTop: 10 }} label={CODE_ROW} onPress={enterCode} /> : null}
        </Card>
      ) : null}

      {/* Bring your squad, on the Friends feed only. One or two friends: one
          quiet row (squadRow). Otherwise the one card, where the invite has
          always been. */}
      {clubsFeed ? null : squadLine && !squadReady ? (
        <Press onPress={invite} style={styles.invite} accessibilityLabel={`${squadLine}. Send my link`}>
          <Label dim size={14}>
            {squadLine}. <Label size={14}>Send my link</Label>
          </Label>
        </Press>
      ) : f.squad && (!alone || squadReady) ? (
        <SquadCard squad={f.squad} onSend={invite} />
      ) : !alone ? (
        <Press onPress={invite} style={styles.invite} accessibilityLabel="Send my link to a teammate">
          <Label dim size={14}>
            Send my link to a teammate
          </Label>
        </Press>
      ) : null}

      {/* Add a friend in person: your own QR code, which carries your link,
          for a friend to scan (app/friend/code.tsx). New friends come in by
          link only. One quiet row, under the invite. */}
      {!alone && !clubsFeed ? (
        <Press onPress={showCode} style={styles.invite} accessibilityLabel={ADD_MY_CODE}>
          <Label dim size={14}>
            {ADD_MY_CODE}
          </Label>
        </Press>
      ) : null}

      {/* the first days, with friends already: the same quiet row */}
      {!alone && !clubsFeed && f.askCode ? (
        <Press onPress={enterCode} style={styles.invite} accessibilityLabel={CODE_ROW}>
          <Label dim size={14}>
            {CODE_ROW}
          </Label>
        </Press>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "flex-start", gap: 4, paddingHorizontal: 20, paddingTop: PAGE_TOP },
  addFriend: { width: 52, height: 52, alignItems: "center", justifyContent: "center" },
  faces: { paddingHorizontal: 20, gap: 14, paddingTop: 18 },
  now: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 20, marginTop: 14, minHeight: 44 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.gold },
  face: { alignItems: "center", width: 60 },
  request: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, minHeight: 64 },
  answer: { minHeight: 44, paddingHorizontal: 12, justifyContent: "center", borderRadius: 14 },
  accept: { backgroundColor: color.bone, paddingHorizontal: 16 },
  empty: { marginHorizontal: 14, marginTop: 16, paddingVertical: 30, paddingHorizontal: 22 },
  invite: { minHeight: 44, alignSelf: "center", justifyContent: "center", marginTop: 18 },
  nudge: { minHeight: 44, alignSelf: "center", justifyContent: "center", marginTop: -8 },
});
