# App Store listing: draft for Coach Yinka

Everything App Store Connect asks for when the app record is created, ready
to paste. DRAFT: nothing here is submitted until he approves it.

REWRITTEN Nov 25 2026 for the native iPhone app (`mobile/`), which is the
app that goes to review. The first draft described the earlier shell (the
website inside an app) and said three things that are no longer true of
the app a reviewer opens: that it has a coach side, that it has an example
tour on the sign-in screen, and that nothing in it has a price. The native
app is for players only, has no example tour, and offers Strive Elite on one
tab, Train, which a free player sees covered by Strive Elite (Dec 1 2026; the
price is on that cover and on the offer after the quiz it opens, and Start
Strive Elite opens a web checkout). THAT LAST ONE IS THE DECISION THAT DECIDES REVIEW, and it
is his: see "The payment decision" below. No price goes in the name, the
subtitle or the screenshots either way.

## The fields

| Field | Limit | Draft |
|---|---|---|
| Name | 30 | Strive Soccer (the App Store Connect record; "Strive Elite" was taken). The name under the icon on the phone is Strive Soccer too (Dec 1 2026). |
| Subtitle | 30 | Personalized soccer training |
| Primary category | | Sports |
| Secondary category | | Health & Fitness |
| Keywords | 100 | soccer,training,drills,football,youth,coach,ball mastery,first touch,weak foot,speed,club,academy |
| Support URL | | https://thestriveapp.com/support |
| Privacy Policy URL | | https://thestriveapp.com/privacy |
| Marketing URL | optional | leave empty |
| Copyright | | 2026, then the legal name on the Apple account (HIS) |
| Price | | Free to download. Strive Elite is a subscription started on the website (see "The payment decision") |
| Availability | | United States only (his call, Nov 25 2026) |

Promotional text (170):

> Train on your own, with your friends watching. Post your training, see theirs, and get a week built around your game. Every drill on video.

Description:

> Strive Soccer is where soccer players train on their own, together.
>
> POST YOUR TRAINING
> Take a photo when you start and a photo when you finish. The time between your two photos is your training. Your friends' training shows the moment they post. Give props. Friends are added by request only.
>
> YOUR TRAINING CARD
> Every post makes your card: your photo with your session's time on it, what you worked on, and a quote if you want one. Share it to the feed, or to the feed and Instagram. It saves to your photos every time.
>
> YOUR WEEK
> Watch your week fill up and see how it stacks up against your friends.
>
> CLUBS
> Start a club with your team or your pickup crew. Every week your club is matched with another club: the club that trains more per player wins the week. Plan a training session with your club.
>
> STRIVE ELITE: A WEEK BUILT AROUND YOU
> Take the quiz and get a new week of sessions every Monday, built around what you need to work on. One drill at a time, each with its video, and a timer that counts your sets and your rest.
>
> COURSES
> A library of drills and guides to work through after your sessions: first touch, dribbling, weak foot, strength, speed and more.
>
> SEE THE WORK ADD UP
> Every session adds to your time trained and earns medals. Share your week to your story.
>
> For players 13 and older. Members of Strive Soccer's coaching program sign in with the account they made with their coach.

Every line above is something the native app does today. Not in it on
purpose: prices, the guarantee, results claims, alumni names, courses that
are not in the app (Passing, Scoring Goals), and the things that are on the
website only (the coach chat, Film Room, the monthly call, My Drills).
Free sign-up must be switched on at /coach/free for review.

## Screenshots (6.9-inch iPhone, 1320 x 2868)

Made by the simulator run from the real app with example data (one made-up
player, "Marcus B."; every picture in them is a still of our own drill
clips): the `store/` folder on the `app-screens` branch, nine PNGs at
1320 x 2868 (the App Store takes up to ten). The order and file names
for build 12 are in `submit.md` (Nov 29 2026). HIS to
check: who appears in the drill stills, and whether he wants a headline
over each one (plain screenshots are allowed). The five older pictures in
`docs/app-store/screenshots/` are of the website and are not used.

