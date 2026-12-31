// 11 statics for the Strive Elite trial. node ads.mjs [ids...] -> out/feed (4:5) and out/story (9:16)
// bg: [scale, y shift] of the 1080x1920 art, per format. top: where the words start.
import { createRequire } from "module"; import { writeFileSync, mkdirSync } from "fs"; import { fileURLToPath } from "url"; import path from "path";
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const dir = path.dirname(fileURLToPath(import.meta.url));
const ads = [
 { id:"01-two-cleats", c:"#1b1a18", f:"Anton", up:1, size:[116,124], h:"Two feet.<br>Only one gets used.", s:"Get a week of at-home training built around your player’s weak foot. Every drill on video.", feed:[1,-240], story:[1,60] },
 { id:"02-sit-stay", c:"#fff", f:"Playfair", size:[94,94], h:"Does the ball listen<br>to your player?", s:"First touch training at home, all on video.<br>A new week every Monday.", feed:[1,-570], story:[1,0], bar:"top" },
 { id:"03-garage", c:"#17181a", f:"Anton", up:1, size:[98,104], h:"Same wall. Same kick.<br>Same weak spots.", s:"We find what your player needs to work on,<br>then build a new week around it every Monday.", feed:[1,-340], story:[1,-75] },
 { id:"04-assembly", c:"#111", f:"Mont", size:[80,80], h:"Training that comes<br>with instructions.", s:"What to do. How many. How to do it.<br>Every drill on video, a new week every Monday.", feed:[.6,40], story:[.68,180], bg:"#f6f5f0", bary:1 },
 { id:"05-receipt", receipt:1, c:"#1c1c1c", f:"Mono", feed:[1.2,-420], story:[1.2,-130] },
 { id:"06-lunchbox", c:"#3d2a06", f:"Mont", size:[82,82], h:"You pack the lunch.<br>We pack the training.", s:"A new week of at-home sessions every Monday.<br>Just add a ball and a few yards.", feed:[1,-380], story:[1.05,-96] },
 { id:"07-xray", c:"#0b2a5b", f:"Mono", size:[118,118], h:"It’s not<br>the cleats.", s:"A 2-minute quiz finds your player’s weak spots.<br>Then we build the week around them.", feed:[.62,115], story:[.75,250], bg:"#fff", xray:1 },
 { id:"08-couch", c:"#fff", f:"Anton", up:1, dark:1, size:[136,136], h:"On days off,<br>the couch starts.", s:"Give your player four at-home sessions a week,<br>already planned, every drill on video.", feed:[1,-430], story:[1,0] },
 { id:"09-meter", c:"#fff", f:"Bebas", size:[164,164], h:"One hour: $80<br>One month: <em>$29</em>", s:"One private session with us. Or a full month of<br>at-home training, with a new week every Monday.", feed:[1,-105], story:[1,50] },
 { id:"10-sunday", c:"#f3e6cd", f:"Playfair", size:[102,102], h:"On Sundays, your<br>player asks a pro.", s:"Live Sunday calls with pros and D1 standouts, starting January 10.<br>Plus a new week of training every Monday.", feed:[1,-470], story:[1,0], bar:"top" },
 { id:"11-comeback", c:"#fff", f:"Anton", up:1, size:[104,104], h:"Cleared to play.<br>Now come back better.", s:"Strength, speed and ball mastery training at home.<br>Every drill on video, a new week every Monday.", feed:[1,-185], story:[1,70] },
];
const row=(a,b,x="")=>`<div class="r ${x}"><span>${a}</span><span>${b}</span></div>`;
function html(a, k){
  const H=k==="feed"?1350:1920, [sc,y]=a[k], n=a.id.slice(0,2);
  const topY=k==="feed"?(n==="03"?48:64):262, size=a.size?.[k==="feed"?0:1];
  const bar=`<div class="bar"><img src="art/logo.png"><div><b>Strive Elite</b><i>At-home soccer training</i><i>iPhone app</i></div><p><b>Try 3 days free</b><i>then $29 a month. Cancel anytime.</i></p></div>`;
  const inTop=k==="story"&&a.bar==="top";
  const words=a.receipt?`<div class="rc"><h1>You paid for everything<br>but the plan.</h1><hr>${row("CLUB FEES","PAID")}${row("UNIFORM KIT","PAID")}${row("NEW CLEATS","PAID")}${row("NEW CLEATS, AGAIN","PAID")}${row("TOURNAMENT HOTEL","PAID")}${row("GAS","PAID")}${row("MORE GAS","PAID")}<hr>${row("A PLAN FOR THE<br>DAYS IN BETWEEN","NOT FOUND","miss")}<h3>Strive Elite: a new week of at-home training every Monday, built around your player.</h3></div>`
   :`<div class="w ${a.cls||""}"><h1>${a.h}</h1><h2>${a.s}</h2>${inTop?bar:""}</div>`;
  const x=a.xray?`<svg class="x" viewBox="0 0 1080 1920" style="width:${1080*sc}px;left:${(1080-1080*sc)/2}px;top:${y}px"><g fill="none" stroke="#e0202b" stroke-width="7"><path d="M545 800V750H595M835 750H885V800M885 1060V1110H835M595 1110H545V1060"/></g><rect x="700" y="1092" width="236" height="56" fill="#e0202b"/><text x="818" y="1132" fill="#fff" font-family="Mono" font-size="34" text-anchor="middle">NOT GUILTY</text></svg>`:"";
  return `<!doctype html><meta charset=utf8><style>
@font-face{font-family:Anton;src:url(fonts/Anton-Regular.ttf)}@font-face{font-family:Bebas;src:url(fonts/BebasNeue-Regular.ttf)}@font-face{font-family:Mont;src:url(fonts/Montserrat-ExtraBold.ttf)}@font-face{font-family:Playfair;src:url(fonts/PlayfairDisplay-BoldItalic.ttf)}@font-face{font-family:Mono;src:url(fonts/mono.woff2)}@font-face{font-family:Pen;src:url(fonts/pen.woff2)}@font-face{font-family:Inter;src:url(fonts/Inter-SemiBold.ttf);font-weight:600}
*{margin:0;box-sizing:border-box;font-weight:400}body{width:1080px;height:${H}px;overflow:hidden;position:relative;background:${a.bg||"#000"}}
.bg{position:absolute;width:${1080*sc}px;left:${(1080-1080*sc)/2}px;top:${y}px}.x{position:absolute}
.w{position:absolute;left:0;right:0;top:${topY}px;padding:0 44px;text-align:center;color:${a.c}}
h1{font-family:${a.f};font-size:${size}px;line-height:${a.f==="Anton"?1.14:a.f==="Bebas"?.95:1.08};${a.up?"text-transform:uppercase;":""}letter-spacing:${a.f==="Mont"||a.f==="Mono"?"-.035em":"0"}}
h1{white-space:nowrap}em{font-style:normal;color:#ffe071}
.flip{transform:scaleY(-1)}.soft{-webkit-mask:linear-gradient(90deg,#0000,#000 8%,#000 92%,#0000)}
h2{font:600 36px/1.32 Inter;margin-top:26px;text-wrap:balance}
.paint{text-align:left;mix-blend-mode:multiply}.paint h1{line-height:1.1;opacity:.93}.paint h1{white-space:nowrap}em{font-style:normal;color:#ffe071}
.flip{transform:scaleY(-1)}.soft{-webkit-mask:linear-gradient(90deg,#0000,#000 8%,#000 92%,#0000)}
h2{font-size:40px}
.bar{position:absolute;left:48px;right:48px;top:${k==="feed"?1350-40-136:1438}px;height:136px;border-radius:26px;background:#0d0d0d;color:#fff;display:flex;align-items:center;gap:20px;padding:0 30px 0 22px;text-align:left}
.w .bar{position:relative;left:0;right:0;top:0;margin-top:36px}
.bar img{width:78px;height:78px;border-radius:50%}.bar div{flex:1}.bar b{display:block;font:600 34px/1.15 Inter}.bar i{display:block;font:600 23px/1.35 Inter;color:#bdbdbd;font-style:normal}.bar p{text-align:right}.bar p b{color:#f0d48a;font-size:46px}
.rc{position:absolute;left:138px;right:138px;top:${k==="feed"?52:290}px;color:#1c1c1c;font-family:Mono;mix-blend-mode:multiply}
.rc h1{font:400 61px/1.12 Mono;letter-spacing:-.045em;text-align:center;white-space:nowrap}.rc hr{border:0;border-top:5px dashed #555;margin:32px 0 24px}
.r{display:flex;justify-content:space-between;align-items:flex-end;font-size:47px;line-height:${k==="feed"?1.72:1.7}}.miss{line-height:1.2;position:relative}.miss span:last-child{color:#d0141f}
.rc h3{font:400 31px/1.35 Mono;letter-spacing:-.03em;text-align:center;margin-top:34px;text-wrap:balance}.dk{position:absolute;inset:0;background:linear-gradient(#000c,#0008 ${k==="feed"?"32%":"40%"},#0000 ${k==="feed"?"44%":"52%"})}.ring{position:absolute;fill:none;stroke:#d0141f;stroke-width:8;stroke-linecap:round}
</style>${y>0&&!a.bg?`<img class="bg flip" style="top:${y-1920*sc+1}px" src="art/${n}.jpg">`:""}<img class="bg ${a.bg?"soft":""}" src="art/${n}.jpg">${a.dark?'<div class=dk></div>':''}${x}${words}${inTop?"":bar}`;
}
const pick=process.argv.slice(2); const b=await pw.chromium.launch();
for(const k of ["feed","story"]) mkdirSync(`${dir}/out/${k}`,{recursive:true});
await Promise.all(ads.filter(a=>!pick.length||pick.some(p=>a.id.startsWith(p))).flatMap(a=>["feed","story"].map(async k=>{
  const p=await b.newPage({viewport:{width:1080,height:k==="feed"?1350:1920}}); const f=`${dir}/.${a.id}-${k}.html`; writeFileSync(f,html(a,k));
  await p.goto("file://"+f); await p.evaluate(()=>document.fonts.ready); await p.screenshot({type:"jpeg",quality:94,path:`${dir}/out/${k}/${a.id}.jpg`}); await p.close(); require("fs").unlinkSync(f);
}))); await b.close();
