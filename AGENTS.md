# KYF: Know Your Finance

Brings a family's goals, investments, loans and policies into one private file. It is education, not investment, tax or legal advice.
Static HTML, CSS and JavaScript. No framework, no server, no sign-up. Live at https://vividnova.com/kyf/

## Before you change anything
- Read ARCHITECTURE.md. Look and behaviour rules shared by all apps are in DESIGN-STANDARD.md (in the `common` repo).
- One task per session. Do not restyle or refactor things the task did not ask for.

## Layout
- `*.html`: one page per tool. `js/`, `css/`, `data/`: scripts, styles and data. `guides/`: articles.
- `admin/`: build helpers. `tests/`: unit tests (`*.test.mjs`) and browser tests (`*.e2e.mjs`).
- `js/kyf-vault.js`: what KYF saves and opens. `js/vivid-vault.js`: copied from `common`, never edit it here.

## Commands
    python3 -m http.server 8000                          # run locally
    npm test                                             # unit tests; must pass
    for f in tests/*.e2e.mjs; do node $f || break; done  # browser tests (Playwright); must pass
    node admin/bump-version.mjs x.y.z                    # for every release (version and cache-busting)
    python3 ../common/tools/sync.py ../kyf               # refresh files shared from `common`

## Never, without the owner saying so
- Send holdings, goals, amounts, files or typed text anywhere. The visit counter sends page names and tap names only. The one exception, approved for Litmus: an advisor's Copy message stores their calls, encrypted on the phone, in `cloudflare-worker/litmus-share.js` for 7 days.
- Break opening of older `.kyf` files.
- Change Save or Open without following section 7 of DESIGN-STANDARD.md.

## Git
- Work on a branch. The main branch is `master`; merge only when the tests pass and the owner agrees.

## Finish every task by
1. Running all the tests.
2. Looking at changed pages at 390px wide and on a desktop.
3. Updating `HANDOFF.md`: what changed, what is left.
