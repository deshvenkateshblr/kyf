// Cadence (Money Discipline): checklist, task bucket, goal steps, edit drawer, persistence, files.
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
const iso = (d) => { const x = new Date(Date.now() + d * 864e5); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
async function fresh(w = 1200, seed) {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, acceptDownloads: true, timezoneId: "Asia/Calcutta" });
  const p = await ctx.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message));
  await p.goto(base + "/cadence.html");
  if (seed) { await p.evaluate((s) => { localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); }, seed); }
  await p.goto(base + "/cadence.html"); await p.waitForSelector("#checklistHost");
  return p;
}
const stored = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("kyf_cadence_v3") || "[]"));
const rows = (p, sel = "#checklistHost") => p.locator(sel + " .todo-row");
const goal = { id: "g1", name: "Child's education", status: "ACTIVE", baseTargetINR: 2000000, targetYear: 2035, inflationCategory: "EDUCATION", priority: "HIGH", icon: "🎓" };

// ---------- empty start ----------
let p = await fresh();
ok(await p.locator("#checklistHost .empty-card").isVisible(), "a new visitor sees an empty checklist, not a pre-filled one");
ok((await p.textContent("#tabCountChecklist")).trim() === "0", "checklist count is 0");
ok(await p.locator("#tabBtnGoals").isHidden(), "Goal Steps tab is hidden when there are no goals");
ok(await p.locator("#qaToggleOpts").getAttribute("aria-expanded") === "false" && await p.locator("#qaOpts").isHidden(), "options start collapsed");
ok(await p.locator("[style]").count() === 0, "no inline styles on Cadence");

// ---------- quick add ----------
await p.fill("#qaTitle", "   ");
await p.click("#quickAddForm .btn-primary");
ok(await rows(p).count() === 0, "a blank title adds nothing");
await p.fill("#qaTitle", "Check health insurance renewal");
await p.click("#quickAddForm .btn-primary");
ok(await rows(p).count() === 1 && (await rows(p).first().innerText()).includes("Check health insurance renewal"), "typed task is added");
ok(await p.inputValue("#qaTitle") === "", "title box is cleared after adding");
ok((await p.textContent("#tabCountChecklist")).trim() === "1", "count goes to 1");
let st = await stored(p);
ok(st.length === 1 && st[0].status === "open" && st[0].custom === true, "saved to the device as an open custom task");
await p.reload(); await p.waitForSelector("#checklistHost");
ok(await rows(p).count() === 1, "task survives a reload");

// options: due date, repeat, tool
await p.click("#qaToggleOpts");
ok(await p.locator("#qaOpts").isVisible() && await p.locator("#qaToggleOpts").getAttribute("aria-expanded") === "true", "Options opens");
await p.fill("#qaTitle", "Pay property tax");
await p.fill("#qaDueDate", iso(5));
await p.selectOption("#qaRepeat", "yearly");
await p.selectOption("#qaTool", "loans.html");
await p.click("#quickAddForm .btn-primary");
ok(await p.locator("#qaOpts").isHidden(), "options close after adding");
const t2 = (await stored(p)).find((t) => t.title === "Pay property tax");
ok(t2 && t2.dueDate === iso(5) && t2.repeat === "yearly" && t2.tool === "loans.html", "due date, repeat and tool are saved");
const row2 = rows(p).filter({ hasText: "Pay property tax" });
ok((await row2.innerText()).includes("Yearly") && (await row2.innerText()).includes("In 5d"), "row shows repeat and 'In 5d'");
ok(await row2.locator('a.tool[href="loans.html"]').count() === 1, "row links to the Loans tool");
ok((await rows(p).first().innerText()).includes("Pay property tax"), "soonest-due task is listed first (undated last)");
ok(await p.inputValue("#qaRepeat") === "none" && await p.inputValue("#qaTool") === "" && await p.inputValue("#qaDueDate") === "", "form resets after adding");

