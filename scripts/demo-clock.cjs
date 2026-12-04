// Demo only: pins the demo household's "today" for reproducible screenshots. scripts/demo.mjs preloads this file
// (NODE_OPTIONS --require) only when PENNY_DEMO_NOW=YYYY-MM-DD is set, and it does nothing unless PENNY_DEMO=1.
// The clock starts at noon UTC on that day and runs on from there; dates built from explicit values are untouched.
"use strict";
const day = process.env.PENNY_DEMO_NOW;
if (process.env.PENNY_DEMO === "1" && day && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
  const Real = Date;
  const offset = Real.parse(`${day}T12:00:00Z`) - Real.now();
  const now = () => Real.now() + offset;
  globalThis.Date = new Proxy(Real, {
    construct: (target, args, newTarget) => Reflect.construct(target, args.length ? args : [now()], newTarget),
    apply: () => new Real(now()).toString(), // Date() called without new
    get: (target, key, receiver) => (key === "now" ? now : Reflect.get(target, key, receiver)),
  });
}
