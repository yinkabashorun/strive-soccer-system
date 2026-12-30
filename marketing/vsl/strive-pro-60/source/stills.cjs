const { chromium } = require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:540,height:960},deviceScaleFactor:1});
await p.goto('file://'+__dirname+'/vsl.html');await p.waitForTimeout(800);
for(const t of [2.5,9.5,18.5,25.5,29.5,32.5,34.5,39,44.5,52.5,58,66]){await p.evaluate(t=>window.render(t),t);await p.waitForTimeout(250);await p.screenshot({path:__dirname+'/st_'+t+'.png'});}
await b.close();})();