// overdue + today labels, ordering
await p.fill("#qaTitle", "Late thing"); await p.click("#qaToggleOpts"); await p.fill("#qaDueDate", iso(-3)); await p.click("#quickAddForm .btn-primary");
await p.fill("#qaTitle", "Today thing"); await p.click("#qaToggleOpts"); await p.fill("#qaDueDate", iso(0)); await p.click("#quickAddForm .btn-primary");
const order = await rows(p).evaluateAll((r) => r.map((x) => x.querySelector(".todo-title").textContent));
ok(order.join("|") === "Late thing|Today thing|Pay property tax|Check health insurance renewal", "ordered overdue, today, soon, undated: " + order.join("|"));
ok((await rows(p).first().innerText()).includes("Overdue"), "overdue is labelled");
ok((await rows(p).nth(1).innerText()).includes("Today"), "today is labelled");
ok((await p.locator("#cadSummary").innerText()).includes("3 due soon"), "summary counts what is due within 14 days: " + await p.locator("#cadSummary").innerText());

// markup is escaped
await p.fill("#qaTitle", '<img src=x onerror="window.__x=1"> & "q"'); await p.click("#quickAddForm .btn-primary");
await p.waitForTimeout(200);
ok(await p.evaluate(() => window.__x) === undefined && await p.locator("#checklistHost img").count() === 0, "task titles cannot inject HTML");

// ---------- ticking ----------
await rows(p).filter({ hasText: "Check health insurance renewal" }).locator('[data-action="toggle"]').click();
let done = rows(p).filter({ hasText: "Check health insurance renewal" });
ok(await done.evaluate((e) => e.classList.contains("is-done")) && (await p.locator("#checklistHost .list-divider").textContent()).includes("Completed (1)"), "a one-time task moves to Completed");
await done.locator('[data-action="toggle"]').click();
ok(!(await rows(p).filter({ hasText: "Check health insurance renewal" }).evaluate((e) => e.classList.contains("is-done"))), "un-ticking puts it back");
// recurring: stays open, date moves a year on
const before = (await stored(p)).find((t) => t.title === "Pay property tax");
await rows(p).filter({ hasText: "Pay property tax" }).locator('[data-action="toggle"]').click();
const after = (await stored(p)).find((t) => t.title === "Pay property tax");
const want = new Date(before.dueDate + "T00:00:00"); want.setFullYear(want.getFullYear() + 1);
const wantISO = `${want.getFullYear()}-${String(want.getMonth() + 1).padStart(2, "0")}-${String(want.getDate()).padStart(2, "0")}`;
ok(after.status === "open" && after.dueDate === wantISO && !!after.doneAt, "a yearly task stays open and moves to next year: " + before.dueDate + " -> " + after.dueDate);

// ---------- edit drawer ----------
const target = rows(p).filter({ hasText: "Late thing" });
await target.locator('[data-action="edit"]').click();
ok(await p.locator("#editDrawerOverlay.open").count() === 1 && await p.inputValue("#editTitle") === "Late thing", "edit opens with the task's title");
await p.click("#cancelEditBtn");
ok(await p.locator("#editDrawerOverlay.open").count() === 0, "Cancel closes the drawer");
await target.locator('[data-action="edit"]').click();
await p.click("#editDrawerOverlay", { position: { x: 5, y: 5 } });
ok(await p.locator("#editDrawerOverlay.open").count() === 0, "clicking outside closes the drawer");
await target.locator('[data-action="edit"]').click();
await p.fill("#editTitle", "Late thing (renamed)"); await p.fill("#editDueDate", iso(30)); await p.selectOption("#editRepeat", "monthly"); await p.selectOption("#editTool", "portfolio.html"); await p.fill("#editNote", "call the agent");
await p.click('#editTaskForm button[type="submit"]');
const ed = (await stored(p)).find((t) => t.title === "Late thing (renamed)");
ok(ed && ed.dueDate === iso(30) && ed.repeat === "monthly" && ed.tool === "portfolio.html" && ed.note === "call the agent", "edits are saved");
const er = rows(p).filter({ hasText: "Late thing (renamed)" });
ok((await er.innerText()).includes("call the agent") && (await er.innerText()).includes("Monthly") && await er.locator('a[href="portfolio.html"]').count() === 1, "edited row shows note, repeat and tool");
await er.locator('[data-action="edit"]').click(); await p.fill("#editTitle", "   "); await p.click('#editTaskForm button[type="submit"]');
ok((await stored(p)).some((t) => t.title === "Late thing (renamed)"), "blank title on edit keeps the old title");
await er.locator('[data-action="edit"]').click(); await p.click("#deleteEditTaskBtn");
ok(!(await stored(p)).some((t) => t.title === "Late thing (renamed)") && await rows(p).filter({ hasText: "Late thing" }).count() === 0, "delete removes the task");

