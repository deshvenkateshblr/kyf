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
ok(back.data.calls[0].id === "c1" && back.data.advisor.name === "Asha ₹" && msg.includes("BUY Example Ltd"), "message round trip");
assert.throws(() => L.fromMessage("hello"), /No Litmus calls/); n++;
assert.throws(() => L.fromMessage(msg.slice(0, -15)), /incomplete/); n++;
console.log(`litmus: ${n} passed`);
