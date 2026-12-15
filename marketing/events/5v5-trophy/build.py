# Writes trophy.html: the Strive 5v5 champions trophy panel, 8 x 16 in (768 x 1536 CSS px).
import math
from ball import ball_svg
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
<linearGradient id="metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2c8"/><stop offset=".28" stop-color="#e8ca7e"/><stop offset=".5" stop-color="#b48c3c"/><stop offset=".58" stop-color="#f0d896"/><stop offset=".8" stop-color="#c8a858"/><stop offset="1" stop-color="#8c6d2c"/></linearGradient>
<linearGradient id="goldstroke" gradientUnits="userSpaceOnUse" x1="0" y1="230" x2="0" y2="395"><stop offset="0" stop-color="#f0dca0"/><stop offset=".5" stop-color="#c8a858"/><stop offset="1" stop-color="#8c6d2c"/></linearGradient>
<linearGradient id="goldh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8c6d2c" stop-opacity="0"/><stop offset=".5" stop-color="#e6cf8e"/><stop offset="1" stop-color="#8c6d2c" stop-opacity="0"/></linearGradient>
<radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#c8a858" stop-opacity=".22"/><stop offset="1" stop-color="#c8a858" stop-opacity="0"/></radialGradient>
<radialGradient id="rayfill" gradientUnits="userSpaceOnUse" cx="384" cy="800" r="320"><stop offset=".25" stop-color="#c8a858" stop-opacity=".16"/><stop offset="1" stop-color="#c8a858" stop-opacity="0"/></radialGradient>
<linearGradient id="ribbon" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0d896"/><stop offset=".5" stop-color="#c8a858"/><stop offset="1" stop-color="#8c6d2c"/></linearGradient>
</defs>"""

def corner(x, y, sx, sy):
    return f'<path d="M{x} {y+sy*46}V{y}H{x+sx*46}" stroke="url(#gold)" stroke-width="4" fill="none"/><rect x="{x+sx*10-5}" y="{y+sy*10-5}" width="10" height="10" fill="url(#gold)" transform="rotate(45 {x+sx*10} {y+sy*10})"/>'

def star(cx, cy, r, fill="url(#gold)"):
    pts = []
    for i in range(10):
        rr = r if i % 2 == 0 else r * 0.42
        a = math.radians(-90 + i * 36)
        pts.append(f"{cx + rr*math.cos(a):.1f},{cy + rr*math.sin(a):.1f}")
    return f'<polygon points="{" ".join(pts)}" fill="{fill}"/>'

def divider(y, half=170):
    # gold hairline, a diamond in the middle
    return (f'<rect x="{384-half}" y="{y-1}" width="{half-18}" height="2" fill="url(#goldh)"/>'
            f'<rect x="{384+18}" y="{y-1}" width="{half-18}" height="2" fill="url(#goldh)"/>'
            f'<rect x="378" y="{y-6}" width="12" height="12" fill="url(#gold)" transform="rotate(45 384 {y})"/>')

def rays(cx, cy):
    out = []
    for i in range(36):
        a = math.radians(i * 10)
        w = math.radians(2.2)
        r = 320
        p1 = (cx + r*math.cos(a-w), cy + r*math.sin(a-w)); p2 = (cx + r*math.cos(a+w), cy + r*math.sin(a+w))
        out.append(f'<polygon points="{cx},{cy} {p1[0]:.1f},{p1[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}"/>')
    return f'<g fill="url(#rayfill)">{"".join(out)}</g>'

def ribbon(cy):
    # a gold banner across the foot of the wreath, ends folded back
    return (f'<path d="M206 {cy-12} L248 {cy-12} L248 {cy+40} L206 {cy+40} L222 {cy+14} Z" fill="#8c6d2c"/>'
            f'<path d="M562 {cy-12} L520 {cy-12} L520 {cy+40} L562 {cy+40} L546 {cy+14} Z" fill="#8c6d2c"/>'
            f'<path d="M236 {cy-26} Q384 {cy-44} 532 {cy-26} L532 {cy+26} Q384 {cy+8} 236 {cy+26} Z" fill="url(#ribbon)"/>'
            f'<text x="384" y="{cy+8}" text-anchor="middle" font-family="Oswald" font-weight="700" font-size="34" letter-spacing="8" fill="#141414">2026</text>')

T = 'text-anchor="middle" font-family="Oswald" font-weight="700"'
svg = f'''<svg class="art" viewBox="0 0 {W} {H}" xmlns="http://www.w3.org/2000/svg">{GOLD_DEFS}
<rect x="0" y="0" width="{W}" height="{H}" fill="#0b0b0b"/>
<ellipse cx="384" cy="560" rx="400" ry="520" fill="url(#glow)"/>
<rect x="34" y="34" width="{W-68}" height="{H-68}" fill="none" stroke="url(#gold)" stroke-width="7"/>
<rect x="52" y="52" width="{W-104}" height="{H-104}" fill="none" stroke="#c8a858" stroke-opacity=".55" stroke-width="1.5"/>
{corner(66,66,1,1)}{corner(W-66,66,-1,1)}{corner(66,H-66,1,-1)}{corner(W-66,H-66,-1,-1)}

<rect x="164" y="178" width="120" height="2" fill="url(#goldh)"/><rect x="484" y="178" width="120" height="2" fill="url(#goldh)"/>
<text x="384" y="188" {T} font-size="30" letter-spacing="10" fill="#e8d5a0">STRIVE ELITE</text>

<text x="384" y="392" {T} font-size="220" letter-spacing="10" fill="none" stroke="#d4b46a" stroke-width="3.5">5V5</text>

{star(326, 436, 13)}{star(384, 428, 18)}{star(442, 436, 13)}
<text x="384" y="572" {T} font-size="122" letter-spacing="2" fill="#000" fill-opacity=".55" transform="translate(0 6)">CHAMPIONS</text>
<text x="384" y="572" {T} font-size="122" letter-spacing="2" fill="url(#metal)" stroke="#fff3cc" stroke-opacity=".5" stroke-width="1.2">CHAMPIONS</text>
{divider(616, 230)}

{rays(384, 800)}
{laurel(384, 800, -1)}
{laurel(384, 800, 1)}
<circle cx="384" cy="800" r="96" fill="none" stroke="url(#gold)" stroke-width="3"/>
{ball_svg(384, 800, 86)}
{ribbon(948)}

{divider(1062, 200)}
<text x="384" y="1176" {T} font-size="80" letter-spacing="2" fill="#fff">WE RUN THE <tspan fill="url(#metal)">DMV</tspan>.</text>

<rect x="164" y="1240" width="440" height="1.5" fill="url(#goldh)"/>
<text x="384" y="1330" {T} font-size="58" letter-spacing="5" fill="#fff">STRIVE SOCCER</text>
<text x="384" y="1376" text-anchor="middle" font-family="Inter" font-weight="600" font-size="22" letter-spacing="11" fill="#c8a858">ON THE APP STORE</text>
</svg>'''

html = f'''<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{{font-family:Oswald;src:url(../../../app/fonts/Oswald-Bold.woff2)}}
@page{{margin:0}}
html,body{{margin:0;background:#0b0b0b}}
.p{{position:relative;width:{W}px;height:{H}px;overflow:hidden}}
.art{{position:absolute;inset:0;width:{W}px;height:{H}px}}
</style></head><body><div class="p">{svg}</div></body></html>'''
open("trophy.html", "w").write(html)