// ---------- bills and budget summary tasks ----------
{
  const B = await fresh();
  await B.click('.cad-tab[data-tab="bucket"]');
  ok((await B.locator("#bucketCats .cat-pill").allTextContents()).map((x) => x.trim()).includes("Bills & Budget"), "Ideas has a 'Bills & Budget' filter");
  await B.click('#bucketCats [data-cat="Bills & Budget"]');
  ok(await B.locator(".bucket-card").count() === 2, "two summary tasks: bills and budget");
  await B.locator(".bucket-card", { hasText: "Pay and check your bills" }).locator(".btn-bucket").click();
  await B.locator(".bucket-card", { hasText: "Monthly budget check-in" }).locator(".btn-bucket").click();
  const bt2 = await stored(B);
  const bills = bt2.find((t) => t.bucketId === "bk-bills"), bud = bt2.find((t) => t.bucketId === "bk-budget");
  ok(bills && bills.repeat === "monthly" && /rent|credit card|utilit/i.test(bills.note), "bills task repeats monthly and names rent, cards and utilities");
  ok(bud && bud.repeat === "monthly" && /spent|saved/i.test(bud.note) && /quarterly/i.test(bud.note), "budget task repeats monthly and looks at spending and saving, with quarterly as an option");
  await B.click('.cad-tab[data-tab="checklist"]');
  const brow = B.locator("#checklistHost .todo-row", { hasText: "Monthly budget check-in" });
  await brow.locator('[data-action="edit"]').click(); await B.selectOption("#editRepeat", "quarterly"); await B.click('#editTaskForm button[type="submit"]');
  ok((await stored(B)).find((t) => t.bucketId === "bk-budget").repeat === "quarterly", "the budget task can be switched to quarterly");
  await B.context().close();
}

// ---------- policy renewals become ideas ----------
{
  const R = await fresh(1200, { kyf_policies_v1: [
    { id: "p1", type: "HEALTH", name: "Star Health", coverINR: 1000000, renewalDate: iso(12) },
    { id: "p2", type: "TERM_LIFE", name: "HDFC Term", coverINR: 10000000, renewalDate: iso(-4) },
    { id: "p3", type: "VEHICLE", name: "Car policy", renewalDate: iso(200) },
    { id: "p4", type: "HOME", name: "No date" }] });
  const first = await R.locator(".idea-card h3").innerText();
  ok(first === "Renew HDFC Term", "the policy whose renewal date has passed comes first: " + first);
  ok((await R.locator(".idea-card p:not(.idea-label)").innerText()).includes("Renewal date passed"), "the note says the date passed");
  await R.click('.idea-card [data-idea="add"]');
  const rt = (await stored(R)).find((t) => t.id === "renew_p2");
  ok(rt && rt.repeat === "yearly" && rt.dueDate === iso(-4) && rt.tool === "portfolio.html", "tracking creates a yearly renewal task due on the renewal date");
  ok((await R.locator(".idea-card h3").innerText()) === "Renew Star Health", "next is the policy renewing in 12 days");
  await R.click('.idea-card [data-idea="skip"]');
  const after = await R.locator(".idea-card h3").innerText();
  ok(after !== "Renew Car policy" && after !== "Renew No date", "policies renewing in 200 days or with no date are not offered yet: " + after);
  await R.click('.cad-tab[data-tab="bucket"]');
  ok(!(await R.locator("#bucketCats .cat-pill").allTextContents()).map((x) => x.trim()).includes("Your policies"), "'Your policies' filter hides when nothing is due to renew");
  await R.context().close();
}

