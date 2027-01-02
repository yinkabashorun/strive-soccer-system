#!/usr/bin/env bash
# One screenshot of every screen of the iPhone app, taken in an iPhone
# simulator on GitHub's Mac (.github/workflows/ios-simulator-screens.yml).
# The app is the example-data build (EXPO_PUBLIC_FIXTURES=1): no account, no
# real player, nothing sent anywhere.
#
#   sim/shots.sh <simulator id> <path to StriveElite.app> <output folder>
#
# Each line of SHOTS is: name | which example member | screen | seconds to
# wait after launch. The member and the screen are both chosen by launch
# arguments (-fixtureState, -fixtureRoute: src/api/fixtures.ts). The
# simulator's "open this link" command is never used: iOS answers it with an
# "Open in Strive Elite?" box that stays up and covers every later picture.
# The app is reinstalled whenever the member changes, so nothing remembered
# from one member shows under the next.
#
# A fifth word, "film", also records the launch as a short video
# (<name>.mp4): a picture shows where a screen ended up, a video shows how it
# got there, and what moved after it. Kept to the screens that build
# themselves in (the door, the gate, Home, the week arriving, the offer and
# the free app's first screen).
#
# 18d to 18g are Sunday Live in the app (109): "liveapp" the member card
# while the call is live in the app (Watch live), the screen itself with the
# question on the call now and who is watching (filmed: the fires float),
# "livereplay" the recording with its jump points, "freelive" the locked
# Train tab of a free account while a call is live (a blurred still).
# 18h is the past shows library (110): every published replay, newest first.
#
# 63 is the training card a post opens (app/card.tsx), made from the
# example still with no quote.
#
# 58 is "confirm": a new free account at "Check your email" (093), the code
# from its email still to type.
#
# The example members: "ok" a member, "onboarding" a new member at the door
# (03-door: the member card with their photo), "setup" one who still owes
# the photo and @username, "locked" a FREE account in the free app (its
# four tabs: Friends, Week, Clubs, You), "social" that same account with
# Strive Pro on (the same four tabs and Train in front: 47 to 50; nothing
# of the free app is taken away), "ended" the free account after Strive Pro
# ended (51: the one calm line on Week), "free_quiz" a new free account at
# THE DOOR (25: "Have a code from a teammate or a club?") and then the
# quiz, "free_offer" one at the offer after it, "free_later" a free account
# that came in by a code: in the free app with the quiz still to take (54
# Friends, 55 Week with the one card that opens the quiz, 56 the quiz's
# first screen opened from that card, with its Close). 15-you is the member's
# card with the photo; 33 is the free account's You.
#
# Clubs (37 to 46), all the "locked" free account, every club made up
# (src/api/fixtures-clubs.ts): 37 the Clubs tab; 38 a club's page as a
# member, with this week's matchup under the club's week (filmed); 39 a
# club's page as its captain; 40 Manage, with a player asking to join; 42
# the plan screen (a club training session); 43 join by code; 44 the matchup's "How it works" sheet; 45 a
# club whose week is decided ("Your club won the week."); 46 Start a club.
# The club photo (094): Renegados FC (37, 38) and Gainesville HS (45) lead
# with a club photo; Sunday Pickup (39) has none and looks as before; 40
# is Manage with its one Edit club row; 40b Edit club for a club with a
# logo and a backdrop, 40c for a club with neither (Dec 5 2026).
# 46b is the coach view (102) of Cedar Run 09s, a made-up club the example
# player coaches: every player's timed training this week, no training photos.
# Games between clubs are not in the app (lib/elite/club-games.ts), so
# there is no "Clubs near you" picture (41) and no game on any of these.
#
# 18b is the Inbox (the small bell on Home): the member's notes, the newest
# with its gold dot. 18-settings carries the Notifications choices under
# This phone; sim/flows/11-inbox.yaml opens the Inbox by the bell.
#
# THE TWO FEEDS (Nov 30 2026), the "locked" free account: 31 Friends (the
# Friends feed, with the search bar), 31c the Clubs feed (clubmates' posts,
# each saying its club; Kai is a clubmate, not a friend), 31d the Clubs
# feed of a player with no club ("No club yet"). The post screen's "Who
# sees it" row shows once both photos are taken, which a launch cannot
# reach: sim/flows/07-free-funnel.yaml pictures it (t36d-post-audience).
#
# Friends, the "locked" free account (lib/elite/friend-add.ts,
# lib/elite/friend-link.ts, lib/elite/people-search.ts). New friends come
# in by link only (Nov 30 2026; the typed @username screen is gone): 60 the
# search for your friends (accepted friends only); 61 "My code", the
# player's own invite as a QR code; 62 the one screen an invite link opens,
# which asks before anything is sent ("Kai invited you").
# sim/flows/17-find-friends.yaml searches, opens a friend, opens the Clubs
# feed and the code by taps.
#
# The 3, 2, 1 count-in is not here (a picture timed from launch would miss
# it); sim/flows/03-session.yaml takes it by tapping Start.
set -uo pipefail
UDID="$1"; APP="$2"; OUT="$3"
BUNDLE="com.strivesoccer.elite"
mkdir -p "$OUT"

