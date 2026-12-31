// Trial ad 18: old Gary holds HOW TO TRAIN OUTSIDE OF PRACTICE, young Gary in the corner. node gary/gary.mjs -> ../out/feed, ../out/story
import { createRequire } from "module"; import { writeFileSync, unlinkSync } from "fs"; import { fileURLToPath } from "url"; import path from "path";
const require = createRequire(import.meta.url); let pw; try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const dir = path.dirname(fileURLToPath(import.meta.url));
const fonts = path.join(dir, "../../../../.claude/skills/strive-reel/fonts");
// solve the 4-corner transform for a WxH box
function m3d(W, H, q) {
  const s = [[0,0],[W,0],[W,H],[0,H]], A = [];
  s.forEach(([x,y], i) => { const [u,v] = q[i]; A.push([x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v]); });
  for (let c = 0; c < 8; c++) { let p = c; for (let r = c; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c],A[p]] = [A[p],A[c]];
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c]/A[c][c]; for (let k = c; k < 9; k++) A[r][k] -= f*A[c][k]; } }
  const h = A.map((r, i) => r[8]/r[i]); return `matrix3d(${[h[0],h[3],0,h[6],h[1],h[4],0,h[7],0,0,1,0,h[2],h[5],0,1].join(",")})`;
}
const k = 1536/1484, P = (x, y) => [x*k, y*k-578];
const cover = m3d(800, 1080, [P(228,1376), P(622,1287), P(738,1797), P(358,1906)]);
const photo = (F) => `<div class="p"><img class="old" src="old.jpg" style="${F}"><div class="young"></div>
 <div class="cov" style="transform:${cover}"><b class="tag">3 DAYS FREE</b><div class="t1">HOW TO TRAIN</div><div class="t2">OUTSIDE OF<br>PRACTICE</div><div class="b">STRIVE <i>ELITE</i></div></div></div>`;
const css = `@font-face{font-family:O;src:url(file://${fonts}/Oswald-Bold.ttf)}@font-face{font-family:I;src:url(file://${fonts}/Inter-SemiBold.ttf)}
*{margin:0;box-sizing:border-box}body{background:#fff;overflow:hidden;font-family:I}
.p{position:absolute;width:1536px;height:1606px;overflow:hidden;transform-origin:0 0}.old{position:absolute;left:0;top:0}
.young{position:absolute;left:27px;top:20px;width:614px;height:670px;border:8px solid #fff;border-radius:6px;background:url(young.jpg) var(--yp)/var(--ys)}
.cov{position:absolute;left:0;top:0;width:800px;height:1080px;transform-origin:0 0;background:linear-gradient(200deg,#292b30,#1b1c20 45%,#1a1b1f);box-shadow:0 0 14px 10px #1e1f23;text-align:center;color:#fff}
.tag{display:inline-block;margin-top:52px;background:#e3131b;font:92px O;padding:4px 36px 10px}
.t1,.t2{font-family:O;line-height:1.08}.t1{font-size:128px;margin-top:34px}.t2{font-size:166px;color:#ffd21f;line-height:1.12}
.s{font-size:50px;line-height:1.3;margin-top:40px}.b{position:absolute;bottom:44px;width:100%;font:54px O;letter-spacing:.14em}.b i{font-style:normal;color:#ffd21f}
.l{position:absolute;background:#fff;color:#111;border-radius:18px;padding:18px 34px;font-size:46px;line-height:1.25;text-align:center;white-space:nowrap}`;
// photo: scale s, offset x y. The story sits on story-bg.jpg (the photo extended up and down on Higgsfield).
const only = process.argv[2];
const out = [
  { f: "../out/feed/18-outside-practice-feed-4x5.jpg", H: 1800, s: 1800/1606, x: 0, y: 0, l: `right:44px;bottom:40px` },
  { f: "../out/story/18-outside-practice-story-reel-9x16.jpg", H: 2560, s: 1440/1536, x: 0, y: 527, bg: true, l: `left:50%;transform:translateX(-50%);top:376px;font-size:46px` },
].filter((o) => !only || o.f.includes(only));
const b = await pw.chromium.launch(), pg = await b.newPage();
for (const o of out) {
  await pg.setViewportSize({ width: 1440, height: o.H });
  const tmp = path.join(dir, ".t.html");
  writeFileSync(tmp, `<meta charset=utf-8><style>${css}</style><body style="--yp:50% 30%;--ys:cover">${o.bg ? `<img src="story-bg.jpg" style="position:absolute;left:0;top:-10px;width:1440px">` : ""}<div style="position:absolute;left:${o.x}px;top:${o.y}px;transform:scale(${o.s});transform-origin:0 0">${photo(o.bg ? "-webkit-mask:linear-gradient(transparent,#000 90px,#000 1516px,transparent)" : "")}</div><div class="l" style="${o.l}">Weak foot, first touch, speed and strength<br>All of it: 3 days free, then $29 a month</div>`);
  await pg.goto("file://" + tmp); await pg.evaluate(() => document.fonts.ready);
  await pg.screenshot({ path: path.join(dir, o.f), type: "jpeg", quality: 92 }); unlinkSync(tmp);
}
await b.close();
