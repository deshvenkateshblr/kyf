// Visit counter (js/kyf-counter.js): off outside vividnova.com, page name only, respects Do Not Track / opt-out, no data in anything sent.
import { createRequire } from "module";
import http from "http"; import fs from "fs"; import path from "path";
const require = createRequire("/opt/npm-tools/node_modules/");
const { chromium } = require("playwright");
const root = path.resolve(new URL("..", import.meta.url).pathname);
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png" };
const srv = http.createServer((q, r) => {
  const p = path.join(root, decodeURIComponent(q.url.split("?")[0]).replace(/^\/$/, "/index.html"));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": mime[path.extname(p)] || "application/octet-stream" }); r.end(fs.readFileSync(p));
}).listen(0);
const base = `http://127.0.0.1:${srv.address().port}`;
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log("FAIL", m)); };
const b = await chromium.launch();

async function run(init, url, actions) {
  const ctx = await b.newContext({ viewport: { width: 1100, height: 800 }, acceptDownloads: true });
  const hits = [];
  await ctx.route("**/*.goatcounter.com/**", (route) => { hits.push(route.request().url()); route.fulfill({ status: 200, contentType: "image/gif", body: "GIF89a" }); });
  const page = await ctx.newPage();
  if (init) await page.addInitScript(init);
  await page.goto(base + "/" + url); await page.waitForTimeout(500);
  if (actions) { await actions(page); await page.waitForTimeout(400); }
  await ctx.close(); return hits;
}
const ON = "window.KYF_COUNTER_CODE = 'testsite'; window.KYF_COUNTER_ANYHOST = true;";

ok((await run("", "index.html")).length === 0, "sends nothing when not on the live site (local or preview copies)");
let h = await run(ON, "portfolio.html?assign=1#secret=ABC123");
ok(h.length === 1 && h[0].startsWith("https://testsite.goatcounter.com/count") && h[0].includes("p=%2Fportfolio.html") && !/assign|secret|ABC123/.test(h[0]), "one page view, the page name only (nothing after ? or #): " + h[0]);
ok((await run(ON + "Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'});", "index.html")).length === 0, "silent when the browser says Do Not Track");
ok((await run(ON + "Object.defineProperty(navigator,'globalPrivacyControl',{get:()=>true});", "index.html")).length === 0, "silent with Global Privacy Control");
ok((await run(ON + "localStorage.setItem('kyf_nocount','1');", "index.html")).length === 0, "silent after the person turns it off");

let stored;
await run(ON, "index.html", async (p) => { await p.click("#count-toggle"); stored = await p.evaluate(() => localStorage.getItem("kyf_nocount")); });
ok(stored === "1", "the home-page button turns counting off");
h = await run(ON + "localStorage.setItem('kyf_nocount','1');", "index.html", async (p) => {
  ok((await p.textContent("#count-toggle")).includes("Turn it on"), "the button offers to turn counting back on");
});

h = await run(ON, "index.html", async (p) => { await p.evaluate(() => document.querySelector('a.door-card[href="goals.html"]').addEventListener("click", (e) => e.preventDefault())); await p.click('a.door-card[href="goals.html"]'); });
ok(h.some((x) => x.includes("e=true") && x.includes("event%2Fdoor%2Fgoals")), "a door tap is counted by the page it leads to");

h = await run(ON, "portfolio.html", async (p) => {
  await p.evaluate(() => localStorage.setItem("kyf_user_holdings", JSON.stringify([{ id: "h1", name: "SECRETFUND", currentValue: 987654 }])));
  await p.evaluate(() => window.KYF_COUNT("file/save"));
});
ok(h.some((x) => x.includes("event%2Ffile%2Fsave")), "KYF_COUNT sends a named tap");
ok(!h.some((x) => /secretfund|987654/i.test(decodeURIComponent(x))), "no holding names or amounts appear in anything sent");

h = await run(ON, "index.html", async (p) => { await p.evaluate(() => window.KYF_COUNT("Bad Name!! with ₹ 5,00,000 amount")); });
ok(!h.some((x) => /%20|%E2|5%2C00/.test(x.split("&t=")[0].split("p=")[1] || "")), "event names are cleaned to plain lowercase words");

h = await run(ON, "portfolio.html", async (p) => { await p.evaluate(() => document.getElementById("navSaveDataBtn").click()); await p.click("#vault-name button[type=submit]"); });
ok(h.some((x) => x.includes("event%2Ffile%2Fsave")), "saving the .kyf file is counted (file/save)");

const sections = fs.readdirSync(root).filter((f) => f.endsWith(".html"));
ok(sections.every((f) => fs.readFileSync(path.join(root, f), "utf8").includes("js/kyf-counter.js?v=")), "every page loads the counter");

await b.close(); srv.close();
console.log(`counter e2e: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
