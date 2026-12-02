/**
 * Test Suite: VividVault Generic Module & KYF Vault Integration
 */
import fs from "fs";
import path from "path";

// 1. Mock Browser Environment (window, localStorage, indexedDB, document)
class LocalStorageMock {
  constructor() {
    this.store = {};
  }
  getItem(key) {
    return Object.prototype.hasOwnProperty.call(this.store, key) ? this.store[key] : null;
  }
  setItem(key, value) {
    this.store[key] = String(value);
  }
  removeItem(key) {
    delete this.store[key];
  }
  clear() {
    this.store = {};
  }
}

class FakeDOMElement {
  constructor(id) {
    this.id = id;
    this.listeners = {};
    this.value = "";
    this.files = [];
    this.style = {};
    this.classList = {
      add: () => {},
      remove: () => {},
      contains: () => false,
      toggle: () => {}
    };
  }
  addEventListener(event, fn) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(fn);
  }
  click() {
    if (this.listeners["click"]) {
      this.listeners["click"].forEach(fn => fn({ target: this }));
    }
  }
}

const mockLocalStorage = new LocalStorageMock();
const elements = {};

global.window = global;
global.localStorage = mockLocalStorage;
global.document = {
  readyState: "complete",
  getElementById: (id) => {
    if (!elements[id]) elements[id] = new FakeDOMElement(id);
    return elements[id];
  },
  createElement: (tag) => new FakeDOMElement(tag),
  body: {
    appendChild: () => {},
    removeChild: () => {}
  },
  addEventListener: () => {},
  dispatchEvent: () => true
};
global.URL = {
  createObjectURL: () => "blob://fake-url",
  revokeObjectURL: () => {}
};
global.Blob = class Blob {
  constructor(content, opts) {
    this.content = content;
    this.opts = opts;
  }
};

// Simple in-memory mock for IndexedDB
const idbDatabases = {};
global.indexedDB = {
  open: (name, version) => {
    const req = {
      onsuccess: null,
      onerror: null,
      onupgradeneeded: null,
      result: null
    };
    setTimeout(() => {
      if (!idbDatabases[name]) {
        idbDatabases[name] = {
          name,
          version,
          objectStoreNames: {
            contains: (s) => !!idbDatabases[name].stores[s]
          },
          stores: {},
          createObjectStore: (s, opts) => {
            idbDatabases[name].stores[s] = { items: {}, opts };
          },
          transaction: (storeNames, mode) => {
            const arr = Array.isArray(storeNames) ? storeNames : [storeNames];
            const txObj = {
              oncomplete: null,
              onerror: null,
              objectStore: (s) => ({
                getAll: () => {
                  const getReq = { onsuccess: null, onerror: null, result: [] };
                  setTimeout(() => {
                    const st = idbDatabases[name].stores[s];
                    getReq.result = st ? Object.values(st.items) : [];
                    if (getReq.onsuccess) getReq.onsuccess();
                  }, 0);
                  return getReq;
                },
                put: (item) => {
                  const st = idbDatabases[name].stores[s];
                  if (st) {
                    const key = st.opts && st.opts.keyPath ? item[st.opts.keyPath] : (item.id || item.key || JSON.stringify(item));
                    st.items[key] = item;
                  }
                },
                clear: () => {
                  const st = idbDatabases[name].stores[s];
                  if (st) st.items = {};
                }
              })
            };
            setTimeout(() => {
              if (txObj.oncomplete) txObj.oncomplete();
            }, 0);
            return txObj;
          }
        };
        if (req.onupgradeneeded) {
          req.onupgradeneeded({ target: { result: idbDatabases[name] } });
        }
      }
      req.result = idbDatabases[name];
      if (req.onsuccess) req.onsuccess();
    }, 0);
    return req;
  }
};

// Load kyf-vault.js and portfolio-data.js code
eval(fs.readFileSync(path.resolve("js/kyf-goals.js"), "utf8"));
eval(fs.readFileSync(path.resolve("js/kyf-policies.js"), "utf8"));
eval(fs.readFileSync(path.resolve("js/vivid-vault.js"), "utf8"));
const vaultCode = fs.readFileSync(path.resolve("js/kyf-vault.js"), "utf8");
eval(vaultCode);
const pDataCode = fs.readFileSync(path.resolve("js/portfolio-data.js"), "utf8");
eval(pDataCode);

