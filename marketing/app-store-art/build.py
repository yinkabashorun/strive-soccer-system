# Builds the App Store screenshots: 1320 x 2868 (6.9-inch iPhone), in upload order.
# Each one is a headline over a real screen from the app (simulator, example data).
SLIDES = [
  ("01", "48-train-friends.png", "Post your", "<b>training.</b>", "Start the clock with a photo, finish with another. See your friends' sessions the moment they post."),
  ("02", "38-club.png", "Put together", "your <b>squad.</b>", "Start a club with your team or your pickup crew. Every week, your club takes on another."),
  ("03", "49-train-week.png", "Race your friends", "every <b>week.</b>", "Your time trained, side by side with your friends. One session can move you up."),
  ("04", "session-card.png", "Every session", "makes a <b>card.</b>", "Your photo, your time, what you worked on. Share it to your story."),
  ("05", "52-player.png", "Level up.", "Get <b>noticed.</b>", "Every minute you train adds up on your profile. Earn your medals."),
  ("06", "47-train.png", "A week built", "around <b>your game.</b>", "Strive Pro: new sessions every Monday, built around what you need to work on."),
  ("07", "13-session-drill.png", "One drill", "at a <b>time.</b>", "Every drill on video, with a timer that counts your sets and your rest."),
]
CSS = """
@font-face{font-family:Oswald;src:url(Oswald-Bold.ttf)}
@font-face{font-family:InterS;src:url(Inter-SemiBold.ttf)}
@font-face{font-family:InterM;src:url(Inter-Medium.ttf)}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1320px;height:2868px;overflow:hidden;background:#050505}
.s{position:relative;width:1320px;height:2868px;color:#fff;overflow:hidden;
 background:radial-gradient(ellipse 80% 40% at 50% 62%,rgba(200,168,88,.22),transparent 70%),radial-gradient(ellipse 60% 25% at 50% 0%,rgba(200,168,88,.10),transparent 70%),#050505}
.eye{position:absolute;top:150px;width:100%;text-align:center;font:600 34px InterS;letter-spacing:.34em;color:#c8a858}
.h{position:absolute;top:220px;width:100%;text-align:center;font:700 148px/1.0 Oswald;text-transform:uppercase;letter-spacing:.005em}
.h b{color:#c8a858;font-weight:700}
.sub{position:absolute;top:560px;left:150px;right:150px;text-align:center;font:500 42px/1.4 InterM;color:#c9c9c9}
.ph{position:absolute;left:170px;top:830px;width:980px;height:2129px;border-radius:118px;background:#111;padding:22px;
 box-shadow:0 0 0 3px #2a2a2a,0 0 0 5px rgba(200,168,88,.45),0 60px 140px rgba(0,0,0,.9)}
.ph img{width:100%;height:100%;border-radius:98px;display:block;object-fit:cover}
.fade{position:absolute;left:0;right:0;bottom:0;height:260px;background:linear-gradient(transparent,#050505)}
"""
for n, shot, l1, l2, sub in SLIDES:
    html = f"""<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body><div class="s">
<div class="eye">STRIVE SOCCER</div>
<div class="h">{l1}<br>{l2}</div>
<div class="sub">{sub}</div>
<div class="ph"><img src="shots/{shot}"></div>
<div class="fade"></div>
</div></body></html>"""
    open(f"{n}.html", "w").write(html)
