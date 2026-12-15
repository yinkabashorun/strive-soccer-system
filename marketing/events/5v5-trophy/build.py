# Writes trophy.html: the Strive 5v5 champions trophy panel, 8 x 16 in (768 x 1536 CSS px).
import math
G = "url(#gold)"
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
    mon = f"376,{y0} 377,{y0-118} 384,{y0-134} 391,{y0-118} 392,{y0}"
    dome = f'<path d="M500 {y0-60} Q528 {y0-118} 556 {y0-60} Z" fill="#c9c9c9"/><rect x="525" y="{y0-132}" width="6" height="20" fill="#c9c9c9"/>'
    return f'<polygon points="{poly}" fill="#c9c9c9"/><polygon points="{mon}" fill="#c9c9c9"/>{dome}'

GOLD_DEFS = """<defs>
<linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0dca0"/><stop offset=".5" stop-color="#c8a858"/><stop offset="1" stop-color="#8c6d2c"/></linearGradient>
<linearGradient id="goldh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8c6d2c" stop-opacity="0"/><stop offset=".5" stop-color="#e6cf8e"/><stop offset="1" stop-color="#8c6d2c" stop-opacity="0"/></linearGradient>
<linearGradient id="goldt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0dca0"/><stop offset=".38" stop-color="#e2c47e"/><stop offset=".62" stop-color="#c8a858"/><stop offset="1" stop-color="#8c6d2c"/></linearGradient>
<radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#c8a858" stop-opacity=".16"/><stop offset="1" stop-color="#c8a858" stop-opacity="0"/></radialGradient>
</defs>"""

def corner(x, y, sx, sy):
    # small gold corner ornament inside the frame
    return f'<path d="M{x} {y+sy*46}V{y}H{x+sx*46}" stroke="url(#gold)" stroke-width="4" fill="none"/><rect x="{x+sx*10-5}" y="{y+sy*10-5}" width="10" height="10" fill="url(#gold)" transform="rotate(45 {x+sx*10} {y+sy*10})"/>'

svg = f'''<svg class="art" viewBox="0 0 {W} {H}" xmlns="http://www.w3.org/2000/svg">{GOLD_DEFS}
<rect x="0" y="0" width="{W}" height="{H}" fill="#0b0b0b"/>
<ellipse cx="384" cy="640" rx="380" ry="420" fill="url(#glow)"/>
<rect x="34" y="34" width="{W-68}" height="{H-68}" fill="none" stroke="url(#gold)" stroke-width="7"/>
<rect x="52" y="52" width="{W-104}" height="{H-104}" fill="none" stroke="#c8a858" stroke-opacity=".55" stroke-width="1.5"/>
{corner(66,66,1,1)}{corner(W-66,66,-1,1)}{corner(66,H-66,1,-1)}{corner(W-66,H-66,-1,-1)}
<rect x="164" y="216" width="440" height="2" fill="url(#goldh)"/>
{laurel(384, 940, -1)}
{laurel(384, 940, 1)}
{ball(384, 940, 84)}
<rect x="164" y="1126" width="440" height="2" fill="url(#goldh)"/>
<text x="384" y="588" text-anchor="middle" font-family="Oswald" font-weight="700" font-size="310" letter-spacing="4" fill="url(#goldt)">5V5</text>
<text x="384" y="1232" text-anchor="middle" font-family="Oswald" font-weight="700" font-size="64" letter-spacing="3" fill="#fff">WE RUN THE <tspan fill="url(#goldt)">DMV</tspan>.</text>
</svg>'''

html = f'''<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{{font-family:Oswald;src:url(../../../app/fonts/Oswald-Bold.woff2)}}
@page{{margin:0}}
html,body{{margin:0;background:#0b0b0b}}
.p{{position:relative;width:{W}px;height:{H}px;overflow:hidden}}
.art{{position:absolute;inset:0;width:{W}px;height:{H}px}}
.t{{position:absolute;left:0;right:0;text-align:center;color:#fff}}
.logo{{position:absolute;left:50%;top:118px;width:250px;transform:translateX(-50%)}}
.gold{{background:linear-gradient(180deg,#f0dca0 0%,#e2c47e 38%,#c8a858 62%,#8c6d2c 100%);-webkit-background-clip:text;background-clip:text;color:transparent}}
.eye{{top:246px;font:600 28px/1 Inter;letter-spacing:16px;padding-left:16px;color:#c8a858}}
.v5{{top:466px;font:700 270px/1 Oswald;letter-spacing:4px}}
.champ{{top:636px;font:700 104px/1 Oswald;letter-spacing:12px;padding-left:12px}}
.dmv{{top:1190px;font:700 54px/1 Oswald;letter-spacing:3px}}
.date{{top:1290px;font:600 18px/1 Inter;letter-spacing:5px;padding-left:5px;color:#e8e8e8}}
.app1{{top:1326px;font:700 72px/1 Oswald;letter-spacing:4px;padding-left:4px}}
.app2{{top:1410px;font:600 26px/1 Inter;letter-spacing:12px;padding-left:12px;color:#c8a858}}
.yr{{top:960px;font:700 34px/1 Oswald;letter-spacing:3px;color:#fff;display:none}}
</style></head><body><div class="p">{svg}
<div class="t eye">STRIVE ELITE</div>
<div class="t champ">CHAMPIONS</div>
<div class="t date">DECEMBER 19, 2026 &bull; SOFIVE ROCKVILLE</div>
<div class="t app1">STRIVE SOCCER</div>
<div class="t app2">ON THE APP STORE</div>
</div></body></html>'''
open("trophy.html", "w").write(html)
