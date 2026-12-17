import fs from "node:fs";

// Windows antivirus and the preview server can briefly hold a generated file open. Retry those transient
// UNKNOWN/EBUSY windows instead of failing a whole site build; real errors still throw.
const TRANSIENT = new Set(["UNKNOWN", "EBUSY", "EPERM", "EACCES"]);
const original = fs.writeFileSync;
let installed = false;

export function installWriteRetry() {
  if (installed) return;
  installed = true;
  fs.writeFileSync = function writeFileSync(file, data, options) {
    for (let attempt = 0; ; attempt++) {
      try {
        return original.call(fs, file, data, options);
      } catch (error) {
        if (!TRANSIENT.has(error?.code) || attempt >= 12) throw error;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 150 * (attempt + 1));
      }
    }
  };
}