console.log("=== RUNNING VAULT VERIFICATION TESTS ===");

let passed = 0;
let failed = 0;

function assert(condition, testName) {
  if (condition) {
    console.log(`  ✓ ${testName}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${testName}`);
    failed++;
  }
}

async function runTests() {
  // Test 1: VividVault Generic Module standalone capability
  console.log("\n[TEST GROUP 1] Generic VividVault Module");
  assert(typeof global.VividVault === "function", "VividVault class is exposed globally");

  const myAppVault = new global.VividVault({
    appName: "WordPower",
    appSlug: "wordpower",
    fileExtension: ".wp",
    fileType: "wordpower-vault",
    defaultBaseName: "my-words"
  });

  let savedWords = [];
  myAppVault.registerSection("vocabulary", {
    read: async () => savedWords,
    write: async (data) => { savedWords = data; },
    summary: (data) => `${data.length} vocabulary words`
  });

  savedWords = [{ word: "compounding", mastered: true }, { word: "inflation", mastered: false }];
  const payload1 = await myAppVault.createPayload();
  assert(payload1.app === "WordPower", "Payload has correct app metadata");
  assert(payload1.fileType === "wordpower-vault", "Payload has correct fileType");
  assert(payload1.data.vocabulary.length === 2, "Payload contains registered section data");

  // Test 2: Non-destructive round-trip with unknown extra sections
  console.log("\n[TEST GROUP 2] Non-Destructive Extra / Unknown Section Preservation");
  const foreignData = {
    app: "WordPower",
    version: "1.0",
    data: {
      vocabulary: [{ word: "yield", mastered: true }],
      userNotes: "Keep this safe!",
      customTheme: { font: "serif", mode: "dark" }
    }
  };

  const importResult = await myAppVault.importPayload(foreignData, "user-data.wp");
  assert(importResult.success === true, "Import succeeded");
  assert(savedWords.length === 1 && savedWords[0].word === "yield", "Section handler was invoked with new data");

  // Now create a payload again — extra data should be non-destructively preserved!
  const roundTripPayload = await myAppVault.createPayload();
  assert(roundTripPayload.data.userNotes === "Keep this safe!", "Unknown key userNotes was preserved");
  assert(roundTripPayload.data.customTheme.mode === "dark", "Unknown object customTheme was preserved");
  assert(roundTripPayload.data.vocabulary.length === 1, "Registered section vocabulary is intact");

  // Test 3: KYF_VAULT Application Specialization
  console.log("\n[TEST GROUP 3] KYF_VAULT Multi-Section Integration");
  assert(global.KYF_VAULT !== undefined, "KYF_VAULT instance is exposed globally");

  // Populate mock data in different stores:
  // 1. Cadence in localStorage
  const mockCadence = [
    { id: "cad_tax", title: "Advance Tax Q4", status: "active", cadenceCategory: "Quarterly" },
    { id: "cad_rebal", title: "Annual Rebalancing", status: "done", cadenceCategory: "Annual" }
  ];
  mockLocalStorage.setItem("kyf_cadence_v3", JSON.stringify(mockCadence));

  // 2. Life Goals in localStorage
  const mockLifeGoals = [
    { id: "g_retire", title: "Retirement Corpus", presentValue: 25000000, inflationRate: 6.0, expectedReturn: 12.0 }
  ];
  mockLocalStorage.setItem("kyf_goals_v1", JSON.stringify(mockLifeGoals));

  // 3. Portfolio Holdings in IndexedDB & localStorage cache
  const mockHoldings = [
    { id: "hold_sbin", name: "State Bank of India", assetClass: "Equities", investedValue: 320000 },
    { id: "hold_gold", name: "24K Gold Bar", assetClass: "Commodities & Gold", investedValue: 720000 }
  ];
  mockLocalStorage.setItem("kyf_user_holdings", JSON.stringify(mockHoldings));

  // 4. Portfolio Goals (Envelopes)
  const mockPortfolioGoals = [
    { id: "pgoal_home", name: "Buy Family Home", baseTargetINR: 15000000, targetYear: 2026 }
  ];
  mockLocalStorage.setItem("kyf_user_goals", JSON.stringify(mockPortfolioGoals));

  // 5. Family Members (First-Class)
  const mockMembers = [
    { id: "mem_self", name: "Self", role: "Self", avatar: "👤" },
    { id: "mem_spouse", name: "Spouse", role: "Spouse", avatar: "👩" },
    { id: "mem_aarav", name: "Aarav", role: "Child", avatar: "👦" }
  ];
  mockLocalStorage.setItem("kyf_user_members", JSON.stringify(mockMembers));

  // Create unified payload
  const kyfPayload = await global.KYF_VAULT.createPayload();
  assert(kyfPayload.app === "Know Your Finance", "KYF app name correct");
  assert(kyfPayload.fileType === "kyf-vault", "KYF fileType correct");
  assert(Array.isArray(kyfPayload.data.cadence) && kyfPayload.data.cadence.length === 2, "Unified payload includes cadence");
  assert(Array.isArray(kyfPayload.data.portfolio) && kyfPayload.data.portfolio.length === 2, "Unified payload includes portfolio holdings");
  assert(kyfPayload.data.portfolioGoals === undefined, "v3 payload has no separate portfolioGoals list");
  assert(Array.isArray(kyfPayload.data.goals) && kyfPayload.data.goals.length === 2, "Planner + portfolio goals are merged into ONE goals list");
  const retire = kyfPayload.data.goals.find((g) => g.id === "g_retire");
  assert(retire && retire.name === "Retirement Corpus" && retire.baseTargetINR === 25000000 && retire.priority, "Planner goal converted to the unified schema");
  assert(kyfPayload.version === "3.0.0", "File format is stamped 3.0.0");
  assert(mockLocalStorage.getItem("kyf_goals_v1") === null, "Retired planner store was absorbed and removed");
  assert(Array.isArray(kyfPayload.data.members) && kyfPayload.data.members.length === 3, "Unified payload includes first-class family members");

  // Test 4: Cadence Page Save / Open Round-Trip
  console.log("\n[TEST GROUP 4] Cadence Page Saving & Opening (The Primary Bug Fix)");
  // Simulate Cadence page active hook
  let cadencePageActivities = [
    { id: "cad_tax", title: "Advance Tax Q4", status: "done", cadenceCategory: "Quarterly" },
    { id: "cad_health", title: "Health Shield Review", status: "active", cadenceCategory: "Annual" }
  ];

  global.KYF_VAULT.registerPageHook({
    pageName: "cadence",
    getLocalData: () => ({ cadence: cadencePageActivities }),
    onAfterOpen: (vaultData) => {
      cadencePageActivities = vaultData.cadence;
    }
  });

  // Cadence page triggers a save
  const cadenceSavePayload = await global.KYF_VAULT.createPayload();
  assert(cadenceSavePayload.data.cadence.length === 2, "Cadence data is freshest from page hook");
  assert(cadenceSavePayload.data.cadence[0].status === "done", "Checked off item in cadence is updated");
  assert(cadenceSavePayload.data.portfolio.length === 2, "PORTFOLIO WAS NOT LOST when saving from cadence page!");
  assert(cadenceSavePayload.data.goals.length === 2, "GOALS WERE NOT LOST when saving from cadence page!");

  // Test 5: Market Performance Save Round-Trip
  console.log("\n[TEST GROUP 5] Market Performance Page Saving");
  global.KYF_VAULT.registerPageHook({
    pageName: "market-performance",
    getLocalData: () => ({ marketReviewDate: "2026-11-09T06:00:00.000Z" })
  });

  const mpSavePayload = await global.KYF_VAULT.createPayload();
  assert(mpSavePayload.data.marketReviewDate === "2026-11-09T06:00:00.000Z", "Market review date included");
  assert(mpSavePayload.data.cadence.length === 2, "Cadence not lost when saving from market-performance");
  assert(mpSavePayload.data.portfolio.length === 2, "Portfolio not lost when saving from market-performance");
  assert(mpSavePayload.data.goals.length === 2, "Goals not lost when saving from market-performance");

  // Test 6: Legacy Payloads Backward Compatibility
  console.log("\n[TEST GROUP 6] Legacy Format Backward Compatibility");

  // Case A: Old cadence-only export
  const legacyCadenceOnly = {
    app: "Know Your Finance",
    version: "1.0",
    fileType: "kyf-vault",
    data: {
      cadence: [{ id: "legacy_item", title: "Old Cadence Task", recurrence: "Monthly" }]
    }
  };
  const parseResultA = await global.KYF_VAULT.parseFile(JSON.stringify(legacyCadenceOnly));
  assert(parseResultA.payload.data.cadence.length === 1, "Legacy cadence-only payload correctly parsed");

  // Case B: Old portfolio export where data.goals were portfolio envelopes
  const legacyPortfolioFile = {
    app: "Know Your Finance",
    version: "1.3.0",
    fileType: "kyf-vault",
    data: {
      cadence: [],
      portfolio: [{ id: "h1", name: "Reliance", assetClass: "Equities" }],
      goals: [{ id: "g1", name: "Buy Home", baseTargetINR: 10000000, targetYear: 2028 }]
    }
  };
  const parseResultB = await global.KYF_VAULT.parseFile(JSON.stringify(legacyPortfolioFile));
  assert(parseResultB.payload.data.portfolio.length === 1, "Portfolio holdings mapped");
  assert(parseResultB.payload.data.goals.length === 1 && parseResultB.payload.data.goals[0].baseTargetINR === 10000000, "Old portfolio goals land in the unified goals list");
  assert(parseResultB.payload.data.portfolioGoals === undefined, "No portfolioGoals key after normalising");

  // Case B2: v2 file carrying BOTH goal lists + generic milestone cards
  const v2Both = {
    app: "Know Your Finance", version: "2.0.0", fileType: "kyf-vault",
    data: {
      cadence: [{ id: "goal-home", section: "goals", status: "active", title: "Buy My First Home" }, { id: "goal-car", section: "goals", status: "done", title: "Car" }, { id: "house-tax", section: "housekeeping", status: "active", title: "Tax" }],
      goals: [{ id: "p1", title: "Child College", category: "education", priority: "essential", years: 10, presentValue: 4000000, inflationRate: 10, expectedReturn: 12, currentSavings: 800000, status: "achieved" }],
      portfolioGoals: [{ id: "e1", name: "Family Home", baseTargetINR: 15000000, targetYear: 2030, priority: "COMPLETED" }]
    }
  };
  const parsedV2 = (await global.KYF_VAULT.parseFile(JSON.stringify(v2Both))).payload.data;
  assert(parsedV2.goals.length === 2, "v2 planner + portfolio goals merged");
  const college = parsedV2.goals.find((g) => g.id === "p1");
  assert(college.inflationCategory === "EDUCATION" && college.manualSavedINR === 800000 && college.status === "ACHIEVED" && college.priority === "ESSENTIAL", "Planner fields mapped (education inflation, savings, status, priority)");
  const fam = parsedV2.goals.find((g) => g.id === "e1");
  assert(fam.status === "ACHIEVED" && fam.priority === "ESSENTIAL", "Legacy priority 'COMPLETED' became status ACHIEVED");
  assert(!parsedV2.cadence.some((a) => a.id === "goal-home") && parsedV2.cadence.some((a) => a.id === "goal-car") && parsedV2.cadence.some((a) => a.id === "house-tax"), "Untouched generic milestone cards dropped; edited/housekeeping cards kept");

  // Case C: Raw array of cadence activities
  const rawArray = [
    { id: "act1", title: "SIP Auto-Debit", recurrence: "Monthly" }
  ];
  const parseResultC = await global.KYF_VAULT.parseFile(JSON.stringify(rawArray));
  assert(Array.isArray(parseResultC.payload.data.cadence), "Raw array normalized to cadence section");

  // Test 7: parseAndExtractKyfData adapter
  console.log("\n[TEST GROUP 7] KYF_VAULT.parseAndExtractKyfData adapter for portfolio-data.js");
  const extracted = global.KYF_VAULT.parseAndExtractKyfData(JSON.stringify(legacyPortfolioFile));
  assert(extracted.holdings.length === 1, "Adapter returned holdings");
  assert(extracted.goals.length === 1, "Adapter returned goals");

  // Test 8: First-Class Family Members (Can exist before any holdings)
  console.log("\n[TEST GROUP 8] First-Class Family Members (Members exist before holdings)");
  // Clear holdings completely to test 0 holdings scenario
  mockLocalStorage.removeItem("kyf_user_holdings");
  await global.KYF_PORTFOLIO_DATA.clearDatabase();

  const emptyHoldings = await global.KYF_PORTFOLIO_DATA.loadHoldingsFromDB();
  assert(emptyHoldings.length === 0, "Holdings database is empty (0 holdings)");

  // Save new first-class members before any holding exists
  const initialMembers = [
    { id: "mem_self", name: "Self", role: "Self", avatar: "👤" },
    { id: "mem_kavita", name: "Kavita", role: "Spouse", avatar: "👩" },
    { id: "mem_kid", name: "Aarav", role: "Child", avatar: "👦" }
  ];
  await global.KYF_PORTFOLIO_DATA.saveMembersToDB(initialMembers);
  const loadedMembers = await global.KYF_PORTFOLIO_DATA.loadMembersFromDB();
  assert(loadedMembers.length === 3, "First-class members successfully saved & loaded with 0 holdings");
  assert(loadedMembers[0].name === "Self", "First member is 'Self'");
  assert(loadedMembers[1].name === "Kavita", "Second member is 'Kavita'");
  assert(loadedMembers[2].name === "Aarav", "Third member is 'Aarav'");

  // Test 9: Elimination of Data Corruption (loadHoldingsFromDB never renames "Self" or "Spouse")
  console.log("\n[TEST GROUP 9] Elimination of Real Data Corruption in loadHoldingsFromDB");
  const userRealHoldings = [
    { id: "h_self", name: "HDFC Bank", member: "Self", assetClass: "Equities", currentValue: 50000 },
    { id: "h_spouse", name: "ICICI Prudential MF", member: "Spouse", assetClass: "Mutual Funds", currentValue: 30000 },
    { id: "h_father", name: "Senior Citizen FD", member: "Father", assetClass: "Fixed Income", currentValue: 100000 },
    { id: "h_mother", name: "Sovereign Gold Bond", member: "Mother", assetClass: "Gold", currentValue: 25000 },
    { id: "h_child", name: "Sukanya Samriddhi", member: "Ananya", assetClass: "Fixed Income", currentValue: 15000 }
  ];

  await global.KYF_PORTFOLIO_DATA.saveHoldingsToDB(userRealHoldings);
  const loadedHoldings = await global.KYF_PORTFOLIO_DATA.loadHoldingsFromDB();

  assert(loadedHoldings.length === 5, "All 5 user holdings loaded from database");
  assert(loadedHoldings[0].member === "Self", "Holding member 'Self' was NOT renamed to 'Rajesh'!");
  assert(loadedHoldings[1].member === "Spouse", "Holding member 'Spouse' was NOT renamed to 'Priya'!");
  assert(loadedHoldings[2].member === "Father", "Holding member 'Father' was NOT renamed to 'Ramesh'!");
  assert(loadedHoldings[3].member === "Mother", "Holding member 'Mother' was NOT renamed to 'Sunita'!");
  assert(loadedHoldings[4].member === "Ananya", "Custom user member 'Ananya' is intact");

  // Round-trip into KYF Vault payload and verify member field
  const vaultWithMembers = await global.KYF_VAULT.createPayload();
  assert(Array.isArray(vaultWithMembers.data.members) && vaultWithMembers.data.members.length === 3, "Vault payload contains all first-class members");
  assert(vaultWithMembers.data.portfolio[0].member === "Self", "Vault portfolio holding preserves member 'Self'");
  assert(vaultWithMembers.data.portfolio[1].member === "Spouse", "Vault portfolio holding preserves member 'Spouse'");

  // Test 10: Ghost-resurrection test
  console.log("\n[TEST GROUP 10] Ghost-Resurrection Prevention");
  await global.KYF_VAULT.setSection("portfolio", [
    { id: "h1", name: "Asset 1", assetClass: "Equities" },
    { id: "h2", name: "Asset 2", assetClass: "Fixed Income" }
  ]);
  await global.KYF_VAULT.setSection("portfolio", []);
  const ghostCheck = await global.KYF_VAULT.getSection("portfolio");
  assert(Array.isArray(ghostCheck) && ghostCheck.length === 0, "Ghost-resurrection test: writing empty holdings returns [] and does not resurrect from localStorage");

  // Test 11: setSection dirty-state test
  console.log("\n[TEST GROUP 11] setSection Dirty-State Tracking");
  global.KYF_VAULT.markClean();
  await global.KYF_VAULT.setSection("cadence", []);
  assert(global.KYF_VAULT.isDirty() === true, "setSection dirty-state test: setting section marks vault as dirty");

  // Test 12: Multi-app isolation test
  console.log("\n[TEST GROUP 12] Multi-App Storage Isolation");
  global.KYF_VAULT.markClean();
  const kyt = new global.VividVault({ appSlug: "kyt", fileExtension: ".kyt" });
  kyt.markDirty();
  assert(kyt.isDirty() === true, "KYT vault is dirty");
  assert(mockLocalStorage.getItem("kyf_unsaved_since_save") !== "1", "Multi-app isolation test: kyt.markDirty() does not mutate kyf_unsaved_since_save");
  assert(global.KYF_VAULT.isDirty() === false, "KYF_VAULT remains clean");

  // Test 13: protection goals migrate into policies
  console.log("\n[TEST GROUP 13] Protection goals become policies");
  {
    const old = { app: "Know Your Finance", version: "3.0.0", fileType: "kyf-vault", data: { goals: [
      { id: "home", name: "Home", baseTargetINR: 5000000, targetYear: 2035 },
      { id: "t1", name: "Term life cover", kind: "COVER", templateId: "term_life", coverNeededINR: 20000000, coverInPlaceINR: 10000000, annualPremiumINR: 18000 },
      { id: "h1", name: "Health cover", kind: "COVER", templateId: "health_cover", coverNeededINR: 1000000, coverInPlaceINR: 0, annualPremiumINR: 0 }] } };
    const n = global.KYF_VAULT.normalizePayload ? global.KYF_VAULT.normalizePayload(old) : null;
    assert(n && n.data.goals.length === 1 && n.data.goals[0].id === "home", "opening an old file keeps real goals and removes protection goals");
    assert(n && n.data.policies.length === 1 && n.data.policies[0].type === "TERM_LIFE" && n.data.policies[0].coverINR === 10000000 && n.data.policies[0].annualPremiumINR === 18000, "a protection goal with cover in place becomes a term policy");
    assert(n && !n.data.policies.some((p) => p.type === "HEALTH"), "a sized-but-unbought protection goal is not turned into a policy");
    await global.KYF_VAULT.setSection("policies", [{ id: "p1", type: "HEALTH", name: "Star Health", coverINR: 1000000, annualPremiumINR: 20000, renewalDate: "2027-03-01" }], { markDirty: false });
    const pl = await global.KYF_VAULT.getSection("policies");
    assert(pl.length === 1 && pl[0].renewalDate === "2027-03-01", "policies save and read back");
    const payload = await global.KYF_VAULT.createPayload();
    assert(Array.isArray(payload.data.policies) && payload.data.policies.length === 1, "policies are written into the .kyf file");
    await global.KYF_VAULT.setSection("goals", [{ id: "g9", name: "Old cover", kind: "COVER", templateId: "term_life", coverInPlaceINR: 5000000, annualPremiumINR: 9000 }, { id: "g8", name: "Car", baseTargetINR: 800000, targetYear: 2030 }], { markDirty: false });
    const goalsNow = await global.KYF_VAULT.getSection("goals");
    const polsNow = await global.KYF_VAULT.getSection("policies");
    assert(!goalsNow.some((g) => g.kind === "COVER") && goalsNow.some((g) => g.id === "g8"), "saving a protection goal moves it out of goals");
    assert(polsNow.length === 2 && polsNow.some((p) => p.id === "pol_g9"), "and into policies, next to the existing one");
    await global.KYF_VAULT.setSection("policies", [], { markDirty: false });
    await global.KYF_VAULT.setSection("goals", [], { markDirty: false });
  }

  console.log(`\n========================================`);
  console.log(`TEST SUMMARY: ${passed} passed, ${failed} failed`);
  console.log(`========================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error("Test execution threw error:", err);
  process.exit(1);
});
