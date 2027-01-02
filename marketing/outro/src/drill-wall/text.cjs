// The outro's words as see-through layers. node text.cjs <out>
const { chromium } = require("playwright"), path = require("path");
const F = path.resolve(__dirname, "../../../../.claude/skills/strive-reel/fonts"), O = process.argv[2];
const css = `@font-face{font-family:I;font-weight:600;src:url(file://${F}/Inter-SemiBold.ttf)}@font-face{font-family:O;src:url(file://${F}/Oswald-Bold.ttf)}*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;background:transparent;color:#f7f3ea;font:600 40px/1.3 I;position:relative}div{position:absolute;left:72px;width:850px}.h{font-size:112px;line-height:1.02;letter-spacing:-5.5px;text-shadow:0 2px 40px #000a}i{font-style:normal;color:#d8bd78}`;
const t = {
  one: `<div class="h" style="top:300px">That's one drill.</div>`,
  all: `<div class="h" style="top:300px">We've got<br>100+ more.</div>`,
  w0: `<div class="h" style="top:300px">Weak foot.</div>`, w1: `<div class="h" style="top:300px">First touch.</div>`,
  w2: `<div class="h" style="top:300px">Speed.</div>`, w3: `<div class="h" style="top:300px">Shooting.</div>`,
  e0: `<div style="top:520px;font:700 52px/1 O;letter-spacing:1px">STRIVE <i>ELITE</i></div>`,
  e1: `<div class="h" style="top:606px;font-size:104px">A new week<br>built for you.<br>Every Monday.</div>`,
  e2: `<div style="top:962px;font-size:40px;letter-spacing:-1px;color:#e4dfd4">Plus Sunday calls with pros<br>and D1 standouts.</div>`,
  e3: `<div style="top:1116px;width:auto;background:#fff;color:#0b0b0b;border-radius:28px;padding:30px 48px;font-size:50px;letter-spacing:-1.8px;line-height:1.1">Start 3 days free</div><div style="top:1262px;font-size:38px;letter-spacing:-.8px">Link in bio</div>`,
};
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.goto("file://" + __filename); for (const k in t) { await p.setContent(`<style>${css}</style>${t[k]}`); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: `${O}/t_${k}.png`, omitBackground: true }); } await b.close(); })();
