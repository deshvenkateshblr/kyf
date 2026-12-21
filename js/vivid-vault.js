/**
 * Vividnova Vault Core (`js/vivid-vault.js`)
 * Version: v1.39.0
 * ============================================================================
 * App-agnostic, zero-dependency client-side persistence & file vault engine.
 * Drop-in shared module for KYF, KYT, KYH, and all Vividnova web apps.
 * ============================================================================
 */
(function (global) {
  "use strict";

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

    async exportFile(customFileName = null, overrideData = {}) {
      const payload = await this.createPayload(overrideData);
      const jsonStr = JSON.stringify(payload, null, 2);

      const dateStr = new Date().toISOString().slice(0, 10);
      let fileName = customFileName || `${this.defaultBaseName}-${dateStr}${this.fileExtension}`;
      if (!fileName.endsWith(this.fileExtension)) fileName += this.fileExtension;

      const blob = new Blob([jsonStr], { type: this.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();

      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 250);

      this.lastFileName = fileName;
      this.markClean();
      try { if (window.KYF_COUNT) window.KYF_COUNT("file/save"); } catch (e) { /* anonymous tap count, see js/kyf-counter.js */ }
      this.showToast(`✓ Data saved & exported to ${fileName}`, "success");
      return fileName;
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

      if (Object.keys(extraToPreserve).length > 0) this.mergeExtraData(extraToPreserve);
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
        const result = await this.importPayload(payload, sourceFileName);
        try { if (window.KYF_COUNT) window.KYF_COUNT("file/open"); } catch (e) { /* anonymous tap count, see js/kyf-counter.js */ }
        return result;
      } catch (err) {
        console.error("[VividVault] Open file error:", err);
        alert("Error loading file: " + err.message);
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