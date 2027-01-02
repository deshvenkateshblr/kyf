/** Litmus for advisors (`js/litmus-advisor-app.js`): make calls and save them in a .litmus call file. */
(function (global) {
  "use strict";

  const L = global.KYF_LITMUS;
  const UI = global.KYF_LITMUS_UI;
  const VividVault = global.VividVault;
  const SAVED_KEY = "litmus_adv_saved";   // ids already written to a file: those are fixed
  const $ = (id) => document.getElementById(id);

  const readSaved = () => { try { return new Set(JSON.parse(localStorage.getItem(SAVED_KEY)) || []); } catch (e) { return new Set(); } };
  const writeSaved = (ids) => { try { localStorage.setItem(SAVED_KEY, JSON.stringify([...ids])); } catch (e) { /* storage blocked */ } };

  const vault = new VividVault({
    appName: "Litmus", appSlug: "litmus-advisor", fileExtension: ".litmus", fileType: L.CALLS, version: "1",
    defaultBaseName: "litmus-calls", askName: true, keepUnknown: false, toastIds: [],
    extraStorageKey: "litmus_adv_extra", unsavedKey: "litmus_adv_unsaved",
    uiSelectors: { fileInput: "litmusOpenInput", openBtn: "litmusOpen", saveBtn: "litmusSave", openBtnSecondary: null },
    normalizePayload: L.readCallFile,
    beforeImport: async () => !(await vault.getSection("calls")).length ||
      global.confirm("Open this file? It replaces the calls on this page. (Save first if you want to keep them.)"),
    onEvent: (name) => { if (name === "file/save") lockAll(); }   // the saved file holds every call
  });
  global.LITMUS_VAULT = vault;

  vault.registerSection("advisor", VividVault.localStorageAdapter("litmus_adv_advisor", {
    fallback: {}, validate: (a) => !!a && typeof a === "object" && !Array.isArray(a), summary: () => ""
  }));
  vault.registerSection("calls", VividVault.localStorageAdapter("litmus_adv_calls", { summary: (a) => `${a.length} calls` }));
  vault.registerSection("updates", VividVault.localStorageAdapter("litmus_adv_updates", { summary: () => "" }));
  vault.registerPageHook({
    pageName: "litmus-advisor",
    onAfterOpen: async () => { await lockAll(); await showAdvisor(); }
  });

  let action = "buy";
  let picked = null;
  const Share = global.KYF_LITMUS_SHARE;
  // Built ahead of the tap: iPhone only lets a tap copy or share at once
  let ready = null;   // { advisor, count, payload, file }
  let linked = { key: "", message: "" };   // reused so copying again does not upload again

  async function lockAll() {
    const calls = await vault.getSection("calls");
    const updates = await vault.getSection("updates");
    writeSaved(new Set([...calls, ...updates].map((x) => x.id)));
    await render();
  }

  /** After sharing: only what was sent becomes fixed. */
  async function lockSent(data) {
    const saved = readSaved();
    for (const x of [...data.calls, ...data.updates]) saved.add(x.id);
    writeSaved(saved);
    await render();
  }

  async function setArchived(call, archived, unsent) {
    if (archived && unsent && !global.confirm("A change to this call has not been shared yet. Archive anyway? Investors will not get the change.")) return;
    await vault.setSection("calls", (await vault.getSection("calls")).map((c) => (c.id === call.id ? { ...c, archived } : c)));
    await render();
  }

  async function showAdvisor() {
    const a = await vault.getSection("advisor");
    $("advisorName").value = a.name || "";
  }

  async function saveAdvisor() {
    const a = await vault.getSection("advisor");
    const name = $("advisorName").value.trim();
    if (!name) return null;
    const next = { ...a, id: a.id || L.newId("adv"), name };
    delete next.sebiRegNo;
    await vault.setSection("advisor", next);
    await render();
    return next;
  }

  function setAction(value) {
    action = value;
    for (const b of document.querySelectorAll("[data-action]")) b.setAttribute("aria-pressed", String(b.dataset.action === value));
  }

  const marketData = () => ({ equities: global.KYF_MARKET_EQUITIES, mf: global.KYF_MARKET_MF, us: global.KYF_MARKET_US });

  function pick(item) {
    picked = item;
    $("instrument").value = item.name;
    $("results").replaceChildren();
    const hasPlans = item.kind === "fund" && item.market === "IN" && !item.unpriced;
    $("planField").hidden = !hasPlans;
    $("plan").value = "direct";
    $("price").value = item.price > 0 ? item.price : "";
    $("priceLabel").textContent = item.market === "US" ? "Price ($)" : "Price (₹)";
    $("pickedLine").textContent = item.unpriced ? "Not in KYF's data, so it will not be priced."
      : `${item.market === "US" ? "US" : "India"} ${item.kind} · ${item.code} · price is KYF's latest close`;
  }

  function showResults() {
    picked = null;
    $("pickedLine").textContent = "";
    $("planField").hidden = true;
    const q = $("instrument").value.trim();
    const box = $("results");
    box.replaceChildren();
    if (q.length < 2) return;
    const option = (title, sub, item) => {
      const b = UI.el("button", "result");
      b.type = "button";
      b.append(UI.el("strong", "", title), UI.el("small", "", sub));
      b.addEventListener("click", () => pick(item));
      box.append(b);
    };
    for (const r of L.search(q, marketData())) option(r.name, `${r.market === "US" ? "US" : "India"} ${r.kind} · ${r.code}`, r);
    for (const [market, label] of [["IN", "India"], ["US", "US"]]) {
      option(`Use “${q}” as typed (${label})`, "Not listed: it will not be priced",
        { market, kind: "stock", code: "", name: q, isin: "", plan: null, unpriced: true });
    }
  }

  async function addCall(event) {
    event.preventDefault();
    const fail = (msg, id) => { $("formError").textContent = msg; $(id).focus(); };
    $("formError").textContent = "";
    if (!$("advisorName").value.trim()) return fail("Enter your name first.", "advisorName");
    if (!picked) return fail("Choose an instrument from the list.", "instrument");
    if (L.positive($("price").value) === null) return fail("Enter the price.", "price");
    if (!$("date").value) return fail("Enter the date.", "date");
    await saveAdvisor();
    const call = L.cleanCall({
      id: L.newId("call"), action,
      instrument: {
        market: picked.market, kind: picked.kind, code: picked.code, isin: picked.isin, name: picked.name,
        plan: $("planField").hidden ? null : $("plan").value, cap: ""
      },
      date: $("date").value, price: $("price").value, target: $("target").value, stopLoss: $("stopLoss").value,
      months: $("months").value, weightPct: $("weightPct").value, amount: $("amount").value, note: $("note").value,
      createdAt: new Date().toISOString()
    });
    await vault.setSection("calls", [...(await vault.getSection("calls")), call]);
    $("callForm").reset();
    picked = null;
    $("pickedLine").textContent = "";
    $("planField").hidden = true;
    $("priceLabel").textContent = "Price";
    $("date").value = L.today();
    setAction("buy");
    await render();
    UI.toast("Call added. Save the file when you are ready to send it.");
  }

  async function addUpdate(callId, type, changes) {
    const update = L.cleanUpdate({ id: L.newId("upd"), callId, type, changes, createdAt: new Date().toISOString() });
    await vault.setSection("updates", [...(await vault.getSection("updates")), update]);
    await render();
  }

  async function removeFrom(section, id) {
    await vault.setSection(section, (await vault.getSection(section)).filter((x) => x.id !== id));
    await render();
  }

  function button(label, onClick) {
    const b = UI.el("button", "link", label);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  }

  function reviseForm(call) {
    const form = UI.el("form", "revise");
    const inputs = {};
    for (const [key, label] of [["target", "New target"], ["stopLoss", "New stop-loss"], ["months", "New time frame (months)"]]) {
      const wrap = UI.el("label", "field", label);
      inputs[key] = UI.el("input");
      inputs[key].inputMode = "decimal";
      inputs[key].name = key;
      wrap.append(inputs[key]);
      form.append(wrap);
    }
    const save = UI.el("button", "btn", "Add revision");
    save.type = "submit";
    form.append(save);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const changes = Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value]));
      if (Object.values(changes).some((v) => L.positive(v) !== null)) addUpdate(call.id, "revise", changes);
    });
    return form;
  }

  /** Resolves to the message to paste: a short link, or the long form while there is no link service. */
  async function makeMessage({ advisor, count, payload }) {
    if (!Share.ready()) return L.toMessage(advisor, payload.data.calls, payload.data.updates);
    const key = JSON.stringify(payload);
    if (linked.key !== key) linked = { key, message: L.linkMessage(advisor, count, await Share.createLink(payload, L.PAGE)) };
    return linked.message;
  }

  function showText(message) {
    const box = $("copyBox");
    box.value = message;
    box.hidden = false;
    box.select();
  }

  async function copyMessage() {
    const sent = ready;
    if (!ready) return UI.toast("Enter your name and add an active call first.");
    $("copyBox").hidden = true;
    const making = makeMessage(sent);
    making.catch(() => {});   // handled below
    try {
      if (global.ClipboardItem && navigator.clipboard.write) {
        // a promise inside the item keeps the tap valid while the link is being made
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": making.then((t) => new Blob([t], { type: "text/plain" })) })]);
      } else {
        await navigator.clipboard.writeText(await making);
      }
      UI.toast("Copied. Paste it into WhatsApp.");
    } catch (e) {
      try {
        showText(await making);
        UI.toast("Select all the text below and copy it.");
      } catch (failed) {
        return UI.toast("Could not make the link. Check your connection, or send the file.");
      }
    }
    await lockSent(sent.payload.data);   // sent, so these calls are now fixed
  }

  /** Share the call file with its instructions. The instructions are copied too, in case the app drops them. */
  async function sendFile() {
    if (!ready) return UI.toast("Enter your name and add an active call first.");
    const sent = ready;
    const note = L.fileMessage(sent.advisor, sent.count);
    if (navigator.clipboard) navigator.clipboard.writeText(note).catch(() => {});
    try {
      if (!navigator.canShare || !navigator.canShare({ files: [sent.file] })) throw new Error("unavailable");
      await navigator.share({ files: [sent.file], text: note });
      UI.toast("If the instructions did not go with the file, paste them in the chat.");
      await lockSent(sent.payload.data);
    } catch (e) {
      if (e.name !== "AbortError") UI.toast("This device cannot send the file. Use Save, then attach it.");
    }
  }

  async function render() {
    const calls = await vault.getSection("calls");
    const updates = await vault.getSection("updates");
    const saved = readSaved();
    const active = calls.filter((c) => !c.archived);
    const archived = calls.length - active.length;
    $("count").textContent = active.length === 1 ? "1 active call" : `${active.length} active calls`;
    $("fileActions").hidden = !active.length;
    const advisor = await vault.getSection("advisor");
    ready = null;
    if (active.length && advisor.name) {
      const sharing = L.activeOnly(calls, updates);
      const file = await vault.createPayload();
      file.data = { ...file.data, ...sharing };
      ready = {
        advisor, count: active.length, payload: L.packCalls(advisor, calls, updates),
        file: new File([JSON.stringify(file, null, 2)], `litmus-calls-${L.today()}.litmus`, { type: "application/octet-stream" })
      };
    }
    $("shareNote").hidden = !Share.ready();
    $("copyBox").hidden = $("copyBox").hidden || !active.length;
    $("litmusShare").hidden = !vault.canSendElsewhere();
    const box = $("calls"), old = $("archivedCalls");
    box.replaceChildren();
    old.replaceChildren();
    $("archived").hidden = !archived;
    $("archivedCount").textContent = `Archived (${archived})`;
    for (const call of [...calls].reverse()) {
      const view = L.currentView(call, updates);
      const card = UI.callCard(view);
      const row = UI.el("div", "card-actions");
      const unsent = updates.filter((x) => x.callId === call.id && !saved.has(x.id));
      if (call.archived) {
        row.append(button("Restore", () => setArchived(call, false)));
        card.append(row);
        old.append(card);
        continue;
      }
      const over = view.withdrawn ? "Withdrawn" : L.pastTimeFrame(view) ? "Time frame over" : "";
      if (over) card.append(UI.el("p", "hint", over + ": you can archive it."));
      if (!saved.has(call.id)) {
        row.append(button("Delete", () => removeFrom("calls", call.id)));
      } else {
        if (!view.withdrawn) {
          row.append(button("Revise", () => { if (!card.querySelector(".revise")) card.append(reviseForm(call)); }));
          row.append(button("Withdraw", () => { if (global.confirm("Withdraw this call? The original stays in the file, marked withdrawn.")) addUpdate(call.id, "withdraw", {}); }));
        }
        row.append(button("Archive", () => setArchived(call, true, unsent.length > 0)));
      }
      for (const u of unsent) {
        row.append(button(u.type === "withdraw" ? "Undo withdraw" : "Undo revision", () => removeFrom("updates", u.id)));
      }
      card.append(row);
      box.append(card);
    }
  }

  async function init() {
    for (const b of document.querySelectorAll("[data-action]")) b.addEventListener("click", () => setAction(b.dataset.action));
    $("instrument").addEventListener("input", showResults);
    $("plan").addEventListener("change", () => {
      const p = $("plan").value === "regular" ? picked.regularPrice : picked.price;
      $("price").value = p > 0 ? p : "";
    });
    $("callForm").addEventListener("submit", addCall);
    $("advisorName").addEventListener("change", saveAdvisor);
    $("litmusCopy").addEventListener("click", copyMessage);
    $("litmusShare").addEventListener("click", sendFile);
    $("startOver").addEventListener("click", () => UI.startOver("litmus_adv_", vault.nameKey));
    $("date").value = L.today();
    vault.bindUI();
    await showAdvisor();
    await render();
  }

  init();
})(window);
