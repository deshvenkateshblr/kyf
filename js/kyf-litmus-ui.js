/** Litmus shared page helpers (`js/kyf-litmus-ui.js`). Text is always set with textContent. */
(function (global) {
  "use strict";

  function el(tag, cls, value) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  const money = (value, currency) =>
    (currency === "USD" ? "$" : "₹") + Number(value).toLocaleString(currency === "USD" ? "en-US" : "en-IN", { maximumFractionDigits: 2 });

  const day = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

  /** One call as a card. `view` comes from KYF_LITMUS.currentView. */
  function callCard(view, source) {
    const card = el("article", "call" + (view.withdrawn ? " withdrawn" : ""));
    const head = el("div", "call-head");
    head.append(el("span", "badge " + view.action, view.action), el("strong", "call-name", view.instrument.name));
    card.append(head);
    const plan = view.instrument.kind === "fund" && view.instrument.plan ? ` · ${view.instrument.plan} plan` : "";
    card.append(el("p", "call-line", `${money(view.price, view.currency)} on ${day(view.date)} · ${view.instrument.market === "US" ? "US" : "India"}${plan}`));
    const extra = [];
    if (view.target) extra.push("Target " + money(view.target, view.currency));
    if (view.stopLoss) extra.push("Stop-loss " + money(view.stopLoss, view.currency));
    if (view.months) extra.push(view.months + " months");
    if (view.weightPct) extra.push(view.weightPct + "% weight");
    if (view.amount) extra.push("Amount " + money(view.amount, "INR"));
    if (extra.length) card.append(el("p", "call-line", extra.join(" · ")));
    if (view.note) card.append(el("p", "call-note", view.note));
    const tags = [source, view.revised && "Revised", view.withdrawn && "Withdrawn"].filter(Boolean);
    if (tags.length) card.append(el("p", "call-source", tags.join(" · ")));
    return card;
  }

  function toast(message) {
    const vault = global.LITMUS_VAULT;
    if (vault) vault.showToast(message);
  }

  /** Clear only this page's own Litmus keys. The rest of KYF is not touched. */
  function startOver(prefix, nameKey) {
    if (!global.confirm("Start over? This clears the Litmus data on this page from this browser. Saved files are not touched.")) return;
    try {
      Object.keys(localStorage).filter((k) => k.startsWith(prefix)).forEach((k) => localStorage.removeItem(k));
      sessionStorage.removeItem(nameKey);
    } catch (e) { /* storage blocked: nothing kept there */ }
    global.location.reload();
  }

  global.KYF_LITMUS_UI = { el, money, day, callCard, toast, startOver };
})(window);
