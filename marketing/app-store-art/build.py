# Builds the App Store screenshots: 1320 x 2868 (6.9-inch iPhone), in upload order.
# Each is a headline over a real screen of the app. The his-*.png screens are the
# app's browser build with the example data's pictures swapped for Coach Yinka's
# own group photos and the clubs named Dynamite FC, Volt FC, Night Shift FC and
# Golden Hour FC (made up). Those screens and out/ are kept out of git (youth photos).
# (name, screen, line 1, line 2, sub, frame): frame "web" adds the status bar,
# "tabs:<Lit>" also adds the tab bar; "sim" is a simulator picture as it is.
SLIDES = [
  ("01", "card-only.png", "Post your", "<b>training.</b>", "Start the clock with a photo, finish with another. See your friends' sessions the moment they post.", "card"),
  ("02", "his-club.png", "Put together", "your <b>squad.</b>", "Start a club with your team or your pickup crew. Everyone in it, in one place.", "web"),
  ("03", "his-clubs.png", "Your club vs", "<b>theirs.</b>", "Every week your club is matched with another club. Most training per player wins the week.", "tabs:Clubs"),
  ("04", "his-week.png", "Race your friends", "every <b>week.</b>", "Your time trained, side by side with your friends. One session can move you up.", "tabs:Week"),
  ("05", "his-card-yinka.png", "Every session", "makes a <b>card.</b>", "Your photo, your time, what you worked on. Share it to your story.", "web"),
  ("06", "his-player-yinka.png", "Level up.", "Get <b>noticed.</b>", "Every minute you train adds up on your profile, with your clubs and your training photos.", "web"),
  ("07", "47-train.png", "A week built", "around <b>your game.</b>", "Strive Pro: new sessions every Monday, built around what you need to work on.", "sim"),
  ("08", "13-session-drill.png", "One drill", "at a <b>time.</b>", "Every drill on video, with a timer that counts your sets and your rest.", "sim+drill"),
]
ICONS = {
 "Friends": '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><circle cx="17" cy="9" r="2.6"/><path d="M16 13.6c2.9.2 5 2.2 5 5.4"/>',
 "Train": '<circle cx="14" cy="4.5" r="2"/><path d="M8 21l3-6 3 3v4M6 12l4-4 4 2 3 3"/>',
 "Week": '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
 "Clubs": '<path d="M12 3l7 3v5c0 5-3.2 8-7 10-3.8-2-7-5-7-10V6z"/>',
 "You": '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/>',
}
def tabs(lit):
    t = "".join(f'<div class="tab{" on" if k == lit else ""}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">{v}</svg>{k}</div>' for k, v in ICONS.items())
    return f'<div class="tabs">{t}</div>'
STATUS = ('<div class="sb"><span>9:41</span><span class="ic"><svg width="44" height="26" viewBox="0 0 22 13" fill="#fff"><rect x="0" y="9" width="3.5" height="4" rx="1"/><rect x="6" y="6" width="3.5" height="7" rx="1"/><rect x="12" y="3" width="3.5" height="10" rx="1"/><rect x="18" y="0" width="3.5" height="13" rx="1"/></svg>'
          '<svg width="40" height="28" viewBox="0 0 20 14" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><path d="M2 5a12 12 0 0 1 16 0M5 8.2a7.5 7.5 0 0 1 10 0"/><circle cx="10" cy="11.6" r="1.4" fill="#fff" stroke="none"/></svg>'
          '<svg width="64" height="30" viewBox="0 0 32 15"><rect x="1" y="1" width="26" height="13" rx="4" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.6"/><rect x="3" y="3" width="22" height="9" rx="2.4" fill="#fff"/><rect x="28.5" y="5" width="2" height="5" rx="1" fill="#fff" fill-opacity=".45"/></svg></span></div>')
