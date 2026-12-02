const { chromium } = require('playwright');
const path = require('path');(async()=>{
const b = await chromium.launch(); const p = await b.newPage({viewport:{width:1080,height:1350},deviceScaleFactor:2});
await p.goto('file://'+path.resolve('slide.html')); await p.waitForTimeout(500);
await p.screenshot({path:'app-drop.png'}); await b.close();})();
