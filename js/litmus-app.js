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

  async function addCalls(file) {
    const status = $("status");
    try {
      let parsed;
      try { parsed = JSON.parse(await file.text()); }
      catch (e) { throw new Error("This is not a Litmus call file, so nothing was changed."); }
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
      if (advisor.sebiRegNo) group.append(UI.el("p", "call-source", "SEBI registration as entered: " + advisor.sebiRegNo));
      const note = L.disclaimerFor(advisor);
      if (note) group.append(UI.el("p", "disclaimer", note));
      for (const call of [...calls].reverse()) group.append(UI.callCard(L.currentView(call, book.updates)));
      box.append(group);
    }
  }

  function init() {
    $("addCalls").addEventListener("click", () => $("callFileInput").click());
    $("callFileInput").addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) await addCalls(file);
      e.target.value = "";
    });
    $("startOver").addEventListener("click", () => UI.startOver("litmus_book_", vault.nameKey));
    vault.bindUI();
    render();
  }

  init();
})(window);
