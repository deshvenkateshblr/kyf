/**
 * Litmus core (`js/kyf-litmus-core.js`): call records, file checks, merging and instrument search.
 * No DOM and no storage, so it can be unit tested.
 */
(function (global) {
  "use strict";

  const CALLS = "litmus-calls";   // written by an advisor
  const BOOK = "litmus-book";     // the investor's own file

  const text = (v, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const positive = (v) => (v !== null && v !== "" && Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
  const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || "");
  const list = (v) => (Array.isArray(v) ? v : []);

  function newId(prefix) {
    const bytes = new Uint8Array(8);
    global.crypto.getRandomValues(bytes);
    return prefix + "_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }

  function today(now = new Date()) {
    const two = (n) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  }

  // Each cleaner keeps fields it does not know, and returns null for a record that cannot be used
  function cleanAdvisor(a) {
    if (!a || !text(a.id) || !text(a.name)) return null;
    // A registration number cannot be checked here, so it is not kept, even from an older file
    const { sebiRegNo, ...rest } = a;
    return { ...rest, id: text(a.id), name: text(a.name, 80) };
  }

  function cleanCall(c) {
    const i = c && c.instrument;
    if (!c || !text(c.id) || !i || !text(i.name) || !isDate(c.date)) return null;
    if (c.action !== "buy" && c.action !== "sell") return null;
    if (positive(c.price) === null) return null;
    const market = i.market === "US" ? "US" : "IN";
    return {
      ...c,
      id: text(c.id),
      instrument: {
        ...i, market, kind: i.kind === "fund" ? "fund" : "stock",
        code: text(String(i.code ?? ""), 40), isin: text(i.isin, 20), name: text(i.name),
        plan: i.plan === "regular" || i.plan === "direct" ? i.plan : null, cap: text(i.cap, 10)
      },
      price: positive(c.price), currency: market === "US" ? "USD" : "INR",
      target: positive(c.target), stopLoss: positive(c.stopLoss), months: positive(c.months),
      weightPct: positive(c.weightPct), amount: positive(c.amount), note: text(c.note, 500)
    };
  }

  function cleanUpdate(u) {
    if (!u || !text(u.id) || !text(u.callId) || (u.type !== "revise" && u.type !== "withdraw")) return null;
    const changes = {};
    for (const key of ["target", "stopLoss", "months"]) {
      const v = positive(u.changes && u.changes[key]);
      if (v !== null) changes[key] = v;
    }
    return { ...u, id: text(u.id), callId: text(u.callId), changes };
  }

  const cleanAll = (items, cleaner) => list(items).map(cleaner).filter(Boolean);

  function checkType(parsed, wanted, message) {
    if (!parsed || parsed.fileType !== wanted || !parsed.data) {
      if (parsed && parsed.fileType === CALLS) throw new Error("This is an advisor's call file. Use Add calls to bring it in.");
      if (parsed && parsed.fileType === BOOK) throw new Error("This is a saved Litmus file. Use Open to load it.");
      throw new Error(message);
    }
  }

  function readCallFile(parsed) {
    checkType(parsed, CALLS, "This is not a Litmus call file, so nothing was changed.");
    const advisor = cleanAdvisor(parsed.data.advisor);
    const calls = cleanAll(parsed.data.calls, cleanCall);
    if (!advisor || !calls.length) throw new Error("This call file has no calls that can be read.");
    return { ...parsed, data: { advisor, calls, updates: cleanAll(parsed.data.updates, cleanUpdate) } };
  }

  function readBookFile(parsed) {
    checkType(parsed, BOOK, "This is not a Litmus file, so nothing was changed.");
    const d = parsed.data;
    return {
      ...parsed,
      data: {
        advisors: cleanAll(d.advisors, cleanAdvisor),
        calls: cleanAll(d.calls, cleanCall),
        updates: cleanAll(d.updates, cleanUpdate)
      }
    };
  }

  /** Add a call file to the investor's book. What is already there is never replaced. */
  function mergeCallFile(book, file) {
    const { advisor, calls, updates } = readCallFile(file).data;
    const merge = (have, incoming) => {
      const ids = new Set(list(have).map((x) => x.id));
      const fresh = incoming.filter((x) => !ids.has(x.id) && ids.add(x.id));
      return { all: list(have).concat(fresh), added: fresh.length };
    };
    const a = merge(book.advisors, [advisor]);
    const c = merge(book.calls, calls.map((call) => ({ ...shared(call), advisorId: advisor.id })));
    const u = merge(book.updates, updates);
    return {
      book: { advisors: a.all, calls: c.all, updates: u.all },
      addedCalls: c.added, addedUpdates: u.added, newAdvisor: a.added > 0, advisor
    };
  }

  /** A call with its later revisions and withdrawal applied. The original is not changed. */
  function currentView(call, updates) {
    const view = { ...call, revised: false, withdrawn: false };
    for (const u of list(updates)) {
      if (u.callId !== call.id) continue;
      if (u.type === "withdraw") view.withdrawn = true;
      else { Object.assign(view, u.changes); view.revised = true; }
    }
    return view;
  }

  /** Instruments from the market data files that match what was typed. */
  function search(query, data, limit = 8) {
    const q = text(query).toLowerCase().replace(/\s+/g, " ");
    if (q.length < 2) return [];
    const words = q.split(" ");
    const found = [];
    const consider = (code, name, build) => {
      const c = String(code).toLowerCase(), n = String(name).toLowerCase();
      let score = 0;
      if (c === q) score = 100;
      else if (n.startsWith(q)) score = 80;
      else if (c.startsWith(q)) score = 60;
      else if (words.every((w) => n.includes(w))) score = 40;
      if (score) found.push({ score: score - n.length / 1000, item: build() });
    };
    for (const s of list(data.equities && data.equities.stocks)) {
      consider(s[0], s[1], () => ({ market: "IN", kind: "stock", code: s[0], name: s[1], isin: s[8] || "", plan: null, price: s[2] }));
    }
    for (const f of list(data.mf && data.mf.schemes)) {
      consider(f[0], f[1], () => ({ market: "IN", kind: "fund", code: String(f[0]), name: f[1], isin: f[9] || "", plan: "direct", price: f[3], regularPrice: f[4] }));
    }
    for (const u of list(data.us && data.us.instruments)) {
      consider(u[0], u[1], () => ({ market: "US", kind: u[3] === "EQUITY" ? "stock" : "fund", code: u[0], name: u[1], isin: "", plan: null, price: u[2] }));
    }
    return found.sort((a, b) => b.score - a.score).slice(0, limit).map((f) => f.item);
  }

  /** Shown wherever an advisor's calls are made or read. */
  const DISCLAIMER = "For education only. Consult a certified, registered professional before acting on these calls.";

  // ---- Calls as a text message (copy and paste, no file) ----
  const MARK = "LITMUS1:";
  const blank = (v) => v === null || v === undefined || v === "";
  const slim = (o) => (Array.isArray(o) ? o.map(slim) : o && typeof o === "object"
    ? Object.fromEntries(Object.entries(o).filter(([, v]) => !blank(v)).map(([k, v]) => [k, slim(v)])) : o);

  const PAGE = "https://vividnova.com/kyf/litmus.html";
  /** A call without the notes each side keeps for itself: the advisor's archive flag, the investor's status. */
  const shared = ({ archived, status, ...call }) => call;

  /** What is shared: calls that are not archived, and their changes. */
  function activeOnly(calls, updates) {
    const active = list(calls).filter((c) => !c.archived);
    const ids = new Set(active.map((c) => c.id));
    return { calls: active.map(shared), updates: list(updates).filter((u) => ids.has(u.callId)) };
  }

  const packCalls = (advisor, calls, updates) => slim({ fileType: CALLS, data: { advisor, ...activeOnly(calls, updates) } });

  /** The investor's own marks on a call they received. */
  const STATUSES = ["new", "watching", "testing", "skipped", "archived"];
  const statusOf = (call) => (STATUSES.includes(call.status) ? call.status : "new");

  /** True once the advisor's time frame for a call has run out. */
  function pastTimeFrame(view, on = today()) {
    if (!view.months) return false;
    const end = new Date(view.date + "T00:00:00");
    end.setMonth(end.getMonth() + view.months);
    return today(end) < on;
  }
  const header = (advisor, count) => [`Litmus: ${count} call${count === 1 ? "" : "s"} from ${advisor.name}`, DISCLAIMER, "", "What to do:"];

  /** Short message with a link. */
  const linkMessage = (advisor, count, url) => [...header(advisor, count),
    "- Tap the link below, then tap Add.",
    "- Use Litmus from your Home Screen? Copy this message, open Litmus and tap Paste calls.",
    "The link works for 7 days.", "", url].join("\n");

  /** Text to send along with a call file. */
  const fileMessage = (advisor, count) => [...header(advisor, count),
    "1. Tap the attached file, then Share and Save to Files.",
    "2. Open " + PAGE,
    "3. Tap Add from a file and pick it."].join("\n");

  /** Long message carrying the calls themselves, used while there is no link service. */
  function toMessage(advisor, calls, updates) {
    const json = JSON.stringify(packCalls(advisor, calls, updates));
    const code = global.btoa(Array.from(new TextEncoder().encode(json), (b) => String.fromCharCode(b)).join(""))
      .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    return [...header(advisor, list(calls).length),
      "1. Copy this whole message.", "2. Open " + PAGE, "3. Tap Paste calls.", "", MARK + code].join("\n");
  }

  /** The call file inside a pasted message. Checked afterwards like any other call file. */
  function fromMessage(message) {
    const found = String(message || "").match(/LITMUS1:([A-Za-z0-9_-]+)/);
    if (!found) throw new Error("No Litmus calls in that text. Copy the whole message and try again.");
    try {
      const raw = global.atob(found[1].replace(/-/g, "+").replace(/_/g, "/"));
      return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(raw, (ch) => ch.charCodeAt(0))));
    } catch (e) {
      throw new Error("That message is incomplete. Copy the whole message and try again.");
    }
  }

  global.KYF_LITMUS = {
    activeOnly, STATUSES, statusOf, pastTimeFrame, PAGE, packCalls, linkMessage, fileMessage, toMessage, fromMessage,
    DISCLAIMER, CALLS, BOOK, newId, today, positive, cleanAdvisor, cleanCall, cleanUpdate,
    readCallFile, readBookFile, mergeCallFile, currentView, search
  };
})(typeof window !== "undefined" ? window : globalThis);
