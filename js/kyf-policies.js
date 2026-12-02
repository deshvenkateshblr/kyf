/**
 * KYF_POLICIES -- protection you hold (term life, health, accident, vehicle, home).
 *
 * A policy is something you buy and renew, not a goal you save towards, so it lives next to your
 * holdings in Portfolio but is kept out of net worth and asset allocation.
 *
 * Shape: { id, type, name, coverINR, annualPremiumINR, renewalDate ("YYYY-MM-DD" or ""), memberId }
 * Pure functions only; storage is the "policies" section of KYF_VAULT.
 */
(function (global) {
  "use strict";

  const TYPES = {
    TERM_LIFE: { label: "Term life", icon: "👨‍👩‍👧", essential: true },
    HEALTH: { label: "Health", icon: "🏥", essential: true },
    ACCIDENT: { label: "Accident & disability", icon: "🦺", essential: false },
    VEHICLE: { label: "Vehicle", icon: "🚗", essential: false },
    HOME: { label: "Home", icon: "🏠", essential: false },
    OTHER: { label: "Other", icon: "🛡️", essential: false }
  };

  const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : 0; };
  const isoDate = (v) => (/^\d{4}-\d{2}-\d{2}/.test(String(v || "")) ? String(v).slice(0, 10) : "");

  function normalize(raw) {
    if (!raw || typeof raw !== "object") return null;
    const type = TYPES[String(raw.type || "").toUpperCase()] ? String(raw.type).toUpperCase() : "OTHER";
    return {
      id: String(raw.id || "pol_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
      type,
      name: String(raw.name || "").trim() || TYPES[type].label + " policy",
      coverINR: num(raw.coverINR),
      annualPremiumINR: num(raw.annualPremiumINR),
      renewalDate: isoDate(raw.renewalDate),
      memberId: String(raw.memberId || "")
    };
  }

  function normalizeList(list) {
    const seen = new Set();
    return (Array.isArray(list) ? list : []).map(normalize).filter((p) => p && !seen.has(p.id) && seen.add(p.id));
  }

  /** What protection the user holds, what is missing, what renews soon. */
  function summarize(policies, todayISO, soonDays) {
    const list = normalizeList(policies);
    const today = todayISO || new Date().toISOString().slice(0, 10);
    const soon = soonDays || 45;
    const has = (t) => list.some((p) => p.type === t);
    const missing = Object.keys(TYPES).filter((t) => TYPES[t].essential && !has(t));
    const days = (iso) => Math.round((new Date(iso + "T00:00:00") - new Date(today + "T00:00:00")) / 86400000);
    const dated = list.filter((p) => p.renewalDate).map((p) => ({ policy: p, days: days(p.renewalDate) })).sort((a, b) => a.days - b.days);
    return {
      count: list.length,
      annualPremiums: list.reduce((s, p) => s + p.annualPremiumINR, 0),
      totalCover: list.reduce((s, p) => s + p.coverINR, 0),
      missing,
      lapsed: dated.filter((d) => d.days < 0).map((d) => d.policy),
      renewingSoon: dated.filter((d) => d.days >= 0 && d.days <= soon).map((d) => d.policy)
    };
  }

  /** The next renewal date on or after `fromISO` for a policy whose stored date may be in the past. */
  function nextRenewal(policy, fromISO) {
    if (!policy || !policy.renewalDate) return "";
    const from = fromISO || new Date().toISOString().slice(0, 10);
    let d = new Date(policy.renewalDate + "T00:00:00");
    const f = new Date(from + "T00:00:00");
    let guard = 0;
    while (d < f && guard++ < 100) d.setFullYear(d.getFullYear() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  const TEMPLATE_TYPE = { term_life: "TERM_LIFE", health_cover: "HEALTH", accident_disability: "ACCIDENT" };

  /**
   * Old protection goals (kind COVER) become policies. A goal only turns into a policy if some cover
   * is actually in place; a sized-but-unbought goal has nothing to hold, so it is dropped.
   * Returns { goals (without COVER goals), policies (existing + converted), moved (count converted) }.
   */
  function splitCoverGoals(goals, existingPolicies) {
    const keep = [], converted = [];
    for (const g of Array.isArray(goals) ? goals : []) {
      if (!g || String(g.kind || "").toUpperCase() !== "COVER") { keep.push(g); continue; }
      const inPlace = num(g.coverInPlaceINR);
      if (inPlace > 0 || num(g.annualPremiumINR) > 0) {
        let type = TEMPLATE_TYPE[g.templateId];
        if (!type) type = /health|mediclaim/i.test(g.name || "") ? "HEALTH" : /term|life/i.test(g.name || "") ? "TERM_LIFE" : /accident|disab/i.test(g.name || "") ? "ACCIDENT" : "OTHER";
        converted.push(normalize({ id: "pol_" + g.id, type, name: g.name, coverINR: inPlace, annualPremiumINR: g.annualPremiumINR, memberId: g.ownerId }));
      }
    }
    const policies = normalizeList((Array.isArray(existingPolicies) ? existingPolicies : []).concat(converted));
    return { goals: keep, policies, moved: converted.length, hadCover: keep.length !== (Array.isArray(goals) ? goals.length : 0) };
  }

  global.KYF_POLICIES = { TYPES, normalize, normalizeList, summarize, nextRenewal, splitCoverGoals };
})(typeof window !== "undefined" ? window : globalThis);
