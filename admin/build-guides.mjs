// Builds guides/*.html and sitemap.xml from admin/guides-content.mjs.
//   node admin/build-guides.mjs && python3 admin/build-guide-images.py
import { readFileSync, writeFileSync, mkdirSync } from "fs";
import vm from "vm";
import { guides, UPDATED } from "./guides-content.mjs";

const BASE = "https://vividnova.com/kyf/";
const version = /KYF_APP_VERSION\s*=\s*"([^"]+)"/.exec(readFileSync("js/kyf-footer.js", "utf8"))[1];

const sandbox = { console }; sandbox.window = sandbox; vm.createContext(sandbox);
for (const f of ["data/market-pulse.js", "js/kyf-goals.js", "js/kyf-loan-math.js"]) vm.runInContext(readFileSync(f, "utf8"), sandbox);
// The pages are evergreen: pin the planning rates to the app's defaults, not to today's data file.
delete sandbox.KYF_MARKET_PULSE;

const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
const lakh = (n) => "₹" + (n / 100000).toFixed(1) + " lakh";
const list = guides({ goals: sandbox.KYF_GOALS, loan: sandbox.KYF_LOAN, inr, lakh });

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;
const org = { "@type": "Organization", name: "KYF — Know Your Finance", url: BASE };

function page({ file, title, desc, image, card, hook, accent, door, jsonld, main }) {
  const url = BASE + "guides/" + file.replace(/^index\.html$/, "");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#1f7a6c">
<link rel="icon" href="../css/kyf_logo.png">
<meta property="og:type" content="${file === "index.html" ? "website" : "article"}">
<meta property="og:locale" content="en_IN">
<meta property="og:site_name" content="KYF — Know Your Finance">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${BASE}guides/img/${image}.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(card)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@vividalerts">
<meta name="kyf-card" content="${esc(card)}" data-hook="${esc(hook)}" data-door="${esc(door)}" data-accent="${accent}" data-image="${image}">
<link rel="stylesheet" href="guides.css?v=${version}">
${jsonld.map(ld).join("\n")}
</head>
<body style="--accent:${accent}">
<header class="site-header">
  <div class="wrap">
    <a class="brand" href="../index.html"><img src="../css/kyf_logo.png" alt="KYF — Know Your Finance"></a>
    <nav class="nav-links" aria-label="Guide navigation">
      <a href="index.html">All guides</a>
      <a href="../index.html#doors">Open KYF</a>
    </nav>
  </div>
</header>
<main class="wrap">
${main}
</main>
<footer class="site-footer">
  <div class="wrap">
    <p><strong>KYF — Know Your Finance.</strong> Education, not investment, tax or legal advice. We are not a registered advisor and we sell no financial products.</p>
    <p>The app keeps your figures on your device. We count page visits anonymously, with no cookies. <a href="../index.html#trust">Your data and limits</a></p>
  </div>
</footer>
<script src="../js/kyf-counter.js?v=${version}"></script>
<script src="share.js?v=${version}"></script>
</body>
</html>
`;
}

mkdirSync("guides", { recursive: true });
for (const g of list) {
  const file = g.slug + ".html", url = BASE + "guides/" + file;
  const related = list.filter((x) => x !== g).map((x) => `<li><a href="${x.slug}.html">${esc(x.h1)}</a></li>`).join("\n");
  const main = `<article>
<p class="eyebrow">${esc(g.door)}</p>
<h1>${esc(g.h1)}</h1>
<p class="lede">${g.lede}</p>
<p class="fine">By KYF · Updated 30 December 2026</p>
<p><a class="btn" data-cta="${g.slug}" href="../${esc(g.tool.href)}">${esc(g.tool.label)} &rarr;</a></p>
${g.body.trim()}
<h2>Common questions</h2>
${g.faq.map(([q, a]) => `<h3>${esc(q)}</h3>\n<p>${esc(a)}</p>`).join("\n")}
<div class="cta-box">
  <h2>Try it with your own numbers</h2>
  <p>Free, no sign-up, and what you type stays in your browser.</p>
  <a class="btn" data-cta="${g.slug}" href="../${esc(g.tool.href)}">${esc(g.tool.label)} &rarr;</a>
  <ul>${g.more.map(([h, l]) => `<li><a href="../${esc(h)}">${esc(l)}</a></li>`).join("")}</ul>
</div>
<div class="share" data-share="${g.slug}" data-url="${url}" data-text="${esc(g.hook)}"><strong>Know someone who needs this?</strong></div>
<nav class="related" aria-label="More guides"><h2>More guides</h2><ul>
${related}
</ul></nav>
</article>`;
  writeFileSync("guides/" + file, page({
    file, title: g.title, desc: g.desc, image: g.slug, card: g.card, hook: g.hook, accent: g.accent, door: g.door, main,
    jsonld: [
      { "@context": "https://schema.org", "@type": "Article", headline: g.h1, description: g.desc, image: `${BASE}guides/img/${g.slug}.png`, datePublished: UPDATED, dateModified: UPDATED, author: org, publisher: org, mainEntityOfPage: url },
      { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [["KYF", BASE], ["Guides", BASE + "guides/"], [g.h1, url]].map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) },
      { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: g.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }
    ]
  }));
}

const hubDesc = "Plain-English money guides for Indian families: goals, net worth, returns, loans, carpet area, money words and a yearly checklist. Free to read.";
writeFileSync("guides/index.html", page({
  file: "index.html", title: "Money Guides for Indian Families | KYF", desc: hubDesc, image: "index", accent: "#1f7a6c", door: "6 doors",
  card: "Six doors into your money. Pick the one on your mind.", hook: "What is on your mind about money today?",
  jsonld: [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "KYF money guides", url: BASE + "guides/", description: hubDesc, publisher: org }],
  main: `<p class="eyebrow">KYF guides</p>
<h1>What is on your mind about money today?</h1>
<p class="lede">Short, practical guides for each of the six doors in KYF. Read one, then try it with your own numbers.</p>
<div class="grid">
${list.map((g) => `<a class="guide-card" style="--accent:${g.accent}" href="${g.slug}.html"><span class="eyebrow">${esc(g.door)}</span><h2>${esc(g.h1)}</h2><p>${esc(g.hook)}</p></a>`).join("\n")}
</div>
<div class="share" data-share="index" data-url="${BASE}guides/" data-text="Plain-English money guides for families."><strong>Share these guides</strong></div>`
}));

const pages = ["", "goals.html", "portfolio.html", "market-performance.html", "loans.html", "real-estate-calculator.html", "learn.html", "cadence.html", "guides/", ...list.map((g) => `guides/${g.slug}.html`)];
writeFileSync("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  pages.map((p) => `  <url><loc>${BASE}${p}</loc>${p.startsWith("guides/") ? `<lastmod>${UPDATED}</lastmod>` : ""}</url>\n`).join("") + "</urlset>\n");
console.log("built", list.length, "guides, hub and sitemap");
