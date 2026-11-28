"""Writes the "walk in yo trap" 5v5 carousel (01.html to 06.html; Coach Yinka
Nov 28 2026): no elite players, Maryland and Virginia go back and forth,
Strive stays the host, last year's champions (Broke Ballers FC) are the
target, and the last slide is the invisible CTA. Run from this folder, then
render each from the folder above: node render.mjs 2 out.png trap/NN.html
The champions photo lives in ../champs/ (gitignored, youth photo)."""
HEAD = """<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="../angles/style.css"><style>{css}</style></head>
<body><div class="stage">{bg}<div class="vig"></div>
<div class="eyebrow" style="font-size:19px;letter-spacing:7px">STRIVE ELITE 5V5<i>•</i>MON, DEC 21</div>
{body}
{foot}
<img class="logo" src="../strive-logo-512.png"><div class="grain"></div></div></body></html>"""
STAD = '<img class="bg" src="../stadium/stadium-dark.png">'
CARD = """
.cmt{position:absolute;left:90px;right:90px;z-index:20;background:rgba(14,13,11,.9);border:1px solid rgba(200,168,88,.35);
 border-radius:34px;padding:38px 44px;box-shadow:0 40px 90px rgba(0,0,0,.85)}
.who{display:flex;align-items:center;gap:20px;font-family:'Inter';font-weight:700;font-size:30px;color:#f1e9d6;letter-spacing:1px}
.av{width:74px;height:74px;border-radius:50%;display:flex;align-items:center;justify-content:center;
 font-family:'Oswald';font-weight:700;font-size:28px;letter-spacing:1px}
.md{background:linear-gradient(135deg,#f0dca0,#8c6d2c);color:#050505}
.va{background:#f1e9d6;color:#050505}
.tag{font-family:'Inter';font-weight:600;font-size:18px;letter-spacing:5px;color:#c8a858;margin-left:auto}
.txt{font-family:'Oswald';font-weight:700;text-transform:uppercase;color:#f4ecd8;line-height:.95;margin-top:26px}
.meta2{font-family:'Inter';font-weight:500;font-size:20px;color:#8c8678;margin-top:22px;letter-spacing:1px}
.meta2 b{color:#cfc2a0;margin-left:26px}
"""
pages = {}

# The first trap creative, kept as built in ../angles (Coach Yinka: "keep the first creative ... Virginia pulling up to md").
VA = ''.join(f'<img class="p" src="../cutouts3/{f}" style="{s}">' for f, s in [
  ('b3.png', 'left:600px;top:560px;height:520px;z-index:3'),
  ('b5.png', 'left:270px;top:610px;height:560px;z-index:4'),
  ('b2.png', 'left:820px;top:640px;height:500px;z-index:5;filter:drop-shadow(0 18px 24px rgba(0,0,0,.75)) contrast(1.08) brightness(1.3)'),
  ('b4n.png', 'left:20px;top:690px;height:500px;z-index:6'),
])
pages['01'] = dict(bg=STAD, css="", body=f"""
<div class="big white" style="top:135px;font-size:122px;white-space:nowrap">WALK IN YO TRAP.</div>
<div class="big gold" style="top:255px;font-size:122px;white-space:nowrap">TAKE OVER YO TRAP.</div>
<div class="line" style="top:398px;font-size:30px">Virginia is pulling up to Maryland. Dec 21.</div>
{VA}<div class="fade"></div>""")

# The MIAA slide, kept as built in ../angles (Coach Yinka: "keep the Miaa creative").
pages['02'] = dict(bg=STAD, css="""
.bub{position:absolute;z-index:14;font-family:'Inter',sans-serif;font-weight:600;color:#f1e9d6;background:rgba(40,36,30,.88);
 border:1px solid rgba(200,168,88,.45);border-radius:28px;padding:14px 24px;font-size:26px;box-shadow:0 10px 30px rgba(0,0,0,.7)}
.card{position:absolute;left:90px;top:590px;width:700px;height:500px;z-index:10;transform:rotate(-3deg);background:#f4ecd8;padding:16px 16px 70px;
 box-shadow:0 40px 80px rgba(0,0,0,.9)}
.card img{width:100%;height:100%;object-fit:cover;object-position:50% 70%;display:block}
.card .cap{position:absolute;left:0;right:0;bottom:16px;text-align:center;font-family:'Oswald';font-weight:700;font-size:30px;letter-spacing:6px;color:#1a140a}
""", body="""
<div class="big white" style="top:120px;font-size:92px;white-space:nowrap">&ldquo;THE AVERAGE MIAA TEAM</div>
<div class="big gold" style="top:222px;font-size:220px">WIPES</div>
<div class="big white" style="top:410px;font-size:84px;white-space:nowrap">ANY NOVA PUBLIC SCHOOL.&rdquo;</div>
<div class="line" style="top:520px;font-size:24px;letter-spacing:3px;color:#cfc2a0">MARYLAND SAID IT. NOT US.</div>
<div class="card"><img src="../cutouts5/loyola-card.jpg"><div class="cap">EXHIBIT A</div></div>
<img class="p" src="../cutouts5/j1.png" style="left:610px;top:450px;height:690px;z-index:12;filter:drop-shadow(0 24px 30px rgba(0,0,0,.85)) contrast(1.08)">
<div class="bub" style="left:40px;top:575px;transform:rotate(-6deg)">Maryland runs the DMV</div>
<div class="bub" style="left:700px;top:1120px;transform:rotate(4deg)">them NoVA boys phony</div>
<div class="line" style="top:1225px;font-size:30px;font-weight:700;letter-spacing:5px;z-index:15">DEC 21 WE FIND OUT.</div>
""")

