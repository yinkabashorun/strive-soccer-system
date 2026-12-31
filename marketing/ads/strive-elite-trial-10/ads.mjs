// 11 statics for the Strive Elite trial. node ads.mjs [ids...] -> out/feed (4:5) and out/story (9:16)
// Sizes Meta asks for: feed 1440x1800, story/reel 1440x2560 (drawn at 1080 wide, saved at 4/3).
// Story/reel: every word and the offer bar stay inside y 14%..65%, 6% in from the sides; the build fails if one leaves.
// feed/story: [scale, y shift] of the art; the edges are filled with its own mirror.
import { createRequire } from "module"; import { writeFileSync, mkdirSync } from "fs"; import { fileURLToPath } from "url"; import path from "path";
const require = createRequire(import.meta.url);
let pw; try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const dir = path.dirname(fileURLToPath(import.meta.url));
const ads = [
 { id:"01-two-cleats", c:"#1b1a18", f:"Anton", up:1, size:[114,112], h:"One-footed players<br>get figured out.", s:"Get a week of at-home training built around your player’s weak foot. Every drill on video.", feed:[1,-240], story:[.9,212] },
 { id:"02-sit-stay", c:"#fff", f:"Playfair", size:[96,94], h:"A bad first touch<br>costs playing time.", s:"First touch training at home, all on video.<br>A new week every Monday.", feed:[1,-570], story:[1,0] },
 { id:"03-garage", c:"#17181a", f:"Anton", up:1, size:[98,104], h:"Same wall. Same kick.<br>Same weak spots.", s:"We find what your player needs to work on,<br>then build a new week around it every Monday.", feed:[1,-340], story:[.82,205] },
 { id:"04-press-play", up:1, c:"#17130a", f:"Anton", size:[100,112], h:"Team practice<br>isn’t enough.", s:"Press play on the days in between.<br>Every drill on video, a new week every Monday.", feed:[.84,-28], story:[.84,345] },
 { id:"05-receipt", receipt:1, c:"#1c1c1c", f:"Mono", feed:[1.2,-420], story:[1.2,-130] },
 { id:"06-lunchbox", c:"#3d2a06", f:"Mont", size:[86,84], h:"Orange slices won’t<br>fix a first touch.", s:"So we packed the training instead.<br>A new week of at-home sessions every Monday.", feed:[1,-380], story:[1,62] },
 { id:"07-xray", c:"#0b2a5b", f:"Mono", size:[118,112], h:"Stop blaming<br>the cleats.", s:"A 2-minute quiz finds your player’s weak spots.<br>Then we build the week around them.", feed:[.62,130], story:[.56,565], bg:"#fff", xray:1 },
 { id:"08-couch", c:"#fff", f:"Anton", up:1, dark:1, size:[138,140], h:"The couch<br>is winning.", s:"Give your player four at-home sessions a week,<br>already planned, every drill on video.", feed:[1,-430], story:[1,20] },
 { id:"09-one-vs-sixteen", math:1, c:"#fff", f:"Bebas", size:[158,150], h:"1 session: $80<br>16 sessions: <em>$29</em>", s:"One private session with us. Or a month<br>at home: four sessions a week, all on video.", feed:[1,-100], story:[1,0] },
 { id:"10-sunday", c:"#f3e6cd", f:"Playfair", size:[102,102], h:"On Sundays, your<br>player asks a pro.", s:"Live Sunday calls with pros and D1 standouts, starting January 10.<br>Plus a new week of training every Monday.", feed:[1,-470], story:[1,0] },
 { id:"11-comeback", c:"#fff", f:"Anton", up:1, size:[112,112], h:"Cleared doesn’t<br>mean ready.", s:"Strength, speed and ball mastery training at home.<br>Every drill on video, a new week every Monday.", feed:[1,-185], story:[.88,285] },
];
const row=(a,b,x="")=>`<div class="r ${x}"><span>${a}</span><span>${b}</span></div>`;
function html(a, k){
  const H=k==="feed"?1350:1920, [sc,y]=a[k], n=a.id.slice(0,2);
  const topY=k==="feed"?(n==="03"?48:64):272, size=a.size?.[k==="feed"?0:1];
  const bar=`<div class="bar"><img src="art/logo.png"><div><b>Strive Elite</b><i>At-home soccer training</i><i>iPhone app</i></div><p><b>Try 3 days free</b><i>then $29 a month. Cancel anytime.</i></p></div>`;
  const story=k==="story", inTop=story;
  const words=a.receipt?`<div class="rc"><h1>You paid for everything<br>but the plan.</h1><hr>${row("CLUB FEES","PAID")}${story?"":row("UNIFORM KIT","PAID")}${row("NEW CLEATS","PAID")}${row("NEW CLEATS, AGAIN","PAID")}${row("TOURNAMENT HOTEL","PAID")}${row("GAS","PAID")}${story?"":row("MORE GAS","PAID")}<hr>${row("A PLAN FOR THE<br>DAYS IN BETWEEN","NOT FOUND","miss")}${story?"":"<h3>Strive Elite: a new week of at-home training every Monday, built around your player.</h3>"}</div>${story?bar:""}`
   :`<div class="w ${a.cls||""}"><h1>${a.h}</h1><h2>${a.s}</h2>${inTop?bar:""}</div>`;
  const by=story?905:540, gd=story?128:136, one=story?210:230, gx=story?430:414, ball=(x,y,d,r)=>`<img src="art/ball.png" style="position:absolute;left:${x}px;top:${y}px;width:${d}px;height:${d}px;filter:drop-shadow(0 12px 12px #0009);transform:rotate(${r}deg)">`;
  const gap=gd+(story?14:18), gh=gap*4-(gap-gd);
  const x=a.math?ball(story?100:88,by+(gh-one)/2,one,0)+[...Array(16)].map((_,i)=>ball(gx+(i%4)*gap,by+(i>>2)*gap,gd,0)).join("")+`<div style="position:absolute;left:${gx-(story?62:52)}px;top:${by+30}px;width:4px;height:${gh-60}px;background:#fff8;border-radius:2px"></div>`:a.xray?`<svg class="x" viewBox="0 0 1080 1920" style="width:${1080*sc}px;left:${(1080-1080*sc)/2}px;top:${y}px"><g fill="none" stroke="#e0202b" stroke-width="7"><path d="M545 800V750H595M835 750H885V800M885 1060V1110H835M595 1110H545V1060"/></g><rect x="700" y="1092" width="236" height="56" fill="#e0202b"/><text x="818" y="1132" fill="#fff" font-family="Mono" font-size="34" text-anchor="middle">NOT GUILTY</text></svg>`:"";
  const aw=1080*sc, ah=aw*(n==="03"?2900/1530:n==="06"?2720/1536:2720/1530), ax=(1080-aw)/2;
  const tiles=a.bg?`<img class="bg soft" src="art/${n}.jpg">`:[-1,0,1].flatMap(i=>[-1,0,1].map(j=>`<img style="position:absolute;width:${aw+1}px;height:${ah+1}px;left:${ax+i*aw}px;top:${y+j*ah}px;transform:scale(${i?-1:1},${j?-1:1})" src="art/${n}.jpg">`)).join("");
  return `<!doctype html><meta charset=utf8><style>
@font-face{font-family:Anton;src:url(fonts/Anton-Regular.ttf)}@font-face{font-family:Bebas;src:url(fonts/BebasNeue-Regular.ttf)}@font-face{font-family:Mont;src:url(fonts/Montserrat-ExtraBold.ttf)}@font-face{font-family:Playfair;src:url(fonts/PlayfairDisplay-BoldItalic.ttf)}@font-face{font-family:Mono;src:url(fonts/mono.woff2)}@font-face{font-family:Pen;src:url(fonts/pen.woff2)}@font-face{font-family:Inter;src:url(fonts/Inter-SemiBold.ttf);font-weight:600}
*{margin:0;box-sizing:border-box;font-weight:400}body{width:1080px;height:${H}px;overflow:hidden;position:relative;background:${a.bg||"#000"}}
.bg{position:absolute;width:${1080*sc}px;left:${(1080-1080*sc)/2}px;top:${y}px}.x{position:absolute}
.w{position:absolute;left:0;right:0;top:${topY}px;padding:0 ${k==="feed"?44:65}px;text-align:center;color:${a.c}}
h1{font-family:${a.f};font-size:${size}px;line-height:${a.f==="Anton"?1.14:a.f==="Bebas"?.95:1.08};${a.up?"text-transform:uppercase;":""}letter-spacing:${a.f==="Mont"||a.f==="Mono"?"-.035em":"0"}}
h1{white-space:nowrap}em{font-style:normal;color:#ffe071}
.flip{transform:scaleY(-1)}.soft{-webkit-mask:linear-gradient(90deg,#0000,#000 8%,#000 92%,#0000)}
h2{font:600 36px/1.32 Inter;margin-top:26px;text-wrap:balance}
.paint{text-align:left;mix-blend-mode:multiply}.paint h1{line-height:1.1;opacity:.93}.paint h1{white-space:nowrap}em{font-style:normal;color:#ffe071}
.flip{transform:scaleY(-1)}.soft{-webkit-mask:linear-gradient(90deg,#0000,#000 8%,#000 92%,#0000)}
h2{font-size:${k==="feed"?40:39}px}
.bar{position:absolute;left:${k==="feed"?48:66}px;right:${k==="feed"?48:66}px;top:${k==="feed"?1350-40-136:1094}px;height:136px;border-radius:26px;background:#0d0d0d;color:#fff;display:flex;align-items:center;gap:20px;padding:0 30px 0 22px;text-align:left}
.w .bar{position:relative;left:0;right:0;top:0;margin-top:36px}
.bar img{width:78px;height:78px;border-radius:50%}.bar div{flex:1}.bar b{display:block;font:600 34px/1.15 Inter}.bar i{display:block;font:600 23px/1.35 Inter;color:#bdbdbd;font-style:normal}.bar p{text-align:right}.bar p b{color:#f0d48a;font-size:46px}
.rc{position:absolute;left:138px;right:138px;top:${k==="feed"?52:274}px;color:#1c1c1c;font-family:Mono;mix-blend-mode:multiply}
.rc h1{font:400 61px/1.12 Mono;letter-spacing:-.045em;text-align:center;white-space:nowrap}.rc hr{border:0;border-top:5px dashed #555;margin:32px 0 24px}
.r{display:flex;justify-content:space-between;align-items:flex-end;font-size:47px;line-height:${k==="feed"?1.72:1.7}}.miss{line-height:1.2;position:relative}.miss span:last-child{color:#d0141f}
.rc h3{font:400 31px/1.35 Mono;letter-spacing:-.03em;text-align:center;margin-top:34px;text-wrap:balance}.dk{position:absolute;inset:0;background:linear-gradient(#000c,#0008 ${k==="feed"?"32%":"40%"},#0000 ${k==="feed"?"44%":"52%"})}.ring{position:absolute;fill:none;stroke:#d0141f;stroke-width:8;stroke-linecap:round}
</style>${tiles}${a.dark?'<div class=dk></div>':''}${x}${words}${inTop?"":bar}`;
}
const pick=process.argv.slice(2); const b=await pw.chromium.launch();
for(const k of ["feed","story"]) mkdirSync(`${dir}/out/${k}`,{recursive:true});
await Promise.all(ads.filter(a=>!pick.length||pick.some(p=>a.id.startsWith(p))).flatMap(a=>["feed","story"].map(async k=>{
  const p=await b.newPage({viewport:{width:1080,height:k==="feed"?1350:1920},deviceScaleFactor:4/3}); const f=`${dir}/.${a.id}-${k}.html`; writeFileSync(f,html(a,k));
  await p.goto("file://"+f); await p.evaluate(()=>document.fonts.ready); if(k==="story"){ const bad=await p.evaluate(()=>[...document.querySelectorAll("h1,h2,.bar,.r")].flatMap(e=>{const g=document.createRange();g.selectNodeContents(e);const q=e.className==="bar"?e.getBoundingClientRect():g.getBoundingClientRect();return q.top+(e.tagName==="H1"?24:0)<269||q.bottom>1248||q.left<64||q.right>1016?[e.tagName+" "+[q.left,q.right,q.top,q.bottom].map(Math.round)]:[]})); if(bad.length) { console.error("OUTSIDE SAFE AREA",a.id,bad); process.exitCode=1; } }
  await p.screenshot({type:"jpeg",quality:95,path:`${dir}/out/${k}/${a.id}-${k==="feed"?"feed-4x5":"story-reel-9x16"}.jpg`}); await p.close(); require("fs").unlinkSync(f);
}))); await b.close();
