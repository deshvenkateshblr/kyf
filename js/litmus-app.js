/** Litmus (`js/litmus-app.js`): bring in advisors' calls and keep them in the investor's own file. */
(function (global) {
  "use strict";

  const L = global.KYF_LITMUS;
  const UI = global.KYF_LITMUS_UI;
  const VividVault = global.VividVault;
  const $ = (id) => document.getElementById(id);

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

  async function render() {
    const book = await readBook();
    $("empty").hidden = book.calls.length > 0;
    const box = $("calls");
    box.replaceChildren();
    for (const advisor of book.advisors) {
      const calls = book.calls.filter((c) => c.advisorId === advisor.id);
      if (!calls.length) continue;
      const group = UI.el("section", "group");
      group.append(UI.el("h2", "", `${advisor.name} · ${plural(calls.length, "call")}`));
      group.append(UI.el("p", "disclaimer", L.DISCLAIMER));
      for (const call of [...calls].reverse()) group.append(UI.callCard(L.currentView(call, book.updates)));
      box.append(group);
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
    await addCalls(async () => L.fromMessage(text));
    if ($("status").className.includes("error")) showPasteBox();
  }

  function init() {
    $("pasteCalls").addEventListener("click", pasteCalls);
    $("pasteForm").addEventListener("submit", (e) => {
      e.preventDefault();
      addCalls(async () => L.fromMessage($("pasteBox").value));
    });
    $("addCalls").addEventListener("click", () => $("callFileInput").click());
    $("callFileInput").addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) await addCalls(() => readFile(file));
      e.target.value = "";
    });
    $("startOver").addEventListener("click", () => UI.startOver("litmus_book_", vault.nameKey));
    vault.bindUI();
    render();
  }

  init();
})(window);
