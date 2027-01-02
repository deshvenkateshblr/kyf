// Litmus: call files, merging and search
import assert from "assert";
await import("../js/kyf-litmus-core.js");
const L = globalThis.KYF_LITMUS;
let n = 0;
const ok = (c, m) => { assert(c, m); n++; };

const call = (id, extra = {}) => ({ id, action: "buy", date: "2027-01-02", price: 100, instrument: { market: "IN", name: "Example Ltd", code: "EX" }, ...extra });
const file = (calls, updates = []) => ({ app: "Litmus", fileType: L.CALLS, data: { advisor: { id: "adv_1", name: "Asha" }, calls, updates } });
const empty = { advisors: [], calls: [], updates: [] };

const first = L.mergeCallFile(empty, file([call("c1"), call("c2")]));
ok(first.addedCalls === 2 && first.newAdvisor && first.book.calls[0].advisorId === "adv_1", "first file adds");
const again = L.mergeCallFile(first.book, file([call("c1", { price: 5 }), call("c2")]));
ok(again.addedCalls === 0 && !again.newAdvisor && again.book.calls[0].price === 100, "same file adds nothing and replaces nothing");
const rev = L.mergeCallFile(first.book, file([call("c1")], [{ id: "u1", callId: "c1", type: "revise", changes: { target: "125" } }]));
ok(rev.addedUpdates === 1 && L.currentView(rev.book.calls[0], rev.book.updates).target === 125, "revision applies");
ok(rev.book.calls[0].target === null, "original call is untouched");

assert.throws(() => L.readCallFile({ fileType: "kyf-vault", data: {} }), /not a Litmus call file/); n++;
assert.throws(() => L.readBookFile(file([call("c1")])), /Use Add calls/); n++;
ok(L.cleanCall(call("c1", { price: -1 })) === null && L.cleanCall(call("c1", { action: "hold" })) === null, "bad calls dropped");
ok(L.cleanCall(call("c1", { extra: "kept" })).extra === "kept", "unknown fields kept");

const data = {
  equities: { stocks: [["INFY", "INFOSYS LIMITED", 1500, 0, 0, 0, 0, 1, "INE"]] },
  mf: { schemes: [[1, "Infra Fund", "Equity", 10, 9, 0, 0, 0, 0, "D", "R"]] },
  us: { instruments: [["AAPL", "Apple Inc.", 337, "EQUITY", "USD"]] }
};
ok(L.search("infy", data)[0].code === "INFY", "ticker search");
ok(L.search("apple", data)[0].market === "US", "US search");
ok(L.search("infra", data)[0].kind === "fund", "fund search");
ok(L.today(new Date(2027, 0, 2, 0, 30)) === "2027-01-02", "local date");
ok(!("sebiRegNo" in L.cleanAdvisor({ id: "adv_1", name: "Asha", sebiRegNo: "INA000000000" })), "registration number is not kept");
const msg = L.toMessage({ id: "adv_1", name: "Asha ₹" }, [L.cleanCall(call("c1"))], []);
const back = L.readCallFile(L.fromMessage("Fwd:\n" + msg + "\nthanks"));
ok(back.data.calls[0].id === "c1" && back.data.advisor.name === "Asha ₹" && msg.includes("What to do:"), "message round trip");
assert.throws(() => L.fromMessage("hello"), /No Litmus calls/); n++;
assert.throws(() => L.fromMessage(msg.slice(0, -15)), /incomplete/); n++;
await import("../js/kyf-litmus-share.js");
const S = globalThis.KYF_LITMUS_SHARE;
const { default: worker } = await import("../cloudflare-worker/litmus-share.js");
const kv = new Map();
const env = { LITMUS_KV: { put: async (k, v) => kv.set(k, v), get: async (k) => kv.get(k) || null } };
globalThis.LITMUS_SHARE_URL = "https://share.test";
globalThis.fetch = (url, init = {}) => worker.fetch(new Request(url, { ...init, headers: { ...init.headers, Origin: "https://vividnova.com" } }), env);
const payload = L.packCalls({ id: "adv_1", name: "Asha" }, [L.cleanCall(call("c1", { note: "secret note" }))], []);
const url = await S.createLink(payload, L.PAGE);
ok(url.length < 100 && S.findLink("x\n" + url).id.length === 10, "short link: " + url.length);
ok(![...kv.values()][0].includes("secret") && !Buffer.from([...kv.values()][0], "base64url").toString().includes("secret note"), "stored data is encrypted");
ok((await S.openLink(S.findLink(url))).data.calls[0].id === "c1", "link opens");
await assert.rejects(S.openLink({ id: "0000000000", key: S.findLink(url).key }), /expired/); n++;
await assert.rejects(S.openLink({ id: S.findLink(url).id, key: "A".repeat(22) }), /incomplete/); n++;
const stranger = await worker.fetch(new Request("https://share.test/api/s", { method: "POST", body: "abc", headers: { Origin: "https://example.com" } }), env);
ok(stranger.status === 403, "other sites cannot store");
const mixed = L.packCalls({ id: "adv_1", name: "Asha" }, [L.cleanCall(call("a1")), { ...L.cleanCall(call("a2")), archived: true }], [{ id: "u9", callId: "a2", type: "withdraw" }]);
ok(mixed.data.calls.length === 1 && mixed.data.calls[0].id === "a1" && mixed.data.updates.length === 0, "archived calls are not shared");
const marked = L.mergeCallFile(empty, file([call("s1", { status: "testing", archived: true })]));
ok(L.statusOf(marked.book.calls[0]) === "new" && !("archived" in marked.book.calls[0]), "another person's marks are not taken");
ok(L.pastTimeFrame({ date: "2027-01-02", months: 3 }, "2027-04-03") && !L.pastTimeFrame({ date: "2027-01-02", months: 3 }, "2027-04-02"), "time frame");
console.log(`litmus: ${n} passed`);