## Age rating questionnaire

Answer None to violence, gambling, mature themes and the rest. Say Yes to
user-generated content: players share photos of their training, a one-line
note, a club name and a Playing for line with the friends they accepted
and their club mates. Describe it as: friends by accepted request only, no
public feed and no search, a word filter on every typed line, report on
every post, profile photo, Playing for line and club, block on any friend
or club mate, a coach queue that is texted on every report and acts within
24 hours, and Terms with zero tolerance for objectionable content. The app
is 13 and older, so expect 12+ or 13+, not 4+.

"Messaging and Chat": the native app has no messages between people (no
direct messages, no chat between clubs; the coach chat is on the website
only). Answer No, and change it to Yes in the same update that ever adds
the coach chat or any message between players: apps have been rejected
under guideline 2.3.6 for a wrong answer here (`research-2026-11-18.md`,
B8). Unrestricted web access: No. Never choose the Kids Category.

## App privacy answers

Data linked to the user, none used for tracking: name, email address,
phone number; photos or videos; other user content; user ID; device ID
(the push token); product interaction; purchases (whether Strive Elite is
on). Crash data only if a crash reporter is ever added (none is today). The free
app adds nothing new to the list: its posts are photos and other user
content, its birth month and year sit under other user content (used only
for the 13-and-older check). Tracking: No.

ADDED with Suggested for you (Dec 24 2026, migration 111), FOR HIS CHECK
before the next submission:

- Coarse Location: YES, for the zip code. The player types it (optional:
  sign-up, a one-time pop-up, Settings); it is used only to suggest
  players within 25 miles, never shown to anyone and never used for ads.
  Answer: Coarse Location, App Functionality, Linked to the user, not used
  for tracking. The app never reads the phone's location.
- Contacts: answered NOT COLLECTED, my reading, flagged for him. The phone
  scrambles each contact's number and email (SHA-256) and sends only those
  codes; the server compares them with its own players' in memory, answers
  with the matching players, and stores none of them (no table, no log).
  Apple counts data as "collected" when it is transmitted off the device and
  kept longer than needed to serve the request in real time; nothing here is
  kept. A stricter reading (a hash of a phone number is still the number)
  would make it Contacts, App Functionality, not linked, no tracking. If in
  doubt, declaring it costs nothing.
- The permission sentence for contacts stays "Your contacts stay on your
  phone" in meaning: names never leave the phone, only one-way codes do. His
  call whether to reword it to say the codes are sent.

## The payment decision (DECIDED Nov 25 2026, his "Keep it": United States only, the web checkout stays)

A free player's Train tab is covered by Strive Elite with its monthly price
(Dec 1 2026); its one button opens the quiz, then one offer screen with the
same price, and "Start Strive Elite" opens a web checkout (Stripe) in a
sheet inside the app. From memory of Apple's rules, to verify against the
current guideline 3.1.1 before submitting: a subscription to digital
content normally has to be sold through Apple's in-app purchase; since
2025 an app on the UNITED STATES storefront may link out to a web
purchase. Three ways to go:

1. Keep it as built and list the app on the US storefront only. Fastest.
   The checkout should then open in Safari rather than a sheet inside the
   app (one line), which is the form Apple's US rule describes.
2. Take the offer and the price out of the iPhone app (a free player sees
   no way to pay in the app; they start Strive Elite on the website and the
   app picks it up). Safest for review, costs sign-ups.
3. Sell Strive Elite through Apple's in-app purchase. Apple keeps a share
   (15% for a small business, from memory); a few days of work.

My suggestion: 1, with the checkout opening in Safari, and 2 as the
fallback if review objects. Book Apple's "Meet with App Review" (D12) and
ask before submitting.

## Notes for the reviewer (paste into App Review Information)

Written for option 1 above. If he picks another, the second paragraph
changes.

