const { chromium } = require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:540,height:960}});
for(const q of ['','?app']){await p.goto('file://'+__dirname+'/vsl.html'+q);await p.waitForTimeout(800);
for(const t of [76,80.5]){await p.evaluate(t=>window.render(t),t);await p.waitForTimeout(250);await p.screenshot({path:__dirname+'/chk/q'+(q?'app':'web')+t+'.png'});}}
await b.close();})();
