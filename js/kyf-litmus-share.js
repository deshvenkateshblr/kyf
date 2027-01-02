/**
 * Litmus short links (`js/kyf-litmus-share.js`). Calls are encrypted here, on the phone, before they are sent.
 * The key travels only after the # of the link, which browsers do not send to any server.
 */
(function (global) {
  "use strict";

  const SHARE_URL = "https://litmus-share.deshvenkatesh.workers.dev";   // empty = send the long message instead
  const LINK = /#s=([0-9a-z]{10})\.([A-Za-z0-9_-]{22})/;

  const base = () => (global.LITMUS_SHARE_URL ?? SHARE_URL).replace(/\/$/, "");
  const encode = (bytes) => global.btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const decode = (text) => Uint8Array.from(global.atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const importKey = (raw, use) => global.crypto.subtle.importKey("raw", raw, "AES-GCM", false, [use]);

  /** Encrypt the calls, store them, and return the link. */
  async function createLink(payload, page) {
    const key = global.crypto.getRandomValues(new Uint8Array(16));
    const iv = global.crypto.getRandomValues(new Uint8Array(12));
    const data = new TextEncoder().encode(JSON.stringify(payload));
    const box = new Uint8Array(await global.crypto.subtle.encrypt({ name: "AES-GCM", iv }, await importKey(key, "encrypt"), data));
    const sealed = new Uint8Array(iv.length + box.length);
    sealed.set(iv);
    sealed.set(box, iv.length);
    const res = await global.fetch(base() + "/api/s", { method: "POST", headers: { "Content-Type": "text/plain" }, body: encode(sealed) });
    const { id } = res.ok ? await res.json() : {};
    if (!/^[0-9a-z]{10}$/.test(id || "")) throw new Error("Could not make the link.");
    return `${page}#s=${id}.${encode(key)}`;
  }

  const findLink = (text) => {
    const found = String(text || "").match(LINK);
    return found ? { id: found[1], key: found[2] } : null;
  };

  /** Fetch and decrypt what a link points to. The result is checked like any call file. */
  async function openLink({ id, key }) {
    if (!base()) throw new Error("Links cannot be opened yet. Ask for the file instead.");
    let res;
    try { res = await global.fetch(`${base()}/api/s/${id}`); }
    catch (e) { throw new Error("Could not reach the link. Check your connection and try again."); }
    if (res.status === 404) throw new Error("This link has expired. Links last 7 days: ask your advisor to send it again.");
    if (!res.ok) throw new Error("Could not open the link. Try again in a while.");
    try {
      const sealed = decode((await res.json()).sealed);
      const data = await global.crypto.subtle.decrypt({ name: "AES-GCM", iv: sealed.slice(0, 12) },
        await importKey(decode(key), "decrypt"), sealed.slice(12));
      return JSON.parse(new TextDecoder().decode(data));
    } catch (e) {
      throw new Error("The link is incomplete. Copy the whole message and try again.");
    }
  }

  global.KYF_LITMUS_SHARE = { createLink, findLink, openLink, ready: () => !!base() };
})(typeof window !== "undefined" ? window : globalThis);
