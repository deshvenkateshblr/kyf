/**
 * Shared top navigation (`js/kyf-nav.js`)
 * - One canonical menu on every page (page-local link lists had drifted apart).
 * - On phones the inline links are hidden by page CSS, so this adds a ☰ button that opens a menu panel.
 * Styles live in css/kyf-nav.css (injected here so no page needs editing beyond the script tag).
 */
(function () {
  "use strict";

  var VERSION = (window.KYF_APP_VERSION) || "";
  var FALLBACK = [
    { href: "index.html", name: "Home", icon: "🏠" },
    { href: "goals.html", name: "Goals", icon: "🎯", tagline: "What are you saving for?" },
    { href: "cadence.html", name: "Cadence", icon: "🗓️", tagline: "Money habits and goal steps" },
    { href: "portfolio.html", name: "Portfolio", icon: "💼", tagline: "Everything you own and owe" },
    { href: "market-performance.html", name: "Market Benchmarks", icon: "📊", tagline: "Where markets stand" }
  ];
  var CATALOG = window.KYF_FEATURES;
  var MENU = (CATALOG ? CATALOG.menu() : FALLBACK).map(function (m) {
    return { href: m.href, label: m.name, short: m.short || "", topOrder: m.topOrder || 99, icon: m.icon, desc: m.tagline || "", topBar: !!m.topBar, topGroup: m.topGroup || "", groupOrder: m.topGroupOrder || 99 };
  });

  function pageName() {
    var p = (location.pathname.split("/").pop() || "index.html").toLowerCase();
    return p === "" ? "index.html" : p;
  }

  function isCurrent(item) {
    return item.href.toLowerCase() === pageName();
  }

  function loadCss() {
    if (document.getElementById("kyf-nav-css")) return;
    var link = document.createElement("link");
    link.id = "kyf-nav-css";
    link.rel = "stylesheet";
    link.href = "css/kyf-nav.css" + (VERSION ? "?v=" + VERSION : "");
    document.head.appendChild(link);
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  // One top bar on every page: tool links from the catalog, then Open / Save for the .kyf data file.
  // Existing file input and buttons are kept (page scripts may already be bound to them); missing ones are created.
  function normaliseDesktopLinks(nav) {
    var keep = {};
    ["kyfFileInput", "navOpenFileBtn", "navSaveDataBtn"].forEach(function (id) {
      keep[id] = document.getElementById(id);
    });
    Array.prototype.slice.call(nav.children).forEach(function (child) {
      if (child !== keep.kyfFileInput && child !== keep.navOpenFileBtn && child !== keep.navSaveDataBtn) child.remove();
    });

    var fragment = document.createDocumentFragment();
    MENU.filter(function (m) { return m.topBar; }).sort(function (a, b) { return a.topOrder - b.topOrder; }).forEach(function (m) {
      var a = el("a", isCurrent(m) ? "active" : "", m.short || m.label);
      a.href = m.href;
      if (isCurrent(m)) a.setAttribute("aria-current", "page");
      fragment.appendChild(a);
    });
    // "Tools" menu: the supporting tools, one click away on every page
    var tools = MENU.filter(function (m) { return m.topGroup === "tools"; }).sort(function (a, b) { return a.groupOrder - b.groupOrder; });
    if (tools.length) {
      var dd = el("div", "kyf-dd");
      dd.dataset.order = "6";
      var here = tools.some(isCurrent);
      var tbtn = el("button", "kyf-dd-btn" + (here ? " active" : ""), "Learn & tools ");
      tbtn.type = "button";
      tbtn.setAttribute("aria-haspopup", "true");
      tbtn.setAttribute("aria-expanded", "false");
      tbtn.appendChild(el("span", "kyf-dd-caret", "\u25BE"));
      var list = el("div", "kyf-dd-menu");
      tools.forEach(function (m) {
        var a = el("a", isCurrent(m) ? "active" : "");
        a.href = m.href;
        a.appendChild(el("strong", null, m.label));
        if (m.desc) a.appendChild(el("small", null, m.desc));
        list.appendChild(a);
      });
      dd.append(tbtn, list);
      tbtn.addEventListener("click", function (e) {
        e.stopPropagation();
        var open = !dd.classList.contains("open");
        dd.classList.toggle("open", open);
        tbtn.setAttribute("aria-expanded", open ? "true" : "false");
      });
      document.addEventListener("click", function () { dd.classList.remove("open"); tbtn.setAttribute("aria-expanded", "false"); });
      fragment.appendChild(dd);
    }
    // Keep the intended order: links by topOrder, the Tools menu at 6
    var kids = Array.prototype.slice.call(fragment.childNodes);
    var orderOf = function (n) { if (n.dataset && n.dataset.order) return Number(n.dataset.order); var m = MENU.filter(function (x) { return (x.short || x.label) === n.textContent && x.topBar; })[0]; return m ? m.topOrder : 50; };
    kids.sort(function (a, b) { return orderOf(a) - orderOf(b); }).forEach(function (n) { fragment.appendChild(n); });
    nav.insertBefore(fragment, nav.firstChild);

    if (!keep.kyfFileInput) {
      var input = el("input");
      input.type = "file";
      input.id = "kyfFileInput";
      input.accept = ".kyf,.json";
      input.hidden = true;
      nav.appendChild(input);
    }
    if (!keep.navOpenFileBtn) {
      var open = el("button", "nav-btn secondary", "\uD83D\uDCC2 Open");
      open.type = "button";
      open.id = "navOpenFileBtn";
      open.title = "Open saved .kyf data file";
      nav.appendChild(open);
    }
    if (!keep.navSaveDataBtn) {
      var save = el("button", "nav-btn primary", "\uD83D\uDCBE Save");
      save.type = "button";
      save.id = "navSaveDataBtn";
      save.title = "Save data as .kyf file";
      nav.appendChild(save);
    } else {
      keep.navSaveDataBtn.textContent = "\uD83D\uDCBE Save";
    }
    // Pages bind these on load, but the bar may be built after that: bind again (safe to repeat)
    if (window.KYF_VAULT && typeof window.KYF_VAULT.bindPageUI === "function") {
      window.KYF_VAULT.bindPageUI({ fileInputId: "kyfFileInput", openBtnId: "navOpenFileBtn", saveBtnId: "navSaveDataBtn" });
    }
  }

  function build() {
    var header = document.querySelector("header.nav");
    var inner = header && header.querySelector(".nav-inner");
    if (!header || !inner || document.getElementById("kyfMenuBtn")) return;
    loadCss();

    var nav = inner.querySelector(".nav-links");
    if (nav) normaliseDesktopLinks(nav);

    var btn = el("button", "kyf-menu-btn");
    btn.type = "button";
    btn.id = "kyfMenuBtn";
    btn.setAttribute("aria-label", "Open menu");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", "kyfMenuPanel");
    btn.innerHTML = '<span class="kyf-menu-bars" aria-hidden="true"></span>';
    inner.appendChild(btn);

    var panel = el("nav", "kyf-menu-panel");
    panel.id = "kyfMenuPanel";
    panel.setAttribute("aria-label", "Site menu");
    panel.hidden = true;
    MENU.forEach(function (m) {
      var a = el("a", "kyf-menu-item" + (isCurrent(m) ? " current" : ""));
      a.href = m.href;
      if (isCurrent(m)) a.setAttribute("aria-current", "page");
      a.appendChild(el("span", "kyf-menu-icon", m.icon));
      var text = el("span", "kyf-menu-text");
      text.appendChild(el("span", "kyf-menu-label", m.label));
      if (m.desc) text.appendChild(el("span", "kyf-menu-desc", m.desc));
      a.appendChild(text);
      panel.appendChild(a);
    });
    // Open is in the top bar at every width; Start over is listed here as well as in the footer
    if (window.KYF_VAULT) {
      var over = el("a", "kyf-menu-item kyf-menu-file");
      over.href = "#";
      over.id = "kyfMenuStartOver";
      over.appendChild(el("span", "kyf-menu-icon", "\uD83E\uDDF9"));
      var ot = el("span", "kyf-menu-text");
      ot.appendChild(el("span", "kyf-menu-label", "Start over"));
      ot.appendChild(el("span", "kyf-menu-desc", "Clear your data from this browser"));
      over.appendChild(ot);
      over.addEventListener("click", function (e) { e.preventDefault(); window.KYF_VAULT.startOver(); });
      panel.appendChild(over);
    }
    header.appendChild(panel);

    function setOpen(open) {
      panel.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      btn.classList.toggle("open", open);
    }
    btn.addEventListener("click", function () { setOpen(panel.hidden); });
    panel.addEventListener("click", function (e) { if (e.target.closest("a")) setOpen(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !panel.hidden) { setOpen(false); btn.focus(); } });
    document.addEventListener("click", function (e) { if (!panel.hidden && !header.contains(e.target)) setOpen(false); });
    window.addEventListener("resize", function () { if (window.innerWidth > 820) setOpen(false); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();
})();
