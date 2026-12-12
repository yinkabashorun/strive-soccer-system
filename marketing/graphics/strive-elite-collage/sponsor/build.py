"""The 5v5 sponsor carousel (Coach Yinka, Dec 11 2026): four 4:5 slides
in the 5v5 look. 16 teams (his word). Prices stay off the post; they are
quoted in the DM. Run here, then from the folder above:
node render.mjs 2 sponsor/NN.png sponsor/NN.html"""
HEAD = """<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="../angles/style.css"><style>
.box{position:absolute;left:96px;right:96px;z-index:20;border:2px solid #c8a858;border-radius:30px;background:rgba(10,9,7,.86);
 padding:30px 40px;box-shadow:0 40px 90px rgba(0,0,0,.8)}
.k{font-family:'Inter';font-weight:600;font-size:21px;letter-spacing:6px;color:#c8a858}
.v{font-family:'Oswald';font-weight:700;text-transform:uppercase;color:#f4ecd8;line-height:1}
.g{background:linear-gradient(180deg,#fff6d8,#efd287 40%,#c39a3c 80%,#8a6420);-webkit-background-clip:text;background-clip:text;color:transparent}
.s{font-family:'Inter';font-weight:500;font-size:25px;color:#cfc2a0;line-height:1.35}
.poster{position:absolute;z-index:10;border-radius:18px;border:2px solid rgba(200,168,88,.7);transform:rotate(-3deg);box-shadow:0 0 80px rgba(232,190,90,.25),0 40px 70px rgba(0,0,0,.85)}
.slot{position:absolute;left:690px;top:880px;z-index:21;transform:rotate(5deg);border:3px dashed #c8a858;border-radius:16px;background:rgba(10,9,7,.92);padding:20px 26px;font-family:'Oswald';font-weight:700;font-size:38px;letter-spacing:2px;color:#f0dca0;box-shadow:0 20px 40px rgba(0,0,0,.8)}
.trophy{position:absolute;z-index:10;filter:drop-shadow(0 0 60px rgba(232,190,90,.35)) drop-shadow(0 30px 40px rgba(0,0,0,.8))}
.swipe{position:absolute;left:0;right:0;bottom:46px;text-align:center;z-index:30;font-family:'Inter';font-weight:600;font-size:20px;letter-spacing:9px;color:#e9d9ad}
.stat{display:flex;align-items:center;gap:30px;padding:34px 0;border-bottom:1px solid rgba(200,168,88,.3)}
.stat:last-child{border-bottom:0}
.stat .n{font-family:'Oswald';font-weight:700;font-size:100px;line-height:1;min-width:290px}
.stat .s{font-size:29px}
.tier{padding:36px 0;border-bottom:1px solid rgba(200,168,88,.3)}.tier:last-child{border-bottom:0}
.tier .v{font-size:60px}.tier .s{margin-top:12px;font-size:29px}
</style></head><body><div class="stage"><div class="vig"></div>
<div class="eyebrow" style="font-size:19px;letter-spacing:7px">STRIVE ELITE 5V5<i>•</i>PARTNERS</div>
"""
TAIL = """<img class="logo" src="../strive-logo-512.png"><div class="grain"></div></div></body></html>"""
SW = '<div class="swipe">SWIPE &rarr;</div>'
S = {}
S[1] = """<img class="poster" src="../../../../public/events/strive-elite-5v5.jpg" style="left:285px;top:470px;width:510px">
<div class="slot">YOUR LOGO HERE</div>
<div class="big white" style="top:130px;font-size:104px">PUT YOUR BRAND</div>
<div class="big white" style="top:228px;font-size:104px">IN FRONT OF THE</div>
<div class="big gold" style="top:326px;font-size:104px">DMV'S BEST.</div>
<div class="line" style="top:1150px;font-size:30px;font-weight:600;letter-spacing:4px">SAT, DEC 19<span style="color:#c8a858;margin:0 14px">&bull;</span>SOFIVE ROCKVILLE, MD</div>
<div class="line" style="top:1200px;font-size:26px;color:#cfc2a0">Maryland vs Virginia. $3,000 on the line.</div>""" + SW
S[2] = """<div class="big white" style="top:130px;font-size:110px">THE ATTENTION</div>
<div class="big gold" style="top:232px;font-size:110px">IS ALREADY HERE.</div>
<div class="box" style="top:410px;padding:10px 46px">
 <div class="stat"><div class="n g">230K</div><div class="s">Instagram views a month on @strivesoccerfc</div></div>
 <div class="stat"><div class="n g">86K</div><div class="s">views on our last event, reposted by @yslofficial</div></div>
 <div class="stat"><div class="n g">16</div><div class="s">teams of the best players in Maryland and Virginia, 21 and under</div></div>
 <div class="stat"><div class="n g">EVERY</div><div class="s">game filmed. Your name keeps showing up in the recaps for weeks.</div></div>
</div>""" + SW
S[3] = """<div class="big white" style="top:130px;font-size:110px">THREE WAYS</div>
<div class="big gold" style="top:232px;font-size:110px">TO PARTNER.</div>
<div class="box" style="top:410px;padding:10px 46px">
 <div class="tier"><div class="k">ONLY ONE</div><div class="v g" style="margin-top:8px">PRESENTING PARTNER</div>
  <div class="s">The event carries your name. Your logo on the poster and every recap. You hand the $3,000 check to the winners. A table at SoFive.</div></div>
 <div class="tier"><div class="v">SUPPORTING PARTNER</div>
  <div class="s">Your logo on the recap videos and the final post. A table at SoFive. A shoutout in our stories that day.</div></div>
 <div class="tier"><div class="v">VENDOR</div>
  <div class="s">A table at SoFive to sell or sample in front of every team.</div></div>
</div>""" + SW
S[4] = """<div class="big white" style="top:330px;font-size:128px">ONE PRESENTING</div>
<div class="big gold" style="top:450px;font-size:128px">SPOT.</div>
<div class="line" style="top:630px;font-size:32px;color:#cfc2a0">Supporting and vendor spots are limited too.</div>
<div class="box" style="top:760px;text-align:center;left:200px;right:200px">
 <div class="k">DM US</div><div class="v g" style="font-size:96px;margin-top:10px">"SPONSOR"</div>
 <div class="s" style="margin-top:8px">We'll send you everything.</div>
</div>
<div class="line" style="top:1080px;font-size:24px;letter-spacing:4px;color:#c8a858;font-weight:600">SAT, DEC 19<span style="margin:0 12px">&bull;</span>SOFIVE ROCKVILLE, MD</div>"""
for n, body in S.items():
    open(f"{n:02d}.html", "w").write(HEAD + body + TAIL)
print("ok")
