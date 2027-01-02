// The Strive Elite announcement carousel: 7 slides, 4:5. node build.cjs
const { chromium } = require("playwright"); const fs = require("fs"), path = require("path");
const R = path.resolve(__dirname, "../../.."), F = R + "/.claude/skills/strive-reel/fonts";
const P = R + "/public/pro/", S = R + "/marketing/announcement/offer-post/photos/src/";
const css = `
@font-face{font-family:O;src:url(file://${F}/Oswald-Bold.ttf)}
@font-face{font-family:I;font-weight:500;src:url(file://${F}/Inter-Medium.ttf)}
@font-face{font-family:I;font-weight:600;src:url(file://${F}/Inter-SemiBold.ttf)}
*{margin:0;box-sizing:border-box}body{width:1080px;height:1350px;background:#0b0b0b;color:#fff;font:500 38px/1.4 I;position:relative;overflow:hidden}
.bg{position:absolute;inset:0;background-size:cover}.g{position:absolute;inset:0}
.top{position:absolute;top:56px;left:72px;right:72px;display:flex;justify-content:space-between;font:600 24px I;text-shadow:0 1px 12px #0008}
.b{position:absolute;left:72px;right:72px;bottom:76px}h1{font:700 118px/1.1 O;text-transform:uppercase;letter-spacing:-1px}
p{margin-top:26px;color:#f1f1f1}i{font-style:normal;color:#d8bd78}
.st{background:#fff;border-radius:36px;color:#111;overflow:hidden;box-shadow:0 24px 70px #0009}
.st .h{background:#111;color:#fff;font:600 42px/1.28 I;text-align:center;padding:34px 44px}
.st .f{margin:30px 34px;background:#ececec;border-radius:20px;padding:34px;text-align:center;color:#8a8a8a;font:500 36px I}
`;
const top = (s = "Swipe") => `<div class="top"><span style="font:700 34px/1 O;letter-spacing:1px">STRIVE <i>ELITE</i></span><span>${s}</span></div>`;
const img = (f, pos = "center", size = "cover", x = "") => `<div class="bg" style="background-image:url(file://${f});background-position:${pos};background-size:${size};${x}"></div>`;
const grad = (g) => `<div class="g" style="background:linear-gradient(${g})"></div>`;
const bub = (q, rot, ml) => `<div class="st" style="width:760px;margin:0 0 34px ${ml}px;transform:rotate(${rot}deg)"><div style="background:#111;color:#bbb;font:600 24px I;padding:16px;text-align:center">Your player asks</div><div style="padding:32px 36px;font:600 40px/1.3 I;text-align:center">${q}</div></div>`;
const tomSlides = [
 `${img(P + "tom-adewumi.jpg", "top")}${grad("180deg,#0006,#0000 14%,#0000 50%,#0b0b0be6 84%,#0b0b0b")}${top()}
  <div class="b"><div class="st" style="width:800px;margin:0 auto 44px;transform:rotate(-2deg)"><div class="h">Ask the #1 freshman scorer<br>in D1 soccer anything</div><div class="f">Type your player's question...</div></div><h1 style="font-size:104px;text-align:center">What would<br>your player ask?</h1></div>`,
 `${img(P + "tom-adewumi.jpg", "center", "150%", "filter:blur(26px) brightness(.32);transform:scale(1.1)")}${top()}
  <div style="position:absolute;top:150px;left:72px">${bub("What did you work on outside of practice at my age?", -2, 0)}${bub("How do you stay calm in front of goal?", 1.5, 176)}${bub("What got college coaches to notice you?", -1, 20)}</div>
  <div class="b"><h1 style="font-size:98px">Tom Adewumi<br>answers live.</h1><p><i>This Sunday, 7 PM ET.</i> 10 goals for Marquette as a freshman. First Team All-BIG EAST.</p></div>`,
 `${img(P + "cones.jpg", "50% -560px", "1080px")}${grad("180deg,#0009,#0002 24%,#0000 52%,#0b0b0bd0 72%,#0b0b0b")}${top()}
  <div class="b"><h1>Then it's<br>Monday.</h1><p>Your player is fired up. Nobody's at the field. And without a plan, it's a few shots and home.</p></div>`,
 `${top()}<div style="position:absolute;right:60px;top:150px;width:500px;height:1087px;border-radius:64px;border:10px solid #2b2b2b;overflow:hidden;background:#000"><img src="file://${__dirname}/img/week.jpg" style="width:100%"><div style="position:absolute;left:0;right:0;top:104px;height:28px;background:#000;color:#d8bd78;font:600 14px I;letter-spacing:2px;padding:5px 0 0 24px">WEEK 1</div><div style="position:absolute;left:0;right:0;top:363px;height:42px;background:#000"></div></div>
  <div style="position:absolute;left:72px;top:330px;width:430px"><h1 style="font-size:104px">So Monday has a plan.</h1><p style="font-size:35px">A new week of training, built around your player's weak spots.</p><p style="font-size:35px">Every drill on video. A ball and a few yards is enough.</p></div>`,
 `${img(P + "hurdles.jpg", "50% -330px", "1080px")}${grad("180deg,#0008,#0001 22%,#0000 48%,#0b0b0be0 70%,#0b0b0b")}${top()}
  <div class="b"><h1>Faster. Stronger.<br>Both feet.</h1><p>Courses for speed, strength, weak foot, dribbling and college recruiting. All open the day you start.</p></div>`,
 `<div style="position:absolute;left:0;top:0;width:538px;height:900px;background:url(file://${S}yinka-college-lineup.jpg) 50% 4%/1290px"></div><div style="position:absolute;right:0;top:0;width:538px;height:900px;background:url(file://${S}gary-armenia-u19-lineup.jpg) 50% 31%/1040px"></div>${grad("180deg,#0007,#0000 16%,#0000 42%,#0b0b0b 66%")}${top()}
  <div class="b"><h1 style="font-size:96px">Built by two players who did the extra work.</h1><div style="display:flex;gap:40px;margin-top:30px;font-size:33px;line-height:1.4"><div style="flex:1"><b style="font-weight:600">Coach Yinka</b><br>Worst on the B team to college freshman starter.</div><div style="flex:1"><b style="font-weight:600">Coach Gary</b><br>U19 Bundesliga.<br>Armenia U19 national team.</div></div></div>`,
 `${img(P + "volley.jpg", "50% -370px", "1080px")}${grad("180deg,#0007,#0000 16%,#0000 36%,#0b0b0bd8 58%,#0b0b0b 80%")}${top("@strivesoccerfc")}
  <div class="b"><h1 style="font-size:100px">Sunday's call.<br>Monday's new week.<br><i>Both free.</i></h1><p>Start before Sunday at 7 PM ET and both land inside your 3 free days. Then $29 a month. Cancel anytime.</p><div style="margin-top:38px;background:#fff;color:#0b0b0b;border-radius:22px;padding:32px;text-align:center;font:700 52px/1.15 O;text-transform:uppercase">Link in bio. Start free.</div></div>`,
];

