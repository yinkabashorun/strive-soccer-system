# Writes trophy.html: the Strive 5v5 champions trophy panel, 8 x 16 in (768 x 1536 CSS px).
import math
G = "#c8a858"
W, H = 768, 1536

def laurel(cx, cy, side):
    # leaves along an arc on one side of the ball; side = -1 left, 1 right
    r = 118
    angs = [110 + k * 16 for k in range(9)] if side < 0 else [70 - k * 16 for k in range(9)]
    p = lambda a: (cx + r*math.cos(math.radians(a)), cy + r*math.sin(math.radians(a)))
    (x0, y0), (x1, y1) = p(angs[0] - 6*side), p(angs[-1])
    sweep = 1 if side < 0 else 0
    out = [f'<path d="M{x0:.1f} {y0:.1f} A{r} {r} 0 0 {sweep} {x1:.1f} {y1:.1f}" stroke="{G}" stroke-width="5" fill="none" stroke-linecap="round"/>']
    for k, a in enumerate(angs):
        x, y = p(a)
        size = 1 - k * 0.035
        base = a + 180 if side < 0 else a
        for tilt in (-32, 32):
            out.append(f'<ellipse cx="0" cy="-16" rx="{8*size:.1f}" ry="{18*size:.1f}" fill="{G}" '
                       f'transform="translate({x:.1f} {y:.1f}) rotate({base + tilt:.1f})"/>')
    tx, ty = p(angs[-1] + (8 if side < 0 else -8))
    out.append(f'<ellipse cx="0" cy="-14" rx="7" ry="17" fill="{G}" transform="translate({tx:.1f} {ty:.1f}) rotate({(angs[-1] + 180) if side < 0 else angs[-1]:.1f})"/>')
    return "\n".join(out)

LOGO = open("strive-logo-white.svg").read()
LOGO_PATH = LOGO[LOGO.index("<path"):LOGO.index("</svg>")]

def ball(cx, cy, R):
    # the ball from the Strive logo (traced at 2048 px: centre about 1020,432, radius about 418)
    k = R / 418.0
    return (f'<clipPath id="bc"><circle cx="{cx}" cy="{cy}" r="{R}"/></clipPath>'
            f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="#0b0b0b"/>'
            f'<g clip-path="url(#bc)"><g transform="translate({cx - 1020*k:.2f} {cy - 432*k:.2f}) scale({k:.4f})">{LOGO_PATH}</g></g>')

def skyline(y0):
    # a simple DC skyline: low blocks, a dome and the Washington Monument
    blocks = [(96,30),(130,46),(168,38),(206,60),(240,44),(282,72),(318,52),(352,40),(420,46),(452,68),(490,50),(528,78),(566,56),(604,40),(640,52),(672,34)]
    pts = [(96, y0)]
    for i, (x, h) in enumerate(blocks):
        nx = blocks[i+1][0] if i+1 < len(blocks) else 690
        pts += [(x, y0-h), (nx, y0-h)]
    pts.append((690, y0))
    poly = " ".join(f"{x},{y}" for x, y in pts)
    mon = f"376,{y0} 377,{y0-150} 384,{y0-168} 391,{y0-150} 392,{y0}"
    dome = f'<path d="M500 {y0-60} Q528 {y0-118} 556 {y0-60} Z" fill="#c9c9c9"/><rect x="525" y="{y0-132}" width="6" height="20" fill="#c9c9c9"/>'
    return f'<polygon points="{poly}" fill="#c9c9c9"/><polygon points="{mon}" fill="#c9c9c9"/>{dome}'

svg = f'''<svg class="art" viewBox="0 0 {W} {H}" xmlns="http://www.w3.org/2000/svg">
<rect x="0" y="0" width="{W}" height="{H}" fill="#0b0b0b"/>
<rect x="44" y="44" width="{W-88}" height="{H-88}" fill="none" stroke="{G}" stroke-width="7"/>
{laurel(384, 880, -1)}
{laurel(384, 880, 1)}
{ball(384, 880, 80)}
<line x1="214" y1="1166" x2="554" y2="1166" stroke="#e9e9e9" stroke-width="4" stroke-linecap="round"/>
{skyline(1428)}
</svg>'''

html = f'''<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{{font-family:Oswald;src:url(../../../app/fonts/Oswald-Bold.woff2)}}
@page{{size:8in 16in;margin:0}}
html,body{{margin:0;background:#0b0b0b}}
.p{{position:relative;width:{W}px;height:{H}px;overflow:hidden}}
.art{{position:absolute;inset:0;width:{W}px;height:{H}px}}
.t{{position:absolute;left:0;right:0;text-align:center;color:#fff}}
.logo{{position:absolute;left:50%;top:104px;width:360px;transform:translateX(-50%)}}
.box{{position:absolute;left:209px;top:510px;width:350px;height:134px;border:8px solid #fff;transform:skewX(-10deg);box-sizing:border-box}}
.v5{{top:514px;font:700 118px/1 Oswald;letter-spacing:2px;transform:skewX(-10deg)}}
.tour{{top:676px;font:600 40px/1 Inter;letter-spacing:22px;padding-left:22px}}
.champ{{top:1032px;color:{G};font:700 124px/1 Oswald;transform:skewX(-8deg);letter-spacing:1px}}
.date{{top:1190px;font:700 50px/1 Oswald;letter-spacing:3px;color:#ededed}}
</style></head><body><div class="p">{svg}
<img class="logo" src="strive-logo-white.svg">
<div class="box"></div><div class="t v5">5V5</div>
<div class="t tour">TOURNAMENT</div>
<div class="t champ">CHAMPIONS</div>
<div class="t date">DECEMBER 19, 2026</div>
</div></body></html>'''
open("trophy.html", "w").write(html)