CSS = """
@font-face{font-family:Oswald;src:url(Oswald-Bold.ttf)}
@font-face{font-family:InterS;src:url(Inter-SemiBold.ttf)}
@font-face{font-family:InterM;src:url(Inter-Medium.ttf)}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1320px;height:2868px;overflow:hidden;background:#050505}
.s{position:relative;width:1320px;height:2868px;color:#fff;overflow:hidden;
 background:radial-gradient(ellipse 80% 40% at 50% 62%,rgba(200,168,88,.22),transparent 70%),radial-gradient(ellipse 60% 25% at 50% 0%,rgba(200,168,88,.10),transparent 70%),#050505}
.eye{position:absolute;top:150px;width:100%;text-align:center;font:600 34px InterS;letter-spacing:.34em;color:#c8a858}
.h{position:absolute;top:220px;width:100%;text-align:center;font:700 148px/1.0 Oswald;text-transform:uppercase}
.h b{color:#c8a858;font-weight:700}
.sub{position:absolute;top:560px;left:150px;right:150px;text-align:center;font:500 42px/1.4 InterM;color:#c9c9c9}
.ph{position:absolute;left:170px;top:900px;transform:scale(.78);transform-origin:50% 0;width:980px;height:2058px;border-radius:118px;background:#111;padding:22px;
 box-shadow:0 0 0 3px #2a2a2a,0 0 0 5px rgba(200,168,88,.45),0 60px 140px rgba(0,0,0,.9)}
.scr{position:relative;width:936px;height:2014px;border-radius:98px;overflow:hidden;background:#000}
.scr>img.full{width:100%;height:100%;object-fit:cover;display:block}
.scr>img.web{position:absolute;left:0;top:122px;width:100%;display:block}
.sb{position:absolute;left:0;right:0;top:0;height:122px;display:flex;justify-content:space-between;align-items:center;padding:20px 78px 0 112px;font:600 40px InterS;background:#000;z-index:2}
.sb .ic{display:flex;gap:12px;align-items:center}
.tabs{position:absolute;z-index:3;left:24px;right:24px;bottom:34px;height:150px;border-radius:75px;background:rgba(24,24,24,.97);display:flex;justify-content:space-around;align-items:center;font:600 25px InterS;color:#8a8a8a;box-shadow:0 -10px 40px rgba(0,0,0,.7)}
.tab{display:flex;flex-direction:column;align-items:center;gap:8px;padding:16px 20px;border-radius:56px}
.tab.on{color:#fff;background:#2e2e2e}
.tab svg{width:52px;height:52px}
.cardonly{position:absolute;left:215px;top:800px;width:890px;height:1582px;border-radius:62px;box-shadow:0 0 0 4px rgba(200,168,88,.45),0 60px 140px rgba(0,0,0,.9)}
.topcrop{position:absolute;left:0;top:122px;width:936px;height:745px;overflow:hidden}.topcrop img{width:936px;display:block}
.incard{position:absolute;top:900px;left:50%;transform:translateX(-50%);height:900px;border-radius:40px;box-shadow:0 0 0 2px rgba(200,168,88,.4)}
.fade{position:absolute;left:0;right:0;bottom:0;height:90px;background:linear-gradient(transparent,#050505)}
"""
# Slide 8: Coach Yinka's own photo of Coach Gary doing two touch wall work, laid
# over the simulator's session screen (same layout: photo, eyebrow, name, the two tiles).
DRILL = """<div class="dr"><div class="dph"></div>
<div class="dsb"><span>9:41</span><span class="ic">""" + STATUS.split('<span class="ic">')[1].split('</span></div>')[0] + """</span></div>
<div class="isl"></div><div class="dx">&#x2715;</div>
<div class="bars"><i class="on"></i><i></i><i></i><i></i><i></i></div>
<div class="dey">DRILL 1 OF 3</div><div class="dtt">Two touch<br>wall work</div>
<div class="tl" style="left:36px"><b>3 x 90 sec</b><span>what to do</span></div>
<div class="tl" style="left:480px"><b>6 min</b><span>about this long</span></div></div>"""
CSS += """
.dr{position:absolute;left:0;top:0;width:936px;height:1620px;background:#000;z-index:4}
.dph{position:absolute;left:0;top:0;width:936px;height:1330px;background:url(shots/his-wall-drill.png) no-repeat;background-size:936px auto;background-position:0 -330px}
.dph::after{content:"";position:absolute;inset:0;background:linear-gradient(rgba(0,0,0,.35) 0,transparent 14%,transparent 62%,#000 100%)}
.dsb{position:absolute;left:0;right:0;top:0;height:122px;display:flex;justify-content:space-between;align-items:center;padding:20px 78px 0 120px;font:600 40px InterS;color:#fff}
.dsb .ic{display:flex;gap:12px;align-items:center}
.isl{position:absolute;left:316px;top:32px;width:304px;height:88px;border-radius:44px;background:#000}
.dx{position:absolute;left:22px;top:160px;width:96px;height:96px;border-radius:48px;background:rgba(20,20,20,.55);color:#fff;font:400 44px InterM;display:flex;align-items:center;justify-content:center}
.bars{position:absolute;left:156px;right:36px;top:204px;display:flex;gap:12px}
.bars i{flex:1;height:6px;border-radius:3px;background:rgba(255,255,255,.3)}.bars i.on{background:#fff}
.dey{position:absolute;left:36px;top:1062px;font:600 26px InterS;letter-spacing:.2em;color:#c8a858}
.dtt{position:absolute;left:36px;top:1100px;font:700 94px/1.0 Oswald;text-transform:uppercase;color:#f2efe8}
.tl{position:absolute;top:1333px;width:418px;height:239px;border-radius:44px;border:2px solid #1e1e1e;background:#0b0b0b;padding:30px 34px}
.tl b{display:block;font:700 62px/1.1 Oswald;text-transform:uppercase;color:#f2efe8}.tl span{display:block;margin-top:10px;font:500 28px InterM;color:#9a9a9a}
"""
for n, shot, l1, l2, sub, frame in SLIDES:
    if frame == "card":
        screen = (STATUS + '<div class="topcrop"><img src="shots/his-friends-yinka.png"></div>'
                  + f'<img class="incard" src="shots/{shot}">' + tabs("Friends"))
    elif frame.startswith("sim"):
        screen = f'<img class="full" src="shots/{shot}">' + (DRILL if frame == "sim+drill" else "")
    else:
        screen = STATUS + f'<img class="web" src="shots/{shot}">' + (tabs(frame.split(":")[1]) if frame.startswith("tabs") else "")
    phone = f'<img class="cardonly" src="shots/{shot}">' if screen is None else f'<div class="ph"><div class="scr">{screen}</div></div>'
    html = f"""<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body><div class="s">
<div class="eye">STRIVE SOCCER</div>
<div class="h">{l1}<br>{l2}</div>
<div class="sub">{sub}</div>
{phone}
<div class="fade"></div>
</div></body></html>"""
    open(f"{n}.html", "w").write(html)
