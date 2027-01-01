// Protection lives in Portfolio as policies you hold; old protection goals migrate; nothing leaks into net worth.
import { createRequire } from "module";
import http from "http"; import fs from "fs"; import path from "path"; import os from "os";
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
async function open(seed = {}, w = 1200) {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, acceptDownloads: true, timezoneId: "Asia/Calcutta" });
  const p = await ctx.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message));
  await p.goto(base + "/portfolio.html");
  await p.evaluate((s) => { localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); }, seed);
  await p.goto(base + "/portfolio.html"); await p.waitForSelector("#polList", { state: "attached" }); await p.waitForTimeout(600);
  return p;
}
const stored = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("kyf_policies_v1") || "[]"));
const iso = (d) => { const x = new Date(Date.now() + d * 864e5); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };

// ---------- empty ----------
let p = await open();
ok(await p.locator("#protectionSection").isVisible(), "Protection card is on the Portfolio page");
ok((await p.locator("#polNudge").innerText()).toLowerCase().replace(/\?/g, "").includes("term life or health"), "empty state says which essentials are missing");
ok(await p.locator(".pol-row").count() === 0, "no policies yet");
ok(await p.locator("#polOverlay.open").count() === 0, "drawer is closed");

// ---------- add ----------
await p.click("#polAddBtn");
ok(await p.locator("#polOverlay.open").count() === 1, "Add opens the drawer");
ok(await p.inputValue("#polType") === "TERM_LIFE", "first suggested type is the first missing essential");
ok((await p.locator("#polType option").allTextContents()).length === 6, "six policy types");
await p.fill("#polName", "HDFC Click 2 Protect"); await p.fill("#polCover", "10000000"); await p.fill("#polPremium", "18000"); await p.fill("#polRenewal", iso(20));
await p.click('#polForm button[type="submit"]');
ok(await p.locator("#polOverlay.open").count() === 0, "saving closes the drawer");
let st = await stored(p);
ok(st.length === 1 && st[0].type === "TERM_LIFE" && st[0].coverINR === 10000000 && st[0].annualPremiumINR === 18000 && st[0].renewalDate === iso(20), "policy is saved");
const row = p.locator(".pol-row").first();
ok((await row.innerText()).includes("HDFC Click 2 Protect") && (await row.innerText()).includes("₹1 Cr") && /Renews in 20 days/.test(await row.innerText()), "row shows name, cover and 'Renews in 20 days'");
ok((await p.locator("#polNudge").innerText()).toLowerCase().includes("health") && !(await p.locator("#polNudge").innerText()).toLowerCase().includes("term"), "nudge now asks only for health");
ok((await p.locator("#polSub").innerText()).includes("₹18,000 a year") && (await p.locator("#polSub").innerText()).includes("Not counted in net worth"), "summary line shows premiums and the net-worth note");

// add health, nudge disappears
await p.click("#polAddBtn"); ok(await p.inputValue("#polType") === "HEALTH", "next suggestion is Health");
await p.fill("#polName", "Star Health"); await p.fill("#polRenewal", iso(-5)); await p.click('#polForm button[type="submit"]');
ok(await p.locator("#polNudge").isHidden(), "no nudge once term and health are both held");
ok(/Renewal date passed/.test(await p.locator(".pol-row", { hasText: "Star Health" }).innerText()), "a past renewal date is flagged");

// ---------- edit / delete / cancel ----------
await p.locator(".pol-row", { hasText: "Star Health" }).click();
ok(await p.inputValue("#polName") === "Star Health" && !(await p.locator("#polDeleteBtn").isHidden()), "editing loads the policy and shows Delete");
await p.fill("#polName", "Star Health Family"); await p.fill("#polRenewal", iso(200)); await p.click('#polForm button[type="submit"]');
st = await stored(p);
ok(st.length === 2 && st.some((x) => x.name === "Star Health Family" && x.renewalDate === iso(200)), "edit updates in place, no duplicate");
await p.locator(".pol-row", { hasText: "Star Health" }).click(); await p.click("#polCancelBtn");
ok((await stored(p)).length === 2 && await p.locator("#polOverlay.open").count() === 0, "Cancel changes nothing");
await p.locator(".pol-row", { hasText: "Star Health" }).click(); await p.keyboard.press("Escape");
ok(await p.locator("#polOverlay.open").count() === 0, "Escape closes the drawer");
await p.click("#polAddBtn"); ok(await p.locator("#polDeleteBtn").isHidden(), "Delete is hidden when adding");
await p.click("#polCancelBtn");
await p.locator(".pol-row", { hasText: "Star Health" }).click(); await p.click("#polDeleteBtn");
ok((await stored(p)).length === 1 && await p.locator(".pol-row").count() === 1, "Delete removes the policy");
await p.reload(); await p.waitForSelector("#polList", { state: "attached" }); await p.waitForTimeout(500);
ok(await p.locator(".pol-row").count() === 1, "policies survive a reload");

