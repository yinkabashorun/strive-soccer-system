// node render.mjs out-dir : trophy.pdf (vector, 8 x 16 in) and trophy-300dpi.png (2400 x 4800)
import { createRequire } from "module"; const require = createRequire(import.meta.url); const { chromium } = require("playwright");
import path from "path";
const out = process.argv[2];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 768, height: 1536 }, deviceScaleFactor: 3.125 });
await p.goto("file://" + path.resolve("trophy.html")); await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: out + "/trophy-300dpi.png" });
await p.pdf({ path: out + "/trophy.pdf", width: "8in", height: "16in", printBackground: true });
await b.close();
