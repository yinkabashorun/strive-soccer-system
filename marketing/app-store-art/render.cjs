const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1320, height: 2868 }, deviceScaleFactor: 1 });
  fs.mkdirSync('out', { recursive: true });
  for (const f of fs.readdirSync('.').filter(f => /^\d\d\.html$/.test(f)).sort()) {
    await p.goto('file://' + path.resolve(f)); await p.waitForTimeout(400);
    await p.screenshot({ path: 'out/' + f.replace('.html', '.png') });
  }
  await b.close();
})();