// ---------- not in net worth ----------
const nw = async (q) => (await q.locator("#kpi-net-worth, .kpi-networth, [id*='net-worth']").first().innerText().catch(() => "")).trim();
const q2 = await open({ kyf_user_holdings: [{ id: "h", name: "FD", assetClass: "Bank FD", member: "Self", currentValue: 100000, allocations: [], instrumentMeta: {} }] });
const before = await nw(q2);
await q2.evaluate(() => localStorage.setItem("kyf_policies_v1", JSON.stringify([{ id: "z", type: "TERM_LIFE", name: "Big cover", coverINR: 50000000 }])));
await q2.reload(); await q2.waitForTimeout(800);
ok(before !== "" && before === await nw(q2), "adding a ₹5 Cr policy does not change net worth (" + before + ")");
ok(await q2.locator("#portfolio-treegrid").innerText().then((t) => !/Big cover/.test(t)), "policies do not appear in the holdings table");
await q2.context().close();

// ---------- term cover helper ----------
await p.click("#polHelper summary");
await p.fill("#termIncome", "2000000");
ok((await p.locator("#termResult").innerText()).includes("₹2 Cr to ₹3 Cr"), "rule of thumb shows 10-15x income");
await p.fill("#termLoans", "3000000"); await p.fill("#termExpenses", "600000"); await p.fill("#termYears", "10");
ok((await p.locator("#termResult").innerText()).includes("Needs-based"), "needs-based estimate appears");
ok((await p.locator("#termResult").innerText()).includes("already subtracted"), "held term cover is subtracted automatically");
await p.evaluate(() => localStorage.setItem("kyf_user_goals", JSON.stringify([{ id: "g", name: "Home", status: "ACTIVE", baseTargetINR: 4000000, targetYear: 2035, inflationCategory: "CPI" }])));
await p.reload(); await p.waitForSelector("#polList", { state: "attached" }); await p.waitForTimeout(600);
await p.click("#polHelper summary");
await p.click("#termGoalsBtn"); await p.waitForTimeout(400);
ok(await p.inputValue("#termGoals") === "4000000", "'Add up my open goals' fills in the goals total");

// ---------- migration of an old file ----------
const old = { app: "Know Your Finance", version: "3.0.0", fileType: "kyf-vault", data: { goals: [
  { id: "home", name: "Home", baseTargetINR: 5000000, targetYear: 2035, inflationCategory: "CPI", priority: "IMPORTANT", status: "ACTIVE" },
  { id: "t1", name: "Term life cover", kind: "COVER", templateId: "term_life", coverNeededINR: 20000000, coverInPlaceINR: 10000000, annualPremiumINR: 18000, priority: "ESSENTIAL", status: "ACTIVE" }] } };
const f = path.join(os.tmpdir(), "kyf-old-" + Date.now() + ".kyf"); fs.writeFileSync(f, JSON.stringify(old));
const m = await open();
await m.setInputFiles("#kyfFileInput", f); await m.waitForTimeout(1500); fs.unlinkSync(f);
ok(await m.locator(".pol-row", { hasText: "Term life cover" }).count() === 1, "opening an old file turns its protection goal into a policy");
ok((await m.evaluate(() => JSON.parse(localStorage.getItem("kyf_user_goals") || "[]"))).every((g) => g.kind !== "COVER"), "no protection goals are left in goals");
ok(m.errs.length === 0, "no errors while migrating: " + m.errs.join("|"));
await m.context().close();
// local data from before the change
const L = await open({ kyf_user_goals: [{ id: "t1", name: "Health cover", kind: "COVER", templateId: "health_cover", coverNeededINR: 1000000, coverInPlaceINR: 500000, annualPremiumINR: 12000, priority: "ESSENTIAL", status: "ACTIVE", baseTargetINR: 0, targetYear: 2030 }] });
await L.goto(base + "/goals.html"); await L.waitForTimeout(1200); await L.goto(base + "/portfolio.html"); await L.waitForTimeout(1000);
ok(await L.locator(".pol-row", { hasText: "Health cover" }).count() === 1, "protection goals already saved on this device migrate when Goals loads");
await L.context().close();

// ---------- a saved file carries policies ----------
const dl = p.waitForEvent("download", { timeout: 8000 }).catch(() => null);
await p.click("#navSaveDataBtn");
await p.click("#vault-name button[type=submit]");
const d = await dl; let saved = null;
if (d) { const f2 = path.join(os.tmpdir(), "kyf-pol-" + Date.now() + ".kyf"); await d.saveAs(f2); saved = JSON.parse(fs.readFileSync(f2, "utf8")); fs.unlinkSync(f2); }
ok(saved && Array.isArray(saved.data.policies) && saved.data.policies.length === 1, "Save writes policies into the .kyf file");

// ---------- layout ----------
for (const w of [320, 390, 768, 1280]) {
  const q = await open({ kyf_policies_v1: [{ id: "a", type: "TERM_LIFE", name: "A very long insurer and plan name that must wrap on a small screen", coverINR: 50000000, annualPremiumINR: 18000, renewalDate: iso(10) }] }, w);
  const over = await q.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(over <= 0, `no sideways scroll at ${w}px (over by ${over})`);
  await q.context().close();
}
ok(p.errs.length === 0, "no page errors: " + p.errs.join("|"));
console.log(`protection e2e: ${pass} passed, ${fail} failed`);
await b.close(); srv.close(); process.exit(fail ? 1 : 0);
