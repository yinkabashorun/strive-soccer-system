// node render.mjs out-dir [inches-tall] : trophy.pdf (vector) and trophy-300dpi.png, sized 1 wide to 2 tall
// 16 is the design size; 32 gives the 16 x 32 in trophy (PDF scale 2, PNG 4800 x 9600 at 300 dpi)
import { createRequire } from "module"; const require = createRequire(import.meta.url); const { chromium } = require("playwright");
import path from "path";
const out = process.argv[2], tall = Number(process.argv[3] || 16), k = tall / 16;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 768, height: 1536 }, deviceScaleFactor: 3.125 * k });
await p.goto("file://" + path.resolve("trophy.html")); await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: out + "/trophy-300dpi.png" });
await p.pdf({ path: out + "/trophy.pdf", width: `${tall / 2}in`, height: `${tall}in`, scale: k, printBackground: true, preferCSSPageSize: false });
await b.close();