const T = tomSlides, call = (c, d, l, r = "") => `<div style="text-align:center;font:500 30px I"><div style="width:132px;height:132px;border-radius:50%;background:${c};display:flex;align-items:center;justify-content:center;margin:0 auto 16px;${r}"><svg width="66" height="66" viewBox="0 0 24 24" fill="#fff" style="transform:rotate(${d}deg)"><path d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.500c.6 0 1 .4 1 1 0 1.300.2 2.500.6 3.600.1.300 0 .7-.2 1l-2.300 2.200z"/></svg></div>${l}</div>`;
// The timeless post: no dates, no guest named.
const main = [
 `${img(__dirname + "/img/gary-8.jpg", "50% 8%", "1080px")}${grad("180deg,#000a,#0005 30%,#0002 46%,#0b0b0bcc 70%,#0b0b0b 86%")}
  <div style="position:absolute;top:56px;left:0;right:0;text-align:center;font:700 34px/1 O;letter-spacing:1px">STRIVE <i>ELITE</i></div><div style="position:absolute;top:128px;left:0;right:0;text-align:center;text-shadow:0 2px 20px #000a"><div style="font:500 34px I;color:#e6e6e6">Sunday 7:00 PM</div><div style="font:600 82px/1.15 I;letter-spacing:-2px;margin-top:12px">Someone who made it</div><div style="font:500 34px I;color:#e6e6e6;margin-top:12px">is calling your player</div></div>
  <div class="b" style="bottom:72px"><div style="display:flex;justify-content:space-between;padding:0 110px;margin-bottom:54px">${call("#eb4b3f", 135, "Decline")}${call("#34c759", 0, "Accept", "box-shadow:0 0 0 16px #34c75940,0 0 0 34px #34c75920")}</div><h1 style="font-size:98px;text-align:center">Would your<br>player pick up?</h1></div>`,
 `${img(S + "yinka-sideline-notes.jpg", "50% -60px", "1080px")}${grad("180deg,#0008,#0001 22%,#0000 44%,#0b0b0be0 68%,#0b0b0b")}${top()}
  <div class="b"><h1>The School<br>of Mentors.</h1><p>Inside Strive Elite. Every Sunday at 7 PM ET, your player gets on a live call with pros and D1 standouts.</p></div>`,
 `${top()}<div style="position:absolute;top:150px;left:72px">${bub("What would you change if you were 13 again?", -2, 0)}${bub("How did you come back from your worst season?", 1.5, 176)}${bub("Were you ever stuck on the bench?", -1, 20)}</div>
  <div class="b"><h1 style="font-size:104px">Ask what you<br>can't Google.</h1><p>Your player sends in the question. Coach Yinka asks it live.</p></div>`,
 T[2].replace("Then it's<br>Monday.", "Advice fades.<br>Training stays.").replace(/<p>.*<\/p>/, "<p>One great answer gets your player fired up. Then it's Monday, and the work still has to get done.</p>"),
 T[3].replace("So Monday has a plan.", "So Monday has a plan."), T[4], T[5],
 T[6].replace(/<h1.*<\/h1>/, `<h1>The mentors.<br>The plan.<br><i>3 days free.</i></h1>`).replace(/<p>.*<\/p>/, "<p>Strive Elite is $29 a month after that. Cancel anytime.</p>"),
];
const tom = [T[0], T[1], T[6].replace(/<h1.*<\/h1>/, `<h1>Get your player<br>on the call.<br><i>It's free.</i></h1>`).replace(/<p>.*<\/p>/, "<p>Start Strive Elite before Sunday at 7 PM ET. First 3 days free, then $29 a month. Cancel anytime.</p>")];
(async () => { const b = await chromium.launch(); fs.rmSync(__dirname + "/out", { recursive: true, force: true }); fs.mkdirSync(__dirname + "/out");
 await Promise.all([["main", main], ["tom", tom]].flatMap(([n, l]) => l.map(async (h, i) => { const p = await b.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 2 });
 const f = `${__dirname}/out/.${n}${i}.html`; fs.writeFileSync(f, `<meta charset=utf8><style>${css}</style><body>${h}`); await p.goto("file://" + f); await p.evaluate(() => document.fonts.ready);
 await p.screenshot({ path: `${__dirname}/out/${n}-0${i + 1}.jpg`, type: "jpeg", quality: 93 }); fs.unlinkSync(f); }))); await b.close(); })();
