// Save and Open on the shared vault: name box, download, old files, ask before replacing, counting.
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

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
async function phone(url = "index.html", init) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: IPHONE, isMobile: true, hasTouch: true, acceptDownloads: true });
  const hits = [];
  await ctx.route("**/*.goatcounter.com/**", (r) => { hits.push(decodeURIComponent(r.request().url())); r.fulfill({ status: 200, contentType: "image/gif", body: "GIF89a" }); });
  const page = await ctx.newPage();
  page.errs = []; page.asked = []; page.alerts = []; page.answer = true; page.downloads = [];
  page.on("pageerror", (e) => page.errs.push(e.message));
  page.on("download", (d) => page.downloads.push(d.suggestedFilename()));
  page.on("dialog", async (d) => {
    if (d.type() === "confirm") { page.asked.push(d.message()); await (page.answer ? d.accept() : d.dismiss()); }
    else { page.alerts.push(d.message()); await d.accept(); }
  });
  await page.addInitScript("window.KYF_COUNTER_CODE='testsite'; window.KYF_COUNTER_ANYHOST=true;");
  if (init) await page.addInitScript(init);
  await page.goto(base + "/" + url); await page.waitForTimeout(600);
  return { page, ctx, hits };
}
const wait = (p) => p.waitForTimeout(600);
const today = new Date().toISOString().slice(0, 10);
const save = async (p) => { await p.click("#navSaveDataBtn"); await wait(p); };
const open = async (p, name, body) => { await p.setInputFiles("#kyfFileInput", { name, mimeType: "application/octet-stream", buffer: Buffer.from(typeof body === "string" ? body : JSON.stringify(body)) }); await wait(p); };
const goals = (p) => p.evaluate(async () => (await KYF_VAULT.getSection("goals")).map((g) => g.name));
const file = (name) => ({ app: "Know Your Finance", version: "2.0.0", fileType: "kyf-vault", data: { goals: [{ id: "g_" + name, name, targetYear: 2040, baseTargetINR: 100000 }], somethingNew: { keep: 1 } } });

// A first visit to any page has nothing to replace, so Open does not ask
for (const url of ["index.html", "portfolio.html", "goals.html", "cadence.html", "learn.html", "loans.html", "market-performance.html", "real-estate-calculator.html"]) {
  const { page, ctx } = await phone(url);
  await open(page, "first.kyf", file("First"));
  ok(page.asked.length === 0, url + ": no question on an empty browser " + page.asked);
  ok((await goals(page)).join() === "First", url + ": the file opened");
  ok(page.errs.length === 0, url + ": no page errors " + page.errs);
  ok(!(await page.getAttribute("#kyfFileInput", "accept")), url + ": no file-type filter on a phone");
  await ctx.close();
}

// Save: asks once, downloads, is counted
{
  const { page, ctx, hits } = await phone("goals.html");
  await open(page, "my-kyf-data-2026-03-01.kyf", file("Old"));
  await save(page);
  ok(await page.locator("#vault-name").count() === 1, "first Save asks for a name, even after an old default-named file");
  await page.click("#vault-name [data-cancel]"); await wait(page);
  ok(page.downloads.length === 0, "Cancel saves nothing");
  await save(page);
  await page.fill("#vault-name input", "Asha family");
  await page.click("#vault-name button[type=submit]"); await wait(page);
  ok(page.downloads[0] === `Asha-family-${today}.kyf`, "downloads under the name: " + page.downloads[0]);
  ok((await page.locator("body").innerText()).includes("Tap Download to keep"), "iPhone message");
  await save(page);
  ok(await page.locator("#vault-name").count() === 0 && page.downloads.length === 2, "later saves reuse the name");
  await page.goto(base + "/portfolio.html"); await wait(page);
  await save(page);
  ok(page.downloads.length === 3 && page.downloads[2] === page.downloads[0], "the name carries to other pages in the tab");

  // Ask before replacing
  page.answer = false;
  await open(page, "Ravi-2026-05-05.kyf", file("New"));
  ok(page.asked.length === 1 && (await goals(page)).join() === "Old", "No keeps the data");
  page.answer = true;
  const before = hits.filter((h) => h.includes("event/file/open")).length;
  await open(page, "Ravi-2026-05-05.kyf", file("New"));
  ok((await goals(page)).join() === "New", "Yes replaces it");
  await save(page);
  ok(page.downloads.at(-1) === `Ravi-${today}.kyf`, "an opened file keeps its name: " + page.downloads.at(-1));
  ok(hits.some((h) => h.includes("event/file/save")) && hits.filter((h) => h.includes("event/file/open")).length === before + 1, "Save and Open taps counted, a refused Open is not");
  ok(before === 1, "one count for the first Open only: " + before);

  // Data cleared: ask again
  await page.evaluate(() => KYF_PORTFOLIO_DATA.clearDatabase());
  await save(page);
  ok(await page.locator("#vault-name").count() === 1, "asks for the name again after the data is cleared");
  await page.click("#vault-name [data-cancel]");

  await open(page, "x.kyh", { app: "Know Your Health", fileType: "kyh-vault", data: { state: { a: 1 } } });
  ok(page.alerts.some((a) => a.includes("not a KYF file")), "another app's file is refused");
  await ctx.close();
}