// ---------- one idea at a time ----------
const I = await fresh();
ok(await I.locator(".idea-card").count() === 1 && (await I.locator(".idea-label").innerText()).toLowerCase().includes("want to track this?"), "a new visitor is offered one idea, labelled 'Want to track this?'");
ok((await I.locator(".idea-card h3").innerText()) === "Set your first goal", "a new profile with no goals is first asked to set a goal");
await I.click('.idea-card [data-idea="skip"]');
ok((await I.locator(".idea-card h3").innerText()) === "Add what you own", "then to add what they own");
await I.click('.idea-card [data-idea="skip"]');
ok((await I.locator(".idea-card h3").innerText()) === "Pay and check your bills", "then the bills summary task");
await I.click('.idea-card [data-idea="skip"]');
ok((await I.locator(".idea-card h3").innerText()) === "Monthly budget check-in", "then the budget check-in");
await I.click('.idea-card [data-idea="skip"]');
ok((await I.locator(".idea-card h3").innerText()) === "Health insurance review & renewal", "then routines that need no data start with health insurance");
await I.click('.idea-card [data-idea="skip"]');
ok((await I.locator(".idea-card h3").innerText()) === "Term life insurance & nominee check", "'Not now' shows a different idea");
ok(await I.locator("#checklistHost .todo-row").count() === 0, "'Not now' adds nothing");
await I.reload(); await I.waitForSelector("#checklistHost");
ok((await I.locator(".idea-card h3").innerText()) === "Term life insurance & nominee check", "a skipped idea stays skipped after reload");
await I.click('.idea-card [data-idea="add"]');
const it = (await stored(I)).find((t) => t.bucketId === "bk-term-ins");
ok(it && it.repeat === "yearly" && it.dueDate === iso(30), "'Add' puts the idea on the checklist with its repeat and date");
ok(await I.locator(".idea-card h3").innerText() !== "Term life insurance & nominee check", "the added idea is replaced by the next one");
ok(await I.locator(".idea-card").count() === 1, "still only one idea at a time");
// idea routines that need data wait for it
const names = [];
for (let i = 0; i < 10 && await I.locator(".idea-card").count(); i++) { names.push(await I.locator(".idea-card h3").innerText()); await I.click('.idea-card [data-idea="skip"]'); }
ok(!names.some((n) => /broker holdings|goal progress|emergency fund|prepayment|ITR/i.test(n)), "no idea needs data the user has not entered: " + names.join(" / "));
ok(await I.locator(".idea-card").count() === 0, "when ideas run out the card disappears");
await I.context().close();
const D = await fresh(1200, { kyf_user_goals: [goal], kyf_user_holdings: [{ id: "h1", name: "FD", assetClass: "Bank FD", member: "Self", currentValue: 100000, allocations: [], instrumentMeta: {} }, { id: "l1", name: "Home loan", isLiability: true, assetClass: "Loans", member: "Self", currentValue: 500000, allocations: [], instrumentMeta: {} }] });
const dn = [];
const firstNote = await D.locator(".idea-card p:not(.idea-label)").innerText();
ok(firstNote.startsWith("For your goal: Child's education"), "with a goal, the first idea is the goal's own next step: " + firstNote);
for (let i = 0; i < 40 && await D.locator(".idea-card").count(); i++) { dn.push(await D.locator(".idea-card h3").innerText()); await D.click('.idea-card [data-idea="skip"]'); }
ok(!dn.includes("Set your first goal") && !dn.includes("Add what you own"), "the starter ideas disappear once there is a goal and a holding");
ok(dn.length > 13, "with holdings, a goal and a loan all 13 routines plus the goal's steps are offered (got " + dn.length + ")");
await D.reload(); await D.waitForSelector("#checklistHost");
await D.evaluate(() => localStorage.removeItem("kyf_cadence_idea_skips")); await D.reload(); await D.waitForSelector("#checklistHost");
await D.click('.cad-tab[data-tab="bucket"]');
const gcards = await D.locator(".bucket-card", { hasText: "For your goal" }).count();
ok(gcards === 1, "Ideas shows only ONE card per goal, its next step (got " + gcards + ")");
ok(await D.locator(".bucket-card").count() === 14, "Ideas: 13 routines (the two starter ideas are gone) + 1 goal card (got " + await D.locator(".bucket-card").count() + ")");
ok((await D.locator("#bucketCats .cat-pill").allTextContents()).map((x) => x.trim()).includes("Your goals"), "a 'Your goals' filter appears once there is a goal");
await D.click('#bucketCats [data-cat="Your goals"]');
ok(await D.locator(".bucket-card").count() === 1, "'Your goals' filter shows just that one card");
const gt = await D.locator(".bucket-card h3").innerText();
await D.click(".bucket-card .btn-bucket");
let gs = (await stored(D)).filter((t) => t.goalId === "g1");
ok(gs.length === 1 && gs[0].title === gt && gs[0].tool && gs[0].custom === false, "adding a goal card tracks just that one step");
ok(await D.locator(".bucket-card").count() === 1 && (await D.locator(".bucket-card h3").innerText()) !== gt, "the card is replaced by the goal's next step, not the whole list");
await D.click('.cad-tab[data-tab="checklist"]');
const grow = D.locator("#checklistHost .todo-row", { hasText: gt });
ok(await grow.count() === 1 && (await grow.innerText()).includes("Child's education"), "the tracked step sits in My Checklist, tagged with its goal");
ok((await D.locator(".idea-card p:not(.idea-label)").innerText()).startsWith("For your goal"), "the idea card moves on to the goal's next step");
await grow.locator('[data-action="toggle"]').click();
ok((await stored(D)).find((t) => t.id === gs[0].id).status === "done", "a goal step can be ticked like any task");
await D.goto(base + "/cadence.html?goal=g1"); await D.waitForSelector("#checklistHost");
ok(await D.locator(".cad-tab").count() === 2, "there are two tabs: My Checklist and Ideas");
await D.goto(base + "/cadence.html?goal=nope"); await D.waitForSelector("#checklistHost");
ok(D.errs.length === 0, "unknown ?goal= is harmless: " + D.errs.join("|"));
await D.context().close();