SHOTS='
01-sign-in|signedout|-|9
02-agreement|consent|-|9
03-door|onboarding|-|12|film
04-quiz-first|onboarding|onboarding/gender|10
05-quiz-team|onboarding|onboarding/team|10
06-quiz-on-ball|onboarding|onboarding/onBall|10
07-quiz-space|onboarding|onboarding/space|10
08-username|setup|-|9
09-photo|setup|profile-setup?edit=photo|10
10-gate|membership|-|12|film
11-home|ok|-|11|film
12-drop|ok|drop|11|film
13-session-drill|ok|session/3|16
14-week|ok|week|11
14b-courses|ok|courses|12
14c-course-drills|ok|course/keep-it-up|14
14d-course-lessons|ok|course/general-nutrition-guide|12
15-you|ok|you|11
16-extra|ok|extra|11
16b-drill-bank|ok|drills|12
16c-bank-drill|ok|drills/b-bm4|12
17-checkin|ok|checkin|10
18-settings|ok|settings|10
18b-inbox|ok|inbox|11
18c-live-questions|ok|live/questions|11
18d-live-card-live|liveapp|-|11
18e-live-watch|liveapp|live|14|film
18f-live-replay|livereplay|live|14
18g-free-live|freelive|train|11
18h-live-past-shows|livereplay|live/replays|11
19-change-password|ok|change-password|10
19b-pro-manage|ok|pro-manage|10
20-delete-account|ok|delete-account|10
22-join-age|signedout|join/age|9
23-join-name|signedout|join/name|9
23b-join-contact|signedout|join/contact|9
24-join-agree|signedout|join/agree|9
25-door|free_quiz|-|11|film
26-free-quiz-grade|free_quiz|onboarding/grade|10
27-free-quiz-on-ball|free_quiz|onboarding/onBall|10
28-free-quiz-aim|free_quiz|onboarding/aim|10
29-pick-work|free_later|offer|13|film
30-tour|tour|-|12
30b-train-cover|alone|train|11
30c-who-invited-you|invited|-|12
31-friends|locked|-|12|film
31b-friends-alone|alone|-|12
31c-friends-clubs-feed|locked|friends?feed=clubs|12
31d-clubs-feed-no-club|alone|friends?feed=clubs|12
32-free-week|locked|my-week|12
33-free-you|locked|me|11
34-post|locked|post|10
35-pick-again|locked|offer|12
36-free-settings|locked|settings|10
37-clubs|locked|clubs|12
38-club|locked|club/c-renegados|13|film
39-club-captain|locked|club/c-pickup|13
40-club-manage|locked|club/c-pickup/manage|12
40b-club-edit|locked|club/c-gainesville/edit|12
40c-club-edit-plain|locked|club/c-pickup/edit|12
42-club-plan|locked|club/c-pickup/plan|12
43-club-join|locked|club/join|10
44-matchup-how|locked|club/how|10
45-club-week-decided|locked|club/c-gainesville|13
46-club-start|locked|club/start|10
46b-club-coach-view|locked|club/c-cedar/coach|12
46c-clubs-official-player|official|clubs|12
46d-team-page|official|club/c-cedar-08|13
46e-clubs-official-coach|officialcoach|clubs|12
46f-team-manage|officialcoach|club/team/c-cedar-08|12
46g-team-pin|officialcoach|club/pin/c-cedar-08|11
46h-org-director|officialcoach|club/org/o-cedar|12
46i-org-start|officialcoach|club/org-start|10
46j-team-start|officialcoach|club/team-start|10
46k-team-start-prefilled|officialcoach|club/team-start?org=CEDAR234|10
46r-train-team-drills|official|train|12
46s-team-drills-run|official|club/drills|12
46t-team-drills-coach|officialcoach|club/team-drills/c-cedar-08|12
46l-clubs-race|clubrace|clubs|12
46m-club-race|clubrace|club/c-renegados|13
46n-top-clubs|clubrace|club/top|11
46o-race-how|clubrace|club/race-how|9
46u-crew-invite|locked|club/c-pickup/invite|12
46v-crew-invited|crewinvite|club/invited/n-catharpin|11
46w-clubs-crew-invite|crewinvite|clubs|12
46x-crew-home|locked|clubs|12
46y-crew-chat|locked|club/c-renegados/chat|12
46z-crew-home-captain|locked|club/c-pickup/chat|12
46za-crew-empty|crewempty|clubs|12
46zb-crew-off|crewoff|clubs|12
46zc-no-crew|nocrew|clubs|12
47-train|social|-|13|film
99a-bar-dot|locked|-|9
99b-bar-nodot|nocrew|-|9
99c-bar-dot|locked|-|9
99d-bar-nodot|nocrew|-|9
99e-bar-dot|locked|-|9
99f-bar-nodot|nocrew|-|9
99g-bar-dot|locked|-|9
99h-bar-nodot|nocrew|-|9
48-train-friends|social|friends|12
49-train-week|social|my-week|12
50-train-you|social|me|12
51-pro-ended|ended|my-week|12
52-player|locked|player/f-diego|13
53-blocked|locked|blocked|10
54-later-friends|free_later|-|12|film
55-later-week|free_later|my-week|12
56-later-quiz-start|free_later|onboarding|11
57-update|update|-|9
58-week-recap|recap|my-week|12
59-confirm-email|confirm|-|10
60-search-friends|locked|search|10
61-my-code|locked|friend/code|11
61b-invite-contacts|locked|friend/contacts|11
61c-suggested-all|locked|friend/suggested|11
61d-zip-popup|zipask|-|13
65a-training-now|socialbatch|friends|12
65b-comment-mention|socialbatch|comments/p-diego|11
65c-pinned-recap|socialbatch|me|12
65d-tagged-friend|socialbatch|player/f-diego|12
61e-zip-settings|locked|friend/zip?mode=edit|10
62-invite-link|locked|friend/link?code=EXAMPLE2|11
62b-public-profile|locked|player/s-luca|11
63-kid-train|kid|-|12
63b-kid-week|kid|my-week|11
63c-kid-you|kid|me|11
63d-kid-settings|kid|settings|10
64-join-kid-intro|signedout|join/kid-intro|9
64b-join-kid-name|signedout|join/kid|9
64c-join-kid-parent|signedout|join/kid-parent|9
64d-join-kid-agree|signedout|join/kid-agree|9
session-card|locked|card|11
'

