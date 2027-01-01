// The "ugly" ads: phone photos and a phone note. node ugly/ugly.mjs -> ../out/feed and ../out/story, same sizes and safe area as ads.mjs.
import { createRequire } from "module"; import { writeFileSync, unlinkSync } from "fs"; import { fileURLToPath } from "url"; import path from "path";
const require = createRequire(import.meta.url); let pw; try { pw = require("playwright"); } catch { pw = require("/opt/node22/lib/node_modules/playwright"); }
const dir = path.dirname(fileURLToPath(import.meta.url));
// story: [zoom, y shift, x shift] of the photo. own: story has its own photo (NN-story.jpg). feed: how far the 9:16 photo moves up for 4:5. tag: where the plain label sits (feed, story).
const ads = [
  { id:"12-ugly-notebook", feed:-405, story:[1.095,-130], tag:[1200,272] },
  { id:"13-ugly-cardboard", feed:-250, story:[1.095,-178], tag:[1130,1105] },
  { id:"14-ugly-whiteboard", line:"Turn days off into an advantage", feed:-410, story:[1.095,-110], tag:[1196,272] },
  { id:"15-ugly-sticky", feed:-250, story:[1.095,-178], tag:[60,282] },
  { id:"01-ugly-cleats", feed:-250, story:[1.095,-178], tag:[1130,1105] },
  { id:"02-ugly-lost", line:"The ultimate first touch course", feed:-250, story:[1,-112], tag:[1130,1110] },
  { id:"03-ugly-garage", feed:-250, story:[1.095,-178], tag:[1130,1105] },
  { id:"06-ugly-lunch", feed:-250, story:[1.095,-178], tag:[1130,1105] },
  { id:"07-ugly-free", feed:-250, story:[1,-112], tag:[1130,1110] },
  { id:"08-ugly-couch", line:"The app that gets players off the couch", feed:-250, story:[1.095,-178], tag:[1130,1105] },
  { id:"10-ugly-sunday", line:"Live calls with pros and D1 standouts", feed:-250, story:[1.095,-178], tag:[1130,1105] },
  { id:"05-ugly-receipt", line:"Don’t worry, we’ll fix it.", feed:-350, story:[1.4,-195,68], own:1, tag:[1130,1100] },
  { id:"16-ugly-note", note:1 },
  { id:"17-ugly-snow", line:"Try the ultimate at-home training free", feed:-322, story:[1.095,-90], tag:[24,276] },
  { id:"19-ugly-goals", line:"Here’s the actual plan to do it", feed:-250, story:[1.095,-182], tag:[900,1080] },
  { id:"22-ugly-mirror", line:"Here’s the actual plan to do it", feed:-250, story:[1.095,-182], tag:[1050,1140] },
  { id:"20-ugly-trash", line:"Score with both feet in 2027", feed:-330, story:[1.095,-110], tag:[960,1140] },
  { id:"21-ugly-party", line:"This is the year it gets fixed", feed:-330, story:[1.095,-110], tag:[1130,300] },
];
const html=(a,k)=>{ const s=k==="story", H=s?1920:1350;
  const note=`<div class=n style="padding-top:${s?285:150}px"><h1>What soccer training costs</h1>
  <p>1 private session with me<br><b>$100</b></p><p>16 sessions in my app,<br>built around your player<br><b>$29 a month</b></p>
  <p>You do the math.</p><p>First 3 days are free.</p></div>`;
  return `<!doctype html><meta charset=utf8><style>@font-face{font-family:I;src:url(../fonts/Inter-SemiBold.ttf);font-weight:600}@font-face{font-family:R;src:url(../fonts/Inter-Regular.ttf)}
  *{margin:0;box-sizing:border-box}body{width:1080px;height:${H}px;overflow:hidden;position:relative;background:#fff}
  .b{position:absolute;width:${s&&a.story?1080*a.story[0]:1080}px;left:${s&&a.story?-540*(a.story[0]-1)+(a.story[2]||0):0}px;top:${s?a.story?.[1]:a.feed}px}.t{position:absolute;left:0;right:0;top:${a.tag?.[s?1:0]}px;text-align:center}
  .t span{display:inline-block;background:#fff;color:#111;font:600 46px/1.25 I;padding:14px 26px;border-radius:14px}
  .n{padding-left:84px;padding-right:84px;text-align:center;color:#1c1c1e;font:400 ${s?58:62}px/1.36 R,I}.n p{margin-top:${s?52:68}px}.n b{font:600 ${s?92:104}px/1.2 I}.d{font-size:30px;color:#8e8e93;text-align:center;margin:0 0 18px!important}h1{font:600 66px/1.2 I}</style>
  ${a.note?note:`${s&&a.story[0]===1?`<img class=b style="top:${a.story[1]+1919}px;transform:scaleY(-1)" src="${a.id.slice(0,2)}.jpg">`:""}<img class=b src="${a.id.slice(0,2)}${s&&a.own?"-story":""}.jpg"><div class=t><span>${a.line||"At-home soccer training on video"}</span></div>`}`; };
const pick=process.argv.slice(2), b=await pw.chromium.launch();
await Promise.all(ads.filter(a=>!pick.length||pick.some(p=>a.id.startsWith(p))).flatMap(a=>["feed","story"].map(async k=>{
  const p=await b.newPage({viewport:{width:1080,height:k==="feed"?1350:1920},deviceScaleFactor:4/3}), f=`${dir}/.${a.id}-${k}.html`; writeFileSync(f,html(a,k));
  await p.goto("file://"+f); await p.evaluate(()=>document.fonts.ready);
  if(k==="story"){ const bad=await p.evaluate(()=>[...document.querySelectorAll("h1,.n p,.t span")].map(e=>e.getBoundingClientRect()).filter(q=>q.top<269||q.bottom>1248).length); if(bad){ console.error("OUTSIDE SAFE AREA",a.id,bad); process.exitCode=1; } }
  await p.screenshot({type:"jpeg",quality:93,path:`${dir}/../out/${k}/${a.id}-${k==="feed"?"feed-4x5":"story-reel-9x16"}.jpg`}); await p.close(); unlinkSync(f);
}))); await b.close();
