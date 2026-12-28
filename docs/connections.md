# Connections: beta, coming soon and not supported

The settings screen must say the truth about each provider. A provider is never shown with a
connect button unless a real API path exists.

## Beta (available now)

- All 18 browser scrapers, and the generic Open Banking (XS2A) connector.

Browser scrapers honour `HTTPS_PROXY` (or `https_proxy` / `HTTP_PROXY`) and `NO_PROXY` (or
`no_proxy`). The isolated child process receives the proxy variables, Chromium is started with
`--proxy-server` and a `--proxy-bypass-list` derived from `NO_PROXY`, and `ALL_PROXY` is passed to
the child for libraries that read it. TLS interception needs `NODE_EXTRA_CA_CERTS` or
`SSL_CERT_FILE`.
- Financy, Moneytor, Shavve (read-only MCP), RiseUp (official read-only Exposed API with a
  Personal Access Token, 30 days, all read scopes, benchmarks opt-in), PayPal, Interactive Brokers
  Flex, Coinbase/Binance/Kraken.
- BYOP providers with your own account and token: Lunch Flow, SimpleFIN Bridge, Monobank, Enable
  Banking (beta, your own developer application), Akahu, Walutomat, Plaid (self-hosted admin
  configuration), Synci, Payoneer (interactive browser flow), and MoneyMatter (read-only interop;
  optional export only with explicit approval). Penny is not an open-banking provider or an
  intermediary for any of them.
- Engine choice is per account. Each engine descriptor lists capabilities, credentials, limits,
  known issues, source library and licence. Before switching an engine, a dry-run diff shows match
  rate, new rows, changed rows and likely duplicates; long-term engines remain the default.
- Every beta screen shows a `Beta` badge and a one-time note: a provider can change its site and the
  connection may stop; file import always works.

## Coming soon (partnership required)

- Feezback, Finanda/MyFinanda — B2B aggregators; a licence and partnership are required.
- FamilyBiz — no personal API found; direct connection requires a B2B contract. Export/import
  works today.
- Shavve REST — the public surface today is MCP. If a public REST API is published, the MCP adapter
  is replaced behind the same interface.

A coming-soon card has no connect button; it links to contact/partnership information.

## Not supported (file import only)

Bank of Jerusalem, Dexia, Diners, Pepper, Revolut, Israeli brokers (Meitav, Psagot, IBI,
Altshuler), Bit and PayBox. There is no normal personal API. Import CSV/XLSX/PDF/OFX/QFX or use the
Document Inbox.

## Beta exit

A provider leaves beta after 30 days, three green nightly runs, zero P1 sync bugs and 50 successful
syncs. The flag is removed in a separate PR; the badge and this document move together.
