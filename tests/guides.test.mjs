// Search guides: every page has complete search and share tags, its links resolve, and it is in the sitemap.
import { readFileSync, readdirSync, existsSync } from "fs";
import path from "path";
import assert from "assert";

const sitemap = readFileSync("sitemap.xml", "utf8");
const titles = new Set();
let n = 0;
for (const f of readdirSync("guides").filter((x) => x.endsWith(".html"))) {
  const s = readFileSync("guides/" + f, "utf8"), url = "https://vividnova.com/kyf/guides/" + (f === "index.html" ? "" : f);
  const unescape = (t) => t.replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  const title = unescape(/<title>(.*?)<\/title>/.exec(s)[1]), desc = unescape(/name="description" content="([^"]*)"/.exec(s)[1]);
  assert.ok(title.length <= 60, `${f}: title is ${title.length} characters`);
  assert.ok(desc.length >= 70 && desc.length <= 160, `${f}: description is ${desc.length} characters`);
  assert.ok(!titles.has(title), `${f}: duplicate title`); titles.add(title);
  assert.ok(s.includes(`rel="canonical" href="${url}"`), `${f}: canonical`);
  assert.ok(sitemap.includes(`<loc>${url}</loc>`), `${f}: missing from sitemap`);
  const img = /og:image" content="https:\/\/vividnova\.com\/kyf\/([^"]+)"/.exec(s)[1];
  assert.ok(existsSync(img), `${f}: share image ${img} missing (run admin/build-guide-images.py)`);
  for (const m of s.matchAll(/(?:href|src)="(?!https?:|#|data:)([^"]+)"/g)) {
    const target = path.join("guides", m[1].split(/[?#]/)[0]);
    assert.ok(existsSync(target), `${f}: broken link ${m[1]}`);
  }
  for (const m of s.matchAll(/learn\.html\?term=([a-z0-9_]+)/g)) assert.ok(readFileSync("data/kyf-terms.js", "utf8").includes(`"id": "${m[1]}"`), `${f}: unknown word ${m[1]}`);
  for (const m of s.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)) JSON.parse(m[1]);
  n++;
}
console.log(`guides: ${n} pages have search tags, share images and working links`);
