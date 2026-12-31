# Strive Elite trial: 16 ads (Dec 30 2026)

Images: `out/feed` (4:5, 1440x1800) and `out/story` (9:16, 1440x2560). Put both sizes of one idea in the SAME ad: 4:5 for the feeds, 9:16 for Stories and Reels.
Destination: https://thestriveapp.com/pro
URL parameters: `utm_source=meta&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&ad_id={{ad.id}}`
Rebuild: `node ads.mjs` (or `node ads.mjs 03`). The scenes in `art/` were generated; every word on them is set in `ads.mjs`.

## The first 10, ready to paste (Dec 31 2026)

Written with the deep-ads skill. Copy the primary text and the headline into each ad.

### 02 Ugly lost poster

**Headline:** Your player will want the ball

**Primary text:**

One bad touch and the ball is gone.

One great touch and your player runs the game.

First 3 days free.

### 04 Press play

**Headline:** Team practice trains the team

**Primary text:**

You ask how practice was. "Good." You ask what the team worked on. "Passing."

Nobody did anything wrong. A coach with a full team can't stop for one player's weak foot.

That work happens on the days in between. Your player presses play, watches the drill, then goes outside and does it. You don't need to know soccer, and you don't have to be the coach.

Right now, those days are empty.

Strive Elite fills them with a new week every Monday, built around what your player needs.

Try it free for 3 days. Then $29 a month, cancel anytime.

### 05 Ugly receipt

**Headline:** Turn the weak foot into a weapon

**Primary text:**

Thousands on club fees, cleats and hotels.

Now picture your player scoring with the other foot.

First 3 days free.

### 07 Ugly free cleats

**Headline:** Take the 2-minute quiz

**Primary text:**

The new cleats come out of the box and your player looks faster already.

Then Saturday comes. The ball lands on the weak foot, and it's the same game in nicer shoes.

It was never the cleats. It's that nobody has shown your player what to work on first.

That takes 2 minutes. Your player takes a quiz, we find the weak spots, and the first week of training is built around them. Every drill on video, and a new week every Monday.

Try it free for 3 days. Then $29 a month, cancel anytime.

### 08 Ugly couch

**Headline:** Stop asking. Start training.

**Primary text:**

Your player doesn't need another speech about working harder.

Your player needs a start button.

First 3 days free.

### 09 Speed (Coach Yinka's own video of Coach Gary)

**Headline:** The speed course defenders will hate

**Primary text:**

First to the ball. Gone before the tackle.

Coach Gary played in the U19 Bundesliga. Now he's teaching your player.

First 3 days free.

**Words on the video:** What scares a defender most? / Speed. / And it can be trained.

### 10 Ugly Sunday sign

**Headline:** Ask the NCAA's #1 scoring freshman

**Primary text:**

Your player hears "work harder" from you, from the coach, from everybody.

It lands different from someone who was a high school player a year ago, and is now the #1 scoring freshman in the NCAA.

On Sunday, January 10 at 7 PM ET, your player can ask that freshman anything. What did you do on the days with no practice? What did you fix first?

Then Monday comes, and your player has a new week of training to go do it, every drill on video.

Every Sunday after that, more calls with pros and D1 standouts.

Try it free for 3 days. Then $29 a month, cancel anytime.

(Turn this text off after January 10. No name or photo of the guest until the guest says yes.)

### 11 Comeback

**Headline:** Don't just come back. Come back better.

**Primary text:**

I was out five months with a hip tear. I came back in the best form of my life.

It was how I trained. Your player can train that way at home, once a doctor or PT says go.

### 12 Ugly notebook

**Headline:** What actually fixes a first touch

**Primary text:**

You've had the talk on the drive home. You meant well, your player was quiet, and next Saturday the same touch got away.

You weren't wrong about it. But a first touch doesn't change because someone explained it. It changes from hundreds of touches, on the days with no practice.

Then one day the ball just sticks, and the drive home is about something else.

Your player gets a new week of training every Monday, built around what needs work, every drill on video.

Try it free for 3 days. Then $29 a month, cancel anytime.

### 14 Ugly whiteboard

**Headline:** Pull ahead while everyone else rests

**Primary text:**

Everybody on the team goes to practice.

The days off are where one player gets better than the rest.

