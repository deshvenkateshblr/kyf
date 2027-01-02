/**
 * KYF Vault Configuration (`js/kyf-vault.js`)
 * Version: v1.43.0
 * Requires: js/vivid-vault.js
 */
(function (global) {
  "use strict";

  const VividVault = global.VividVault;
  if (!VividVault) {
    throw new Error("[KYF Vault] VividVault not found. Load js/vivid-vault.js before js/kyf-vault.js.");
  }

  const KYF_DB_NAME = "KYF_PORTFOLIO_DB";
  const KYF_DB_VERSION = 3;
  const KYF_STORES = ["holdings", "goals", "members"];
  const STORAGE_KEY_GOALS_LEGACY = "kyf_goals_v1";

  function unifyGoals(...lists) {
    if (global.KYF_GOALS) return global.KYF_GOALS.mergeGoalLists(...lists);
    const out = [];
    for (const l of lists) if (Array.isArray(l)) out.push(...l);
    return out;
  }

  function normalizeKyfPayload(parsed) {
    if (!parsed) return null;

    if (Array.isArray(parsed)) {
      if (parsed.length === 0) return { data: {} };
      const sample = parsed[0];
      if (sample && (sample.recurrence || sample.cadenceCategory || sample.dueDate || sample.monthDue || sample.quarterDue)) {
        return { data: { cadence: parsed } };
      }
      if (sample && (sample.assetClass || sample.instrumentMeta || sample.pricingMode)) {
        return { data: { portfolio: parsed } };
      }
      if (sample && (sample.presentValue !== undefined || sample.inflationRate !== undefined || sample.expectedReturn !== undefined ||
                     sample.baseTargetINR !== undefined || sample.targetYear !== undefined || sample.secondaryTarget !== undefined)) {
        return { data: { goals: unifyGoals(parsed) } };
      }
      return { data: { cadence: parsed } };
    }

    const rawData = (parsed.data && typeof parsed.data === "object" && !Array.isArray(parsed.data))
      ? parsed.data
      : parsed;

    const normalizedData = {};
    if (Array.isArray(rawData.cadence)) normalizedData.cadence = rawData.cadence;
    if (Array.isArray(rawData.portfolio)) normalizedData.portfolio = rawData.portfolio;
    else if (Array.isArray(rawData.holdings)) normalizedData.portfolio = rawData.holdings;
    if (Array.isArray(rawData.members)) normalizedData.members = rawData.members;
    if (Array.isArray(rawData.goals) || Array.isArray(rawData.portfolioGoals)) {
      normalizedData.goals = unifyGoals(rawData.portfolioGoals, rawData.goals);
    }
    if (Array.isArray(rawData.policies)) normalizedData.policies = rawData.policies;
    // Older files kept protection as goals; they become policies you hold
    if (global.KYF_POLICIES && Array.isArray(normalizedData.goals)) {
      const sp = global.KYF_POLICIES.splitCoverGoals(normalizedData.goals, normalizedData.policies);
      if (sp.hadCover || sp.policies.length) { normalizedData.goals = sp.goals; normalizedData.policies = sp.policies; }
    }
    if (Array.isArray(normalizedData.cadence) && !/^3\./.test(String(parsed.version || ""))) {
      normalizedData.cadence = global.KYF_GOALS ? global.KYF_GOALS.migrateCadence(normalizedData.cadence) : normalizedData.cadence;
    }

    for (const [key, val] of Object.entries(rawData)) {
      if (!["cadence", "portfolio", "holdings", "portfolioGoals", "goals", "members", "policies"].includes(key)) {
        normalizedData[key] = val;
      }
    }

    return {
      app: parsed.app || "Know Your Finance",
      version: "3.0.0",
      fileType: parsed.fileType || "kyf-vault",
      encrypted: parsed.encrypted || false,
      savedAt: parsed.savedAt || new Date().toISOString(),
      data: normalizedData
    };
  }

  // Only KYF files (or older ones holding KYF data) may be opened
  function readKyfFile(parsed) {
    const out = normalizeKyfPayload(parsed);
    const known = ["cadence", "portfolio", "goals", "members", "policies"];
    const type = parsed && parsed.fileType;
    if (!out || (type ? type !== "kyf-vault" : !known.some((k) => Array.isArray(out.data[k])))) {
      throw new Error("This is not a KYF file, so nothing was changed.");
    }
    return out;
  }

  // Is there anything of the person's in this browser?
  async function hasData() {
    for (const name of KYF_VAULT.sections.keys()) {
      let value = await KYF_VAULT.getSection(name);
      // Portfolio creates "Self" by itself on a first visit: that is not the person's data
      if (name === "members" && Array.isArray(value)) value = value.filter((m) => !(m && m.id === "mem_self" && m.name === "Self"));
      if (Array.isArray(value) && value.length) return true;
    }
    const settings = KYF_VAULT.getExtraData().settings;
    return !!(settings && Object.values(settings).some(Boolean));
  }

  const OLD_DEFAULT_NAME = "my-kyf-data"; // what files were called before names were asked

  const KYF_VAULT = new VividVault({
    appName: "Know Your Finance",
    appSlug: "kyf",
    fileExtension: ".kyf",
    fileType: "kyf-vault",
    version: "3.0.0",
    defaultBaseName: "kyf",
    askName: true,
    onEvent: (name) => { if (global.KYF_COUNT) global.KYF_COUNT(name); },
    beforeImport: async () =>
      !(await hasData()) ||
      global.confirm("Open this file? It replaces your data in this browser now. (Save first if you want to keep it.)"),
    extraStorageKey: "_kyf_vault_extra",
    unsavedKey: "kyf_unsaved_since_save",
    uiSelectors: {
      fileInput: "kyfFileInput",
      openBtn: "navOpenFileBtn",
      openBtnSecondary: "openFileHeroBtn",
      saveBtn: "navSaveDataBtn",
      saveBtnSecondary: "exportCadenceBtn"
    },
    toastIds: [], // one message style on every page: the vault's own, styled in css/kyf-footer.css
    normalizePayload: readKyfFile
  });

  // 1. Cadence
  KYF_VAULT.registerSection("cadence", VividVault.localStorageAdapter("kyf_cadence_v3", {
    legacyKeys: ["kyf_cadence_v2", "kyf_cadence_v1"],
    summary: (a) => (Array.isArray(a) ? `${a.length} activities` : "")
  }));

  // 2. Portfolio Holdings
  KYF_VAULT.registerSection("portfolio", VividVault.indexedDBAdapter({
    dbName: KYF_DB_NAME,
    dbVersion: KYF_DB_VERSION,
    storeName: "holdings",
    allStores: KYF_STORES,
    cacheKey: "kyf_user_holdings",
    summary: (h) => (Array.isArray(h) ? `${h.length} holdings` : "")
  }));

  // 3. Goals (with one-time legacy kyf_goals_v1 absorb)
  const goalsAdapter = VividVault.indexedDBAdapter({
    dbName: KYF_DB_NAME,
    dbVersion: KYF_DB_VERSION,
    storeName: "goals",
    allStores: KYF_STORES,
    cacheKey: "kyf_user_goals",
    summary: (g) => (Array.isArray(g) ? `${g.length} goals` : "")
  });

  // 3b. Protection you hold (term, health, ...): not a goal, so it is its own section
  const policiesAdapter = VividVault.localStorageAdapter("kyf_policies_v1", {
    summary: (a) => (Array.isArray(a) ? `${a.length} policies` : "")
  });
  KYF_VAULT.registerSection("policies", {
    read: async () => (global.KYF_POLICIES ? global.KYF_POLICIES.normalizeList(await policiesAdapter.read()) : await policiesAdapter.read()),
    write: async (list) => policiesAdapter.write(global.KYF_POLICIES ? global.KYF_POLICIES.normalizeList(list) : list),
    summary: policiesAdapter.summary,
    validate: (a) => Array.isArray(a)
  });

  KYF_VAULT.registerSection("goals", {
    read: async () => {
      const stored = await goalsAdapter.read();
      let legacy = [];
      try {
        const raw = localStorage.getItem(STORAGE_KEY_GOALS_LEGACY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) legacy = parsed;
        }
      } catch {}
      let list = unifyGoals(stored, legacy);
      // Protection used to be a goal. Move any that are left into policies, once.
      if (global.KYF_POLICIES && list.some((g) => g && g.kind === "COVER")) {
        const sp = global.KYF_POLICIES.splitCoverGoals(list, await policiesAdapter.read());
        list = sp.goals;
        await policiesAdapter.write(sp.policies);
        await goalsAdapter.write(list);
      }
      if (legacy.length) {
        await goalsAdapter.write(list);
        try { localStorage.removeItem(STORAGE_KEY_GOALS_LEGACY); } catch {}
      }
      return list;
    },
    write: async (goals) => {
      if (!Array.isArray(goals)) return;
      let list = unifyGoals(goals);
      if (global.KYF_POLICIES && list.some((g) => g && g.kind === "COVER")) {
        const sp = global.KYF_POLICIES.splitCoverGoals(list, await policiesAdapter.read());
        list = sp.goals;
        await policiesAdapter.write(sp.policies);
      }
      await goalsAdapter.write(list);
      try { localStorage.removeItem(STORAGE_KEY_GOALS_LEGACY); } catch {}
    },
    summary: goalsAdapter.summary,
    validate: goalsAdapter.validate
  });

  // 4. Family Members
  KYF_VAULT.registerSection("members", VividVault.indexedDBAdapter({
    dbName: KYF_DB_NAME,
    dbVersion: KYF_DB_VERSION,
    storeName: "members",
    allStores: KYF_STORES,
    cacheKey: "kyf_user_members",
    summary: (m) => (Array.isArray(m) ? `${m.length} family members` : "")
  }));

  // Compatibility helpers
  KYF_VAULT.parseAndExtractKyfData = function (text) {
    try {
      const parsed = typeof text === "string" ? JSON.parse(text) : text;
      const normalized = normalizeKyfPayload(parsed);
      const d = normalized ? normalized.data : {};
      return {
        holdings: d.portfolio || [],
        goals: d.goals || [],
        members: d.members || [],
        hasCadence: !!(d.cadence && d.cadence.length)
      };
    } catch (err) {
      console.error("[KYF Vault] parseAndExtractKyfData error:", err);
      return { holdings: [], goals: [], members: [], hasCadence: false };
    }
  };

  // With nothing left here, the next Save may be for someone else: ask for the name again
  const save = KYF_VAULT.save.bind(KYF_VAULT);
  KYF_VAULT.save = async function (overrideData) {
    if (!(await hasData())) KYF_VAULT.chosenName = null;
    return save(overrideData);
  };

  // An old default file name is not a name the person chose
  KYF_VAULT.registerPageHook({
    pageName: "kyf-file-name",
    onAfterOpen: () => { if (KYF_VAULT.chosenName === OLD_DEFAULT_NAME) KYF_VAULT.chosenName = null; }
  });

  // Start over: leave no KYF data in this browser. The site is shared with other apps, so only
  // KYF's own keys go (never storage.clear()). The owner's "don't count my visits" choice stays.
  KYF_VAULT.startOver = async function () {
    if (!global.confirm("Start over? This clears your KYF data saved in this browser. Files you have saved are not touched. (Save first if you want to keep it.)")) return;
    for (const name of KYF_VAULT.sections.keys()) {
      try { await KYF_VAULT.setSection(name, [], { markDirty: false }); } catch (e) { /* database is deleted below */ }
    }
    for (const kind of ["localStorage", "sessionStorage"]) {
      try {
        const store = global[kind];
        Object.keys(store).filter((k) => /^_?kyf_/.test(k) && k !== "kyf_nocount").forEach((k) => store.removeItem(k));
      } catch (e) { /* storage blocked: nothing kept there */ }
    }
    await new Promise((done) => {
      try {
        const req = global.indexedDB.deleteDatabase(KYF_DB_NAME);
        req.onsuccess = req.onerror = req.onblocked = () => done();
      } catch (e) { done(); }
    });
    global.location.href = "index.html";
  };

  KYF_VAULT.bindPageUI = function (selectors = {}) {
    return KYF_VAULT.bindUI(selectors);
  };

  global.KYF_VAULT = KYF_VAULT;

  if (typeof document !== "undefined") {
    const autoInit = () => KYF_VAULT.bindPageUI();
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", autoInit);
    else autoInit();
  }
})(typeof window !== "undefined" ? window : globalThis);