/**
 * Vividnova Vault: the shared Save and Open engine for all vividnova.com apps.
 * Version: 2.4.1
 * Edit this file only in the `common` repo (vault/), never in an app's copy.
 * Rules it follows: DESIGN-STANDARD.md, section 7.
 */
(function (global) {
  "use strict";

  const LINK_LIFE_MS = 10 * 60 * 1000;   // iPhone fetches the file after the tap; revoking early shows "Failed"

  const ua = () => (typeof navigator !== "undefined" && navigator.userAgent) || "";
  // includes an iPad that asks for the desktop site
  const isApple = () => /iPhone|iPad|iPod/i.test(ua()) ||
    (typeof navigator !== "undefined" && navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isPhone = () => isApple() || /Android/i.test(ua());
  const isHomeScreenApp = () => {
    try { return !!navigator.standalone || !!(global.matchMedia && global.matchMedia("(display-mode: standalone)").matches); }
    catch (e) { return false; }
  };

  class VividVault {
    constructor(options = {}) {
      this.appName = options.appName || "Vividnova App";
      this.appSlug = options.appSlug || "vivid-app";
      this.fileExtension = options.fileExtension || ".json";
      if (!this.fileExtension.startsWith(".")) {
        this.fileExtension = "." + this.fileExtension;
      }
      this.fileType = options.fileType || "vivid-vault";
      this.version = options.version || "1.0.0";
      this.defaultBaseName = options.defaultBaseName || "backup";
      this.mimeType = options.mimeType || "application/octet-stream";
      this.extraStorageKey = options.extraStorageKey || `_vivid_vault_extra_${this.appSlug}`;
      this.unsavedKey = options.unsavedKey || `_${this.appSlug}_unsaved_since_save`;
      this.uiSelectors = Object.assign(
        {
          fileInput: `${this.appSlug}FileInput`,
          openBtn: "navOpenFileBtn",
          openBtnSecondary: "openFileHeroBtn",
          saveBtn: "navSaveDataBtn",
          saveBtnSecondary: null
        },
        options.uiSelectors || {}
      );
      this.toastIds = Array.isArray(options.toastIds)
        ? options.toastIds
        : ["toastNotification", `${this.appSlug}-toast`, "toastNotice", "shareToast"];
      this.customToast = typeof options.showToast === "function" ? options.showToast : null;
      // onEvent("file/save" | "file/open"): the app's anonymous tap counter.
      this.onEvent = typeof options.onEvent === "function" ? options.onEvent : null;
      // beforeImport(payload, fileName): return false to leave what is here untouched (ask, merge or save first).
      this.beforeImport = typeof options.beforeImport === "function" ? options.beforeImport : null;
      // keepUnknown: false for apps that must not keep a file's extra fields in localStorage.
      this.keepUnknown = options.keepUnknown !== false;
      this.onError = typeof options.onError === "function" ? options.onError : null;
      // askName: the first Save asks for a name; later saves in this tab reuse it.
      this.askName = !!options.askName;
      this.nameKey = `_${this.appSlug}_file_name`;
      this.normalizePayload = typeof options.normalizePayload === "function" ? options.normalizePayload : null;

      this.sections = new Map();
      this.pageHooks = new Map();
      this.lastFileName = null;
      this._boundElements = new WeakSet();

      this._dirty = false;
      try {
        this._dirty = localStorage.getItem(this.unsavedKey) === "1";
      } catch (e) { /* storage unavailable */ }

      if (typeof document !== "undefined") {
        const apply = () => this._applySaveCue();
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
        else apply();
      }
    }

    // ------------------------------------------------------------------------
    // Dirty State Tracking
    // ------------------------------------------------------------------------
    _applySaveCue() {
      if (typeof document === "undefined") return;
      const saveId = this.uiSelectors.saveBtn;
      const btn = typeof saveId === "string" ? document.getElementById(saveId) : saveId;
      if (!btn) return;
      btn.classList.toggle("has-unsaved", this._dirty);
      btn.title = this._dirty
        ? `Your data is safe in this browser. Save a ${this.fileExtension} file to keep a copy.`
        : `Save data as ${this.fileExtension} file`;
    }

    markDirty() { this._setDirty(true); }
    markClean() { this._setDirty(false); }
    isDirty() { return this._dirty; }

    _setDirty(value) {
      if (this._dirty === value) return;
      this._dirty = value;
      try {
        if (value) localStorage.setItem(this.unsavedKey, "1");
        else localStorage.removeItem(this.unsavedKey);
      } catch (e) { /* storage unavailable */ }
      this._applySaveCue();
      if (typeof document !== "undefined" && typeof document.dispatchEvent === "function" && typeof CustomEvent === "function") {
        document.dispatchEvent(new CustomEvent("vault:dirtychange", { detail: { dirty: value, appSlug: this.appSlug } }));
      }
    }

    // ------------------------------------------------------------------------
    // Section Registration & Unified Read/Write Gateway
    // ------------------------------------------------------------------------
    registerSection(name, handler) {
      if (!name || typeof name !== "string") {
        throw new Error("[VividVault] Section name must be a non-empty string.");
      }
      if (!handler || typeof handler.read !== "function" || typeof handler.write !== "function") {
        throw new Error(`[VividVault] Section '${name}' must provide both read() and write() functions.`);
      }
      this.sections.set(name, {
        read: handler.read,
        write: handler.write,
        summary: handler.summary || ((d) => (Array.isArray(d) ? `${d.length} items` : "configured")),
        validate: handler.validate || (() => true)
      });
      return this;
    }

    async getSection(name) {
      const handler = this.sections.get(name);
      if (!handler) throw new Error(`[VividVault] Unknown section '${name}'.`);
      return await handler.read();
    }

    async setSection(name, data, options = {}) {
      const handler = this.sections.get(name);
      if (!handler) throw new Error(`[VividVault] Unknown section '${name}'.`);
      if (!handler.validate(data)) {
        throw new Error(`[VividVault] Invalid data for section '${name}'.`);
      }
      await handler.write(data);
      if (options.markDirty !== false) this.markDirty();
      return data;
    }

    // ------------------------------------------------------------------------
    // Extra / Passthrough Metadata
    // ------------------------------------------------------------------------
    getExtraData() {
      try {
        const raw = localStorage.getItem(this.extraStorageKey);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
      } catch (err) {
        console.warn(`[VividVault] Failed to read extra data for ${this.appSlug}:`, err);
        return {};
      }
    }

    setExtraData(data) {
      try {
        if (!data || typeof data !== "object" || Array.isArray(data)) {
          localStorage.removeItem(this.extraStorageKey);
        } else {
          localStorage.setItem(this.extraStorageKey, JSON.stringify(data));
        }
      } catch (err) {
        console.warn(`[VividVault] Failed to write extra data for ${this.appSlug}:`, err);
      }
    }

    mergeExtraData(partial) {
      if (!partial || typeof partial !== "object") return;
      this.setExtraData({ ...this.getExtraData(), ...partial });
    }

    // ------------------------------------------------------------------------
    // Page Hooks & File Envelope I/O
    // ------------------------------------------------------------------------
    registerPageHook(hook) {
      if (!hook || !hook.pageName) {
        console.warn("[VividVault] Invalid hook registration without pageName.");
        return this;
      }
      this.pageHooks.set(hook.pageName, hook);
      return this;
    }

    async createPayload(overrideData = {}) {
      const hookData = {};
      for (const hook of this.pageHooks.values()) {
        if (typeof hook.getLocalData === "function") {
          try {
            const data = await hook.getLocalData();
            if (data && typeof data === "object") Object.assign(hookData, data);
          } catch (err) {
            console.warn(`[VividVault] Hook '${hook.pageName}' getLocalData failed:`, err);
          }
        }
      }

      const sectionsData = {};
      for (const [name, handler] of this.sections.entries()) {
        try {
          if (overrideData[name] !== undefined) sectionsData[name] = overrideData[name];
          else if (hookData[name] !== undefined) sectionsData[name] = hookData[name];
          else sectionsData[name] = await handler.read();
        } catch (err) {
          console.warn(`[VividVault] Failed to read section '${name}':`, err);
          sectionsData[name] = Array.isArray(sectionsData[name]) ? [] : null;
        }
      }

      const combinedExtra = { ...this.getExtraData() };
      for (const [key, val] of Object.entries({ ...hookData, ...overrideData })) {
        if (!this.sections.has(key)) combinedExtra[key] = val;
      }

      return {
        app: this.appName,
        version: this.version,
        fileType: this.fileType,
        encrypted: false,
        savedAt: new Date().toISOString(),
        data: { ...combinedExtra, ...sectionsData }
      };
    }

    _count(name) {
      try { if (this.onEvent) this.onEvent(name); } catch (e) { /* counting must never break Save or Open */ }
    }

    /** The chosen name: "" for none, null if not asked yet. Kept for this tab only. */
    get chosenName() {
      try { return sessionStorage.getItem(this.nameKey); } catch (e) { return this._name ?? null; }
    }

    set chosenName(value) {
      this._name = value === null ? null : this._cleanName(value);
      try {
        if (this._name === null) sessionStorage.removeItem(this.nameKey);
        else sessionStorage.setItem(this.nameKey, this._name);
      } catch (e) { /* storage unavailable */ }
    }

    _cleanName(value) {
      return String(value).replace(/[^\p{L}\p{M}\p{N} _-]+/gu, "").trim().replace(/\s+/g, "-").slice(0, 40);
    }

    _fileNameFor(name) {
      const date = new Date().toISOString().slice(0, 10);
      // the extension already says which app it is, so the app name is used only when there is no other
      return `${name || this.defaultBaseName}-${date}${this.fileExtension}`;
    }

    /** Take the name from an opened file, so the next Save keeps it. */
    _adoptName(fileName) {
      let name = String(fileName || "").replace(/\.[^.]*$/, "").replace(/\s*\(\d+\)$/, "").replace(/-?\d{4}-\d\d-\d\d$/, "");
      if (name === this.defaultBaseName) name = "";
      this.chosenName = name || null;
    }

    /** A small sheet asking for the name. Resolves to the text (may be empty), or null if cancelled. */
    promptName(current = "") {
      return new Promise((resolve) => {
        const box = document.createElement("div");
        box.id = "vault-name";
        // At the top, so the iPhone keyboard and bottom toolbar never cover the buttons
        box.style.cssText = "position:fixed;inset:0;z-index:100001;background:rgba(24,38,32,.45);display:flex;align-items:flex-start;justify-content:center;overflow-y:auto;box-sizing:border-box;padding:12px";
        box.style.paddingTop = "calc(12px + env(safe-area-inset-top))";
        const pill = "border-radius:999px;padding:12px 22px;font:700 12px ui-monospace,Menlo,monospace;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;";
        box.innerHTML = `<form role="dialog" aria-modal="true" aria-label="Name your file" style="background:#fff;color:#182620;width:100%;max-width:440px;box-sizing:border-box;border-radius:18px;padding:20px 18px;font-family:system-ui,sans-serif">
          <div style="font:400 20px Georgia,serif;margin-bottom:4px">Name your file</div>
          <div style="font-size:13px;color:#5a665e;margin-bottom:12px">For example, whose it is. You can leave it blank.</div>
          <input maxlength="40" autocomplete="off" aria-label="Name" style="width:100%;box-sizing:border-box;font-size:16px;padding:12px;border:1px solid #d7ddd2;border-radius:10px">
          <div data-preview style="font-size:13px;color:#5a665e;margin:8px 0 16px;overflow-wrap:anywhere"></div>
          <div style="display:flex;gap:10px;justify-content:flex-end">
            <button type="button" data-cancel style="${pill}background:#fff;color:#182620;border:1px solid #d7ddd2">Cancel</button>
            <button type="submit" style="${pill}background:#182620;color:#fff;border:0">Save</button>
          </div></form>`;
        const input = box.querySelector("input");
        const preview = () => { box.querySelector("[data-preview]").textContent = "File: " + this._fileNameFor(this._cleanName(input.value)); };
        const done = (value) => { box.remove(); document.removeEventListener("keydown", onKey); resolve(value); };
        const onKey = (e) => { if (e.key === "Escape") done(null); };
        input.value = current;
        input.addEventListener("input", preview);
        box.querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); done(input.value); });
        box.querySelector("[data-cancel]").addEventListener("click", () => done(null));
        box.addEventListener("click", (e) => { if (e.target === box) done(null); });
        document.addEventListener("keydown", onKey);
        preview();
        document.body.appendChild(box);
        input.focus();
      });
    }

    async _buildFile(customFileName, overrideData) {
      const payload = await this.createPayload(overrideData);
      const text = JSON.stringify(payload, null, 2);
      let fileName = customFileName || this._fileNameFor(this.askName ? this.chosenName : "");
      if (!fileName.endsWith(this.fileExtension)) fileName += this.fileExtension;
      return { text, fileName };
    }

    _download(text, fileName) {
      // on phones a generic type keeps the extension (iOS would otherwise rename .kyf to .json)
      const blob = new Blob([text], { type: isPhone() ? "application/octet-stream" : this.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      const timer = setTimeout(() => URL.revokeObjectURL(url), LINK_LIFE_MS);
      if (timer && typeof timer.unref === "function") timer.unref();   // lets Node tests exit
    }

    /** "shared", "cancelled", or "unavailable" (this device cannot share a file). */
    async _share(text, fileName) {
      if (typeof navigator === "undefined" || !navigator.share || typeof File !== "function") return "unavailable";
      try {
        const file = new File([text], fileName, { type: "application/octet-stream" });
        if (navigator.canShare && !navigator.canShare({ files: [file] })) return "unavailable";
        await navigator.share({ files: [file], title: fileName });
        return "shared";
      } catch (e) {
        return e && e.name === "AbortError" ? "cancelled" : "unavailable";
      }
    }

    _saved(fileName, message) {
      this.lastFileName = fileName;
      this.markClean();
      this._count("file/save");
      this.showToast(message, "success");
      return fileName;
    }

    /**
     * Save: a direct download on every device. The one exception is an iPhone home screen app,
     * where a download has nowhere clear to go. Resolves to the file name, or null if not saved.
     */
    async exportFile(customFileName = null, overrideData = {}) {
      if (this.askName && !customFileName && this.chosenName === null) {
        if (document.getElementById("vault-name")) return null;   // already asking
        const value = await this.promptName();
        if (value === null) return null;
        this.chosenName = value;
      }
      const { text, fileName } = await this._buildFile(customFileName, overrideData);
      if (isApple() && isHomeScreenApp()) {
        const outcome = await this._share(text, fileName);
        if (outcome === "cancelled") {
          this.showToast("Not saved. Tap Save again and choose Save to Files.", "info");
          return null;
        }
        if (outcome === "shared") return this._saved(fileName, `✓ Saved ${fileName}. Keep it private.`);
      }
      this._download(text, fileName);
      // Safari asks before downloading, and the page cannot tell what was answered: do not claim "Saved".
      return this._saved(fileName, isApple() ? `Tap Download to keep ${fileName}. Keep it private.`
        : `✓ Saved ${fileName}${isPhone() ? " to your downloads" : ""}. Keep it private.`);
    }

    /** True when the app may offer "Send it elsewhere" as a second choice. */
    canSendElsewhere() {
      return isPhone() && typeof navigator !== "undefined" && !!navigator.share;
    }

    async sendElsewhere(overrideData = {}) {
      const { text, fileName } = await this._buildFile(null, overrideData);
      const outcome = await this._share(text, fileName);
      if (outcome === "shared") return this._saved(fileName, `✓ Sent ${fileName}. Keep it private.`);
      if (outcome === "unavailable") this.showToast("This device cannot send the file. Use Save instead.", "info");
      return null;
    }

    async save(overrideData = {}) {
      return await this.exportFile(null, overrideData);
    }

    async parseFile(fileOrText) {
      let text = "";
      let sourceFileName = "file" + this.fileExtension;

      if (typeof fileOrText === "string") {
        text = fileOrText;
      } else if (fileOrText && typeof fileOrText.text === "function") {
        sourceFileName = fileOrText.name || sourceFileName;
        text = await fileOrText.text();
      } else if (fileOrText instanceof Blob) {
        sourceFileName = fileOrText.name || sourceFileName;
        text = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsText(fileOrText);
        });
      } else {
        throw new Error("[VividVault] Unsupported file input format.");
      }

      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch (err) {
        throw new Error("Invalid file content: Not valid JSON. (" + err.message + ")");
      }

      const normalized = typeof this.normalizePayload === "function" ? this.normalizePayload(parsed) : parsed;
      return { payload: normalized, sourceFileName };
    }

    async importPayload(payload, sourceFileName = null) {
      if (!payload || typeof payload !== "object") {
        throw new Error("[VividVault] Empty or invalid payload object.");
      }

      const dataContainer =
        payload.data && typeof payload.data === "object" && !Array.isArray(payload.data)
          ? payload.data
          : payload;

      const loadedSections = [];
      const summaries = [];
      const extraToPreserve = {};

      for (const [key, val] of Object.entries(dataContainer)) {
        if (this.sections.has(key)) {
          const handler = this.sections.get(key);
          try {
            if (handler.validate(val)) {
              await handler.write(val);
              loadedSections.push(key);
              const summaryText = handler.summary(val);
              if (summaryText) summaries.push(summaryText);
            }
          } catch (err) {
            console.error(`[VividVault] Error writing section '${key}':`, err);
          }
        } else {
          extraToPreserve[key] = val;
        }
      }

      if (this.keepUnknown && Object.keys(extraToPreserve).length > 0) this.mergeExtraData(extraToPreserve);
      if (sourceFileName) this.lastFileName = sourceFileName;

      const summaryStr = summaries.length > 0 ? summaries.join(", ") : "data loaded";
      const displayFileName = sourceFileName ? ` ${sourceFileName}` : "";
      const toastMessage = `✓ Loaded${displayFileName} (${summaryStr})`;

      for (const hook of this.pageHooks.values()) {
        if (typeof hook.onAfterOpen === "function") {
          try {
            await hook.onAfterOpen(dataContainer, { summaryStr, sourceFileName, loadedSections });
          } catch (err) {
            console.error(`[VividVault] Hook '${hook.pageName}' onAfterOpen failed:`, err);
          }
        }
      }

      this.markClean();
      this.showToast(toastMessage, "success");

      return { success: true, summary: summaryStr, loadedSections, data: dataContainer };
    }

    async openFile(file) {
      if (!file) return;
      try {
        const { payload, sourceFileName } = await this.parseFile(file);
        if (this.beforeImport && (await this.beforeImport(payload, sourceFileName)) === false) return null;
        if (this.askName) this._adoptName(sourceFileName);
        const result = await this.importPayload(payload, sourceFileName);
        this._count("file/open");
        return result;
      } catch (err) {
        console.error("[VividVault] Open file error:", err);
        if (this.onError) this.onError(err);
        else alert("Error loading file: " + err.message);
        throw err;
      }
    }

    // ------------------------------------------------------------------------
    // UI Binding & Toast
    // ------------------------------------------------------------------------
    bindUI(selectors = {}) {
      const resolveEl = (elOrId) => {
        if (!elOrId) return null;
        if (typeof elOrId === "string") return document.getElementById(elOrId);
        return elOrId instanceof HTMLElement ? elOrId : null;
      };

      const s = this.uiSelectors;
      const fileInput = resolveEl(selectors.fileInput || selectors.fileInputId || s.fileInput);
      const openBtn = resolveEl(selectors.openBtn || selectors.openBtnId || s.openBtn);
      const openBtnSec = resolveEl(selectors.openBtnSecondary || selectors.openBtnSecondaryId || s.openBtnSecondary);
      const saveBtn = resolveEl(selectors.saveBtn || selectors.saveBtnId || s.saveBtn);
      const saveBtnSec = resolveEl(selectors.saveBtnSecondary || selectors.saveBtnSecondaryId || s.saveBtnSecondary);

      // iPhone greys out files with an extension it does not know, so phones get no filter.
      if (fileInput && isPhone() && typeof fileInput.removeAttribute === "function") fileInput.removeAttribute("accept");

      if (openBtn && fileInput && !this._boundElements.has(openBtn)) {
        openBtn.addEventListener("click", () => fileInput.click());
        this._boundElements.add(openBtn);
      }
      if (openBtnSec && fileInput && !this._boundElements.has(openBtnSec)) {
        openBtnSec.addEventListener("click", () => fileInput.click());
        this._boundElements.add(openBtnSec);
      }
      if (fileInput && !this._boundElements.has(fileInput)) {
        fileInput.addEventListener("change", async (e) => {
          const files = e.target.files;
          if (files && files.length > 0) {
            try { await this.openFile(files[0]); } catch { /* reported via alert */ }
            finally { fileInput.value = ""; }
          }
        });
        this._boundElements.add(fileInput);
      }
      if (saveBtn && !this._boundElements.has(saveBtn)) {
        saveBtn.addEventListener("click", () => this.save());
        this._boundElements.add(saveBtn);
      }
      if (saveBtnSec && !this._boundElements.has(saveBtnSec)) {
        saveBtnSec.addEventListener("click", () => this.save());
        this._boundElements.add(saveBtnSec);
      }

      return this;
    }

    showToast(msg, type = "info") {
      if (this.customToast) {
        this.customToast(msg, type);
        return;
      }

      let toastEl = null;
      for (const id of this.toastIds) {
        const found = document.getElementById(id);
        if (found) { toastEl = found; break; }
      }

      if (!toastEl) {
        toastEl = document.createElement("div");
        toastEl.id = "vivid-vault-toast";
        toastEl.style.cssText = `
          position: fixed; bottom: 64px; left: 50%;
          transform: translateX(-50%) translateY(20px);
          background: #182620; color: #ffffff; padding: 10px 22px;
          border-radius: 999px; font-family: ui-monospace, "SF Mono", "Cascadia Mono", monospace;
          font-size: 12.5px; letter-spacing: 0.02em;
          box-shadow: 0 10px 28px rgba(24, 38, 32, 0.28);
          opacity: 0; pointer-events: none;
          transition: opacity .25s ease, transform .25s ease; z-index: 99999;
        `;
        document.body.appendChild(toastEl);
      }

      toastEl.textContent = msg;
      toastEl.classList.add("show");
      toastEl.style.opacity = "1";
      toastEl.style.transform = "translateX(-50%) translateY(0)";

      clearTimeout(toastEl._vividTimer);
      toastEl._vividTimer = setTimeout(() => {
        toastEl.classList.remove("show");
        toastEl.style.opacity = "0";
        toastEl.style.transform = "translateX(-50%) translateY(20px)";
      }, 3500);
    }

    // ------------------------------------------------------------------------
    // Reusable Storage Adapter Factories (for KYF, KYT, KYH)
    // ------------------------------------------------------------------------
    static localStorageAdapter(key, opts = {}) {
      const legacyKeys = Array.isArray(opts.legacyKeys) ? opts.legacyKeys : [];
      const fallback = opts.fallback !== undefined ? opts.fallback : [];
      return {
        read: async () => {
          try {
            let raw = localStorage.getItem(key);
            if (!raw) {
              for (const lk of legacyKeys) {
                raw = localStorage.getItem(lk);
                if (raw) break;
              }
            }
            if (!raw) return Array.isArray(fallback) ? [...fallback] : fallback;
            const parsed = JSON.parse(raw);
            return parsed != null ? parsed : fallback;
          } catch {
            return Array.isArray(fallback) ? [...fallback] : fallback;
          }
        },
        write: async (data) => {
          try {
            localStorage.setItem(key, JSON.stringify(data));
          } catch (err) {
            console.error(`[VividVault] Error writing localStorage '${key}':`, err);
          }
        },
        summary: opts.summary,
        validate: opts.validate || ((d) => Array.isArray(d))
      };
    }

    static indexedDBAdapter(opts) {
      const {
        dbName,
        dbVersion = 1,
        storeName,
        allStores = [storeName],
        metaStore = "session_meta",
        cacheKey = null,
        keyPath = "id",
        summary,
        validate = (d) => Array.isArray(d)
      } = opts;

      function openDB() {
        return new Promise((resolve, reject) => {
          if (typeof indexedDB === "undefined") {
            return reject(new Error("IndexedDB is not available in this environment."));
          }
          const req = indexedDB.open(dbName, dbVersion);
          req.onupgradeneeded = (e) => {
            const db = e.target.result;
            for (const s of allStores) {
              if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath });
            }
            if (metaStore && !db.objectStoreNames.contains(metaStore)) {
              db.createObjectStore(metaStore, { keyPath: "key" });
            }
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
      }

      async function readAll() {
        try {
          const db = await openDB();
          if (!db.objectStoreNames.contains(storeName)) return null;
          return new Promise((resolve) => {
            const tx = db.transaction(storeName, "readonly");
            const req = tx.objectStore(storeName).getAll();
            req.onsuccess = () => resolve(req.result || []);
            req.onerror = () => resolve(null);
          });
        } catch (err) {
          console.warn(`[VividVault] IDB read failed for '${storeName}':`, err);
          return null;
        }
      }

      return {
        read: async () => {
          const stored = await readAll();
          if (Array.isArray(stored) && stored.length > 0) return stored;

          // Only fall back to localStorage cache if it exists and is non-empty
          if (cacheKey) {
            try {
              const raw = localStorage.getItem(cacheKey);
              if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) return parsed;
              }
            } catch {}
          }
          return [];
        },
        write: async (items) => {
          if (!Array.isArray(items)) return;
          // 1. Always sync localStorage cache atomically (prevents ghost resurrection on write([]))
          if (cacheKey) {
            try { localStorage.setItem(cacheKey, JSON.stringify(items)); } catch {}
          }
          // 2. Persist to IndexedDB
          try {
            const db = await openDB();
            const stores = [storeName];
            if (metaStore && db.objectStoreNames.contains(metaStore)) stores.push(metaStore);
            await new Promise((resolve, reject) => {
              const tx = db.transaction(stores, "readwrite");
              const store = tx.objectStore(storeName);
              store.clear();
              for (const item of items) store.put(item);
              if (metaStore && db.objectStoreNames.contains(metaStore)) {
                tx.objectStore(metaStore).put({
                  key: `${storeName}_last_updated`,
                  value: new Date().toISOString()
                });
              }
              tx.oncomplete = () => resolve(true);
              tx.onerror = () => reject(tx.error);
            });
          } catch (err) {
            console.warn(`[VividVault] IDB write failed for '${storeName}':`, err);
          }
        },
        summary,
        validate
      };
    }
  }

  global.VividVault = VividVault;
})(typeof window !== "undefined" ? window : globalThis);