First 3 days free.

### 15 Ugly sticky note

**Headline:** Train on the other days

**Primary text:**

You're the parent who gets your player there. Every practice, on time, in the rain.

So it's hard to hear that practice isn't enough.

But everyone on the team goes to the same practices. What makes one player pull ahead is what happens on the other days.

You already do the driving. The other days don't need a ride. A ball, a few yards and a phone is enough.

Strive Elite gives your player a new week of at-home training every Monday, every drill on video.

Try it free for 3 days. Then $29 a month, cancel anytime.

### 16 Ugly phone note

**Headline:** A whole month for less than one session

**Primary text:**

New year. Your player wants to get better, and one session a week won't do it.

So I put my training in an app. Your player can start 2027 training like it matters, any day of the week.

### 18 Outside of practice (old Gary)

**Headline:** none (leave it blank)

**Primary text:**

I've aged considerably waiting for you to open this.

Your player's training is ready. I'm not getting any younger.

(Coach Gary's voice. Rebuild the picture with `node gary/gary.mjs`.)

## Cold weather ad (run it where it's cold)

### 17 Ugly snow day

**Headline:** No field? No problem.

**Primary text:**

Everybody else is waiting for spring.

Your player is getting better right now. All it takes is a ball and a few yards.

## Backups and hold (older, shorter text)

| Ad name | Primary text | Headline |
|---|---|---|
| 01 Ugly cleats | Defenders figure out a one-footed player fast. Then they take the strong foot away all game. Tell us the weak foot needs help and we build the week around it. At home, every drill on video. | Make the weak foot a weapon |
| 03 Ugly garage | Hitting the same ball at the same wall gets your player better at one kick. A 2-minute quiz finds what your player really needs to work on, then every Monday there's a new week of training built around it. | Stop practicing the same thing |
| 06 Ugly lunch bag | You do the driving, the washing and the snacks. None of it fixes a first touch. A new week of at-home soccer training lands every Monday, ready to go. All it takes is a ball, a few yards and an iPhone. | The training is already packed |
| 13 Ugly cardboard | It won't fix itself at team practice. Tell us the weak foot needs help and we build the week around it. At home, every drill on video. | Fix the weak foot at home |

End every backup text with: **Try it free for 3 days. Then $29 a month, cancel anytime.**

Ad 11: keep it about the comeback. Never write "is your player injured?" (Meta can reject ads that point at a person's health) and never promise it heals or prevents an injury.

**Run these 9 first (Coach Yinka, Dec 31 2026):** 02, 05, 08, 09 (video), 11, 14, 16, 17, 18, one reason to buy each, $70 a day per ad. 18 needs Gary's yes; 15 replaces it if not. 17 runs in one snowy area.
**Backups:** 01, 03, 04, 06, 07, 12, 13, 15. **10** is out of the test on his word.
Rebuild the ugly ones with `node ugly/ugly.mjs`.

## New Year's ads (Dec 31 2026)

Run through mid January. Nine ads at a time: 19 can stand in for 08, 20 for 05, 21 for 02. Same page, button and settings as the others. Meta's AI question: yes.

**19 Goals.** Picture: a player's 2027 goals on the fridge, "Here's the actual plan to do it".
Headline: Make 2027 the year it happens
Text: Everybody writes the list in January. / Your player can be the one still training in March. / First 3 days free.

**20 Trash.** Picture: "Weak foot 2026, do not return" on a trash bin, "Score with both feet in 2027".
Headline: Now defenders have to guess
Text: Last year they took away one foot and the play was over. / Not anymore. We fix the weak foot at home. / First 3 days free.

**21 Party.** Picture: "New year. Same first touch?", "This is the year it gets fixed".
Headline: Your player keeps the ball this season
Text: The calendar won't change a thing. / The right work at home will. / First 3 days free.

22 (the same goals list on a bathroom mirror) uses ad 19's headline and text.

## Description, the same on every ad (Dec 31 2026)

Weekly training built around your player, plus Sunday calls with pros and D1 standouts. Less than $1 a day.

Price first, so it still shows if Meta cuts the line. True because $29 a month is about 97 cents a day; if the price changes, change this line. It is the one place a price goes on every ad, because it helps us (his ask, his words for the second half).
