# KYF (Know Your Finance) — Architecture & Contracts

**Stack:** 100% Client-Side Vanilla HTML5, CSS3, ES6+ JS (Zero Server, GitHub Pages CDN).  
**Persistence:** `js/vivid-vault.js` (shared engine, copied from the `common` repo; do not edit here) + `js/kyf-vault.js` (KYF config: IndexedDB `KYF_PORTFOLIO_DB` + `localStorage` cache + `.kyf` file export/import).

---

## 1. Three-Ring System Map

### Ring 1 — Global Shell (Loaded on all 8 HTML pages)
- `js/vivid-vault.js` → `window.VividVault` (generic vault core, adapters, dirty state)
- `js/kyf-vault.js` → `window.KYF_VAULT` (sections: `cadence`, `portfolio`, `goals`, `members`)
- `js/kyf-features.js` → `window.KYF_FEATURES` (canonical feature catalog)
- `js/kyf-nav.js` → injects canonical top navigation, mobile drawer, Open/Save triggers
- `js/kyf-footer.js` → `window.KYF_APP_VERSION`, sticky footer, cache refresh

### Ring 2 — Core Plan Loop
| Page | Controller | Pure Engines | Shared Overlays | Vault Sections |
| :--- | :--- | :--- | :--- | :--- |
| `index.html` | `js/kyf-home.js` | `kyf-goals.js`, `kyf-path.js` | `kyf-journey.js`, `kyf-money-word.js` | Reads `cadence`, `goals`, `portfolio` |
| `portfolio.html` | `js/portfolio-app.js` | `portfolio-engine.js`, `portfolio-importer.js`, `portfolio-data.js`, `kyf-goals.js` | `kyf-journey.js`, `kyf-assign.js`, `kyf-terms.js` | R/W `portfolio`, `goals`, `members`, `extra.currency` |
| `goals.html` | `js/goals-app.js` | `kyf-goals.js`, `portfolio-engine.js` | `kyf-journey.js`, `kyf-assign.js`, `kyf-terms.js` | R/W `goals`, `portfolio`, `extra.settings` |
| `cadence.html` | `js/cadence-app.js` | `kyf-path.js`, `kyf-goals.js` | — | R/W `cadence`; Reads `goals` |

### Ring 3 — Self-Paced Tools & Learning Spokes
| Page | Controller | Pure Engines / Data |
| :--- | :--- | :--- |
| `market-performance.html` | `js/market-performance.js`, `js/market-dashboard.js` | `data/market-*.js` |
| `loans.html` | `js/loans-app.js` | `js/kyf-loan-math.js`, `data/market-pulse.js` |
| `real-estate-calculator.html` | `js/real-estate-calculator.js` | `data/market-realestate.js` |
| `learn.html` | `js/kyf-learn.js` | `data/kyf-curriculum.js`, `data/kyf-terms.js` |

---

### Litmus (separate from the plan loop)
`litmus.html` and `litmus-advisor.html` use `js/kyf-litmus-core.js` (no DOM), `js/kyf-litmus-ui.js` and their own `VividVault` instances. They do not load `kyf-vault.js` or `kyf-nav.js`.

## 2. Script Load-Order Invariants
1. `js/vivid-vault.js` MUST load before `js/kyf-vault.js`.
2. `js/kyf-goals.js` MUST load before `js/kyf-vault.js` (used for v1/v2→v3 goal normalization).
3. `js/kyf-vault.js` MUST load before any page controller (`*-app.js`, `kyf-home.js`, `kyf-learn.js`, `market-performance.js`, `real-estate-calculator.js`).
4. `js/portfolio-engine.js` MUST load before `js/portfolio-app.js` and `js/goals-app.js`.
5. `data/kyf-terms.js` MUST load before `js/kyf-terms.js` and `js/kyf-money-word.js`.
6. `data/kyf-path.js` MUST load before `js/kyf-path.js` and `js/cadence-app.js`.

## 3. Custom Events
- `vault:dirtychange` (`document`) — dispatched by `VividVault` when unsaved state toggles (`detail: { dirty, appSlug }`).
- `kyf:path-rendered` (`document`) — dispatched by `cadence-app.js` after rendering path tasks.
## 4. Visit counter (`js/kyf-counter.js`)
Anonymous page-view counting through GoatCounter (no cookies, no personal data). Loaded on every page; `window.KYF_COUNT(name)` is a safe no-op until it is on.
- **Sends:** the page path (never anything after `?` or `#`), page title, the referring site's address, and a few tap names: `door/<page>` (home), `file/save`, `file/open`. Never holdings, goals, amounts, policies, loans or file contents.
- **Silent when:** not on `vividnova.com`/`www.vividnova.com` (localhost and previews send nothing), Do Not Track, Global Privacy Control, or the person pressed "Do not count my visits" (home page, Your data; stored as `kyf_nocount` in localStorage).
- **Site:** `CODE` at the top of the file (`vividnova`, shared with the other Vividnova apps; KYF paths start `/kyf/`). Empty it to switch off. Dashboard: `https://<code>.goatcounter.com`.
- **Tests:** `tests/counter.e2e.mjs` (the tests set `KYF_COUNTER_CODE` and `KYF_COUNTER_ANYHOST`; real visitors never do).
