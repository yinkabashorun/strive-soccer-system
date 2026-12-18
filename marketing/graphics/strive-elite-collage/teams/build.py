"""Team announcement template: one layout, every team. The team's own logo is the hero.
python3 build.py teams.json  -> writes NN-slug.html beside it
Render from the folder above: node render.mjs 2 out.png teams/NN-slug.html
teams.json: num (file order only, never shown), name, logo (path to a PNG, ideally transparent), size (name font px).
players: up to two cutouts, each {src, style} (where it stands, e.g. left:-20px;bottom:330px;height:760px).
Cutouts and team logos are gitignored (youth photos, other clubs' marks)."""
import json, sys, re, html, random
from PIL import Image
T = open('logo-template.html').read()
A = open('app-template.html').read()  # slide 2: make it a club
def ground(p):
    # a soft shadow on the grass under the player's feet, so nobody floats
    st = p.get('style', ''); g = lambda k: re.search(k + r':(-?\d+)px', st)
    try:
        w0, h0 = Image.open(p['src'].replace('../', '../', 1)).size
    except OSError:
        return ''
    h = int(g('height').group(1)); w = w0 * h / h0; b = int(g('bottom').group(1)) if g('bottom') else 470
    cx = int(g('left').group(1)) + w / 2 if g('left') else 1080 - int(g('right').group(1)) - w / 2
    sw = w * 0.9; y = 1350 - b
    return (f'<div style="position:absolute;left:{cx - sw/2:.0f}px;top:{y - 26}px;width:{sw:.0f}px;height:52px;z-index:8;'
            f'background:radial-gradient(ellipse at center,rgba(0,0,0,.85) 0%,rgba(0,0,0,.45) 45%,transparent 72%)"></div>')

TRIBUTE = 'Play for Darius'  # on every team post, his word (Dec 18 2026); a team can set its own line
for t in json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'teams.json')):
    t.setdefault('tribute', TRIBUTE)
    slug = re.sub(r'[^a-z0-9]+', '-', t['name'].lower()).strip('-')
    rnd = random.Random(t['num'])  # same embers every render for a team
    embers = ''.join(f'<i style="left:{rnd.randint(60,1020)}px;top:{rnd.randint(200,880)}px;opacity:{rnd.uniform(.25,.9):.2f};transform:scale({rnd.uniform(.5,1.6):.2f})"></i>' for _ in range(34))
    out = T
    for k, v in {
        'NAME': html.escape(t['name'].upper()), 'NUM': f"{t['num']:02d}", 
        'TINT': '#8a6a24',
        'CAPTAIN': html.escape(t.get('captain', '')), 'LOGO': t.get('logo', 'logo-placeholder.svg'),
        'SIZE': str(t.get('size', 120)),
        'PLAYERS': ''.join(f'<img class="pl" src="{p["src"]}" style="{p.get("style", "")}">' + ground(p) for p in t.get('players', [])), 'EMBERS': embers,
        'TRIBUTE': (f'<div class="tribute">{html.escape(t["tribute"].upper())} <svg viewBox="0 0 24 22"><path fill="#e3263c" d="M12 21.4 10.3 19.8C4.2 14.3 0 10.6 0 6.2 0 2.7 2.7 0 6.2 0c2 0 3.9.9 5.8 2.9C13.9.9 15.8 0 17.8 0 21.3 0 24 2.7 24 6.2c0 4.4-4.2 8.1-10.3 13.6z"/></svg></div>' if t.get('tribute') else ''),
        'SPONSOR': (f'<div class="sponsor"><small>TEAM SPONSOR</small><div><img src="{t["sponsor"]}"></div></div>' if t.get('sponsor') else ''),
    }.items():
        out = out.replace('{{' + k + '}}', v)
    # the standard from Dec 15 2026 (his word): the night stadium behind every team; a team can still set its own bg
    STADIUM = "../stadium/stadium-night.jpg"
    STADIUM_STYLE = ("opacity:.32;filter:saturate(.6) brightness(.68) blur(1px);"
                     "-webkit-mask-image:linear-gradient(to bottom,#000 66%,transparent 86%);mask-image:linear-gradient(to bottom,#000 66%,transparent 86%)")
    out = out.replace('<img class="bgp" src="../stadium/stadium-dark.png">',
                      f'<img class="bgp" src="{t.get("bg", STADIUM)}" style="{t.get("bgstyle", STADIUM_STYLE)}">')
    open(f"{t['num']:02d}-{slug}.html", 'w').write(out)
    a = A.replace('{{NAME}}', html.escape(t['name'].upper())).replace('{{LOGO}}', t.get('logo', 'logo-placeholder.svg'))
    open(f"{t['num']:02d}-{slug}-app.html", 'w').write(a)
    print(f"{t['num']:02d}-{slug}.html")
