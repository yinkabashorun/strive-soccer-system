# Strive Elite trial: 15 ads (Dec 30 2026)

Images: `out/feed` (4:5, 1440x1800) and `out/story` (9:16, 1440x2560). Put both sizes of one idea in the SAME ad: 4:5 for the feeds, 9:16 for Stories and Reels.
Destination: https://thestriveapp.com/pro
URL parameters: `utm_source=meta&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&ad_id={{ad.id}}`
Rebuild: `node ads.mjs` (or `node ads.mjs 03`). The scenes in `art/` were generated; every word on them is set in `ads.mjs`.

| Ad name | Primary text | Headline |
|---|---|---|
| 01 Ugly cleats | Defenders figure out a one-footed player fast. Then they take the strong foot away all game. Tell us the weak foot needs help and we build the week around it. At home, every drill on video. | Make the weak foot a weapon |
| 02 Ugly lost poster | One bad touch and the other team has the ball. Coaches see it every time. Get first touch drills your player can do at home, all on video, with a new week every Monday. | Fix the first touch at home |
| 03 Ugly garage | Hitting the same ball at the same wall gets your player better at one kick. A 2-minute quiz finds what your player really needs to work on, then every Monday there's a new week of training built around it. | Stop practicing the same thing |
| 04 Press play | Team practice trains the team. It can't stop for one player's weak foot. That gets fixed on the days in between. Your player presses play, watches the drill, then goes and does it. You don't need to know soccer. | Train on the days in between |
| 05 Ugly receipt | Club fees, cleats, hotels, gas. A season adds up fast, and the weak foot is still weak. Give your player a plan for the days between practices. | Fix the weak foot at home |
| 06 Ugly lunch bag | You do the driving, the washing and the snacks. None of it fixes a first touch. A new week of at-home soccer training lands every Monday, ready to go. All it takes is a ball, a few yards and an iPhone. | The training is already packed |
| 07 Ugly free cleats | New cleats feel like progress. The weak foot is still weak. A 2-minute quiz finds what your player needs to work on, then we build the week around it. | Take the 2-minute quiz |
| 08 Ugly couch | No practice today usually means nothing today. Somewhere, another player just finished a session. Your player gets four at-home sessions a week in season, already planned. | Four sessions a week, planned |
| 10 Ugly Sunday sign | Every Sunday at 7 PM ET your player can ask questions live on calls with pros and D1 standouts. First call January 10. The new week of training starts every Monday. | Sunday calls with pros and D1 standouts |
| 11 Comeback | The doctor says yes. The first sprint says not yet. Time off takes strength, speed and touch with it. Once the doctor or PT clears your player, Strive Elite helps build all three back at home: a strength course, a speed course and ball mastery drills, every one on video. | Come back better than before |
| 12 Ugly notebook | Nobody gets a better first touch on the drive home. It takes touches, at home, on the days with no practice. Your player gets a new week of them every Monday, every drill on video. | Touches at home, on video |
| 13 Ugly cardboard | It won't fix itself at team practice. Tell us the weak foot needs help and we build the week around it. At home, every drill on video. | Fix the weak foot at home |
| 14 Ugly whiteboard | No practice today? Here's what to do instead. Your player gets a week like this one every Monday, built around what needs work, every drill on video. | What to do on days off |
| 15 Ugly sticky note | You drive to every practice. The players who pull ahead are training on the other days too. A new week of at-home sessions every Monday, every drill on video. | Train on the other days |
| 16 Ugly phone note | I charge $100 for one private session. Not every family can do that every week. So I put my training in an app for $29 a month: a new week every Monday, every drill on video. | A month of training for $29 |

End every primary text with: **Try it free for 3 days. Then $29 a month, cancel anytime.**

Before ad 10 runs: a pro has to be booked for the January 10 call.

Ad 11: keep it about the comeback. Never write "is your player injured?" (Meta can reject ads that point at a person's health) and never promise it heals or prevents an injury.

**Run these 10 first:** 02, 05, 07, 08, 12, 14, 15, 16 (ugly) and 04, 11 (polished). 04 and 15 say the same thing on purpose, one polished and one ugly.
**Backups:** 01, 03, 06, 13. **Hold:** 10 until a pro is booked.
Rebuild the ugly ones with `node ugly/ugly.mjs`.
