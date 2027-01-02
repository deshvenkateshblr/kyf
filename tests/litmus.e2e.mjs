// Litmus round trip on an iPhone-sized screen: advisor saves a call file, investor adds it, saves and reopens.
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
const errors = [];
async function phone(url) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: IPHONE, isMobile: true, hasTouch: true, acceptDownloads: true });
  await ctx.addInitScript(() => { window.LITMUS_SHARE_URL = ""; });   // never call the live worker
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  await page.goto(`${base}/${url}`);
  return page;
}
const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
async function save(page) {
  const wait = page.waitForEvent("download");
  await page.click("#litmusSave");
  const box = page.locator("#vault-name button[type=submit]"); // asked only the first time
  if (await box.isVisible()) await box.click();
  const d = await wait;
  return { name: d.suggestedFilename(), path: await d.path() };
}
const asFile = (f) => ({ name: f.name, mimeType: "application/octet-stream", buffer: fs.readFileSync(f.path) });

const cfp = await phone("litmus-advisor.html");
await cfp.fill("#advisorName", "Asha Planner");
ok(await cfp.isVisible(".disclaimer") && await cfp.locator("#advisorReg").count() === 0, "disclaimer shown, no registration field");
async function addCall(query, action = "buy") {
  await cfp.click(`[data-action=${action}]`);
  await cfp.fill("#instrument", query);
  await cfp.locator("#results .result").first().click();
  await cfp.click("#callForm button[type=submit]");
  await cfp.waitForTimeout(100);
}
for (const q of ["INFY", "AAPL", "parag parikh flexi", "RELIANCE"]) await addCall(q);
await addCall("TCS", "sell");
ok(await cfp.locator("#calls .call").count() === 5, "five calls added");
ok(await fits(cfp), "advisor page does not scroll sideways");
if (process.env.SHOTS) await cfp.screenshot({ path: `${process.env.SHOTS}/advisor.png`, fullPage: true });
ok(await cfp.getByRole("button", { name: "Delete" }).count() === 5, "unsaved calls can be deleted");
const callFile = await save(cfp);
ok(callFile.name.endsWith(".litmus"), "call file has .litmus: " + callFile.name);
await cfp.waitForTimeout(200);
ok(await cfp.getByRole("button", { name: "Delete" }).count() === 0, "saved calls are fixed");
await cfp.getByRole("button", { name: "Withdraw" }).first().click();
await cfp.waitForTimeout(100);
const changed = await save(cfp).catch(() => null);
ok(!!changed, "file with a withdrawal saves");

