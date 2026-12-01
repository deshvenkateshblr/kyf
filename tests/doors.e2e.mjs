// Home page: the six doors, the top bar, the anchors, and that every door lands on a working page.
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
const mk = async (w = 1280, h = 900) => { const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message)); p.on("requestfailed", (r) => p.errs.push("req " + r.url())); return p; };

// ---------- structure ----------
let p = await mk();
await p.goto(base + "/index.html");
const doors = await p.evaluate(() => [...document.querySelectorAll(".door-card")].map((d) => ({ tag: d.tagName, href: d.getAttribute("href"), h3: d.querySelector("h3")?.textContent.trim(), tag2: d.querySelector(".door-tag")?.textContent.trim(), pills: [...d.querySelectorAll(".door-pill")].map((a) => a.getAttribute("href")) })));
ok(doors.length === 6, "six doors");
ok(doors.every((d) => d.h3 && d.tag2), "every door has a headline and a tag");
ok(new Set(doors.map((d) => d.h3)).size === 6, "headlines are all different");
const want = { "goals.html": 1, "portfolio.html": 1, "market-performance.html": 1, "learn.html": 1, "cadence.html": 1 };
for (const h of Object.keys(want)) ok(doors.filter((d) => d.href === h).length === 1, "exactly one door opens " + h);
const big = doors.find((d) => d.tag === "DIV");
ok(big && big.pills.join() === "loans.html,real-estate-calculator.html", "the Big Decisions door offers Loans and Real estate as two links");
ok(!doors.some((d) => d.tag === "A" && d.pills.length), "no link nested inside a link");
ok(!/\sstyle="/.test(fs.readFileSync(path.join(root, "index.html"), "utf8")), "no inline style attributes in index.html");
ok(await p.locator("script:not([src])").count() === 0, "no inline scripts on Home");
ok((await p.title()).includes("KYF"), "page title");
ok(await p.locator("h1").count() === 1, "one h1");
ok(await p.locator(".hero-art .pyramid").count() === 1, "pyramid present");
ok((await p.locator(".file-pill").innerText()).includes(".kyf"), "one-file pill present");
ok(await p.locator("#trust .panel").count() === 2, "privacy and 'education, not advice' panels");
ok(await p.locator('img:not([alt])').count() === 0, "images have alt text");

// ---------- top bar ----------
const nav = await p.evaluate(() => [...document.querySelectorAll(".nav a, .nav button")].filter((e) => e.offsetParent).map((e) => e.textContent.trim().replace(/\s+/g, " ")));
for (const n of ["Goals", "Portfolio", "Cadence", "Markets"]) ok(nav.includes(n), "top bar has " + n);
ok(nav.some((t) => /Learn & tools/.test(t)), "top bar has Learn & tools");
ok(nav.some((t) => /Open/.test(t)) && nav.some((t) => /Save/.test(t)), "Open and Save are in the top bar");
await p.hover(".kyf-dd");
const dd = await p.evaluate(() => [...document.querySelectorAll(".kyf-dd-menu a")].map((a) => a.getAttribute("href")));
ok(["learn.html", "loans.html", "real-estate-calculator.html"].every((h) => dd.includes(h)), "Learn & tools menu lists learn, loans and real estate: " + dd.join());
ok(await p.locator("#navStart").count() === 0 || await p.locator("#navStart").isHidden(), "no stray 'Start' button left behind");

// ---------- hero and anchors ----------
await p.click("#heroStart");
await p.waitForTimeout(700);
const top = await p.evaluate(() => Math.round(document.getElementById("doors").getBoundingClientRect().top));
ok(top >= 0 && top < 200, "hero button scrolls the doors into view (top " + top + ")");
await p.goto(base + "/index.html");
await p.click('.hero a[href="#trust"]');
await p.waitForTimeout(700);
ok(await p.evaluate(() => document.getElementById("trust").getBoundingClientRect().top < 300), "'How your data stays private' scrolls to the privacy section");
for (const a of ["#doors", "#trust"]) ok(await p.locator(a).count() === 1, "anchor target exists " + a);
const bad = await p.evaluate(() => [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute("href")).filter((h) => h.length > 1 && !document.querySelector(h)));
ok(bad.length === 0, "every #link on Home has a target " + bad.join());
ok(p.errs.length === 0, "no errors on Home: " + p.errs.join("|"));

// ---------- every door opens a working page ----------
const targets = ["goals.html", "portfolio.html", "market-performance.html", "learn.html", "cadence.html", "loans.html", "real-estate-calculator.html"];
for (const t of targets) {
  const q = await mk();
  await q.goto(base + "/index.html");
  const sel = t === "loans.html" || t === "real-estate-calculator.html" ? `.door-pill[href="${t}"]` : `.door-card[href="${t}"]`;
  await q.scrollIntoViewIfNeeded?.call(q).catch(() => {});
  await q.locator(sel).scrollIntoViewIfNeeded(); await q.waitForTimeout(500);
  await q.click(sel);
  await q.waitForURL("**/" + t, { timeout: 8000 }).catch(() => {});
  await q.waitForTimeout(900);
  ok(new URL(q.url()).pathname.endsWith("/" + t), "door -> " + t);
  ok(await q.locator("h1").first().isVisible(), t + " shows a heading");
  ok(await q.locator(".nav").count() === 1, t + " keeps the top bar");
  ok(await q.locator(".nav a[href='index.html']").count() >= 1, t + " has a way back Home");
  ok(q.errs.length === 0, t + " loads without errors: " + q.errs.join("|"));
  await q.context().close();
}

// ---------- keyboard ----------
p = await mk();
await p.goto(base + "/index.html");
await p.locator("#doors").scrollIntoViewIfNeeded();
await p.locator(".door-card").first().focus();
ok(await p.evaluate(() => document.activeElement.classList.contains("door-card")), "doors can take keyboard focus");
const outline = await p.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== "none" || s.boxShadow !== "none"; });
ok(outline, "focused door shows a focus ring");
await p.keyboard.press("Enter"); await p.waitForURL("**/goals.html", { timeout: 6000 }).catch(() => {});
ok(p.url().endsWith("/goals.html"), "Enter on the first door opens Goals");

