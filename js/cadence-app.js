/**
 * Money Discipline — Calm Financial Checklist & Ideas (`js/cadence-app.js`)
 * Version: v1.38.0
 */
(function () {
  "use strict";

  const TOOL_LABELS = {
    "portfolio.html": "Portfolio",
    "goals.html": "Goals",
    "market-performance.html": "Markets",
    "loans.html": "Loans",
    "real-estate-calculator.html": "Real Estate",
    "learn.html": "Learn"
  };

  const REPEAT_LABELS = {
    none: "",
    monthly: "Monthly",
    quarterly: "Quarterly",
    halfyearly: "Every 6 mo",
    yearly: "Yearly"
  };

  const BUCKET = [
    { id: "bk-first-goal", needs: "nogoals", cat: "Goals", title: "Set your first goal", note: "Name something you are saving for, with a cost and a year. KYF works out the monthly amount.", repeat: "none", tool: "goals.html", days: 7 },
    { id: "bk-add-holdings", needs: "noholdings", cat: "Portfolio", title: "Add what you own", note: "Add one FD, fund, stock, gold or property so KYF can show where your money is.", repeat: "none", tool: "portfolio.html", days: 7 },
    { id: "bk-bills", cat: "Bills & Budget", title: "Pay and check your bills", note: "Rent, credit card, utilities, insurance premiums and EMIs. Confirm each is paid or set to auto-pay.", repeat: "monthly", tool: "", days: 7 },
    { id: "bk-budget", cat: "Bills & Budget", title: "Monthly budget check-in", note: "Look at what you spent and what you saved. Quarterly is fine too: change Repeat when you edit this task.", repeat: "monthly", tool: "", days: 30 },
    { id: "bk-portfolio-sync", needs: "holdings", cat: "Portfolio", title: "Update broker holdings & bank balances", note: "Import CSV/XLSX or refresh FD, EPF, and PPF values.", repeat: "quarterly", tool: "portfolio.html", days: 14 },
    { id: "bk-asset-mix", needs: "holdings", cat: "Portfolio", title: "Check asset allocation & concentration", note: "Verify Equity, Debt, and Gold mix matches your comfort.", repeat: "halfyearly", tool: "portfolio.html", days: 30 },
    { id: "bk-market-pulse", cat: "Markets", title: "Quarterly market & benchmark check-in", note: "Compare Nifty 50, SBI FD, Gold, and NHB RESIDEX calmly.", repeat: "quarterly", tool: "market-performance.html", days: 30 },
    { id: "bk-goal-review", needs: "goals", cat: "Goals", title: "Review goal progress & monthly SIPs", note: "Tag unassigned money and adjust SIPs if income changed.", repeat: "halfyearly", tool: "goals.html", days: 21 },
    { id: "bk-emergency-fund", needs: "holdings", cat: "Goals", title: "Verify 6-month emergency fund buffer", note: "Confirm liquid savings/FDs cover 6 months of expenses.", repeat: "yearly", tool: "goals.html", days: 14 },
    { id: "bk-health-ins", cat: "Protection", title: "Health insurance review & renewal", note: "Check sum insured, family members, and renewal date.", repeat: "yearly", tool: "", days: 30 },
    { id: "bk-term-ins", cat: "Protection", title: "Term life insurance & nominee check", note: "Confirm coverage matches current liabilities.", repeat: "yearly", tool: "", days: 30 },
    { id: "bk-nominees", cat: "Protection", title: "Audit nominees across bank, demat & EPF", note: "Ensure every financial account has an updated nominee.", repeat: "yearly", tool: "portfolio.html", days: 45 },
    { id: "bk-loan-prepay", needs: "loans", cat: "Debt & Tax", title: "Review loan rate & 1-extra-EMI prepayment", note: "Check if prepaying cuts significant interest.", repeat: "yearly", tool: "loans.html", days: 30 },
    { id: "bk-itr-tax", needs: "holdings", cat: "Debt & Tax", title: "Collect AIS/TIS, capital gains & file ITR", note: "Reconcile broker tax P&L and Form 16 before July 31.", repeat: "yearly", tool: "portfolio.html", days: 60 },
    { id: "bk-vault-backup", cat: "Protection", title: "Save an offline .kyf backup copy", note: "Download your .kyf file to your personal drive.", repeat: "quarterly", tool: "", days: 7 }
  ];

  // One idea at a time, in this order, skipping what is already added, not usable yet, or set aside.
  const IDEA_ORDER = ["bk-first-goal", "bk-add-holdings", "bk-bills", "bk-budget", "bk-health-ins", "bk-term-ins", "bk-portfolio-sync", "bk-goal-review", "bk-emergency-fund", "bk-asset-mix", "bk-nominees", "bk-loan-prepay", "bk-market-pulse", "bk-itr-tax", "bk-vault-backup"];
  const SKIP_KEY = "kyf_cadence_idea_skips";

  let tasks = [];
  let holdings = [];
  let policies = [];
  let goalsList = [];
  let activeTab = "checklist"; // "checklist" | "bucket" | "goals"
  let activeBucketCat = "All";
  let selectedGoalId = new URLSearchParams(window.location.search).get("goal") || "";

  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[c]));

  // ---- Dates ---------------------------------------------------------------
  // Local-date formatting: toISOString() is UTC and shifts dates by a day east of Greenwich (India).
  function fmtISO(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function todayISO() {
    return fmtISO(new Date());
  }

  function addDaysISO(baseISO, days) {
    const d = new Date((baseISO || todayISO()) + "T00:00:00");
    d.setDate(d.getDate() + days);
    return fmtISO(d);
  }

  function nextRecurringDate(baseISO, repeat) {
    const d = new Date((baseISO || todayISO()) + "T00:00:00");
    if (repeat === "monthly") d.setMonth(d.getMonth() + 1);
    else if (repeat === "quarterly") d.setMonth(d.getMonth() + 3);
    else if (repeat === "halfyearly") d.setMonth(d.getMonth() + 6);
    else if (repeat === "yearly") d.setFullYear(d.getFullYear() + 1);
    else return "";
    return fmtISO(d);
  }

  function dueMeta(dueDate, isDone) {
    if (!dueDate) return { label: "", cls: "muted", days: Infinity };
    const t = new Date(todayISO() + "T00:00:00").getTime();
    const d = new Date(dueDate + "T00:00:00").getTime();
    const diff = Math.round((d - t) / 86400000);
    const short = new Date(dueDate + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    if (isDone) return { label: short, cls: "muted", days: diff };
    if (diff < 0) return { label: `Overdue · ${short}`, cls: "overdue", days: diff };
    if (diff === 0) return { label: "Today", cls: "soon", days: 0 };
    if (diff <= 14) return { label: `In ${diff}d`, cls: "soon", days: diff };
    return { label: short, cls: "normal", days: diff };
  }

  // ---- Data via KYF_VAULT --------------------------------------------------
  function normalizeTask(raw) {
    if (!raw || typeof raw !== "object") return null;
    const isLegacyCatalog = raw.id && /^(p-|house-)/.test(raw.id) && !raw.custom && !raw.bucketId && !raw.goalId;
    if (isLegacyCatalog && raw.status !== "done" && !raw.nextDue && !raw.dueDate) return null;

    const repeat = raw.repeat || (raw.recurDays >= 300 ? "yearly" : raw.recurDays >= 150 ? "halfyearly" : raw.recurDays >= 75 ? "quarterly" : raw.recurDays >= 25 ? "monthly" : "none");
    return {
      id: raw.id || `task_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: raw.title || raw.name || "Untitled task",
      note: raw.note || "",
      dueDate: raw.dueDate || (raw.nextDue ? String(raw.nextDue).slice(0, 10) : ""),
      repeat,
      tool: raw.tool || raw.href || "",
      status: raw.status === "done" ? "done" : "open",
      doneAt: raw.doneAt || null,
      bucketId: raw.bucketId || null,
      goalId: raw.goalId || null,
      custom: raw.custom !== false
    };
  }

  async function loadAll() {
    const vault = window.KYF_VAULT;
    let rawCadence = [];
    if (vault && typeof vault.getSection === "function") {
      rawCadence = (await vault.getSection("cadence")) || [];
      goalsList = window.KYF_GOALS
        ? window.KYF_GOALS.mergeGoalLists((await vault.getSection("goals")) || [])
        : (await vault.getSection("goals")) || [];
    } else {
      try { rawCadence = JSON.parse(localStorage.getItem("kyf_cadence_v3") || "[]"); } catch { rawCadence = []; }
    }

    try {
      holdings = vault && typeof vault.getSection === "function" ? ((await vault.getSection("portfolio")) || []) : [];
      if (!Array.isArray(holdings)) holdings = [];
    } catch { holdings = []; }

    try {
      policies = vault && typeof vault.getSection === "function" && window.KYF_POLICIES ? window.KYF_POLICIES.normalizeList(await vault.getSection("policies")) : [];
    } catch { policies = []; }

    tasks = rawCadence.map(normalizeTask).filter(Boolean);
    syncGoalSteps();

    if (selectedGoalId && !goalsList.some((g) => g.id === selectedGoalId)) selectedGoalId = "";
  }

  // Goal steps are not dumped into the checklist: they are offered one at a time and
  // only become tasks when the user says "Yes, track it". Here we just drop steps of deleted goals.
  function syncGoalSteps() {
    if (!Array.isArray(goalsList)) return;
    const validIds = new Set(goalsList.map((g) => g.id));
    tasks = tasks.filter((t) => !t.goalId || validIds.has(t.goalId));
  }

  /** A renewal reminder for each policy that renews soon (or whose date has passed) and is not tracked yet. */
  function renewalIdeas() {
    const P = window.KYF_POLICIES;
    if (!P) return [];
    const have = new Set(tasks.map((t) => t.id));
    const skipped = new Set(readSkips());
    const today = todayISO();
    const horizon = addDaysISO(today, 60);
    const out = [];
    for (const p of policies) {
      if (!p.renewalDate) continue;
      const id = "renew_" + p.id;
      if (have.has(id) || skipped.has(id)) continue;
      const due = p.renewalDate < today ? p.renewalDate : P.nextRenewal(p, today);
      if (due > horizon) continue;
      const pretty = new Date(due + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
      out.push({ id, title: "Renew " + p.name, note: (due < today ? "Renewal date passed on " : "Renews on ") + pretty + ". Check the premium and cover before you pay.", tool: "portfolio.html", dueDate: due, repeat: "yearly", cat: "Your policies", policy: true });
    }
    return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }

  /** The next step of each goal that is not tracked yet or set aside. The goal being viewed comes first. */
  function goalIdeas() {
    const K = window.KYF_GOALS;
    if (!K || typeof K.checklistFor !== "function") return [];
    const have = new Set(tasks.map((t) => t.id));
    const skipped = new Set(readSkips());
    const ordered = goalsList.slice().sort((a, b) => (b.id === selectedGoalId) - (a.id === selectedGoalId));
    const out = [];
    for (const g of ordered) {
      if (g.kind === "COVER") continue;
      const st = (K.checklistFor(g) || []).find((x) => !have.has(x.id) && !skipped.has(x.id));
      if (st) out.push({ id: st.id, goalId: g.id, goalName: g.name, title: st.title, note: "For your goal: " + g.name, tool: st.pageUrl || "goals.html", days: 14, repeat: "none", cat: "Your goals" });
    }
    return out;
  }

  async function persist(markDirty = true) {
    const vault = window.KYF_VAULT;
    if (vault && typeof vault.setSection === "function") {
      await vault.setSection("cadence", tasks, { markDirty });
    } else {
      try { localStorage.setItem("kyf_cadence_v3", JSON.stringify(tasks)); } catch {}
    }
    render();
    document.dispatchEvent(new CustomEvent("kyf:path-rendered"));
  }

  // ---- Mutations -----------------------------------------------------------
  function addTask(data) {
    const title = String(data.title || "").trim();
    if (!title) return;
    tasks.unshift({
      id: data.id || `task_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      note: data.note || "",
      dueDate: data.dueDate || "",
      repeat: data.repeat || "none",
      tool: data.tool || "",
      status: "open",
      doneAt: null,
      bucketId: data.bucketId || null,
      goalId: data.goalId || null,
      custom: !data.goalId
    });
    persist(true);
  }

  function toggleTask(id) {
    const t = tasks.find((x) => x.id === id);
    if (!t) return;
    if (t.status === "open") {
      if (t.repeat && t.repeat !== "none") {
        const next = nextRecurringDate(t.dueDate || todayISO(), t.repeat);
        t.dueDate = next;
        t.doneAt = new Date().toISOString();
        if (window.KYF_VAULT) window.KYF_VAULT.showToast(`✓ Done! Next due: ${next}`, "success");
      } else {
        t.status = "done";
        t.doneAt = new Date().toISOString();
      }
    } else {
      t.status = "open";
      t.doneAt = null;
    }
    persist(true);
  }

  function openEditDrawer(id) {
    const t = tasks.find((x) => x.id === id);
    if (!t) return;
    $("editTaskId").value = t.id;
    $("editTitle").value = t.title;
    $("editDueDate").value = t.dueDate || "";
    $("editRepeat").value = t.repeat || "none";
    $("editTool").value = t.tool || "";
    $("editNote").value = t.note || "";
    $("editDrawerOverlay").classList.add("open");
    $("editTitle").focus();
  }

  function closeEditDrawer() {
    $("editDrawerOverlay").classList.remove("open");
  }

  // ---- Rendering -----------------------------------------------------------
  function renderRow(t) {
    const isDone = t.status === "done";
    const meta = dueMeta(t.dueDate, isDone);
    const rep = REPEAT_LABELS[t.repeat] || "";
    const toolLabel = t.tool ? (TOOL_LABELS[t.tool] || "Open") : "";

    return `
      <div class="todo-row ${isDone ? "is-done" : ""}" data-id="${esc(t.id)}">
        <button type="button" class="todo-check" data-action="toggle" aria-label="${isDone ? "Mark open" : "Mark done"}">${isDone ? "✓" : ""}</button>
        <div class="todo-main">
          <div class="todo-title">${esc(t.title)}</div>
          ${t.note ? `<div class="todo-note">${esc(t.note)}</div>` : ""}
          ${t.goalId ? `<div class="todo-goal">🎯 ${esc((goalsList.find((g) => g.id === t.goalId) || {}).name || "Goal")}</div>` : ""}
        </div>
        <div class="todo-meta">
          ${rep ? `<span class="pill repeat">↻ ${esc(rep)}</span>` : ""}
          ${meta.label ? `<span class="pill date-${meta.cls}">${esc(meta.label)}</span>` : ""}
          ${t.tool ? `<a class="pill tool" href="${esc(t.tool)}">${esc(toolLabel)} &rarr;</a>` : ""}
          <button type="button" class="btn-edit" data-action="edit" aria-label="Edit task" title="Edit">✎</button>
        </div>
      </div>
    `;
  }

  function renderTabs() {
    const personalOpen = tasks.filter((t) => t.status === "open").length;
    const dueSoon = tasks.filter((t) => t.status === "open" && dueMeta(t.dueDate, false).days <= 14).length;

    $("tabCountChecklist").textContent = personalOpen;

    $("cadSummary").innerHTML = dueSoon > 0
      ? `<span class="summary-pill warn">${dueSoon} due soon</span>`
      : `<span class="summary-pill ok">${personalOpen} active</span>`;

    document.querySelectorAll(".cad-tab").forEach((btn) => {
      const on = btn.getAttribute("data-tab") === activeTab;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });

    $("viewChecklist").hidden = activeTab !== "checklist";
    $("viewBucket").hidden = activeTab !== "bucket";
  }

  function renderChecklist() {
    const host = $("checklistHost");
    const personal = tasks;
    const open = personal.filter((t) => t.status === "open").sort((a, b) => dueMeta(a.dueDate, false).days - dueMeta(b.dueDate, false).days);
    const done = personal.filter((t) => t.status === "done");
    renderIdea();

    if (personal.length === 0) {
      host.innerHTML = `
        <div class="empty-card">
          <p>Your checklist is clear. Add a task above, or browse ready-made ideas.</p>
          <button type="button" class="btn-ghost" id="emptyOpenBucket">Browse ideas &rarr;</button>
        </div>
      `;
      const btn = $("emptyOpenBucket");
      if (btn) btn.addEventListener("click", () => { activeTab = "bucket"; render(); });
      return;
    }

    host.innerHTML = `
      <div class="todo-list">${open.map(renderRow).join("")}</div>
      ${done.length ? `<p class="list-divider">Completed (${done.length})</p><div class="todo-list">${done.map(renderRow).join("")}</div>` : ""}
    `;
  }

  // ---- Ideas: one suggestion at a time, only things the user can act on --------
  function readSkips() {
    try { const a = JSON.parse(localStorage.getItem(SKIP_KEY) || "[]"); return Array.isArray(a) ? a : []; } catch { return []; }
  }
  function writeSkips(list) { try { localStorage.setItem(SKIP_KEY, JSON.stringify(list)); } catch {} }

  function usable(b) {
    if (b.needs === "holdings") return holdings.some((h) => !h.isLiability);
    if (b.needs === "goals") return goalsList.length > 0;
    if (b.needs === "loans") return holdings.some((h) => h.isLiability);
    if (b.needs === "nogoals") return goalsList.length === 0;
    if (b.needs === "noholdings") return !holdings.some((h) => !h.isLiability);
    return true;
  }

  function nextIdea() {
    const added = new Set(tasks.filter((t) => t.bucketId && t.status === "open").map((t) => t.bucketId));
    const skipped = new Set(readSkips());
    const ri = renewalIdeas();
    if (ri.length) return ri[0];
    const gi = goalIdeas();
    if (gi.length) return gi[0];
    for (const id of IDEA_ORDER) {
      const b = BUCKET.find((x) => x.id === id);
      if (b && !added.has(id) && !skipped.has(id) && usable(b)) return b;
    }
    return null;
  }

  function renderIdea() {
    const host = $("ideaHost");
    const b = nextIdea();
    if (!b) { host.innerHTML = ""; return; }
    host.innerHTML = `
      <div class="idea-card">
        <p class="idea-label">Want to track this?</p>
        <h3>${esc(b.title)}</h3>
        <p>${esc(b.note)}</p>
        <div class="idea-actions">
          <button type="button" class="btn-primary" data-idea="add" data-bucket-id="${esc(b.id)}">＋ Yes, track it</button>
          <button type="button" class="btn-ghost" data-idea="skip" data-bucket-id="${esc(b.id)}">Not now</button>
        </div>
      </div>`;
  }

  function renderBucket() {
    const cats = ["All", ...(renewalIdeas().length ? ["Your policies"] : []), ...(goalIdeas().length ? ["Your goals"] : []), ...Array.from(new Set(BUCKET.filter(usable).map((b) => b.cat)))];
    if (!cats.includes(activeBucketCat)) activeBucketCat = "All";
    $("bucketCats").innerHTML = cats
      .map((c) => `<button type="button" class="cat-pill ${c === activeBucketCat ? "active" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`)
      .join("");

    const addedIds = new Set(tasks.filter((t) => t.bucketId && t.status === "open").map((t) => t.bucketId));
    const gideas = renewalIdeas().concat(goalIdeas());
    const list = (activeBucketCat === "All" ? BUCKET : BUCKET.filter((b) => b.cat === activeBucketCat)).filter(usable);

    const personal = gideas.filter((x) => activeBucketCat === "All" || x.cat === activeBucketCat);
    const cards = personal.concat(["Your goals", "Your policies"].includes(activeBucketCat) ? [] : list);
    $("bucketGrid").innerHTML = cards.map((b) => {
      const added = addedIds.has(b.id);
      const goalCard = !!b.goalId || !!b.policy;
      return `
        <div class="bucket-card ${added ? "is-added" : ""}">
          <div class="bucket-top">
            <span class="bucket-cat">${esc(b.cat)}</span>
            <span class="bucket-rep">${b.policy ? "↻ Yearly" : goalCard ? "One-time" : "↻ " + esc(REPEAT_LABELS[b.repeat] || "One-time")}</span>
          </div>
          <h3>${esc(b.title)}</h3>
          <p>${esc(b.note)}</p>
          <button type="button" class="btn-bucket ${added ? "added" : ""}" data-bucket-id="${esc(b.id)}" ${added ? "disabled" : ""}>
            ${added ? "✓ Added" : "＋ Add to checklist"}
          </button>
        </div>
      `;
    }).join("");
  }

  function render() {
    renderTabs();
    if (activeTab === "checklist") renderChecklist();
    else if (activeTab === "bucket") renderBucket();
  }

  function addIdea(id) {
    const r = renewalIdeas().find((x) => x.id === id);
    if (r) {
      addTask({ id: r.id, title: r.title, note: r.note, dueDate: r.dueDate, repeat: r.repeat, tool: r.tool });
      return;
    }
    const g = goalIdeas().find((x) => x.id === id);
    if (g) {
      addTask({ id: g.id, title: g.title, note: g.note, dueDate: addDaysISO(todayISO(), g.days), tool: g.tool, goalId: g.goalId });
      return;
    }
    const tpl = BUCKET.find((b) => b.id === id);
    if (tpl) addTask({ title: tpl.title, note: tpl.note, dueDate: addDaysISO(todayISO(), tpl.days), repeat: tpl.repeat, tool: tpl.tool, bucketId: tpl.id });
  }

  // ---- Events --------------------------------------------------------------
  function bindEvents() {
    document.querySelectorAll(".cad-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.getAttribute("data-tab");
        render();
      });
    });

    $("qaToggleOpts").addEventListener("click", () => {
      const opts = $("qaOpts");
      const open = opts.hidden;
      opts.hidden = !open;
      $("qaToggleOpts").setAttribute("aria-expanded", open ? "true" : "false");
    });

    $("quickAddForm").addEventListener("submit", (e) => {
      e.preventDefault();
      addTask({
        title: $("qaTitle").value,
        dueDate: $("qaDueDate").value,
        repeat: $("qaRepeat").value,
        tool: $("qaTool").value
      });
      $("qaTitle").value = "";
      $("qaDueDate").value = "";
      $("qaRepeat").value = "none";
      $("qaTool").value = "";
      $("qaOpts").hidden = true;
      $("qaTitle").focus();
    });

    ["checklistHost"].forEach((id) => {
      $(id).addEventListener("click", (e) => {
        const btn = e.target.closest("[data-action]");
        if (!btn) return;
        const row = btn.closest(".todo-row");
        if (!row) return;
        const taskId = row.getAttribute("data-id");
        if (btn.getAttribute("data-action") === "toggle") toggleTask(taskId);
        else if (btn.getAttribute("data-action") === "edit") openEditDrawer(taskId);
      });
    });

    $("ideaHost").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-idea]");
      if (!btn) return;
      const id = btn.getAttribute("data-bucket-id");
      if (btn.getAttribute("data-idea") === "skip") {
        writeSkips(readSkips().concat(id));
        renderIdea();
        return;
      }
      addIdea(id);
    });

    $("bucketCats").addEventListener("click", (e) => {
      const btn = e.target.closest(".cat-pill");
      if (!btn) return;
      activeBucketCat = btn.getAttribute("data-cat");
      renderBucket();
    });

    $("bucketGrid").addEventListener("click", (e) => {
      const btn = e.target.closest(".btn-bucket");
      if (!btn || btn.disabled) return;
      const id = btn.getAttribute("data-bucket-id");
      const title = (renewalIdeas().concat(goalIdeas()).find((x) => x.id === id) || BUCKET.find((b) => b.id === id) || {}).title;
      addIdea(id);
      if (window.KYF_VAULT && title) window.KYF_VAULT.showToast(`＋ Added "${title}"`, "success");
    });

    // Edit Drawer
    $("closeEditDrawerBtn").addEventListener("click", closeEditDrawer);
    $("cancelEditBtn").addEventListener("click", closeEditDrawer);
    $("editDrawerOverlay").addEventListener("click", (e) => {
      if (e.target === $("editDrawerOverlay")) closeEditDrawer();
    });

    $("editTaskForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const t = tasks.find((x) => x.id === $("editTaskId").value);
      if (!t) return;
      t.title = $("editTitle").value.trim() || t.title;
      t.dueDate = $("editDueDate").value;
      t.repeat = $("editRepeat").value;
      t.tool = $("editTool").value;
      t.note = $("editNote").value.trim();
      closeEditDrawer();
      persist(true);
    });

    $("deleteEditTaskBtn").addEventListener("click", () => {
      const id = $("editTaskId").value;
      tasks = tasks.filter((x) => x.id !== id);
      closeEditDrawer();
      persist(true);
    });
  }

  async function init() {
    await loadAll();
    bindEvents();
    render();

    if (window.KYF_VAULT) {
      window.KYF_VAULT.registerPageHook({
        pageName: "cadence",
        getLocalData: () => ({ cadence: tasks }),
        onAfterOpen: async () => { await loadAll(); render(); }
      });
      window.KYF_VAULT.bindPageUI({
        fileInputId: "kyfFileInput",
        openBtnId: "navOpenFileBtn",
        saveBtnId: "navSaveDataBtn"
      });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();