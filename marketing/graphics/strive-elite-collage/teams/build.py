"""Team announcement template: one layout, every team. The team's own logo is the hero.
python3 build.py teams.json  -> writes NN-slug.html beside it
Render from the folder above: node render.mjs 2 out.png teams/NN-slug.html
teams.json: num (file order only, never shown), name, captain, logo (path to a PNG, ideally transparent), size (name font px).
The faded players behind the logo are fixed in logo-template.html: the same on every post."""
import json, sys, re, html, random
T = open('logo-template.html').read()
for t in json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'teams.json')):
    slug = re.sub(r'[^a-z0-9]+', '-', t['name'].lower()).strip('-')
    rnd = random.Random(t['num'])  # same embers every render for a team
    embers = ''.join(f'<i style="left:{rnd.randint(60,1020)}px;top:{rnd.randint(200,880)}px;opacity:{rnd.uniform(.25,.9):.2f};transform:scale({rnd.uniform(.5,1.6):.2f})"></i>' for _ in range(34))
    out = T
    for k, v in {
        'NAME': html.escape(t['name'].upper()), 'NUM': f"{t['num']:02d}", 
        'TINT': '#8a6a24',
        'CAPTAIN': html.escape(t.get('captain', '')), 'LOGO': t.get('logo', 'logo-placeholder.svg'),
        'SIZE': str(t.get('size', 120)), 'EMBERS': embers,
    }.items():
        out = out.replace('{{' + k + '}}', v)
    open(f"{t['num']:02d}-{slug}.html", 'w').write(out)
    print(f"{t['num']:02d}-{slug}.html")