// Start over: asks first, clears KYF only, and Open is in the phone's top bar
for (const width of [320, 390]) {
  const { page, ctx } = await phone("goals.html");
  await page.setViewportSize({ width, height: 780 });
  ok(await page.locator("#navOpenFileBtn").isVisible() && await page.locator("#navSaveDataBtn").isVisible(), width + ": Open and Save in the top bar");
  ok(await page.evaluate(() => document.documentElement.scrollWidth) <= width, width + ": nothing spills sideways");
  await open(page, "Ravi-2026-05-05.kyf", file("Mine"));
  await page.evaluate(() => { localStorage.setItem("kyh_state", "health"); localStorage.setItem("kyf_nocount", "1"); localStorage.setItem("kyf_learn_tips", "off"); });
  page.answer = false;
  await page.click("#kyf-start-over"); await wait(page);
  ok((await goals(page)).join() === "Mine", "No keeps the data");
  page.answer = true;
  await page.click("#kyf-start-over"); await page.waitForURL("**/index.html"); await wait(page);
  ok((await goals(page)).length === 0, "data is gone, also from the database");
  const left = await page.evaluate(() => ({ local: Object.keys(localStorage), session: Object.keys(sessionStorage) }));
  ok(left.local.includes("kyh_state") && left.local.includes("kyf_nocount"), "other apps' data and the no-count choice stay");
  ok(!left.local.includes("kyf_learn_tips") && !left.local.includes("kyf_user_goals") && !left.session.includes("_kyf_file_name"), "KYF keys are gone: " + JSON.stringify(left));
  ok(page.errs.length === 0, "no page errors " + page.errs);
  await ctx.close();
}

// Narrow and short iPhone screens: the home page fits, the menu reaches Start over, the name box is on screen
{
  const { page, ctx } = await phone("index.html");
  await page.setViewportSize({ width: 320, height: 520 }); await wait(page);
  const right = await page.evaluate(() => Math.max(...[...document.querySelectorAll(".hero-art, .hero h1, .file-pill")].map((e) => e.getBoundingClientRect().right)));
  ok(right <= 320, "home hero fits at 320px: " + right);
  await page.click("#kyfMenuBtn");
  await page.locator("#kyfMenuStartOver").scrollIntoViewIfNeeded();
  const box = await page.locator("#kyfMenuStartOver").boundingBox();
  ok(box && box.y >= 0 && box.y + box.height <= 520, "Start over in the menu can be reached: " + JSON.stringify(box));
  page.asked = []; page.answer = false;
  await page.click("#kyfMenuStartOver"); await wait(page);
  ok(page.asked.length === 1 && page.asked[0].startsWith("Start over?"), "menu Start over asks first");
  await page.click("#kyfMenuBtn");
  await save(page);
  const btn = await page.locator("#vault-name button[type=submit]").boundingBox();
  ok(btn && btn.y + btn.height < 360, "name box buttons sit in the top part of the screen: " + JSON.stringify(btn));
  await ctx.close();
}

// Oldest form of file: a bare list
{
  const { page, ctx } = await phone("goals.html");
  await open(page, "goals.json", [{ id: "g1", name: "Bare", targetYear: 2040, baseTargetINR: 5 }]);
  ok((await goals(page)).join() === "Bare", "a bare-list file still opens");
  await ctx.close();
}

// iPhone home screen app: share the file; closing the sheet is not a save
{
  const { page, ctx } = await phone("index.html", "Object.defineProperty(navigator,'standalone',{get:()=>true}); navigator.canShare=()=>true; navigator.share=async()=>{ throw new DOMException('no','AbortError') };");
  await save(page);
  await page.click("#vault-name button[type=submit]"); await wait(page);
  ok(page.downloads.length === 0 && (await page.locator("body").innerText()).includes("Not saved"), "closed share sheet says not saved");
  await ctx.close();
}

await b.close(); srv.close();
console.log(`shared-vault e2e: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