> Strive Soccer is a training app for soccer players 13 and older.
>
> Anyone can join free on the sign-in screen (Join free): birthday, name, email and password, and the agreement. A new player picks a username and a photo and goes straight into the free app, where a three-card tour shows how to add friends and post a first training. The Train tab is covered by Strive Elite for a free player: it shows what Strive Elite includes (a weekly training plan built around the player, the courses, the drill bank) and its monthly price, and "Join for $29 a month" opens our website's checkout in Safari. After paying, the player answers a short quiz about their game and their first week is built from it. The app is offered on the United States storefront only. A free player who never joins keeps the whole free app.
>
> The free app: a player times their own training between two photos taken in the app's camera ("Start training", then "Finish my training" at least one minute later) and posts it for the friends they accepted. The time between the two photos is what counts on their week, the friends board and their club. "Trained without the clock?" adds a length by hand, which shows on the player's own week only. A player can start or join a club. There is no public feed and no search: friends are added only by a request the other player accepts, and a club is joined by a code and its captain's approval. A club's captain can add one photo of the whole club, seen only by that club's members. Every post, profile photo, club photo, Playing for line and club can be reported; any friend or club mate can be blocked (and unblocked under Settings > Blocked players); typed text passes a word filter; every report texts our coaches, who review it within 24 hours and remove the content and the account where needed. Our Terms have zero tolerance for objectionable content.
>
> Clubs: a captain can plan a club training session, seen only by that club's own members. Every session shows which club organized it; Strive does not run or supervise them, a captain accepts that before planning and a player before saying they are in. A place is the name of a public field or park: the app refuses street addresses, links and phone numbers. Clubs do not meet each other through the app: the weekly matchup compares training time only, there is no list of other clubs to browse, no messaging between clubs and no direct messages between players.
>
> Strive Elite: a new week of sessions every Monday, one drill at a time with its video and a set timer, a library of courses, and medals for time trained. Members of our coaching program (families who joined with a coach) sign in with the account they made on our website and see the same training screens.
>
> Logins for review:
> Strive Elite player: [email] / [password]
> Free player: [email] / [password] (or tap Join free and make one)
>
> Every account has a profile photo and a username, asked for once after sign-up. The photo is seen only by the friends the player accepted and our coaches; it can be reported, and a coach can remove it.
>
> Account deletion: You > Settings > Delete my account.
> Notifications: optional, asked once, each kind on or off under Settings.
> Camera: used only when the player takes their start photo and finish photo for a training post, or a profile photo. Photos: read only when the player chooses a profile photo; the app asks for add-only access the first time it saves a picture the player made (their training card when they share a post, or the picture of their week). To post a training: Start training, take a photo, wait one minute, Finish my training, take a photo, Share to feed. Friends' posts show whether or not the player has posted.
>
> The training card: after the finish photo the app shows a picture made from that photo with the session's time, the player's one line and an optional quote. "Share to feed" posts the training to the player's accepted friends and saves the picture to Photos. "Share to feed and Instagram" does the same and then hands the picture to Instagram (shown only when Instagram is installed). Nothing is posted outside the app without that tap.

TO KNOW, his call (flagged Nov 28 2026): the quote list on the training
card carries the names of well-known athletes and coaches beside their
words (lib/elite/quotes.ts, 26 quotes, wording spot-checked). A quote with
its speaker's name is ordinary attribution and none of them is used to
promote the app, but if App Review ever questions it, the list is one file
and the feature works with "No quote".

The two logins are made on the day of submission. Each needs a profile
photo and a username already set, so the reviewer does not open on the
one-time photo and username screen. The Strive Elite login needs a live week
in it. A coach login is not given: a coach account opens on one screen
that says the coach side is on the website.

## The text to current families before the agreement screen appears

> Hey [Parent], quick heads up. The next time you open the Strive Soccer app it will ask a parent to read and accept our updated terms. It takes a minute and it only asks once. Let's keep [First] rolling.
