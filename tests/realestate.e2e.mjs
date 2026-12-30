// Real estate calculator: a "builder's quote" is only ever the rate the person typed.
import { createRequire } from "module";
import http from "http"; import fs from "fs"; import path from "path";
const require = createRequire("/opt/npm-tools/node_modules/");
const { chromium } = require("playwright");
const root = path.resolve(new URL("..", import.meta.url).pathname);
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const srv = http.createServer((q, r) => {
  const p = path.join(root, decodeURIComponent(q.url.split("?")[0]));
  if (!fs.existsSync(p)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": mime[path.extname(p)] || "application/octet-stream" }); r.end(fs.readFileSync(p));
}).listen(0);
const url = `http://127.0.0.1:${srv.address().port}/real-estate-calculator.html`;
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log("FAIL", m)); };
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 390, height: 800 } });
const errors = []; page.on("pageerror", (e) => errors.push(e.message));
const text = (id) => page.locator("#" + id).innerText();

await page.goto(url);
ok((await text("reCalcBrokerRate")) === "—", "no quote is shown until one is typed");
ok(!/quotes|premium/i.test(await text("reCalcInsightText")), "no claim about a builder without a quote");
await page.fill("#reCalcQuote", "8000");
ok(/10,800 per carpet/.test(await text("reCalcBrokerSub")), "super built-up quote converts to carpet rate");
ok(/11,556/.test(await text("reCalcInsightText")), "all-in cost per usable sq ft");
ok(/below/.test(await text("reCalcInsightText")), "compared with the city benchmark");
await page.selectOption("#reCalcBasis", "carpet");
ok(/8,560/.test(await text("reCalcInsightText")), "a carpet-area quote is not loaded again");
await page.goto(url + "?carpet=1000&loading=35&quote=8000");
ok(/11,556/.test(await text("reCalcInsightText")), "the guide's link opens its worked example");
ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no horizontal scroll on a phone");
ok(errors.length === 0, "no page errors: " + errors.join("; "));
await b.close(); srv.close();
console.log(`realestate e2e: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
