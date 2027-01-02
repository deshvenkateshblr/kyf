/** Litmus (`js/litmus-app.js`): bring in advisors' calls and keep them in the investor's own file. */
(function (global) {
  "use strict";

  const L = global.KYF_LITMUS;
  const UI = global.KYF_LITMUS_UI;
  const VividVault = global.VividVault;
  const $ = (id) => document.getElementById(id);
  const Share = global.KYF_LITMUS_SHARE;

  /** The calls in a pasted message: behind its link, or inside its code. */
  const fromText = (text) => {
    const link = Share.findLink(text);
    return link ? Share.openLink(link) : Promise.resolve().then(() => L.fromMessage(text));
  };

  const vault = new VividVault({
    appName: "Litmus", appSlug: "litmus", fileExtension: ".litmus", fileType: L.BOOK, version: "1",
    defaultBaseName: "litmus", askName: true, keepUnknown: false, toastIds: [],
    extraStorageKey: "litmus_book_extra", unsavedKey: "litmus_book_unsaved",
    uiSelectors: { fileInput: "litmusOpenInput", openBtn: "litmusOpen", saveBtn: "litmusSave", openBtnSecondary: null },
    normalizePayload: L.readBookFile,
    beforeImport: async () => !(await vault.getSection("calls")).length ||
      global.confirm("Open this file? It replaces your Litmus calls in this browser. (Save first if you want to keep them.)")
  });
  global.LITMUS_VAULT = vault;

  for (const name of ["advisors", "calls", "updates"]) {
    vault.registerSection(name, VividVault.localStorageAdapter("litmus_book_" + name, {
      summary: name === "calls" ? (a) => `${a.length} calls` : () => ""
    }));
  }
  vault.registerPageHook({ pageName: "litmus", onAfterOpen: () => render() });

  const readBook = async () => ({
    advisors: await vault.getSection("advisors"),
    calls: await vault.getSection("calls"),
    updates: await vault.getSection("updates")
  });

  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  async function readFile(file) {
    try { return JSON.parse(await file.text()); }
    catch (e) { throw new Error("This is not a Litmus call file, so nothing was changed."); }
  }

  /** Add calls from a file or a pasted message. `load` gives the call file. */
  async function addCalls(load) {
    const status = $("status");
    try {
      const parsed = await load();
      const result = L.mergeCallFile(await readBook(), parsed);
      if (result.addedCalls || result.addedUpdates || result.newAdvisor) {
        for (const name of ["advisors", "calls", "updates"]) await vault.setSection(name, result.book[name]);
        const parts = [plural(result.addedCalls, "new call")];
        if (result.addedUpdates) parts.push(plural(result.addedUpdates, "change"));
        status.textContent = `Added ${parts.join(" and ")} from ${result.advisor.name}.` +
          (result.newAdvisor ? " This is a new source: check that you know who sent it." : "");
      } else {
        status.textContent = "Nothing new: these calls are already here.";
      }
      status.className = "status";
      $("pasteForm").hidden = true;
      $("pasteBox").value = "";
      await render();
    } catch (err) {
      status.textContent = err.message;
      status.className = "status error";
    }
  }

  const LABELS = { new: "New", watching: "Watching", testing: "Testing", skipped: "Skipped", archived: "Archived" };

  /** The investor's own mark on a call. New calls from the advisor never overwrite it. */
  function statusPicker(call) {
    const wrap = UI.el("label", "status-pick", "My status");
    const select = UI.el("select");
    for (const value of L.STATUSES) select.append(new Option(LABELS[value], value));
    select.value = L.statusOf(call);
    select.addEventListener("change", async () => {
      await vault.setSection("calls", (await vault.getSection("calls")).map((c) => (c.id === call.id ? { ...c, status: select.value } : c)));
      await render();
    });
    wrap.append(select);
    return wrap;
  }

  async function render() {
    const book = await readBook();
    $("empty").hidden = book.calls.length > 0;
    const box = $("calls"), old = $("archivedCalls");
    box.replaceChildren();
    old.replaceChildren();
    const archived = book.calls.filter((c) => L.statusOf(c) === "archived").length;
    $("archived").hidden = !archived;
    $("archivedCount").textContent = `Archived (${archived})`;
    for (const advisor of book.advisors) {
      const calls = book.calls.filter((c) => c.advisorId === advisor.id);
      for (const [target, set] of [[box, calls.filter((c) => L.statusOf(c) !== "archived")], [old, calls.filter((c) => L.statusOf(c) === "archived")]]) {
        if (!set.length) continue;
        const group = UI.el("section", "group");
        group.append(UI.el("h2", "", `${advisor.name} · ${plural(set.length, "call")}`));
        group.append(UI.el("p", "disclaimer", L.DISCLAIMER));
        for (const call of [...set].reverse()) {
          const card = UI.callCard(L.currentView(call, book.updates));
          card.append(statusPicker(call));
          group.append(card);
        }
        target.append(group);
      }
    }
  }

  let incoming = null;

  /** A tapped link: show what it holds, and add nothing until asked. */
  async function receiveLink() {
    const link = Share.findLink(global.location.hash);
    if (!link) return;
    global.history.replaceState(null, "", global.location.pathname);
    const status = $("status");
    try {
      incoming = L.readCallFile(await Share.openLink(link));
      const { advisor, calls } = incoming.data;
      $("incomingText").textContent = `${plural(calls.length, "call")} from ${advisor.name}. ${L.DISCLAIMER}`;
      $("incoming").hidden = false;
      status.textContent = "";
    } catch (err) {
      status.textContent = err.message;
      status.className = "status error";
    }
  }

  function showPasteBox() {
    $("pasteForm").hidden = false;
    $("pasteBox").focus();
  }

  async function pasteCalls() {
    let text = "";
    try { text = await navigator.clipboard.readText(); } catch (e) { /* not allowed: paste by hand */ }
    if (!text) return showPasteBox();
    await addCalls(() => fromText(text));
    if ($("status").className.includes("error")) showPasteBox();
  }

  function init() {
    $("pasteCalls").addEventListener("click", pasteCalls);
    $("pasteForm").addEventListener("submit", (e) => {
      e.preventDefault();
      addCalls(() => fromText($("pasteBox").value));
    });
    $("addCalls").addEventListener("click", () => $("callFileInput").click());
    $("callFileInput").addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) await addCalls(() => readFile(file));
      e.target.value = "";
    });
    $("startOver").addEventListener("click", () => UI.startOver("litmus_book_", vault.nameKey));
    $("incomingAdd").addEventListener("click", async () => {
      $("incoming").hidden = true;
      await addCalls(async () => incoming);
    });
    $("incomingSkip").addEventListener("click", () => { $("incoming").hidden = true; });
    global.addEventListener("hashchange", receiveLink);
    receiveLink();
    vault.bindUI();
    render();
  }

  init();
})(window);