// ---------- bucket ----------
await p.click('.cad-tab[data-tab="bucket"]');
ok(await p.locator("#viewBucket").isVisible() && await p.locator("#viewChecklist").isHidden(), "bucket tab shows only the bucket");
const cats = await p.locator("#bucketCats .cat-pill").allTextContents();
ok(cats[0] === "All" && ["Goals", "Portfolio", "Markets", "Protection"].every((c) => cats.includes(c)), "categories: " + cats.join());
const all = await p.locator(".bucket-card").count();
ok(all === 9, "with no holdings, goals or loans only the 9 ideas that can be acted on are offered (got " + all + ")");
ok(!(await p.locator("#bucketGrid").innerText()).match(/broker holdings|goal progress|emergency fund|prepayment|file ITR/i), "routines that need data are hidden until it exists");
for (const c of cats.slice(1)) { await p.click(`#bucketCats [data-cat="${c}"]`); const n = await p.locator(".bucket-card").count(); const lab = (await p.locator(".bucket-card .bucket-cat").allTextContents()).map((x) => x.trim()); ok(n > 0 && lab.every((l) => l === c), `filter "${c}" shows only ${c} (${n})`); }
await p.click('#bucketCats [data-cat="All"]');
const first = p.locator(".bucket-card").first();
const ttl = await first.locator("h3").innerText();
await first.locator(".btn-bucket").click();
ok(await first.locator(".btn-bucket").isDisabled() && (await first.locator(".btn-bucket").innerText()).includes("Added"), "added card is marked and cannot be added twice");
const bt = (await stored(p)).find((t) => t.bucketId);
ok(bt && bt.title === ttl && bt.repeat === "none" && bt.dueDate === iso(7) && bt.tool === "goals.html", "bucket task carries repeat, due date and tool");
ok((await p.textContent("#tabCountChecklist")).trim() === "5", "checklist count updates (5 open)");
await p.click('.cad-tab[data-tab="checklist"]');
ok(await rows(p).filter({ hasText: ttl }).count() === 1, "bucket task appears in the checklist");
// ticking a bucket task that repeats keeps it open, so the bucket still shows it as added
await p.click('.cad-tab[data-tab="bucket"]');
ok(await p.locator(".bucket-card").first().locator(".btn-bucket").isDisabled(), "still shown as added");
// delete it -> can add again
await p.click('.cad-tab[data-tab="checklist"]');
await rows(p).filter({ hasText: ttl }).locator('[data-action="edit"]').click(); await p.click("#deleteEditTaskBtn");
await p.click('.cad-tab[data-tab="bucket"]');
ok(await p.locator(".bucket-card").first().locator(".btn-bucket").isEnabled(), "after deleting, the routine can be added again");
// empty-state shortcut
const p2 = await fresh();
await p2.click("#emptyOpenBucket");
ok(await p2.locator("#viewBucket").isVisible(), "'Browse Ideas' opens the bucket");
await p2.context().close();

// ---------- tabs ----------
await p.click('.cad-tab[data-tab="checklist"]');
ok(await p.locator('.cad-tab.active').getAttribute("data-tab") === "checklist" && await p.locator('.cad-tab[aria-selected="true"]').count() === 1, "exactly one tab is selected");