const me = await phone("litmus.html");
await me.setInputFiles("#callFileInput", asFile(callFile));
await me.waitForTimeout(200);
ok(await me.locator("#calls .call").count() === 5, "investor sees five calls");
ok((await me.textContent("#status")).includes("new source"), "new advisor flagged");
await me.setInputFiles("#callFileInput", asFile(callFile));
await me.waitForTimeout(200);
ok(await me.locator("#calls .call").count() === 5 && (await me.textContent("#status")).includes("Nothing new"), "same file adds nothing");
ok(await me.locator(".disclaimer").count() === 1, "investor sees the disclaimer");
ok(await fits(me), "investor page does not scroll sideways");
if (process.env.SHOTS) await me.screenshot({ path: `${process.env.SHOTS}/investor.png`, fullPage: true });
const mine = await save(me);
const other = await phone("litmus.html");
await other.setInputFiles("#litmusOpenInput", asFile(mine));
await other.waitForTimeout(300);
ok(await other.locator("#calls .call").count() === 5, "own file reopens");
await other.setInputFiles("#callFileInput", asFile(mine));
await other.waitForTimeout(200);
ok((await other.textContent("#status")).includes("Use Open"), "own file refused by Add calls");
await me.setInputFiles("#callFileInput", { name: "x.kyf", mimeType: "application/json", buffer: Buffer.from('{"fileType":"kyf-vault","data":{}}') });
await me.waitForTimeout(200);
ok((await me.textContent("#status")).includes("not a Litmus call file"), "KYF file refused");
// Copy on one phone, paste on another
const clip = ["clipboard-read", "clipboard-write"];
await cfp.context().grantPermissions(clip);
await cfp.click("#litmusCopy");
await cfp.waitForTimeout(200);
const sent = await cfp.evaluate(() => navigator.clipboard.readText());
ok(sent.includes("LITMUS1:") && sent.includes("from Asha Planner") && sent.includes("What to do:"), "message copied");
const third = await phone("litmus.html");
await third.context().grantPermissions(clip);
await third.evaluate((t) => navigator.clipboard.writeText(t), sent);
await third.click("#pasteCalls");
await third.waitForTimeout(300);
ok(await third.locator("#calls .call").count() === 5, "pasted calls added");
const fourth = await phone("litmus.html");   // clipboard not allowed: paste box appears
await fourth.evaluate(() => { navigator.clipboard.readText = () => Promise.reject(new Error("no")); });
await fourth.click("#pasteCalls");
await fourth.fill("#pasteBox", sent);
await fourth.click("#pasteForm button[type=submit]");
await fourth.waitForTimeout(300);
ok(await fourth.locator("#calls .call").count() === 5, "calls added from the paste box");
ok(await fits(fourth) && await fits(cfp), "no sideways scroll after paste and copy");
if (process.env.SHOTS) await third.screenshot({ path: `${process.env.SHOTS}/paste.png`, fullPage: true });
// With a link service: a short message, and a tapped link on another phone
const store = new Map();
const serve = async (route) => {
  const req = route.request();
  const cors = { "access-control-allow-origin": "*" };
  if (req.method() === "POST") { store.set("abcde12345", req.postData()); return route.fulfill({ headers: cors, json: { id: "abcde12345" } }); }
  const sealed = store.get(req.url().split("/").pop());
  return route.fulfill({ status: sealed ? 200 : 404, headers: cors, json: sealed ? { sealed } : {} });
};
const useService = async (page) => {
  await page.context().route("https://share.test/**", serve);
  await page.addInitScript(() => { window.LITMUS_SHARE_URL = "https://share.test"; });
  await page.reload();
};
await useService(cfp);
await cfp.click("#litmusCopy");
await cfp.waitForTimeout(500);
const short = await cfp.evaluate(() => navigator.clipboard.readText());
ok(short.includes("What to do:") && short.includes("#s=abcde12345.") && short.length < 500, "short message with instructions: " + short.length);
const fifth = await phone("litmus.html");
await useService(fifth);
await fifth.goto(`${base}/litmus.html#s=${short.split("#s=")[1]}`);
await fifth.reload();
await fifth.goto(`${base}/litmus.html`);
await fifth.evaluate((h) => { location.hash = h; }, "s=" + short.split("#s=")[1].trim());
await fifth.locator("#incomingAdd").waitFor({ state: "visible" });
ok(await fifth.locator("#calls .call").count() === 0, "nothing added before Add is tapped");
if (process.env.SHOTS) await fifth.screenshot({ path: `${process.env.SHOTS}/link.png`, fullPage: true });
await fifth.click("#incomingAdd");
await fifth.waitForTimeout(300);
ok(await fifth.locator("#calls .call").count() === 5, "calls added from the link");
// Investor status, kept across the same calls arriving again
const pickFirst = fifth.locator("#calls .status-pick select").first();
await pickFirst.selectOption("testing");
await fifth.waitForTimeout(150);
await fifth.locator("#calls .status-pick select").nth(1).selectOption("archived");
await fifth.waitForTimeout(150);
ok(await fifth.locator("#calls .call").count() === 4 && (await fifth.textContent("#archivedCount")) === "Archived (1)", "investor archives a call");
await fifth.reload();
await fifth.waitForTimeout(200);
ok(await fifth.locator("#calls .status-pick select").first().inputValue() === "testing", "status is kept");
if (process.env.SHOTS) await fifth.screenshot({ path: `${process.env.SHOTS}/status.png`, fullPage: true });
ok(await fits(fifth), "no sideways scroll with status");
// Advisor archives: the call leaves the shared message but stays on the page
await cfp.getByRole("button", { name: "Archive", exact: true }).first().click();
await cfp.waitForTimeout(200);
ok(await cfp.locator("#calls .call").count() === 4 && await cfp.locator("#archivedCalls .call").count() === 1, "advisor archives a call");
await cfp.click("#litmusCopy");
await cfp.waitForTimeout(500);
ok((await cfp.evaluate(() => navigator.clipboard.readText())).includes("4 calls from"), "only active calls shared");
await cfp.locator("#archived summary").click();
await cfp.getByRole("button", { name: "Restore" }).click();
await cfp.waitForTimeout(200);
ok(await cfp.locator("#calls .call").count() === 5, "restore works");
if (process.env.SHOTS) await cfp.screenshot({ path: `${process.env.SHOTS}/advisor.png`, fullPage: true });
ok(errors.length === 0, "no page errors: " + errors.join("; "));
await b.close(); srv.close();
console.log(`litmus e2e: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
