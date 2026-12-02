/**
 * Portfolio > Protection card (`js/portfolio-policies.js`)
 * Lists the policies you hold (term, health, ...), lets you add/edit/delete them, flags what is missing
 * or renewing, and sizes term cover. Policies are saved in the "policies" section of KYF_VAULT and are
 * never counted in net worth or allocation.
 */
(function () {
  "use strict";
  const P = window.KYF_POLICIES, V = window.KYF_VAULT, G = window.KYF_GOALS;
  if (!P || !V || !document.getElementById("protectionSection")) return;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[c]));
  function inr(n) {
    const v = Math.round(Number(n) || 0), a = Math.abs(v);
    if (a >= 10000000) return "₹" + (a / 10000000).toFixed(2).replace(/\.?0+$/, "") + " Cr";
    if (a >= 100000) return "₹" + (a / 100000).toFixed(2).replace(/\.?0+$/, "") + " L";
    return "₹" + a.toLocaleString("en-IN");
  }
  function todayISO() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
  function longDate(iso) { return new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); }

  let policies = [];

  async function load() {
    try { policies = P.normalizeList(await V.getSection("policies")); } catch { policies = []; }
  }
  async function save() {
    await V.setSection("policies", policies, { markDirty: true });
    render();
  }

  function renewalChip(p, today) {
    if (!p.renewalDate) return "";
    const d = Math.round((new Date(p.renewalDate + "T00:00:00") - new Date(today + "T00:00:00")) / 86400000);
    if (d < 0) return `<span class="pol-chip pol-chip--late">Renewal date passed · ${esc(longDate(p.renewalDate))}</span>`;
    if (d <= 45) return `<span class="pol-chip pol-chip--soon">Renews in ${d} day${d === 1 ? "" : "s"}</span>`;
    return `<span class="pol-chip">Renews ${esc(longDate(p.renewalDate))}</span>`;
  }

  function render() {
    const today = todayISO();
    const sum = P.summarize(policies, today);
    $("polSub").textContent = sum.count
      ? `${sum.count} polic${sum.count === 1 ? "y" : "ies"} · ${inr(sum.totalCover)} cover · ${inr(sum.annualPremiums)} a year. Not counted in net worth.`
      : "Insurance you hold. Not counted in net worth.";
    const nudge = $("polNudge");
    if (sum.missing.length) {
      nudge.hidden = false;
      nudge.textContent = "No " + sum.missing.map((t) => P.TYPES[t].label.toLowerCase()).join(" or ") + " policy added yet. If you have one, add it so renewals are not missed.";
    } else { nudge.hidden = true; nudge.textContent = ""; }
    $("polList").innerHTML = policies.map((p) => `
      <button type="button" class="pol-row" data-id="${esc(p.id)}" aria-label="Edit ${esc(p.name)}">
        <span class="pol-icon" aria-hidden="true">${P.TYPES[p.type].icon}</span>
        <span class="pol-main"><strong>${esc(p.name)}</strong><small>${esc(P.TYPES[p.type].label)}${p.annualPremiumINR ? " · " + inr(p.annualPremiumINR) + " a year" : ""}</small></span>
        <span class="pol-cover">${p.coverINR ? inr(p.coverINR) : "—"}</span>
        ${renewalChip(p, today)}
      </button>`).join("");
    updateTerm();
  }

  // ---- drawer ----
  function openDrawer(id) {
    const p = policies.find((x) => x.id === id);
    $("polDrawerTitle").textContent = p ? "Edit policy" : "Add a policy";
    $("polId").value = p ? p.id : "";
    $("polType").value = p ? p.type : (P.summarize(policies).missing[0] || "TERM_LIFE");
    $("polName").value = p ? p.name : "";
    $("polCover").value = p && p.coverINR ? p.coverINR : "";
    $("polPremium").value = p && p.annualPremiumINR ? p.annualPremiumINR : "";
    $("polRenewal").value = p ? p.renewalDate : "";
    $("polDeleteBtn").hidden = !p;
    $("polOverlay").classList.add("open");
    $("polName").focus();
  }
  function closeDrawer() { $("polOverlay").classList.remove("open"); }

  // ---- term cover helper ----
  const TERM = ["termIncome", "termLoans", "termGoals", "termExpenses", "termYears", "termOffset"];
  function updateTerm() {
    const held = policies.filter((p) => p.type === "TERM_LIFE").reduce((s, p) => s + p.coverINR, 0);
    const plan = G.termCoverPlan({
      yearlyIncome: $("termIncome").value, loans: $("termLoans").value, goalsToFund: $("termGoals").value,
      yearlyFamilyExpenses: $("termExpenses").value, yearsOfSupport: $("termYears").value, savings: $("termOffset").value, existingCover: held
    });
    const out = $("termResult");
    if (!plan) { out.textContent = "Fill in your income or the family's needs to see two ways of sizing the cover."; return; }
    const lines = [];
    if (plan.ruleHigh > 0) lines.push(`<strong>Rule of thumb:</strong> 10–15× yearly income = ${inr(plan.ruleLow)} to ${inr(plan.ruleHigh)}.`);
    if (plan.gross > 0) lines.push(`<strong>Needs-based:</strong> loans ${inr(plan.loans)} + goals ${inr(plan.goalsToFund)} + living costs ${inr(plan.living)}${plan.offset ? ` − savings and cover ${inr(plan.offset)}` : ""} = <strong>${inr(plan.needsBased)}</strong>.`);
    if (held) lines.push(`You hold ${inr(held)} of term cover (already subtracted above).`);
    out.innerHTML = lines.join("<br>");
  }

  async function addUpGoals() {
    let goals = [];
    try { goals = G.mergeGoalLists(await V.getSection("goals")); } catch {}
    const total = goals.filter((g) => g.status !== "ACHIEVED").reduce((s, g) => s + (Number(g.baseTargetINR) || 0), 0);
    $("termGoals").value = total || "";
    updateTerm();
  }

  async function init() {
    $("polType").innerHTML = Object.entries(P.TYPES).map(([k, v]) => `<option value="${k}">${v.icon} ${esc(v.label)}</option>`).join("");
    await load();
    render();
    $("polAddBtn").addEventListener("click", () => openDrawer(""));
    $("polList").addEventListener("click", (e) => { const r = e.target.closest(".pol-row"); if (r) openDrawer(r.getAttribute("data-id")); });
    $("polCloseBtn").addEventListener("click", closeDrawer);
    $("polCancelBtn").addEventListener("click", closeDrawer);
    $("polOverlay").addEventListener("click", (e) => { if (e.target === $("polOverlay")) closeDrawer(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("polOverlay").classList.contains("open")) closeDrawer(); });
    $("polForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = $("polId").value;
      const rec = P.normalize({ id: id || undefined, type: $("polType").value, name: $("polName").value, coverINR: $("polCover").value, annualPremiumINR: $("polPremium").value, renewalDate: $("polRenewal").value });
      const i = policies.findIndex((x) => x.id === id);
      if (i >= 0) policies[i] = Object.assign({}, policies[i], rec, { id }); else policies.push(rec);
      closeDrawer();
      await save();
    });
    $("polDeleteBtn").addEventListener("click", async () => {
      const id = $("polId").value;
      policies = policies.filter((x) => x.id !== id);
      closeDrawer();
      await save();
    });
    TERM.forEach((id) => $(id).addEventListener("input", updateTerm));
    $("termGoalsBtn").addEventListener("click", addUpGoals);
    V.registerPageHook({ pageName: "portfolio-policies", getLocalData: () => ({ policies }), onAfterOpen: async () => { await load(); render(); } });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
