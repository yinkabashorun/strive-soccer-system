# The affiliate sign, 12 x 18 in (1:1.5), in the Strive look. python3 build.py -> sign.html; node render.mjs out-dir
import segno
URL = "https://thestriveapp.com/partners"
W, H = 800, 1200
qr = segno.make(URL, error="h")
mods = qr.matrix; n = len(mods); QS = 300; m = QS / n
qr_rects = "".join(f'<rect x="{x*m:.3f}" y="{y*m:.3f}" width="{m+.05:.3f}" height="{m+.05:.3f}"/>'
                   for y, row in enumerate(mods) for x, v in enumerate(row) if v)
LOGO = open("../5v5-trophy/strive-logo-white.svg").read()
LOGO_PATH = LOGO[LOGO.index("<path"):LOGO.index("</svg>")].replace('fill="#fff"', 'fill="#0b0b0b"')
GOLD = """<linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0dca0"/><stop offset=".5" stop-color="#c8a858"/><stop offset="1" stop-color="#8c6d2c"/></linearGradient>
<linearGradient id="metal" gradientUnits="userSpaceOnUse" x1="0" y1="96" x2="0" y2="232"><stop offset="0" stop-color="#fff2c8"/><stop offset=".3" stop-color="#e8ca7e"/><stop offset=".52" stop-color="#b48c3c"/><stop offset=".6" stop-color="#f0d896"/><stop offset=".82" stop-color="#c8a858"/><stop offset="1" stop-color="#8c6d2c"/></linearGradient>
<linearGradient id="goldh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8c6d2c" stop-opacity="0"/><stop offset=".5" stop-color="#e6cf8e"/><stop offset="1" stop-color="#8c6d2c" stop-opacity="0"/></linearGradient>
<radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="400" cy="460" r="430"><stop offset="0" stop-color="#c8a858" stop-opacity=".2"/><stop offset="1" stop-color="#c8a858" stop-opacity="0"/></radialGradient>"""
def corner(x, y, sx, sy):
    return f'<path d="M{x} {y+sy*40}V{y}H{x+sx*40}" stroke="url(#gold)" stroke-width="4" fill="none"/><rect x="{x+sx*9-4.5}" y="{y+sy*9-4.5}" width="9" height="9" fill="url(#gold)" transform="rotate(45 {x+sx*9} {y+sy*9})"/>'
def divider(y, half=200):
    return (f'<rect x="{400-half}" y="{y-1}" width="{half-16}" height="2" fill="url(#goldh)"/><rect x="{416}" y="{y-1}" width="{half-16}" height="2" fill="url(#goldh)"/>'
            f'<rect x="394.5" y="{y-5.5}" width="11" height="11" fill="url(#gold)" transform="rotate(45 400 {y})"/>')
T = 'text-anchor="middle" font-family="Oswald" font-weight="700"'
I = 'text-anchor="middle" font-family="Inter" font-weight="600"'
qx, qy = 250, 300
# Strive logo on a white disc in the middle of the code (error correction H covers it)
lk = 54 / 1726
logo = (f'<circle cx="400" cy="{qy+150}" r="36" fill="#fff"/>'
        f'<g transform="translate({400-27:.1f} {qy+150-26:.1f}) scale({lk:.5f}) translate(-121 -8)">{LOGO_PATH}</g>')
step = lambda y, n_, txt: (f'<circle cx="150" cy="{y-9}" r="20" fill="none" stroke="url(#gold)" stroke-width="2.5"/>'
                           f'<text x="150" y="{y}" {T} font-size="24" fill="#e8d5a0">{n_}</text>'
                           f'<text x="188" y="{y}" font-family="Inter" font-weight="600" font-size="24" fill="#f4ecd8">{txt}</text>')
svg = f'''<svg viewBox="0 0 {W} {H}" xmlns="http://www.w3.org/2000/svg"><defs>{GOLD}</defs>
<rect width="{W}" height="{H}" fill="#0b0b0b"/><rect width="{W}" height="{H}" fill="url(#glow)"/>
<rect x="28" y="28" width="{W-56}" height="{H-56}" fill="none" stroke="url(#gold)" stroke-width="6"/>
<rect x="44" y="44" width="{W-88}" height="{H-88}" fill="none" stroke="#c8a858" stroke-opacity=".55" stroke-width="1.5"/>
{corner(58,58,1,1)}{corner(W-58,58,-1,1)}{corner(58,H-58,1,-1)}{corner(W-58,H-58,-1,-1)}
<text x="400" y="128" {I} font-size="22" letter-spacing="12" fill="#c8a858">STRIVE SOCCER</text>
<text x="400" y="208" {T} font-size="66" letter-spacing="2" fill="#fff">BECOME A STRIVE</text>
<text x="400" y="272" {T} font-size="66" letter-spacing="6" fill="url(#metal)" transform="translate(0 0)">AFFILIATE</text>
<rect x="{qx-22}" y="{qy-22+28}" width="{QS+44}" height="{QS+44}" rx="18" fill="#fff"/>
<rect x="{qx-30}" y="{qy-30+28}" width="{QS+60}" height="{QS+60}" rx="24" fill="none" stroke="url(#gold)" stroke-width="3"/>
<g transform="translate({qx} {qy+28})" fill="#0b0b0b">{qr_rects}</g>
<g transform="translate(0 28)">{logo}</g>
<text x="400" y="{qy+QS+86}" {I} font-size="18" letter-spacing="8" fill="#c8a858">SCAN TO MAKE YOUR CODE</text>
{divider(744)}
<text x="400" y="806" {T} font-size="44" letter-spacing="2" fill="#fff">SHARE YOUR CODE.</text>
<text x="400" y="852" {I} font-size="24" fill="#f4ecd8">Your players get <tspan fill="#e8ca7e">10% off</tspan> Strive Pro.</text>
<text x="400" y="888" {I} font-size="24" fill="#f4ecd8">They pay <tspan fill="#e8ca7e">$26.10</tspan> instead of $29.</text>
<text x="400" y="940" {T} font-size="40" letter-spacing="1" fill="url(#gold)">YOU GET $7.25 EVERY MONTH</text>
<text x="400" y="978" {I} font-size="22" fill="#f4ecd8">for each player who stays.</text>
{divider(1012, 150)}
{step(1058, 1, "Scan the QR code.")}
{step(1102, 2, "Make your affiliate code.")}
{step(1146, 3, "Get $7.25 a month for every player.")}
</svg>'''
html = f'''<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{{font-family:Oswald;src:url(../../../app/fonts/Oswald-Bold.woff2)}}
@page{{margin:0}} html,body{{margin:0;background:#0b0b0b}} svg{{display:block;width:{W}px;height:{H}px}}
</style></head><body>{svg}</body></html>'''
open("sign.html", "w").write(html)