last=""
fail=0
while IFS='|' read -r name state route wait film; do
  [ -z "$name" ] && continue
  xcrun simctl terminate "$UDID" "$BUNDLE" >/dev/null 2>&1
  if [ "$state" != "$last" ]; then
    xcrun simctl uninstall "$UDID" "$BUNDLE" >/dev/null 2>&1
    xcrun simctl install "$UDID" "$APP" || { echo "install failed"; exit 1; }
    last="$state"
  fi
  args=(-fixtureState "$state")
  [ "$route" != "-" ] && args+=(-fixtureRoute "$route")
  rec=""
  if [ "$film" = "film" ]; then
    xcrun simctl io "$UDID" recordVideo --codec h264 --force "$OUT/$name.mp4" >/dev/null 2>&1 &
    rec=$!
    sleep 2
  fi
  if ! xcrun simctl launch "$UDID" "$BUNDLE" "${args[@]}" >/dev/null; then
    echo "MISSED $name: the app did not launch"; fail=1
    [ -n "$rec" ] && kill -INT "$rec" 2>/dev/null && wait "$rec" 2>/dev/null
    continue
  fi
  sleep "$wait"
  # the recording is closed by an interrupt, which is what writes the file
  [ -n "$rec" ] && kill -INT "$rec" 2>/dev/null && wait "$rec" 2>/dev/null
  if xcrun simctl io "$UDID" screenshot --type=png "$OUT/$name.png" >/dev/null 2>&1; then
    echo "saved $name"
  else
    echo "MISSED $name: no screenshot"; fail=1
  fi
done <<< "$SHOTS"
xcrun simctl terminate "$UDID" "$BUNDLE" >/dev/null 2>&1
# What the app itself said while it ran (errors only, the last of them):
# a screen that never drew usually says why here.
xcrun simctl spawn "$UDID" log show --last 20m --style compact \
  --predicate 'process == "StriveElite" AND (messageType == error OR messageType == fault)' 2>/dev/null \
  | tail -n 400 > "$OUT/app-errors.txt" || true
exit $fail