pages['03'] = dict(bg=STAD, css=CARD, body="""
<div class="line" style="top:150px;font-size:28px;font-weight:600;letter-spacing:10px;color:#c8a858">VIRGINIA ANSWERED.</div>
<div class="cmt" style="top:250px;opacity:.55;transform:scale(.86)">
 <div class="who"><div class="av md">MD</div>maryland<span class="tag">MARYLAND</span></div>
 <div class="txt" style="font-size:64px">Them NoVA boys phony.</div>
</div>
<div class="cmt" style="top:560px;left:150px;transform:rotate(1.5deg)">
 <div class="who"><div class="av va">VA</div>virginia<span class="tag">VIRGINIA</span></div>
 <div class="txt" style="font-size:170px">Bet.<br>Pull up.</div>
 <div class="meta2">1m <b>Reply</b></div>
</div>
<div class="line" style="top:1150px;font-size:26px;letter-spacing:3px;color:#cfc2a0">We're not picking sides. <b style="color:#efd287">We're just hosting.</b></div>""")

pages['04'] = dict(bg='', css="""
.ph{position:absolute;left:60px;top:200px;width:960px;height:640px;z-index:10;border:2px solid rgba(200,168,88,.55);
 box-shadow:0 40px 90px rgba(0,0,0,.9);overflow:hidden}
.ph img{width:100%;height:100%;object-fit:cover;object-position:50% 55%;display:block}
.lab{position:absolute;left:60px;top:140px;z-index:12;font-family:'Inter';font-weight:700;font-size:22px;letter-spacing:7px;color:#c8a858}
""", body="""
<div class="lab">LAST YEAR'S CHAMPIONS</div>
<div class="ph"><img src="../champs/broke-ballers-crop.jpg"></div>
<div class="big white" style="top:890px;font-size:118px;white-space:nowrap">WHO KNOCKS</div>
<div class="big gold" style="top:996px;font-size:118px;white-space:nowrap">THEM OFF?</div>
<div class="line" style="top:1130px;font-size:28px">Broke Ballers FC. Northern Virginia high schoolers. <b style="color:#efd287">They're back.</b></div>
<div class="line" style="top:1176px;font-size:28px">Does a Virginia or a Maryland team win it this time?</div>""")

pages['05'] = dict(bg=STAD, css="""
.li{position:absolute;left:150px;right:120px;z-index:20;display:flex;align-items:baseline;gap:26px;font-family:'Inter';font-weight:500;
 font-size:32px;color:#f1e9d6;text-shadow:0 2px 12px rgba(0,0,0,.9)}
.li b{font-family:'Oswald';font-weight:700;font-size:56px;color:#efd287;min-width:200px;text-align:right}
""", body="""
<div class="big white" style="top:140px;font-size:118px;white-space:nowrap">YOU ONLY NEED</div>
<div class="big gold" style="top:254px;font-size:118px;white-space:nowrap">ONE GOOD NIGHT.</div>
<div class="li" style="top:470px"><b>3</b>games minimum, every team</div>
<div class="li" style="top:600px"><b>$3,000</b>cash to the winner</div>
<div class="li" style="top:730px"><b>Every</b>game on camera</div>
<div class="li" style="top:860px"><b>$45</b>a player at early bird</div>
<div class="line" style="top:1040px;font-size:28px;color:#cfc2a0">Last year the winners took home $700. <b style="color:#efd287">This year it's $3,000.</b></div>""")

CLOSE = dict(bg=STAD, css="""
.tro{position:absolute;left:50%;top:400px;height:470px;transform:translateX(-50%);z-index:8;
 filter:drop-shadow(0 0 40px rgba(255,210,120,.3)) drop-shadow(0 40px 40px rgba(0,0,0,.85))}
.row{position:absolute;left:0;right:0;text-align:center;font-family:'Inter';font-weight:600;color:#f1e9d6;z-index:20;letter-spacing:1px}
""", body="""
<div class="big white" style="top:130px;font-size:140px;white-space:nowrap">TAG THE 9</div>
<div class="big gold" style="top:252px;font-size:120px;white-space:nowrap">YOU'RE BRINGING.</div>
<img class="tro" src="../trophy/photo-trophy-short.png">
<div class="fade" style="height:560px"></div>
<div class="row" style="top:880px;font-size:30px">Captains, the link is in bio.</div>
<div class="row" style="top:930px;font-size:30px"><b style="color:#efd287">Early bird $450 a team through Dec 4.</b> $550 on Dec 5.</div>
<div class="row" style="top:980px;font-size:26px;letter-spacing:5px;color:#e9d9ad">VIRGINIA OR MARYLAND? VOTE IN THE COMMENTS.</div>
""")
SWIPE = ('<div style="position:absolute;left:56px;right:120px;bottom:56px;z-index:30;display:flex;justify-content:flex-end;'
         'font-family:Inter;font-weight:600;font-size:20px;letter-spacing:6px;color:#cfc2a0">'
         '<span style="color:#c8a858">SWIPE &rarr;</span></div>')
FULL = ('<div class="foot" style="bottom:44px;height:auto"><div class="prize"><b>$3,000</b> CASH<span style="color:#c8a858;margin:0 18px">•</span>FIRST 32 TEAMS</div>'
        '<div class="meta">MON, DEC 21<i>•</i>SOFIVE COLUMBIA, MD</div><div class="url">THESTRIVEAPP.COM/5V5</div></div>')
for k in ['01', '02', '03', '04', '05']:
    v = dict(pages[k]); v['foot'] = SWIPE
    open(f'{k}.html', 'w').write(HEAD.format(**v))
open('06.html', 'w').write(HEAD.format(**CLOSE, foot=FULL))
print('ok')
