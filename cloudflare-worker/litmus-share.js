/**
 * litmus-share: keeps an encrypted Litmus message for 7 days. It never sees the key, so it cannot read the calls.
 * Needs a KV namespace bound as LITMUS_KV. Setup steps: README.md in this folder.
 */
const ORIGINS = ["https://vividnova.com", "https://www.vividnova.com"];
const DAYS = 7;
const MAX = 32 * 1024;
const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";

const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => ALPHABET[b % 36]).join("");

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = ORIGINS.includes(origin);
    const headers = {
      "Access-Control-Allow-Origin": allowed ? origin : ORIGINS[0],
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "no-store",
      Vary: "Origin"
    };
    const reply = (body, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });

    if (request.method === "OPTIONS") return new Response(null, { headers });
    if (!env.LITMUS_KV) return reply({ error: "LITMUS_KV binding is missing" }, 500);
    const path = new URL(request.url).pathname;

    if (request.method === "POST" && path === "/api/s") {
      if (!allowed) return reply({ error: "Not allowed" }, 403);
      const sealed = await request.text();
      if (!sealed || sealed.length > MAX || !/^[A-Za-z0-9_-]+$/.test(sealed)) return reply({ error: "Bad data" }, 400);
      const id = newCode();
      await env.LITMUS_KV.put(id, sealed, { expirationTtl: DAYS * 86400 });
      return reply({ id });
    }

    const found = path.match(/^\/api\/s\/([0-9a-z]{10})$/);
    if (request.method === "GET" && found) {
      const sealed = await env.LITMUS_KV.get(found[1]);
      return sealed ? reply({ sealed }) : reply({ error: "Not found or expired" }, 404);
    }
    return reply({ status: "ok", service: "litmus-share" }, path === "/" ? 200 : 404);
  }
};