// ---------- layout at several widths ----------
for (const w of [320, 360, 390, 600, 768, 1024, 1280, 1600]) {
  const q = await mk(w, 900);
  await q.goto(base + "/index.html"); await q.waitForTimeout(500);
  await q.evaluate(() => document.querySelectorAll(".reveal").forEach((e) => e.classList.add("in")));
  const m = await q.evaluate(() => {
    const cs = [...document.querySelectorAll(".door-card")].map((d) => d.getBoundingClientRect());
    const cols = new Set(cs.map((r) => Math.round(r.left))).size;
    const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const clipped = [...document.querySelectorAll(".door-card")].some((d) => d.scrollWidth > d.clientWidth + 1);
    return { cols, over, clipped, maxW: Math.max(...cs.map((r) => r.width)), minW: Math.min(...cs.map((r) => r.width)) };
  });
  ok(m.over <= 0, `no sideways scroll at ${w}px (over by ${m.over})`);
  ok(!m.clipped, `no clipped door text at ${w}px`);
  const exp = w >= 1000 ? 3 : w >= 640 ? 2 : 1;
  ok(m.cols === exp, `${exp} column(s) of doors at ${w}px (got ${m.cols})`);
  ok(m.maxW - m.minW < 2, `doors are the same width at ${w}px`);
  await q.context().close();
}

// ---------- small-screen menu ----------
p = await mk(390, 844);
await p.goto(base + "/index.html"); await p.waitForTimeout(500);
const menuBtn = p.locator(".kyf-menu-btn");
ok(await menuBtn.isVisible(), "phone shows the menu button");
await menuBtn.click(); await p.waitForTimeout(300);
const links = await p.evaluate(() => [...document.querySelectorAll(".kyf-drawer a, .kyf-menu a, #kyfDrawer a, nav a")].filter((a) => a.offsetParent).map((a) => a.getAttribute("href")));
for (const h of ["goals.html", "portfolio.html", "cadence.html", "market-performance.html"]) ok(links.includes(h), "phone menu has " + h);
ok(p.errs.length === 0, "no errors on a phone: " + p.errs.join("|"));

// ---------- overdue note ----------
p = await mk();
await p.goto(base + "/index.html");
ok(await p.locator("#overdueNote").isHidden(), "no overdue note when there is nothing overdue");
await p.evaluate(() => localStorage.setItem("kyf_cadence_v3", JSON.stringify([
  { id: "a", title: "Renew health cover", status: "open", dueDate: "2020-01-05" },
  { id: "b", title: "Review SIPs", status: "open", dueDate: "2020-02-01" },
  { id: "c", title: "Future", status: "open", dueDate: "2099-01-01" },
  { id: "d", title: "Done long ago", status: "done", dueDate: "2020-01-01" },
  { id: "e", title: "No date", status: "open", dueDate: "" }])));
await p.reload();
const note = await p.locator("#overdueNote").innerText();
ok(/2 things need a look/.test(note) && note.includes("Renew health cover"), "note counts only open, dated, past-due tasks: " + note);
ok(!note.includes("Future") && !note.includes("Done long ago"), "future and done tasks are not listed");
await p.click("#overdueNote a"); await p.waitForURL("**/cadence.html").catch(() => {});
ok(p.url().endsWith("/cadence.html"), "note links to Cadence");
await p.evaluate(() => localStorage.setItem("kyf_cadence_v3", JSON.stringify([{ id: "a", title: "One", status: "open", dueDate: "2020-01-05" }])));
await p.goto(base + "/index.html");
ok(/1 thing needs a look/.test(await p.locator("#overdueNote").innerText()), "singular wording for one task");
await p.evaluate(() => localStorage.setItem("kyf_cadence_v3", "not json"));
await p.goto(base + "/index.html");
ok(await p.locator("#overdueNote").isHidden() && p.errs.length === 0, "corrupt cadence data does not break Home");

// ---------- returning visitor keeps the doors ----------
await p.evaluate(() => { localStorage.clear(); localStorage.setItem("kyf_user_goals", JSON.stringify([{ id: "g", name: "Home", status: "ACTIVE", baseTargetINR: 5000000, targetYear: 2035 }])); localStorage.setItem("kyf_user_holdings", JSON.stringify([{ id: "h", name: "FD", assetClass: "Bank FD", currentValue: 1000, allocations: [] }])); });
await p.goto(base + "/index.html");
ok(await p.locator(".door-card").count() === 6 && await p.locator("#journeyStrip").count() === 0, "saved data does not change the doors");

console.log(`doors e2e: ${pass} passed, ${fail} failed`);
await b.close(); srv.close(); process.exit(fail ? 1 : 0);
