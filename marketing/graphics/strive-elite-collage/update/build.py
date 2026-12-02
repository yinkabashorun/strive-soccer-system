"""The 5v5 update post (Coach Yinka, Dec 2 2026): "announce location updates,
and also the early bird ending dec 4th at 11:59 pm, and the price increase.
the date is dec 19 at sofive rockville from 3 pm to 8pm". One 4:5 slide in
the trap carousel's look. Run from this folder, then render from the folder
above: node render.mjs 2 out.png update/01.html"""
HTML = """<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="../angles/style.css"><style>
.box{position:absolute;left:110px;right:110px;z-index:20;border:2px solid #c8a858;border-radius:30px;background:rgba(10,9,7,.86);
 padding:34px 40px;text-align:center;box-shadow:0 40px 90px rgba(0,0,0,.8)}
.k{font-family:'Inter';font-weight:600;font-size:22px;letter-spacing:7px;color:#c8a858}
.v{font-family:'Oswald';font-weight:700;text-transform:uppercase;color:#f4ecd8;line-height:1;margin-top:14px}
.g{background:linear-gradient(180deg,#f0dca0,#c8a858 55%,#8c6d2c);-webkit-background-clip:text;color:transparent}
.s{font-family:'Inter';font-weight:500;font-size:26px;color:#cfc2a0;margin-top:14px;letter-spacing:.5px}
</style></head>
<body><div class="stage"><img class="bg" src="../stadium/stadium-dark.png"><div class="vig"></div>
<div class="eyebrow" style="font-size:19px;letter-spacing:7px">STRIVE ELITE 5V5<i>•</i>UPDATE</div>
<div class="big white" style="top:130px;font-size:126px;white-space:nowrap">UPDATED</div>
<div class="big gold" style="top:256px;font-size:118px;white-space:nowrap">EVENT DETAILS.</div>
<div class="box" style="top:430px">
 <div class="k">SATURDAY, DEC 19<i style="font-style:normal;margin:0 14px">&bull;</i>3 TO 8 PM</div>
 <div class="v" style="font-size:84px">SOFIVE ROCKVILLE</div>
 <div class="s">Rockville, MD</div>
</div>
<div class="box" style="top:720px">
 <div class="k">EARLY BIRD ENDS FRI, DEC 4 AT 11:59 PM</div>
 <div class="v g" style="font-size:110px">$450 A TEAM</div>
 <div class="s">Then the price goes up to <b style="color:#f4ecd8">$550 a team</b> on Dec 5.</div>
</div>
<div class="foot" style="bottom:44px;height:auto"><div class="prize"><b>$3,000</b> CASH</div>
<div class="meta">MAX 10 PLAYERS<i>•</i>21 AND UNDER<i>•</i>3 GAMES MINIMUM</div><div class="url">THESTRIVEAPP.COM/5V5</div></div>
<img class="logo" src="../strive-logo-512.png"><div class="grain"></div></div></body></html>"""
open('01.html', 'w').write(HTML)
print('ok')
