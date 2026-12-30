# Submitting Strive Soccer to the App Store: the sheet

Written Nov 29 2026 for build 12; UPDATED Dec 1 2026 for BUILD 18 (main
98bdb5f, Coach Yinka: "I'm ready to submit it"). App Store Connect is his (or his Chrome assistant's): this
session cannot open it. Every field is pasted from `listing.md`; this sheet
gives the ORDER and says what is his.

## Before submitting (in this order)

1. Build 18 shows in App Store Connect, TestFlight tab (Apple emails when it
   has processed, usually 5 to 30 minutes after the upload).
2. Install build 18 and do the short check: post a training (start photo,
   wait a minute, finish photo, Share to feed), the moment after the post,
   the feed opening, a club photo. Anything wrong: stop, tell me, build 19.
3. Two reviewer logins, made in build 18 with two spare emails (never a
   family's):
   - a FREE player (Join free), with a photo and a username set;
   - a STRIVE ELITE player, with a photo, a username and a live week. On his
     word I switch Strive Elite on for that one account and build its week,
     so the reviewer sees Train with a session in it. It is a test account,
     not a family, but it still needs his word.
   The passwords go into App Store Connect only, never into chat or the repo.
4. Free sign-up stays ON (/coach/free). It is on today.

## App Store Connect, field by field

App record "STRIVE SOCCER", bundle ID com.strivesoccer.elite.

**App Information** (left menu)
- Name, subtitle, categories: `listing.md`, "The fields".
- Content rights: "Does your app contain, show, or access third-party
  content?" No. (The drill videos and photos are ours; the training card's
  quotes are short quotations with the speaker's name, see the note in
  `listing.md`.)
- Age rating: answer the questionnaire from `listing.md`, "Age rating
  questionnaire" (user-generated content: Yes; messaging and chat: No;
  unrestricted web access: No; everything else None). Never the Kids
  Category.

**Pricing and Availability**
- Price: Free.
- Availability: United States only (his decision, Nov 25).

**App Privacy**
- Privacy Policy URL https://thestriveapp.com/privacy
- The data types from `listing.md`, "App privacy answers". Tracking: No.

**Version 1.0, iOS App** (the version page)
- Screenshots, 6.9-inch display: the eight designed images in
  `marketing/app-store-art/out/` (01.png to 08.png, 1320 x 2868), uploaded
  in that order. Screens 1 to 6 are the app with Coach Yinka's own group
  photos and the clubs named Dynamite FC, Volt FC and Golden Hour FC (made
  up); 7 and 8 are the simulator's Train and session. Rebuild with
  `python3 build.py && node render.cjs` in that folder (the photo screens
  and out/ stay out of git).
  1. Post your training. (Friends)
  2. Put together your squad. (Dynamite FC)
  3. Your club vs theirs. (Clubs and the weekly matchup)
  4. Race your friends every week. (Week and the friends board)
  5. Every session makes a card. (the training card)
  6. Level up. Get noticed. (a profile)
  7. A week built around your game. (Train, Strive Elite)
  8. One drill at a time. (a drill in the session)
  Smaller iPhone sizes are made by Apple from these.
- Promotional text, description, keywords, support URL: `listing.md`.
- Build: select build 18.
- Copyright: "2026 " and the legal name on the Apple account.
- App Review Information:
  - Sign-in required: Yes. The two logins from step 3.
  - Contact: his first and last name, phone and email (his, typed there).
  - Notes: paste "Notes for the reviewer" from `listing.md`.
- Version release: "Manually release this version", so it goes live only
  when he taps Release after approval.

Then "Add for Review", then "Submit for Review".

## What can come back, and the answer ready for each

- 3.1.1, the web checkout: "Join" on the Train tab and "Start Strive Elite"
  open our website's checkout in Safari. Apple's current 3.1.1(a) lets an app on
  the United States storefront show buttons and links to an outside
  purchase.  If review objects to the offer itself, the
  fallback decided Nov 25 is to take the offer out of the iPhone app.
- 3.2, "an app for one business": the free app works for any player with no
  membership; the reply says so.
- 1.2, user content: report, block, the word filter and the 24-hour review
  are all in the notes.
- 2.1, the reviewer cannot get in: the logins, with a photo and a username
  already set.

Review usually takes one to two days. Apple emails at every change.
