# Notice

Ideas (no code copied) from: KolShek (rule engine, category handling), Sure (recurring-transaction detection; AGPL, so reimplemented from the idea only), moneyman (Telegram command set, dedupe hash).

## Noncommercial third-party component

Penny's own source code is licensed under the MIT License (see `LICENSE`). One bundled dependency has a different, noncommercial license:

- **`@sergienko4/israeli-bank-scrapers` 10.1.1** — [PolyForm Noncommercial License 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0). This is a source-available license, **not** an OSI-approved open-source license. It permits noncommercial use and restricts commercial use and redistribution. A separate paid commercial license is required from the maintainer for commercial, business or for-profit use outside the permitted purposes. The full license text and required notice are reproduced in [`licenses/PolyForm-Noncommercial-1.0.0.txt`](licenses/PolyForm-Noncommercial-1.0.0.txt) and must be kept with any distribution that includes this package.
- Required Notice: Copyright (c) 2026 Sergienko (https://github.com/sergienko4).

Penny uses `@sergienko4/israeli-bank-scrapers` for Isracard and Max card scraping. If you remove that connector or replace the package, you can drop this exception; the license policy in `security/dependency-allowlist.json` and `scripts/verify-dependencies.mjs` keeps the exception visible until then.

## Other third-party components

- `israeli-bank-scrapers` (eshaham) — MIT.
- `israeli-pension-scrapers` — MIT.
- Other packages follow the licenses recorded in `package-lock.json`; the generated website licenses page shows the full table.
