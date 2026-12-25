# Penny connector SDK (local, opt-in)

Penny runs connectors only from manifests you place under `data/connectors/<id>/` (or
`PENNY_CONNECTORS_DIR`). A connector is never downloaded from the network and is never auto-installed.

`manifest.json`:

```json
{
  "id": "my-bank-export",
  "name": "My bank export",
  "version": "0.1.0",
  "entry": "index.mjs",
  "permissions": ["read:files"]
}
```

`index.mjs` exports `run(input, context)` and returns plain JSON. The context carries only the
declared permissions and a `fetch` that throws unless the manifest declares `"network"`. Entries
must live inside the connector folder, absolute paths and URLs are rejected, and the runner times
out after ten seconds.

Connectors are limited to reading data the user owns and producing draft rows; they never move
money, file returns, or bypass Penny's source registry. Pension and insurance providers are optional
connectors; Penny never acts as a licensed agent or promises full coverage.
