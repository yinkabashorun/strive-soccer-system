// Trial ad 18: old Gary holds BETWEEN SATURDAYS, young Gary in the corner. node gary/gary.mjs -> ../out/feed, ../out/story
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
const photo = `<div class="p"><img class="old" src="old.jpg"><div class="young"></div>
 <div class="cov" style="transform:${cover}"><b class="tag">3 DAYS FREE</b><div class="t1">BETWEEN</div><div class="t2">SATURDAYS</div><div class="s">A new week of soccer training<br>every Monday</div><div class="b">STRIVE <i>ELITE</i></div></div></div>`;
const css = `@font-face{font-family:O;src:url(file://${fonts}/Oswald-Bold.ttf)}@font-face{font-family:I;src:url(file://${fonts}/Inter-SemiBold.ttf)}
*{margin:0;box-sizing:border-box}body{background:#fff;overflow:hidden;font-family:I}
.p{position:absolute;width:1536px;height:1606px;overflow:hidden;transform-origin:0 0}.old{position:absolute;left:0;top:0}
.young{position:absolute;left:37px;top:36px;width:600px;height:648px;border:8px solid #fff;border-radius:6px;background:url(young.jpg) var(--yp)/var(--ys)}
.cov{position:absolute;left:0;top:0;width:800px;height:1080px;transform-origin:0 0;background:linear-gradient(200deg,#292b30,#1b1c20 45%,#1a1b1f);box-shadow:0 0 14px 10px #1e1f23;text-align:center;color:#fff}
.tag{display:inline-block;margin-top:52px;background:#e3131b;font:92px O;padding:4px 36px 10px}
.t1,.t2{font-family:O;line-height:1.08}.t1{font-size:205px;margin-top:30px}.t2{font-size:163px;color:#ffd21f}
.s{font-size:50px;line-height:1.3;margin-top:40px}.b{position:absolute;bottom:44px;width:100%;font:54px O;letter-spacing:.14em}.b i{font-style:normal;color:#ffd21f}
.h{position:absolute;color:#111;letter-spacing:-.02em;line-height:1.16}
.l{position:absolute;background:#fff;color:#111;border-radius:18px;padding:18px 34px;font-size:46px;white-space:nowrap}`;
const line = `Still waiting for “just go practice” to work.`;
const out = [
  { f: "../out/feed/18-between-saturdays-feed-4x5.jpg", H: 1800, s: 1440/1536, x: 0, y: 294, h: `left:70px;top:56px;width:1300px;font-size:84px`, l: `right:44px;bottom:36px` },
  { f: "../out/story/18-between-saturdays-story-reel-9x16.jpg", H: 2560, s: 1240/1536, x: 100, y: 590, h: `left:100px;top:375px;width:1240px;font-size:80px`, l: `` },
];
const b = await pw.chromium.launch(), pg = await b.newPage();
for (const o of out) {
  await pg.setViewportSize({ width: 1440, height: o.H });
  const tmp = path.join(dir, ".t.html");
  writeFileSync(tmp, `<meta charset=utf-8><style>${css}</style><body style="--yp:50% 30%;--ys:cover"><div class="h" style="${o.h}">${line}</div><div style="position:absolute;left:${o.x}px;top:${o.y}px;transform:scale(${o.s});transform-origin:0 0">${photo}</div>${o.l ? `<div class="l" style="${o.l}">3 days free, then $29 a month</div>` : `<div class="l" style="right:120px;top:1545px;font-size:38px;padding:16px 26px">3 days free, then $29 a month</div>`}`);
  await pg.goto("file://" + tmp); await pg.evaluate(() => document.fonts.ready);
  await pg.screenshot({ path: path.join(dir, o.f), type: "jpeg", quality: 92 }); unlinkSync(tmp);
}
await b.close();
