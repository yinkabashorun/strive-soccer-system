# The native iPhone app: what only a real phone shows

Opened Nov 23 2026, after Coach Yinka's first run of the native app found
three faults that no check here could see (the profile photo never left the
phone, the camera never opened, the sign-in keyboard could not be put away).

The cause behind all three: the app is written and checked without a phone.
The screens are looked at in a browser at iPhone size, where there is no
keyboard, no camera, no permission prompt and a different network layer.
So every screen is held to this list when it is written, and each line says
how it is checked: a test that fails the build, or Coach Yinka's phone.

| # | On a real phone | How it is held |
|---|---|---|
| 1 | The box being typed in is in view above the keyboard (in a sheet too), the page scrolls, the keyboard goes away on a tap of empty space or a drag, and buttons work on the first tap | `src/FormScreen.tsx`, the only place the keyboard is handled; `tests/app-device.test.ts`; the simulator's typing flows |
| 2 | Next on a field moves to the next field; Go submits | test for sign-in; phone for the rest |
| 3 | A file is sent as bytes, never as a FormData file part and never by fetching a file on the phone (this Expo version's fetch refuses both) | `lib/elite/upload-body.ts`; test sends it through the server's own parser |
| 4 | The camera, photos and notifications are asked for before they are used; a no is said plainly with a way to Settings; the rest still works | test for the camera; phone for notifications |
| 5 | Before using a library call, read the installed version's own source for what it accepts, not memory of an older version | habit; the record names each miss |
| 6 | Nothing sits under the notch, the home bar or the tab bar; a tab's page leaves that room once, in `src/Screen.tsx` | test; the simulator pictures |
| 7 | Every tap answers at once (press state), a slow call shows it is working, a failed call says what to do | phone |
| 8 | No signal: the last screen still shows; with nothing saved, the first screen says so with Try again (`src/Holding.tsx`) | test for the first screen; phone for the rest |
| 9 | Swipe back works on every pushed screen and never leaves a gate | phone |
| 10 | Sound, vibration and the screen staying awake in a session | phone |
| 11 | Larger text sizes and reduced motion do not break a screen | phone |
| 12 | The status bar reads on every screen and the phone's own boxes are dark: the app is dark whatever the phone is set to | test; the simulator pictures |
| 13 | The first screen is the right one: nothing of Home shows before a member who belongs elsewhere is sent there, and the launch screen never stays up more than a few seconds | test; the simulator's launch videos |
| 14 | A screen that builds itself in ends up complete: watch it move, not only where it stopped | the simulator's launch videos (`film` in `sim/shots.sh`) |
| 15 | A page opened in a sheet over the app that the app waits on (the card checkout from the offer): the sheet opens, Done closes it, and the app then asks the server what happened and moves on by itself, paid or not | test for the order of the calls; phone, with a real Stripe test card, for the rest |
| 16 | The iPhone's own sheets opened from a post or a button: the action sheet (Report this post, Block, Delete my post), the confirm box, and the share sheet (Send my link) all come up dark, and Cancel leaves everything as it was | phone |
| 17 | A photo from the library that is not a JPEG (the iPhone's own HEIC) is posted: the image tool turns it into a JPEG before it is sent, and the server takes it | phone; the simulator's flow picks a sample photo but the example build sends nothing |
| 18 | Two tab groups (a member's and the free app's): the tab bar shown is the right one for the account, and a tab with the same name in both (Courses) opens the one in the group being used | test for who sees which tabs; the simulator pictures for the rest |
| 19 | A drill ticked with no signal: it stays ticked, the finish and Week screens say it is saved on this phone, it survives the app being closed, and it reaches the coach side by itself when the signal is back | tests for the rules (`lib/elite/tick-outbox.ts`); phone, in airplane mode, for the rest |
| 20 | Clubs: the one-time sheet before a first "I'm in", before starting a club and before planning is the phone's own box, comes up dark, and "Not now" leaves everything as it was; "Invite a teammate" opens the share sheet with the club's code AND its link; a code typed in lower case, or a whole link pasted, is taken | tests for the words and the code rule; the simulator's flow (`sim/flows/09-clubs.yaml`) for the sheet and the code; phone for the share sheet |
| 21 | A tapped notification about a club's session or game opens that club's page, not Friends; with the app closed it does the same after sign-in is read | test for the address (`src/navigation.ts` pushRoute); phone, with a real push, for the rest (needs migration 087 applied) |
| 22 | Two crests on one screen (a game, the matchup, Clubs near you) each keep their own colours | the simulator pictures |

## What Coach Yinka checks on each new build

Sign in, the username and photo screen (camera and photos), Home, start a
session through to the finish ring, Week, Courses (open a course of drills,
tap a clip; open a course of pages and read down it), You, Settings. A screenshot or
screen recording of anything off is the fastest fix.

With a second email, the free side: Join free from the sign-in screen
(only there while free sign-up is switched on at /coach/free), the quiz,
the username and photo, the offer (the card shows the photo; "Not now,
start free"), the week's target and days, then Friends: post a photo from
the camera and one from the library, accept a friend request, give props,
Report and Block on a friend's post, Send my link. Week, Courses (every
course locked), You, Settings (Delete my account works for a free account).
Then, once Stripe is switched on: Start Strive Elite from the offer with a
test card, close the sheet, and the app should carry on to "You're in".

Clubs, with two free accounts on two phones: on the first, Clubs, Start a
club (the organizer sheet, a name, a county), then Invite a teammate and
send the code. On the second, Clubs, "Have a club code?", type the code,
"Ask to join". Back on the first, the club's page, Manage, Let in. Then the
captain plans a session (Manage, Plan a session), the second phone taps
"I'm in" (the player sheet, once), and both post a training photo and see
it under This week's photos. "How it works" on the matchup card opens the
six lines. The matchup card itself only fills once migration 083 is
applied and a Monday has passed.

## Notifications, on a phone only (rebuilt Nov 24 2026)

None of this can be seen in a simulator or a browser; each line is one check
on his iPhone, with notifications turned on and migration 088 applied.

1. **A tap opens the thing it is about.** A new week: Home. A medal (from
   the Inbox): You. A message from the coach: the Inbox, with the row "Reply
   on thestriveapp.com" under it. In the free app: a friend's post opens
   Friends, a club's session opens that club.
2. **From a closed app too.** Swipe the app away, tap a notification on the
   lock screen: the app opens on that screen, not on Home.
3. **Never past a gate.** Signed out (or with the agreement due), a tapped
   notification opens sign-in (or the agreement), and the screen it was
   about only after that.
4. **No number on the icon.** If an older build left one, opening the app
   clears it.
5. **Grouped.** Two notices about the week stack as one group on the lock
   screen, the coach's as another.
6. **Replaced, not piled.** Tomorrow's reminder takes the place of today's
   on the lock screen; a new week takes the place of last week's.
7. **Quiet at night.** A notice sent between 9:30 PM and 7:00 AM New York
   (the Monday week at 6:00 AM) is in the list in the morning and did not
   light the screen or make a sound.
8. **The website page in the sheet.** "Reply on thestriveapp.com" opens the
   messages page in the sheet over the app. The sheet has its own sign-in
   (it does not share the app's), so the first time it may ask for the
   password.
9. **The one question.** After the first finished session, say yes to
   notifications: "When do you usually train?" shows once, one tap answers
   it, and Settings, Notifications, Reminder time shows the answer.
10. **The switches.** Settings, Notifications, "Your week" off: no new-week
    push and no reminder on any phone of that account; the note is still in
    the Inbox.

The simulator run pictures the Inbox (18b) and taps through the bell, a
note and the choices (`mobile/sim/flows/11-inbox.yaml`) with example data.

## One app for free and Strive Elite, on a phone only (Nov 24 2026)

A free player who starts Strive Elite keeps every tab and gains one, Train
(`lib/elite/one-app.ts`). The rule and the screens are tested and pictured;
these are what only a phone shows.

1. **Train arrives without a restart.** On a free account, start Strive Elite
   (card, or an earned month). After "You're in" and the quiz's last
   screen, the bar reads Train, Friends, Week, Clubs, You, and the app is
   on Train. Friends still shows the same friends and posts, Clubs the
   same clubs.
2. **Five tabs fit.** No tab sits under a "More" button, on the smallest
   iPhone the app supports.
3. **A session counts once.** Finish a session on Train. Open Week: the
   time is on the ring and on the friends board, once. Tap "Post it to
   your friends" on the finish screen, add a photo: the time on Week does
   not change, and the post is in the Friends feed.
4. **Both kinds of notification arrive.** As a Pro member: a friend's post
   opens Friends, the new week opens Train.
5. **Train goes, the rest stays.** When Strive Elite ends, the bar is the
   four free tabs again, Week says so once ("Got it" puts it away), and
   every friend, post and club is still there.

## The last step of joining free, on a phone only (Nov 25 2026)

1. **Start my week opens the app.** Join free with a new email, take the
   quiz, add the photo, tap "Not now, start free", pick the days, tap
   "Start my week". The app opens on Friends with "Start training". It
   must not stay on "Your week" with a Save button (builds 8 and 9 did).
2. **Nothing behind it.** On Friends, swipe from the left edge: nothing
   happens. The offer and the week's set-up are not behind the app.
3. **Changing it later still closes.** Week tab, Change, move a day, Save:
   back on Week with the new days.

## Build 9 and later, on a phone only (Nov 25 2026)

1. **A face opens a profile.** On Friends, tap a friend's face in the row,
   then the face on a post, then a row of the friends board on Week, then a
   member in a club. Each opens that player's profile (their card, clubs,
   training photos) and Back returns to where you were. Your own face does
   nothing.
2. **The profile's menu.** The three dots open the iPhone's own sheet:
   report the photo, remove from my friends, block. Cancel closes it.
   After Block, the player is gone from Friends, and Settings, Blocked
   players lists them with Unblock.
3. **You shows your clubs and photos.** Under your card: your clubs, then
   your own training photos, the time on each.
4. **Saved passwords.** Sign out. On the sign-in screen, tap the email
   box: the keyboard offers the saved login for thestriveapp.com (it has to
   be saved in the phone's Passwords, e.g. from Safari). After signing in
   with a typed password, the phone offers to save it. If neither happens,
   say so: it means the phone has not linked the app and the site yet (it
   can take a day after the first install of a build that has it).
5. **The icon.** On the home screen the Strive logo is sharp and whole
   inside the white coin.
6. **The build number.** Settings ends with "Strive Elite 1.0.0 (9)": the
   number in brackets is the build that is installed.
7. **The post screen names who is waiting.** Before you post today, with a
   friend who trained: their faces and "Post yours to see theirs."

## Share my week, on a phone only (Nov 25 2026)

One row under the friends board on Week, once the player has trained this
week (`mobile/src/ShareWeekRow.tsx`). The server draws the picture
(`lib/elite/week-card-image.ts`, tested and looked at); the phone writes it
to a file and opens the share sheet. None of that has run on a phone.

1. **The sheet opens with the picture.** Tap "Share my week". After a
   moment the phone's share sheet opens with a tall black card as its
   preview: the name, the gold ring with the time, the seven days.
2. **Instagram takes it as a story.** Instagram is in the sheet; pick it,
   then Story. The card fills the story, nothing important under
   Instagram's own bars at the top and bottom.
3. **Save Image works** and the saved picture is sharp (1080 x 1920).
4. **With no connection** the row says "We could not reach Strive. Check
   your connection and try again." and nothing opens.
5. **The words.** The sheet is handed the picture alone, on purpose: a
   story takes a picture, not a picture with a line of text, and a sheet
   only offers apps that take everything it is given. The player's own
   link ("Train with me: ...") goes out only when the picture could not
   be made. If the words should ride with the picture, set
   `SHARE_WEEK_WORDS_WITH_PICTURE` in `mobile/src/share-week.ts` to true
   on a test build and check that Instagram is still in the sheet.

## The training clock, on a phone only (Nov 25 2026)

Training in the free app is timed between two photos (his "a pic when they
arrive then when they dip"). The simulator has no camera, so in its
pictures the phone's own photos stand in; ONLY A PHONE PROVES the camera,
the locked phone and a field with no signal. Needs a build made after the
clock is on main, and migration 089 applied.

1. **The camera, and only the camera.** Friends, "Start training", "Take
   my start photo": the camera opens (after the one-time permission
   question). There is no way to pick a photo from the library, for the
   start or the finish.
2. **Camera turned off.** With the camera switched off for Strive Elite in
   the phone's Settings, the button says so in one line with "Open
   Settings", and nothing else happens.
3. **The clock runs with the phone locked.** Take the start photo, lock
   the phone for five minutes, unlock: the clock shows five minutes more,
   at once, not a clock that starts catching up.
4. **The clock survives the app being closed.** Start a clock, swipe the
   app away, open it again: Friends and Week both show the clock row at
   the top, still counting; one tap opens it.
5. **The finish.** "Take my finish photo", then the screen shows your
   training card (the finish photo with the time between the two photos
   on it) and two buttons: "Share to feed" and, with
   Instagram on the phone, "Share to feed and Instagram". There is nothing
   to pick a length with. Type a note: both buttons stay above the
   keyboard.
6. **Under a minute.** Start a clock and tap the finish straight away: one
   line says the clock has been running for under a minute, and the
   camera does not open.
7. **NO SIGNAL (the one that matters at a field).** Turn on airplane mode.
   Start a clock, wait two minutes, take the finish photo, tap "Share to
   feed". The button spins, then it says "No signal. Your training is
   saved on this phone. It posts by itself when you're back online." (With
   signal that line never shows, not even while the button spins: build 11
   showed it under the spinner on a post that went up.) Close the app. Turn
   airplane mode off, open the
   app: the row on Friends says "Ready to post"; tap it, post. The time on
   the post is the two minutes between the photos, not the time it waited.
8. **Posting twice does nothing twice.** On weak signal tap Post, and tap
   it again if it seems stuck: one post, one entry on the week.
9. **Stop without posting.** Start a clock, "Stop without posting", confirm:
   the row is gone and nothing is on the week.
10. **Friends see both photos.** A friend's phone shows the post with the
    start photo small in the corner of the finish photo.
11. **Without the clock.** "Trained without the clock?", pick 45m, "Add it
    to my week": it is on the Week tab's list marked "Not timed", the ring
    moves, and the friends board and the club's time do not.
13. **One tap to the camera.** After the first clock ever, "Start
    training" on Friends opens the camera at once (the screen behind it
    is the start screen). With a clock running, "Finish my training" and
    the clock's row open the camera at once too. Closing the camera
    leaves the clock's screen, nothing lost. IF THE CAMERA DOES NOT COME
    UP BY ITSELF, tell me: the button on the screen still works, and the
    wait before it opens is one number (CAMERA_AFTER_MS in app/post.tsx).
14. **The post sends itself.** Repeat check 7, but after tapping Post in
    airplane mode do NOT open the clock again: turn airplane mode off and
    just open the app. Within a few seconds the row is gone and the post
    is on Friends.
15. **Forgot to stop the clock.** Under the card tap "Clock ran too long?
    Take time off.", then "5 min less" twice: the time on the card drops
    ten minutes; "5 min more" brings it back and never goes above the
    measured time. The post shows the lower time.
12. **A clock nobody finished.** Not worth waiting three hours for on a
    phone: the simulator's pictures and the tests hold it. If it ever
    shows ("This one was not timed"), both buttons clear it.

## The door, champs of the week and the clock's own notice, on a phone only (Nov 26 2026)

His three calls of Nov 26. Needs a build made after they are on main. The
door's "straight to my friends" and the champs notification also need
migration 090 applied; until then a code still asks and the quiz comes
next, and no champs notification is sent.

THE DOOR ("Have a code from a teammate or a club?")

1. **The order.** Join free with a new email: after "Create my account"
   comes the username, then the photo, THEN the code question. Not the
   quiz first.
2. **No code.** Tap "I do not have a code": "tell us about your game",
   Start, the quiz, the offer, "Your week", Friends. Exactly as before.
   Close the app and open it again mid-quiz: the code question does not
   come back.
3. **The keyboard.** On the code question tap the box: both buttons ("Use
   my code", "I do not have a code") sit above the keyboard. Tap "Use my
   code" with the box empty: one line says what a code looks like.
4. **A teammate's code.** On a second phone (or the website) open Friends,
   "Send my link": the message now carries "My code: XXXXXXXX" and the
   link. Type that code at the door on the new account: "Request sent. You
   and <name> are friends once <name> accepts.", then "Go to my friends"
   opens Friends. No quiz, no offer, no "Your week". The first phone has
   the friend request to accept.
5. **A club's code.** The same with a club's code (the club page, "Invite
   a teammate": "Club code: XXXXXXXX"): the captain's phone has the
   request under Manage; once let in, the club is on the new player's
   Clubs tab.
6. **Paste the whole invite.** Paste the whole shared message (words, code
   and link) into the box: it is read the same as the code alone.
7. **A wrong code.** Eight characters that are nobody's: "That code did
   not match a teammate or a club. Check it and try again." Your own code:
   it says it is your own.
8. **The week of a player who came in by a code.** Week shows a 4 hour
   target and "Change your target and days" works. No Training / Gym
   choice until the quiz's grade is answered.
9. **The quiz, later.** On Week the one card reads "A week built around
   your game." Tap "See what you get": the quiz opens with a Close in the
   corner. Finish it: the offer shows, and "Not now" lands back in the
   free app, NOT on "Your week". THIS IS THE STEP ONLY A PHONE PROVES (the
   quiz closes and the offer opens in one move); if it lands anywhere
   else, tell me where.
10. **Never again.** Sign out and back in on that account: no code
    question.

GAMES BETWEEN CLUBS ARE NOT IN THE APP

11. A club's page shows its weekly matchup and its weeks record, and no
    games record, no "Plan a game", no "Clubs near you". Manage has no
    "Open to games". A captain can still plan a training session and
    members can still tap "I'm in". The website is unchanged.

CHAMPS OF THE WEEK

12. **The notification.** The Monday after your club wins a matchup,
    between 5 PM and 9 PM New York, every player who was counted in that
    matchup gets one notification: "<CLUB NAME> IS STRIVE CHAMPS OF THE
    WEEK" with "You beat <other club> by N minutes per player." Once. A
    club that lost or drew gets nothing.
13. **The tap.** Tapping it opens that club's page.
14. **The mark.** That club's card on the Clubs tab and its page show
    "Strive champs of the week" in gold for that week, and it is gone the
    week after unless they win again.
15. **Switched off.** With Clubs switched off under Settings,
    Notifications, the champs notification does not arrive.

THE CLOCK IS STILL RUNNING

16. **It arrives.** With notifications on, start a clock and leave it: at
    1 hour 30 minutes the phone shows "Your clock is still running" / "1h
    30m so far. Your finish photo stops it." Once, even with no signal
    (airplane mode) and with the app swiped away.
17. **The tap.** Tapping it opens the clock, ready for the finish photo.
18. **Taken back.** Start a clock, then take the finish photo (or "Stop
    without posting") before 1h 30m: nothing arrives later. To check
    without waiting, the wait is one number (CLOCK_NUDGE_MINUTES in
    lib/elite/training-clock.ts) I can shorten in a test build.
19. **Never asked for.** On a phone where notifications were never turned
    on, starting a clock raises no permission question and nothing
    arrives.

## Email confirmation, on a phone only (Nov 26 2026, migration 093)

Only shows once RESEND_API_KEY is set in Vercel and migration 093 is
applied; until then nobody is asked. Make a new free account with an email
you can open on the same phone.

1. Right after "Create my account" the app opens on "Check your email" with
   the address you typed, before the @username and the photo.
2. The code arrives in Mail ("Your Strive Elite code"), and the box offers
   it above the number pad (iOS fills a code from Mail). Tap it: the box
   holds 6 digits.
3. The number pad comes up by itself and Confirm stays above it.
4. Type a wrong code and tap Confirm: "That code does not match. Check the
   email and try again." and the box empties.
5. Tap Send a new code: "Sent. Check your email." and the line under it
   counts down to the next one. A second tap inside the minute says how long
   to wait. The new email's code works, the old one does not.
6. Wrong email? Change it: one email box, Send the code. The code goes to
   the new address and the screen says it.
7. Airplane mode: Confirm says it could not reach Strive; back online it
   works on the next tap.
8. The right code moves you straight on to the @username. Close the app and
   open it again: it does not ask for the code again.
9. Delete my account and Sign out on the screen both work.

## Seeing the phone from here

`.github/workflows/ios-simulator-screens.yml` (built Nov 23 2026 on his
"do the github"): on every change to `mobile/` on a working branch, GitHub's
Mac builds the app with example data, opens it in an iPhone simulator and
saves a picture of every screen (`mobile/sim/shots.sh`), films the launch of
the screens that build themselves in, then taps and types through the
keyboard screens and a whole session (`mobile/sim/flows/`). The pictures and
videos land on the `app-screens` branch and as the run's download.

Each screen is opened by a launch argument, never by a link: iOS answers the
simulator's "open this link" with a box that stays on screen.

Read them before asking for a TestFlight build. It does not show the
camera, notifications, sound or vibration: lines 4 and 10 stay his phone's.

## The update screen, a broken screen, and an invite on an iPhone (Nov 26 2026, from build 10)

- [ ] Settings shows the right build number at the bottom ("Strive Elite 1.0.0 (10)"). The update screen reads the same number.
- [ ] On /coach/free set "Oldest build that still works" one above the build on the phone. Close the app fully and reopen it: one screen, "A new Strive Elite is ready", and "Get the new version" opens TestFlight. Set it back to 0: the next open goes straight in.
- [ ] With airplane mode on, the app opens as usual (the check never blocks without an answer).
- [ ] Paste the TestFlight public link on /coach/free. On an iPhone that is signed out of the website, open an invite link from a text: the page shows the code and "Get the app"; "No iPhone? Join on the web" opens the form with the invite still on it.
- [ ] After any crash or "That screen did not load" page, the App errors card on /coach shows a line that starts /iphone/ with the build number and the screen.

## The week's card, on a phone (Nov 26 2026; moved to Sunday noon Nov 28 2026)

- [ ] A free account that trained timed sessions this week opens Week on SUNDAY from 12:00 PM New York: one card at the top about the week so far, "Best week yet: ..." (with the small gold star, only after three earlier weeks of training) or "... this week.", gym on its own line only when gym was logged, then at most one line about friends ("You're outworking Nico.", or "Only Kai has done more. You've still got today."), then "Finish it strong." Before noon on Sunday there is no card.
- [ ] Not opened on Sunday: on MONDAY the same card shows about the week just closed, "... last week." or "Best week yet: ...", "You outworked ..." or "Only Kai did more. This week that changes.", then "Run it back."
- [ ] Tap "Got it" on Sunday: the card is gone, and Monday's does not come back. Close the app fully and reopen Week: still gone. From Tuesday there is no card until the next Sunday noon.
- [ ] A week with no timed training (or only typed time) shows no card at all. No notification arrives for any of this.
- [ ] Builds 10 and 11 still show the old Monday card ("Last week you trained ...") and never a Sunday card.

## The App Store rating ask, on a phone (Nov 26 2026)

- [ ] This can only be seen in an App Store build. In TestFlight Apple never shows its rating sheet, and the example build never asks.
- [ ] In an App Store build on a phone where the app first opened 7 or more days ago: reach the week's target on Week (free), or finish and close the last session of a member's week, or put away a Monday card that says "Your best week yet." Apple's own rating sheet may appear once (Apple decides whether it shows). There is no screen or button of ours for it.
- [ ] It never appears during a session or while a training clock is running, and never a second time in the same version.

## Adding a friend in person, on two phones only (Nov 26 2026)

New friends come in by link only (Nov 30 2026): My code (a QR code) and an
invite link that opens the app (`lib/elite/friend-add.ts`,
`lib/elite/friend-link.ts`). The typed @username screen is gone; an older
build that still has it gets one line back saying to use the link. The
simulator pictures the screens with example data (`sim/shots.sh` 60 to 62,
`sim/flows/17-find-friends.yaml`). What it cannot show is below: the QR
code being read, and a link opening the app.

**A link opening the app works only in a signed build with the new
entitlement** (`applinks:thestriveapp.com` in `mobile/app.json`), made
AFTER the site's half is live (`/.well-known/apple-app-site-association`
on main). Never in the simulator's example build, and not in a build made
before this. The iPhone reads the site's file when the app is installed
(through Apple's own servers, which can lag by hours): if a link still
opens the website right after installing, delete the app, install it again
and try once more before calling it broken.

Two phones, each signed in to its own free account (A and B), neither a
friend of the other.

1. **No typing a name.** On A: Friends, scroll to the bottom. The quiet
   row reads "Show my QR code"; nothing on the phone asks for a friend's
   @username.
2. **Search finds friends only.** Once A and B are friends, A's Friends has
   "Search your friends" under the two feeds. Type the start of B's first
   name, last initial or @username: B shows; a tap opens B's profile. Type a
   clubmate of A who is not A's friend: "No friend by that name."
3. **An older build.** On a build that still has the "Add a friend" typing
   screen (15 or older), type any @username: the one line "Add a friend with
   your link. Send it, or show your QR code, from the Friends tab." and
   nothing is sent to anyone.
4. **My code.** On A: "Show my QR code" on Friends (and You, "My QR code").
   A white card with the QR code, A's name, @username and "My code:
   XXXXXXXX" under it. Turn the phone's brightness down: the code is still
   black on white.
5. **Scan my QR with another iPhone's Camera.** On B open the iPhone's own
   Camera and point it at A's code: a yellow tag appears under the code.
   Tap it: the app opens (not Safari) on one screen, "<A's first
   name> invited you", with A's initials and no photo, and "Send <A> a
   friend request". Nothing has been sent yet: A's Friends shows no
   request until B taps the button. Tap it:
   the request arrives on the other phone (A's Friends).
6. **Not now.** Scan again on B and tap "Not now": the screen closes to
   where B was, and A gets nothing.
7. **A link in Messages opens the app.** A taps "Send my link" and texts
   it to B. On B tap the link in Messages: the app opens on the same
   "invited you" screen. Do it once with the app already open on another
   screen (the invite comes up on top, and the back gesture returns to that
   screen) and once with the app fully closed (it opens on Friends, then
   the invite comes up on top).
8. **A club's link.** The same with a club's invite ("Invite a teammate"
   on the club page): the screen shows the club's crest and name and "Ask
   to join <club>"; the captain gets the request under Manage.
9. **A new player keeps the code.** Sign B out. Tap A's link in Messages:
   the app opens on sign-in, nothing else. Join free with a new email:
   after the username and the photo, the code question has A's code
   already typed. "Use my code" sends the request; "I do not have a code"
   goes on with nothing sent.
10. **With the app not installed** the link opens the website page:
    delete the app from B, tap A's link: Safari opens
    thestriveapp.com/join with A's first name and the code, as before.
11. **Other links stay out of the way.** With the app installed, tap a
    link to thestriveapp.com/join with no code (or with ?w=): the app
    opens where it was, or on its first screen, and nothing is asked.
    Links to any other page of the site (/5v5, /pro, /terms) still open
    Safari.
12. **Saved passwords still work** on the sign-in screen (the same
    entitlement list carries both).

## Where you stand, the board and the club score, on a phone (Nov 27 2026, from build 11)

- Friends, with at least one friend who has trained this week: under the date one line says where you stand ("You're 1 session away from beating Nico."). A tap on it opens the training clock. Train one of your own sessions on the clock, post it, and come back: a gold "You passed Nico" sits over the line.
- Week: the friends board is right under the week's days, with the same line over it. The upgrade card is under the board and Share my week.
- With no friends yet, or when nobody has trained this week: no line at all on either tab.
- Clubs, a club in a matchup this week: the card shows "This week vs <club>", both times per player, one bar and who is ahead.
- Finish a session that adds one minute: the ring reads "+1 MINUTE".
- A drill's timer: start it, tick the drill before it on another screen or wait for a tick to save; the timer keeps counting and does not go back to "Get ready". During a rest, "Skip rest" starts the next set.


## The training card, on a phone only (Nov 28 2026, the first build after it)

The card is made on the phone (a new post's on the post screen itself,
app/post.tsx with src/card-share.ts; one made later on app/card.tsx; the
rules in lib/elite/session-card.ts).
The simulator's example build shows the screen but never captures, saves or
shares (mobile/sim/flows/18-session-card.yaml), so each of these is a real
phone's to prove.

1. **Share to feed lands on Friends.** Train on the clock, take the finish
   photo. The screen shows your card before anything is posted: your finish
   photo, STRIVE ELITE with today's date and your name, "Trained today" and
   the session's time. No totals, no level. Type what you worked on: it
   lands on the card as you type. Tap "Share to feed". The button spins
   (nothing else is said), the card is saved to Photos by itself, and YOU
   ARE ON FRIENDS, at the top, with your own post first, whichever tab you
   started from. There is no card screen and no Done in between: only the
   three-second moment (see "The moment after a post"). The first time
   ever, "Know the moment your friends post?" comes after the moment;
   either answer opens Friends.
2. **Share to feed and Instagram.** The same, with the second button: the
   post goes up, the card is saved to Photos, and the phone goes to
   Instagram with the card (see 8). Come back to Strive Elite: you are on
   Friends with your post. On a phone without Instagram the second button
   is not shown.
3. **After a session's photo** (Strive Elite): finish a session, "Post it to
   your friends", take the photo. The same two buttons and the quote row
   are there. On the tap the photo turns into the card with the session's
   own time for a moment, it is saved, and you land on Friends (the finish
   screen is gone from under it).
4. **The quote.** On the post screen "Add a quote" opens the list; one tap
   puts the quote on the card at once, with who said it in small gold
   letters. "No quote" takes it off. The longest one (Clear, "You do not
   rise ...") still sits above the time. The saved picture carries it.
5. **Photos asks once.** On a phone that never saved a card, the first
   share: iOS asks to ADD photos (not to read them), with "Strive Elite
   saves your training card and the picture of your week to your photo
   library when you share or save them." Allow: "Saved to Photos." Open the
   Photos app: one picture, 1080 x 1920 (Photos, the picture, swipe up:
   1080 x 1920), sharp, nothing cut off at the edges, with the time the
   post counted.
6. **Make my card later.** On Friends, your own post's three dots: "Make my
   card" opens the card from that post's photo. On You, tap one of your own
   photos: "Make my card" under it. A friend's post and a friend's photo
   never offer it. Here the box "What did you work on?" and the quote row
   sit under the card, with "Save to Photos" and, with Instagram on the
   phone, "Share to Instagram". There is no "More". Save twice: still ONE
   copy in Photos. Change the quote or the line and save: one more copy.
   The post on Friends keeps the line it was posted with.
7. **The "no" path.** On another phone (or after Settings, Strive Elite,
   Photos, None), tap "Share to feed": the post still goes up and Friends
   still opens, with one box from the phone over it, "Your post is up",
   saying the card was not saved, with Open Settings (which opens the
   app's own settings page) and OK. With the second button, Instagram
   still opens with the card. "Make my card" on that post saves it later.
8. **Instagram.** With a Meta app ID in the build (EXPO_PUBLIC_META_APP_ID):
   Instagram opens on a new story with the card filling it, no purple
   around it. With no app ID in the build: the phone's own share sheet
   opens with the card, and Instagram is picked there.
9. **No signal.** Airplane mode, then Make my card on a post you have
   opened before: the card is made and saved with the photo already on the
   phone.

## The moment after a post, and the sounds (Nov 28 2026; the first build after it)

None of this can be judged in a picture: it is motion, sound and what the
phone does in your hand. Phone only.

1. **The moment.** Train on the clock, take the finish photo, "Share to
   feed". The button spins, then the screen goes black with a soft flash and
   a rush of air: "Posted", your week ring filling from where it stood, your
   minutes counting up in gold ("+45"), gold flecks around the ring. Then the
   line lands with a tap you can feel and a short run of notes ("You just
   passed Nico." with the brighter notes, or "45m locked in. Excellent
   work."), then how many friends trained today. After about three seconds
   you are on Friends. A tap anywhere moves on at once. The number is the
   same one the post shows.
2. **The very first post.** The moment plays first; "Know the moment your
   friends post?" comes after it, then Friends.
3. **A session's photo** (Strive Elite): the ring holds your photo, no "+0",
   and the line is "Posted. Keep outworking the competition."
4. **The feed opens.** On Friends a light sweep of air plays once as the
   posts rise, and each friend's photo comes out of the dark.
5. **Props.** Tap Props on a friend's photo: a wooden pop, the button
   jumps, six gold flecks fly out. Tap again to take it back: silent.
6. **Week moves while you watch.** After a post, open Week: the time in the
   ring counts up, the ring fills, the bars grow, and if you passed a friend
   your row slides up over that friend's with a tap you can feel. Scroll,
   pull to refresh, start a clock: no row ever slides for those.
7. **A session** (Strive Elite): every Done has the wooden pop; the finish
   ring has the notes (the brighter ones when it is the week's last session).
8. **The silent switch.** Flip the phone to silent: the pop, the notes, the
   rush of air and the sweep all go quiet. The set timer's tones still play,
   as before. Music playing in another app keeps playing under all of them.
9. **Settings, Sounds off:** nothing of ours makes a sound, the timer
   included. Vibration off: no taps. Both are still seen.
10. **Reduce Motion on** (iPhone Settings, Accessibility, Motion): the moment
    shows its final state with nothing counting or flying and moves on a
    little sooner; posts do not rise; rows do not slide; bars are just drawn.
12. **The star.** Open the profile of a player a coach gave a star (or your
    own You tab if you have one): the gold star springs in beside the name a
    beat after the card. In lists and on posts the star is just there.
13. **The light on your card.** Open the You tab: one soft band of light
    crosses your member card. Leave the tab and come back: it crosses again.
11. **Are the sounds right?** They were made by a script and measured, never
    heard: say which are too loud, too long, too bright or not the vibe.

## The feed after a post (Nov 28 2026, his build 11 notes; the first build after it)

1. **Your own post is the small one.** On Friends your post is narrow and
   centred with your name and "Just now" over it; a friend's post is the
   big photo, edge to edge, with the name and the time over it and nothing
   boxed around it.
2. **The two photos swap.** On a post made with the clock the start photo
   sits small in the corner of the finish photo. Tap the small one: the two
   trade places, with a light tap you can feel. Tap again: back.
3. **Props pop.** "Props" sits on the corner of a friend's photo. Tap it:
   the button jumps and turns white, with a tap you can feel. Your own post
   has no button; it says "Props from 2 friends" under it once friends give
   them.
4. **The feed comes alive after a post.** Arriving from a post, the posts
   rise into place one after another (under half a second), and the gold
   line over the feed says who you just passed or what you just locked in.
   Opening Friends any other way, nothing moves. With Reduce Motion on in
   the phone's settings, nothing rises.
5. **"Start training" is under the first friend's post** once today's post
   is up (or under your own post when it is the only one), never between
   your post and a friend's.

## The club photo, on two phones only (Nov 29 2026, migration 094; the first build after it)

Needs migration 094 applied. Until it is, Manage shows no "Club photo" row
and every club looks as it did. Two free accounts in one club: the captain
on the first phone, a member on the second.

1. **The captain adds it.** The club's page, Manage, "Club photo": the
   phone's own sheet reads "Your club's profile picture" with Take a photo and
   Choose from photos. Pick each once. The camera box is asked the first
   time and names the club photo; a no shows the line with Open Settings,
   and Choose from photos still works. The camera or the photos come up
   about half a second after the sheet closes, never under it.
2. **It shows at once, then stays.** The photo appears above the row while
   it is sent ("Saving the club photo."), and is still there after leaving
   Manage and coming back. A wide team photo is cut to fit in Manage, on
   the club's page and on its card, never stretched.
3. **Where it leads.** The club's card on Clubs and the top of the club's
   page show the club photo, on both phones. A club with no photo looks as
   before (this week's newest training photo, or its colour).
4. **Change and remove.** "Club photo" again: a new photo replaces the old
   one everywhere. "Remove the club photo" asks once, then the club goes
   back to its crest on both phones.
5. **The member reports it.** On the second phone, the club's page, the
   three dots, "Report the club photo", "Send it to the coaches". That
   phone stops showing the club photo; the captain's phone still shows it
   and nothing on it says who reported. The coaches get one text, and
   /coach/free shows the club, the photo, "Remove the photo" and "No
   action". The captain's menu has no "Report the club photo".
6. **Nobody outside the club.** A third account that is not in the club
   sees the club's crest on a friend's profile, never the photo.
7. **With no signal** the photo is not saved and the line under Manage says
   so; nothing is left half done.

## Edit club: the logo leads, the backdrop is black (Dec 5 2026; the first build after it)

The club photo is now the club's logo, and the backdrop is its own picture
(migration 100). Until 100 is applied there is no Backdrop row and every
club's backdrop is black. Steps 1 to 7 above still hold, with "Club photo"
read as Edit club, "Club logo".

1. **The page leads with the logo.** A club's page: Back and More on black
   (or on the backdrop), the logo big and round in the middle, the name
   under it. No colour glow and no teammate's training photo at the top.
2. **Edit club, captain only.** The captain sees "Edit club" under the
   name; a member never does. Manage has one row, "Edit club", opening the
   same screen.
3. **The logo.** A tap on the big logo, or "Add a logo" / "Change logo":
   Take a photo crops a square; Choose from photos opens the phone's own
   square crop. It shows at once and on the club's card on Clubs.
4. **The backdrop.** "Add a backdrop": Choose from photos crops it wide.
   It shows under Back and More on the club's page and behind the club's
   card. "Remove the backdrop" asks once; the page goes back to black and
   the logo stays.
5. **The name.** Type a new name; "Save the name" turns to "Saved.".
6. **A report covers both.** On a member's phone, More, "Report the club's
   pictures": the coach queue at /coach/free shows the logo and the
   backdrop; "Remove the pictures" takes both down.

## The feed after a post, props, and no target (build 13, Nov 29 2026)

1. Post a training. After the moment, Friends opens at the top: your own
   post is a small card (photo on the left, your time, "Your friends can
   see it now."), and your friends' posts start right under it, on the
   first screen, each coming out of the dark as it rises.
2. Double tap a friend's photo: PROPS lands on it in gold with the flecks
   and a pop, and the button reads "Props N". A second double tap never
   takes props back.
3. Tap the Props button fast five times, with the signal weak: it ends on
   what you tapped last, and the count is right after a pull to refresh.
4. Close the app, open it again on Friends: the posts rise in one after
   the other; switch tabs and come back: they stand still.
5. Week: the ring says your time and "this week", no "of 4h"; it is full
   when you lead your friends. No line says how much you have left.
6. Week, Change: the screen asks only for your days.
7. Start Strive Elite (a free account): the checkout opens in Safari. Pay
   with a test card, go back to the app: Train opens by itself.
8. Headlines and big numbers (the Week ring, the board, the training
   card's time) are never cut off at the top.


## The two feeds, who sees a post, and the quieter invite (Nov 30 2026)

Two phones, A and B, in the same club and NOT friends; a third, C, A's
friend and in no club. Build 096 must be applied on the server first.

1. **Friends · Clubs.** On A's Friends tab, two words at the top. Tap Clubs:
   B's posts, each saying "<club> · 42 min ago". Close the app fully and
   open it: it opens on Clubs (the last one chosen).
2. **Joining makes no friends.** B joined the club after A: A's friends
   board and Friends feed do not have B; the Clubs feed does; B's face in
   the Clubs feed opens B's profile, which can send a friend request.
3. **Who sees it.** On A post with "Who sees it: Clubs only": B sees it on
   Clubs, C never sees it, A lands on the Clubs feed. Post again with
   "Friends only": C sees it, B never does, A lands on Friends. A third post
   left at "Friends and clubs": both see it. C gets no "just posted"
   notification for the Clubs only post.
4. **Club time.** Under A's own timed post: "+45m for <club> this week" in
   gold. Not on a gym post, not on a post with a typed length.
5. **The quieter invite.** A brand-new account's first post: one line under
   it, "Show your squad. Send my link.", which opens the share sheet. Post
   again: the line never comes back. With one or two friends, the bottom of
   Friends is one row, "Bring 2 more teammates. Send my link", not the card.
6. **The post screen.** Only "Share to feed"; "Share to feed and Instagram"
   is held off. The card made later from a post still has "Share to
   Instagram".

## Joining free, the tour and the Train cover (Dec 1 2026, the first build after it)

1. Join free from the sign-in screen: four screens (birthday, name, email and password on one screen, the agreement), no phone asked. The password box takes saved passwords; Next on the email's keyboard moves to the password.
2. After the username and photo the app opens on Friends with the tour over it: three cards, Next, Next, then "Start training" opens the training clock. Skip on the first two cards and "Not now" on the last put it away for good; opening the app again does not show it.
3. The tab bar has five tabs for a free player: Train, Friends, Week, Clubs, You, and the app opens on Friends.
4. Train shows four drill stills under a lock, "A week built around your game.", the four lines, "$29 a month. Cancel anytime." and "See what you get". The button opens the quiz; Finish opens the offer over the free app; "Not now" closes it back to the free app.
5. Nothing asks which days you train, on the way in or on Week. Week has no upgrade card and no Change link.
6. Start Strive Elite and pay: Train opens on today's session, the same five tabs, nothing else moves.


## Invite from contacts (build 24)

1. Friends, the add-friend button: "Invite from my contacts" is the first choice.
2. The first time: "Show my contacts", then the iPhone asks with "Strive Soccer shows your contacts so you can invite friends and find the ones already on Strive Soccer. Your contacts stay on your phone. Only scrambled numbers and emails are checked, and nothing is saved." Allow.
3. Your contacts show, A to Z, with a search box. Tap Invite: Messages opens to that one person with your link and code written in. Send it. The row says Invited.
4. Cancel in Messages: the row still says Invite.
5. Settings, Strive Soccer, Contacts off, then open the screen again: it says contacts are off, with Open Settings and Pick one contact (the iPhone's own picker works without permission).
6. If you only shared some contacts (iOS 18): "Choose more contacts" adds more.
