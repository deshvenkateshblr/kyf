/**
 * KYF Family Portfolio Tracker — Data & Vault Lifecycle (`js/portfolio-data.js`)
 * Version: v1.33.1
 * Unified with KYF App-Level .kyf Vault Format (cadence + portfolio + goals)
 */

window.KYF_PORTFOLIO_DATA = (() => {
  const CADENCE_STORAGE_KEY = "kyf_cadence_v3";

  // ==========================================================================
  // Storage Layer (Holdings + Goals + Members)
  // Delegated directly to window.KYF_VAULT (Single IndexedDB + localStorage Owner)
  // ==========================================================================
  async function loadHoldingsFromDB() {
    return (window.KYF_VAULT ? await window.KYF_VAULT.getSection("portfolio") : []) || [];
  }

  async function saveHoldingsToDB(holdings) {
    if (window.KYF_VAULT) {
      return await window.KYF_VAULT.setSection("portfolio", holdings, { markDirty: false });
    }
  }

  async function loadGoalsFromDB() {
    return (window.KYF_VAULT ? await window.KYF_VAULT.getSection("goals") : []) || [];
  }

  async function saveGoalsToDB(goals) {
    if (window.KYF_VAULT) {
      return await window.KYF_VAULT.setSection("goals", goals, { markDirty: false });
    }
  }

  async function loadMembersFromDB() {
    return (window.KYF_VAULT ? await window.KYF_VAULT.getSection("members") : []) || [];
  }

  async function saveMembersToDB(members) {
    if (window.KYF_VAULT) {
      return await window.KYF_VAULT.setSection("members", members, { markDirty: false });
    }
  }

  async function clearDatabase() {
    if (window.KYF_VAULT) {
      await window.KYF_VAULT.setSection("portfolio", [], { markDirty: false });
      await window.KYF_VAULT.setSection("goals", [], { markDirty: false });
      await window.KYF_VAULT.setSection("members", [], { markDirty: false });
    }
    return true;
  }

  // ==========================================================================
  // App-Level Unified .kyf Vault Import / Export (Cadence + Portfolio + Goals + Members)
  // Routed through shared js/kyf-vault.js
  // ==========================================================================
  function exportAppData(holdings, goals, members) {
    if (window.KYF_VAULT) {
      return window.KYF_VAULT.save({
        portfolio: holdings,
        goals: goals,
        members: members
      });
    }

    let cadenceData = null;
    try {
      const rawCadence = localStorage.getItem(CADENCE_STORAGE_KEY);
      if (rawCadence) cadenceData = JSON.parse(rawCadence);
    } catch {}

    const payload = {
      app: "Know Your Finance",
      version: "2.0.0",
      fileType: "kyf-vault",
      encrypted: false,
      savedAt: new Date().toISOString(),
      data: {
        cadence: cadenceData || [],
        portfolio: holdings,
        goals: goals || [],
        members: members || []
      }
    };
    const jsonStr = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `my-kyf-data-${dateStr}.kyf`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 200);
    return a.download;
  }

  function parseAndExtractKyfData(text) {
    if (window.KYF_VAULT && typeof window.KYF_VAULT.parseAndExtractKyfData === "function") {
      return window.KYF_VAULT.parseAndExtractKyfData(text);
    }

    const parsed = typeof text === "string" ? JSON.parse(text) : text;
    let importedHoldings = null;
    let importedGoals = null;
    let importedCadence = null;
    let importedMembers = null;

    if (parsed && parsed.data) {
      if (Array.isArray(parsed.data.portfolio)) importedHoldings = parsed.data.portfolio;
      else if (Array.isArray(parsed.data.holdings)) importedHoldings = parsed.data.holdings;

      if (Array.isArray(parsed.data.portfolioGoals)) importedGoals = parsed.data.portfolioGoals;
      else if (Array.isArray(parsed.data.goals)) importedGoals = parsed.data.goals;

      if (Array.isArray(parsed.data.members)) importedMembers = parsed.data.members;

      if (Array.isArray(parsed.data.cadence)) importedCadence = parsed.data.cadence;
    } else if (parsed && Array.isArray(parsed.holdings)) {
      importedHoldings = parsed.holdings;
      if (Array.isArray(parsed.goals)) importedGoals = parsed.goals;
      if (Array.isArray(parsed.members)) importedMembers = parsed.members;
    } else if (Array.isArray(parsed)) {
      importedHoldings = parsed;
    }

    if (importedCadence && importedCadence.length) {
      try {
        localStorage.setItem(CADENCE_STORAGE_KEY, JSON.stringify(importedCadence));
      } catch {}
    }

    return {
      holdings: importedHoldings || [],
      goals: importedGoals || null,
      members: importedMembers || null,
      hasCadence: !!(importedCadence && importedCadence.length)
    };
  }

  return {
    loadHoldingsFromDB,
    saveHoldingsToDB,
    loadGoalsFromDB,
    saveGoalsToDB,
    loadMembersFromDB,
    saveMembersToDB,
    clearDatabase,
    exportAppData,
    parseAndExtractKyfData
  };
})();

