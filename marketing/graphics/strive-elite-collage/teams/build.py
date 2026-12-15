"""Team announcement template: one layout, every team. The team's own logo is the hero.
python3 build.py teams.json  -> writes NN-slug.html beside it
Render from the folder above: node render.mjs 2 out.png teams/NN-slug.html
teams.json: num (file order only, never shown), name, logo (path to a PNG, ideally transparent), size (name font px).
players: up to two cutouts, each {src, style} (where it stands, e.g. left:-20px;bottom:330px;height:760px).
Cutouts and team logos are gitignored (youth photos, other clubs' marks)."""
import json, sys, re, html, random
T = open('logo-template.html').read()
A = open('app-template.html').read()  # slide 2: make it a club
for t in json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'teams.json')):
    slug = re.sub(r'[^a-z0-9]+', '-', t['name'].lower()).strip('-')
    rnd = random.Random(t['num'])  # same embers every render for a team
    embers = ''.join(f'<i style="left:{rnd.randint(60,1020)}px;top:{rnd.randint(200,880)}px;opacity:{rnd.uniform(.25,.9):.2f};transform:scale({rnd.uniform(.5,1.6):.2f})"></i>' for _ in range(34))
    out = T
    for k, v in {
        'NAME': html.escape(t['name'].upper()), 'NUM': f"{t['num']:02d}", 
        'TINT': '#8a6a24',
        'CAPTAIN': html.escape(t.get('captain', '')), 'LOGO': t.get('logo', 'logo-placeholder.svg'),
        'SIZE': str(t.get('size', 120)),
        'PLAYERS': ''.join(f'<img class="pl" src="{p["src"]}" style="{p.get("style", "")}">' for p in t.get('players', [])), 'EMBERS': embers,
        'SPONSOR': (f'<div class="sponsor"><small>TEAM SPONSOR</small><div><img src="{t["sponsor"]}"></div></div>' if t.get('sponsor') else ''),
    }.items():
        out = out.replace('{{' + k + '}}', v)
    # the standard from Dec 15 2026 (his word): the night stadium behind every team; a team can still set its own bg
    STADIUM = "../stadium/stadium-night.jpg"
    STADIUM_STYLE = ("opacity:.36;filter:saturate(.55) brightness(.75) blur(1px);"
                     "-webkit-mask-image:linear-gradient(to bottom,#000 55%,transparent 80%);mask-image:linear-gradient(to bottom,#000 55%,transparent 80%)")
    out = out.replace('<img class="bgp" src="../stadium/stadium-dark.png">',
                      f'<img class="bgp" src="{t.get("bg", STADIUM)}" style="{t.get("bgstyle", STADIUM_STYLE)}">')
    open(f"{t['num']:02d}-{slug}.html", 'w').write(out)
    a = A.replace('{{NAME}}', html.escape(t['name'].upper())).replace('{{LOGO}}', t.get('logo', 'logo-placeholder.svg'))
    open(f"{t['num']:02d}-{slug}-app.html", 'w').write(a)
    print(f"{t['num']:02d}-{slug}.html")
