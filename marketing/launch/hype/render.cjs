(async()=>{
const { chromium } = require('playwright');
const [,, page, out, w='1080', h='1350'] = process.argv;
const b = await chromium.launch(); const p = await b.newPage({viewport:{width:+w,height:+h}});
await p.goto('file://'+process.cwd()+'/'+page); await p.evaluate(()=>document.fonts.ready); await p.waitForTimeout(300);
await p.screenshot({path:out}); await b.close();
})();
