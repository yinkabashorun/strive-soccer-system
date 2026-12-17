// node render.mjs out-dir : sign.pdf (vector, 12 x 18 in) and sign-300dpi.png (3600 x 5400)
import { createRequire } from "module"; const require = createRequire(import.meta.url); const { chromium } = require("playwright");
import path from "path";
const out = process.argv[2];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 800, height: 1200 }, deviceScaleFactor: 4.5 });
await p.goto("file://" + path.resolve("sign.html")); await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: out + "/sign-300dpi.png" });
await p.pdf({ path: out + "/sign.pdf", width: "12in", height: "18in", scale: 1.44, printBackground: true });
await b.close();
