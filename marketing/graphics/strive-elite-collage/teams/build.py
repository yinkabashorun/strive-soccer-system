"""Team announcement template: one layout, every team.
python3 build.py teams.json  -> writes NN-slug.html beside it
Render from the folder above: node render.mjs 2 out.png teams/NN-slug.html
Players: hero = the center player (big), left / right = the two beside.
Photos are the gitignored cutouts (youth photos): never committed."""
import json, sys, re, html
T = open('template.html').read()
for t in json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'teams.json')):
    slug = re.sub(r'[^a-z0-9]+', '-', t['name'].lower()).strip('-')
    side = t['state'].upper()
    out = T
    for k, v in {
        'NAME': html.escape(t['name'].upper()), 'NUM': f"{t['num']:02d}", 'STATE': side,
        'TINT': '#8b1a1a' if side == 'MARYLAND' else '#1b2f6b',
        'CAPTAIN': html.escape(t.get('captain', '')), 'HERO': t['hero'],
        'LEFT': t['left'], 'RIGHT': t['right'], 'SIZE': str(t.get('size', 170)),
    }.items():
        out = out.replace('{{' + k + '}}', v)
    open(f"{t['num']:02d}-{slug}.html", 'w').write(out)
    print(f"{t['num']:02d}-{slug}.html")