// ---------- goal steps are never dumped ----------
const g = await fresh(1200, { kyf_user_goals: [goal] });
ok(await g.locator('.cad-tab[data-tab="goals"]').count() === 0, "there is no separate Goal Steps tab");
ok(await g.locator("#checklistHost .todo-row").count() === 0 && (await stored(g)).filter((t) => t.goalId).length === 0, "having a goal does not fill the checklist with its steps");
await g.goto(base + "/cadence.html?goal=g1"); await g.waitForSelector("#checklistHost");
ok((await g.locator(".idea-card p:not(.idea-label)").innerText()).includes("Child's education"), "?goal= from the Goals page puts that goal's next step in the idea card");
await g.context().close();

// ---------- legacy data ----------
const L = await fresh(1200, { kyf_cadence_v3: [
  { id: "p-term", status: "active" },
  { id: "house-networth", status: "active", nextDue: iso(3) },
  { id: "p-done", status: "done", doneAt: new Date().toISOString(), title: "Old finished" },
  { id: "mine", title: "Mine", custom: true, status: "active", recurDays: 365, nextDue: iso(9) }] });
const lt = await rows(L).allInnerTexts();
ok(lt.length >= 2 && lt.some((t) => t.includes("Mine")), "custom legacy tasks survive");
ok(!lt.some((t) => /p-term/.test(t)), "untouched generic catalog items are dropped");
ok((await L.locator("#checklistHost").innerText()).includes("Yearly"), "old recurDays turn into a repeat label");
ok(L.errs.length === 0, "legacy data loads without errors: " + L.errs.join("|"));
await L.context().close();
const bad = await fresh(1200, {}); await bad.evaluate(() => localStorage.setItem("kyf_cadence_v3", "{oops")); await bad.goto(base + "/cadence.html"); await bad.waitForTimeout(500);
ok(await bad.locator("#checklistHost").count() === 1 && bad.errs.length === 0, "corrupt stored data does not crash the page: " + bad.errs.join("|"));
await bad.context().close();

// ---------- save and open a .kyf file ----------
const S = await fresh();
await S.fill("#qaTitle", "Backup my file"); await S.click("#quickAddForm .btn-primary");
const dl = S.waitForEvent("download", { timeout: 8000 }).catch(() => null);
await S.click("#navSaveDataBtn");
await S.click("#vault-name button[type=submit]");
const d = await dl;
let saved = null;
if (d) { const f = path.join(os.tmpdir(), "kyf-cad-" + Date.now() + ".kyf"); await d.saveAs(f); saved = JSON.parse(fs.readFileSync(f, "utf8")); fs.unlinkSync(f); }
ok(saved && saved.data && Array.isArray(saved.data.cadence) && saved.data.cadence.some((t) => t.title === "Backup my file"), "Save writes the checklist into the .kyf file");
if (saved) {
  const R = await fresh();
  const f2 = path.join(os.tmpdir(), "kyf-cad-open-" + Date.now() + ".kyf"); fs.writeFileSync(f2, JSON.stringify(saved));
  await R.setInputFiles("#kyfFileInput", f2); await R.waitForTimeout(1200); fs.unlinkSync(f2);
  ok(await rows(R).filter({ hasText: "Backup my file" }).count() === 1, "Open restores the checklist from a .kyf file");
  ok(R.errs.length === 0, "no errors while opening a file");
  await R.context().close();
}
await S.context().close();

// ---------- layout ----------
for (const w of [320, 360, 390, 768, 1280]) {
  const q = await fresh(w, { kyf_user_goals: [goal] });
  await q.fill("#qaTitle", "A very long task title that should wrap nicely instead of pushing the page sideways on a small phone"); await q.click("#quickAddForm .btn-primary");
  const over = await q.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(over <= 0, `no sideways scroll at ${w}px (over by ${over})`);
  ok(await q.locator(".todo-check").first().evaluate((e) => { const r = e.getBoundingClientRect(); return r.width >= 24 && r.height >= 24; }), `tick box is tappable at ${w}px`);
  await q.click('.cad-tab[data-tab="bucket"]');
  const o2 = await q.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(o2 <= 0, `bucket has no sideways scroll at ${w}px (over by ${o2})`);
  await q.context().close();
}
ok(p.errs.length === 0, "no page errors during the run: " + p.errs.join("|"));
console.log(`cadence e2e: ${pass} passed, ${fail} failed`);
await b.close(); srv.close(); process.exit(fail ? 1 : 0);
