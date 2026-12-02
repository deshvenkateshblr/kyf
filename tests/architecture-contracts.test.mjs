/**
 * Architecture Contract Test (`tests/architecture-contracts.test.mjs`)
 * Verifies script load-order invariants and local asset existence across all HTML pages.
 */
import fs from "fs";
import path from "path";
import assert from "assert";

const htmlFiles = fs.readdirSync(".").filter((f) => f.endsWith(".html")).sort();
assert(htmlFiles.length >= 8, `Expected at least 8 HTML files, found ${htmlFiles.length}`);

// Ordered pairs: [mustLoadBefore, dependentScript]
const ORDER_RULES = [
  ["js/vivid-vault.js", "js/kyf-vault.js"],
  ["js/kyf-goals.js", "js/kyf-vault.js"],
  ["js/kyf-policies.js", "js/kyf-vault.js"],
  ["js/kyf-vault.js", "js/portfolio-app.js"],
  ["js/kyf-vault.js", "js/goals-app.js"],
  ["js/kyf-vault.js", "js/cadence-app.js"],
  ["js/kyf-vault.js", "js/loans-app.js"],
  ["js/kyf-vault.js", "js/market-performance.js"],
  ["js/kyf-vault.js", "js/real-estate-calculator.js"],
  ["js/portfolio-engine.js", "js/portfolio-app.js"],
  ["js/portfolio-engine.js", "js/goals-app.js"],
  ["data/kyf-terms.js", "js/kyf-terms.js"],
  ["data/kyf-terms.js", "js/kyf-money-word.js"],
  ["data/kyf-path.js", "js/kyf-path.js"],
  ["js/kyf-path.js", "js/cadence-app.js"]
];

let checks = 0;

for (const file of htmlFiles) {
  const html = fs.readFileSync(file, "utf8");
  const scripts = [...html.matchAll(/<script[^>]+src="([^"?#]+)/g)]
    .map((m) => m[1])
    .filter((s) => !s.startsWith("http://") && !s.startsWith("https://") && !s.startsWith("//"));

  // 1. Every referenced local script must exist on disk
  for (const s of scripts) {
    assert(fs.existsSync(path.resolve(s)), `${file}: missing script file '${s}'`);
    checks++;
  }

  // 2. Enforce load-order invariants whenever both scripts appear on a page
  for (const [before, after] of ORDER_RULES) {
    const iBefore = scripts.indexOf(before);
    const iAfter = scripts.indexOf(after);
    if (iAfter !== -1) {
      assert(iBefore !== -1, `${file}: '${after}' requires '${before}' to be loaded`);
      assert(iBefore < iAfter, `${file}: '${before}' must load before '${after}'`);
      checks++;
    }
  }
}

console.log(`architecture-contracts: ${checks} checks passed across ${htmlFiles.length} pages`);