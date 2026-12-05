const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); fs.mkdirSync('out', { recursive: true });
  for (const [f, w, h] of [['post', 1080, 1350], ['story', 1080, 1920]]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await p.goto('file://' + path.resolve('teaser.html') + '?f=' + f); await p.waitForTimeout(600);
    await p.screenshot({ path: 'out/teaser-' + f + '.png' }); await p.close();
  }
  await b.close();
})();
