const { chromium } = require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1920,height:1080}});
await p.goto('file://'+process.cwd()+'/tvanim.html');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(300);
fs.mkdirSync('frames',{recursive:true});const fps=30,dur=+process.argv[2]||8;
for(let i=0;i<fps*dur;i++){await p.evaluate(s=>window.render(s),i/fps);await p.screenshot({path:`frames/o${String(i).padStart(4,'0')}.png`,omitBackground:true});}
await b.close();})();
