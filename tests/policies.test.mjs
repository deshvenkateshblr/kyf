// KYF_POLICIES: normalising, summarising, renewals and the one-time move from protection goals.
import fs from "fs"; import assert from "assert"; import vm from "vm";
const sb = { console }; sb.window = sb; vm.createContext(sb);
vm.runInContext(fs.readFileSync(new URL("../js/kyf-policies.js", import.meta.url), "utf8"), sb);
const P = sb.KYF_POLICIES; let n = 0; const ok = (c, m) => { assert(c, m); n++; };

const p = P.normalize({ type: "health", name: "  ", coverINR: "1000000", annualPremiumINR: -5, renewalDate: "2027-03-01T00:00:00Z", memberId: 7 });
ok(p.type === "HEALTH" && p.name === "Health policy" && p.coverINR === 1000000 && p.annualPremiumINR === 0 && p.renewalDate === "2027-03-01" && p.memberId === "7", "normalize cleans every field");
ok(P.normalize(null) === null && P.normalize("x") === null, "junk is rejected");
ok(P.normalize({ type: "nonsense" }).type === "OTHER", "unknown types fall back to Other");
ok(P.normalizeList([{ id: "a", type: "TERM_LIFE" }, { id: "a", type: "HEALTH" }, null]).length === 1, "duplicate ids and junk are dropped");

let s = P.summarize([], "2026-12-01");
ok(s.count === 0 && s.missing.join() === "TERM_LIFE,HEALTH", "with nothing held, term and health are the missing essentials");
s = P.summarize([{ id: "t", type: "TERM_LIFE", coverINR: 10000000, annualPremiumINR: 18000, renewalDate: "2026-12-20" }, { id: "h", type: "HEALTH", coverINR: 500000, annualPremiumINR: 12000, renewalDate: "2026-11-01" }, { id: "c", type: "VEHICLE", renewalDate: "2027-12-01" }], "2026-12-01");
ok(s.missing.length === 0 && s.annualPremiums === 30000 && s.totalCover === 10500000, "totals add up");
ok(s.renewingSoon.map((x) => x.id).join() === "t", "renewals within 45 days are flagged");
ok(s.lapsed.map((x) => x.id).join() === "h", "a past renewal date is lapsed");
ok(P.summarize([{ id: "v", type: "VEHICLE" }], "2026-12-01").missing.length === 2, "vehicle cover does not satisfy term or health");

ok(P.nextRenewal({ renewalDate: "2024-03-10" }, "2026-12-01") === "2027-03-10", "a stale renewal date rolls forward by years");
ok(P.nextRenewal({ renewalDate: "2027-03-10" }, "2026-12-01") === "2027-03-10", "a future date is kept");
ok(P.nextRenewal({}, "2026-12-01") === "", "no date, no renewal");

const sp = P.splitCoverGoals([
  { id: "g", name: "Car" },
  { id: "t", name: "Term life cover", kind: "COVER", templateId: "term_life", coverInPlaceINR: 5000000, annualPremiumINR: 9000, ownerId: "m1" },
  { id: "h", name: "Mediclaim for parents", kind: "COVER", coverInPlaceINR: 300000 },
  { id: "x", name: "Unbought", kind: "COVER", coverNeededINR: 100 }], [{ id: "old", type: "HOME" }]);
ok(sp.goals.length === 1 && sp.goals[0].id === "g", "only real goals remain");
ok(sp.moved === 2 && sp.policies.length === 3, "two held covers move; the unbought one is dropped; existing policies stay");
ok(sp.policies.find((x) => x.id === "pol_t").memberId === "m1" && sp.policies.find((x) => x.id === "pol_h").type === "HEALTH", "owner carries over; type is guessed from the name");
ok(P.splitCoverGoals(sp.goals, sp.policies).moved === 0, "running it again changes nothing");
console.log(`policies: ${n} passed`);
