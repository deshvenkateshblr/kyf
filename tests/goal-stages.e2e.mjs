// Goals page grouped as Define -> Allocate -> Track (and Achieved); only non-empty stages show.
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
const yr = new Date().getFullYear();
const G = (id, name, o) => Object.assign({ id, name, status: "ACTIVE", baseTargetINR: 500000, targetYear: yr + 6, inflationCategory: "CPI", priority: "IMPORTANT", icon: "🎯" }, o);
async function open(goals, holdings = [], w = 1200) {
  const p = await (await b.newContext({ viewport: { width: w, height: 900 } })).newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message));
  await p.goto(base + "/goals.html");
  await p.evaluate((s) => { localStorage.clear(); localStorage.setItem("kyf_user_goals", JSON.stringify(s.goals)); if (s.holdings.length) localStorage.setItem("kyf_user_holdings", JSON.stringify(s.holdings)); }, { goals, holdings });
  await p.goto(base + "/goals.html"); await p.waitForSelector("#goalList .goal-row", { timeout: 8000 }).catch(() => {});
  return p;
}
const stages = (p) => p.locator(".stage-group").evaluateAll((e) => e.map((x) => x.getAttribute("data-stage")));
const inStage = (p, s) => p.locator(`.stage-group[data-stage="${s}"] .row-name`).allTextContents();

// a goal at every stage
let p = await open([
  G("a", "Buy a bike", { baseTargetINR: 0 }),
  G("b", "Trip to Japan"),
  G("c", "Emergency fund", { manualSavedINR: 100000 }),
  G("d", "Old laptop", { status: "ACHIEVED", manualSavedINR: 50000 })]);
ok((await stages(p)).join() === "define,allocate,track", "open goals are grouped Define, Allocate, Track (achieved hidden in the Open view): " + (await stages(p)).join());
ok((await inStage(p, "define")).join() === "Buy a bike", "an unpriced goal is under Define");
ok((await inStage(p, "allocate")).join() === "Trip to Japan", "a priced goal with no money is under Allocate");
ok((await inStage(p, "track")).join() === "Emergency fund", "a funded goal is under Track");
ok((await p.locator(".stage-head h3").allTextContents()).join() === "Define,Allocate,Track", "stage headings read in order");
ok((await p.locator(".stage-n").allTextContents()).join() === "1,2,3", "stages are numbered 1-2-3");
ok((await p.locator('.stage-group[data-stage="allocate"] .stage-link').innerText()).startsWith("Add what you own") && await p.locator('.stage-link[href="portfolio.html"]').count() === 1, "Allocate offers 'Add what you own' when there are no holdings");
await p.click('.filter-pill[data-status="all"]');
ok((await stages(p)).join() === "define,allocate,track,done" && (await inStage(p, "done")).join() === "Old laptop", "All view adds an Achieved group");
await p.click('.filter-pill[data-status="achieved"]');
ok((await stages(p)).join() === "done", "Achieved view shows only Achieved");
await p.click('.filter-pill[data-status="open"]');
// moving between stages
await p.locator('.goal-row[data-id="a"] summary').click();
ok(await p.locator('.goal-row[data-id="a"] [data-action="number"]').count() === 1, "a Define goal still offers 'Add a number'");
ok(p.errs.length === 0, "no page errors: " + p.errs.join("|"));
await p.context().close();

// protection follows the same path (no special case): size it, allocate for it, then track the cover in place
p = await open([
  G("t1", "Term cover", { kind: "COVER", coverType: "TERM_LIFE", coverNeededINR: 0 }),
  G("t2", "Health cover", { kind: "COVER", coverType: "HEALTH", coverNeededINR: 1000000, coverInPlaceINR: 0 }),
  G("t3", "Car cover", { kind: "COVER", coverType: "VEHICLE", coverNeededINR: 1000000, coverInPlaceINR: 500000 })]);
ok((await stages(p)).join() === "define,allocate,track", "protection goals are grouped like any other: " + (await stages(p)).join());
await p.context().close();

// only stages with goals appear; a single goal shows a single group
p = await open([G("x", "Car")]);
ok((await stages(p)).join() === "allocate", "one priced, unfunded goal shows only Allocate");
await p.context().close();

// holdings present -> Allocate links to the assign flow
p = await open([G("x", "Car")], [{ id: "h", name: "FD", assetClass: "Bank FD", member: "Self", currentValue: 100000, allocations: [], instrumentMeta: {} }]);
ok(await p.locator('.stage-link[href="portfolio.html?assign=1"]').count() === 1 && (await p.locator(".stage-link").innerText()).startsWith("Give them money"), "with holdings, Allocate says 'Give them money' and opens the assign flow");
await p.context().close();

// holding allocated to the goal -> moves to Track
p = await open([G("x", "Car")], [{ id: "h", name: "FD", assetClass: "Bank FD", member: "Self", currentValue: 100000, allocations: [{ goalId: "x", percentage: 100 }], instrumentMeta: {} }]);
ok((await stages(p)).join() === "track", "a goal funded from Portfolio is under Track: " + (await stages(p)).join());
await p.context().close();

// layout
for (const w of [320, 390, 768, 1280]) {
  const q = await open([G("a", "Buy a bike", { baseTargetINR: 0 }), G("b", "Trip to Japan"), G("c", "Emergency fund", { manualSavedINR: 100000 })], [], w);
  const over = await q.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(over <= 0, `no sideways scroll at ${w}px (over by ${over})`);
  await q.context().close();
}
console.log(`goal-stages e2e: ${pass} passed, ${fail} failed`);
await b.close(); srv.close(); process.exit(fail ? 1 : 0);
