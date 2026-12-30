# Reply to App Review, build 23 (Dec 3 2026)

Apple asked for six things in the App Review Information Notes field.
Paste the block below into App Store Connect > the app > the 1.0 version >
App Review Information > Notes (replace what is there), attach the screen
recording, then Resubmit.

Fill in the two [ ] before pasting. Passwords go only into App Store
Connect, never into this repo.

---

1. SCREEN RECORDING
Attached. Recorded on an iPhone 15 on the latest iOS, starting at app launch. It shows: Join free (registration), the username and photo step, posting a training, the friends feed, reporting a post and a profile, blocking and unblocking, signing out and signing in, the Train tab and Join Strive Elite opening our website checkout in Safari, a Strive Elite week and session, and Delete my account.

2. PURPOSE AND AUDIENCE
Strive Soccer is a training app for soccer players 13 and older, from Strive Soccer FC, a youth soccer coaching business in Virginia. The problem: players train on their own between team practices with no structure and nobody to keep them going. The free app lets a player time their own training between two photos taken in the app, post it to the friends they accepted, and compare training time with friends and their club each week. Strive Elite (paid) adds a training week built around the player every Monday, drill videos with a set timer, and courses.

3. HOW TO USE IT, AND LOGINS
Free player: [email] / [password]
Strive Elite player: [email] / [password]
Or tap Join free on the sign-in screen and make an account.
To post: Friends > Start training > take a photo > wait one minute > Finish my training > take a photo > Share to feed.
Report and block: the ... menu on any post or profile. Unblock: You > Settings > Blocked players.
Paid features: sign in as the Strive Elite player and open the Train tab. A free player sees what Strive Elite includes; Join opens our website checkout in Safari (US storefront only). Nothing is sold inside the app.
Delete account: You > Settings > Delete my account.

4. EXTERNAL SERVICES
Supabase (sign-in, database, photo storage). Vercel (hosts our server). Stripe (the Strive Elite payment, on our website). Anthropic (writes the weekly training plan for Strive Elite players). Apple Push Notification service (notifications). GoHighLevel (text messages to families of our coaching program). FirstPromoter (tracks partner referral codes). No ads, no tracking, no analytics SDKs.

5. REGIONAL DIFFERENCES
The app is listed in the United States only. It works the same for every user.

6. REGULATED INDUSTRY / THIRD-PARTY MATERIAL
Not a regulated industry. The app gives general training guidance, not medical advice, and says so. All drill videos and photos are our own. The optional quotes on the training card are short, credited quotes from well-known athletes.

---

## The recording, step by step (his iPhone, about 3 minutes)

Before you start: delete the app and reinstall it from TestFlight (build
23), so it opens fresh. Turn on Do Not Disturb. Have a spare email ready.

Start: Control Center > Screen Recording. Then:

1. Open the app from the home screen (the launch must be in the video).
2. Tap Join free. Birthday, name, the spare email, a password, tick both
   boxes, Create.
3. Pick a username, add a photo. Swipe through the tour.
4. Friends > Start training > take a photo. Wait one minute. Finish my
   training > take a photo > Share to feed. Show the post on the feed.
5. On a friend's post (the reviewer test account works if you friended it
   first): the ... menu > Report. The post disappears for you right away
   (a reported post is hidden from the person who reported it).
6. Block from the profile: tap the friend's face (or the search at the top
   of Friends, type their name) > their profile > ... > Block. Then You >
   Settings > Blocked players > Unblock.
7. Tap the Train tab (covered). Tap Join for $29 a month: Safari opens the
   checkout. Close it (do not pay).
8. You > Settings > Sign out. Sign in with the Strive Elite test login.
   Open Train: the week, start a session, one drill, Done.
9. Sign out. Sign back in with the spare account. You > Settings > Delete
   my account > type the password > Delete.
10. Stop the recording.

Then: App Store Connect > App Review Information > Attachment, add the
video (or upload it to Google Drive, share as "anyone with the link", and
paste the link at the top of item 1). Save, then Resubmit for Review.
