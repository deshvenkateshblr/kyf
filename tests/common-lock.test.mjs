// Files copied from the `common` repo must not be edited here (refresh them with common/tools/sync.py).
import { readFileSync } from "fs";
import { createHash } from "crypto";
import assert from "assert";
const lock = JSON.parse(readFileSync("common.lock.json", "utf8"));
for (const [file, want] of Object.entries(lock)) {
  const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n"); // a Windows checkout may add CRs
  assert.equal(createHash("sha256").update(text).digest("hex"), want, `${file} was edited here. Change it in common and sync again.`);
}
console.log(`common-lock: ${Object.keys(lock).length} shared file(s) unchanged`);
