// The words as see-through layers. node text.cjs <out folder>
const { chromium } = require("playwright"), path = require("path");
const F = path.resolve(__dirname, "../../../../.claude/skills/strive-reel/fonts"), O = process.argv[2];
const css = `@font-face{font-family:I;font-weight:600;src:url(file://${F}/Inter-SemiBold.ttf)}*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;color:#f7f3ea;font:600 40px/1.3 I;position:relative}div{position:absolute;left:40px;width:1000px;text-align:center}.h{line-height:1.02;letter-spacing:-.05em}.s{text-shadow:0 2px 34px #000c,0 0 8px #0006}`;
const h = (s, y, f, c = "") => `<div class="h ${c}" style="top:${y}px;font-size:${f}px">${s}</div>`;
const sub = (s, y) => `<div style="top:${y}px;font-size:42px;letter-spacing:-1px;color:#d8bd78">${s}</div>`;
const T = {
  a0: h("All you need", 1128, 112, "s"), a1: h("is a ball.", 1242, 112, "s"),
  b: h("We've got<br>the rest.", 1112, 128),
  c0: h("A new week", 296, 104) + sub("built for you, every Monday", 414),
  c1: h("100+ drills", 296, 104) + sub("every one on video", 414),
  c2: h("9 full courses", 296, 104) + sub("weak foot, speed, shooting and more", 414),
  c3: h("Live Sundays", 296, 104) + sub("with pros and D1 standouts", 414),
  c4: h("Race your friends", 296, 104) + sub("on the weekly board", 414),
  d0: h("Your turn.", 930, 150),
  d1: `<div style="top:1124px;left:270px;width:540px;background:#fff;color:#0b0b0b;border-radius:28px;padding:30px 0;font-size:50px;letter-spacing:-1.8px;line-height:1.1">Start 3 days free</div><div style="top:1270px;font-size:38px;letter-spacing:-.8px">Link in bio</div>`,
};
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.goto("file://" + __filename); for (const k in T) { await p.setContent(`<style>${css}</style>${T[k]}`); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: `${O}/t_${k}.png`, omitBackground: true }); } await b.close(); })();
