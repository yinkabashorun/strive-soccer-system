const { chromium } = require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
await p.goto('file://'+process.cwd()+'/flood.html');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(400);
const dur=await p.evaluate(()=>window.DUR);const fps=30;fs.mkdirSync('frames',{recursive:true});
for(let i=0;i<Math.round(dur*fps);i++){await p.evaluate(s=>window.render(s),i/fps);await p.screenshot({path:`frames/f${String(i).padStart(4,'0')}.png`});}
await b.close();console.log(dur)})();
