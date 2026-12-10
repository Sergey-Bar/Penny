# Local connector SDK (contract v1)

A connector is a small program on the user's own machine that reads one source and prints the JSON
below. Penny validates the JSON before storing anything. There is no marketplace, no hosted plugin
and no write capability in contract v1.

**Reference implementation:** [`connectors/reference-connector.mjs`](../connectors/reference-connector.mjs)
**Contract and validation:** [`src/lib/connector-contract.ts`](../src/lib/connector-contract.ts)
**Contract test:** [`tests/connector-sdk.test.ts`](../tests/connector-sdk.test.ts)

## Run it

```bash
node connectors/reference-connector.mjs --demo
node connectors/reference-connector.mjs --json --file ./my-export.json
```

Penny shows the same command on the connector card and validates the output with
`parseConnectorOutput`. A connector never receives a Penny credential; it asks its own source for
access, locally.

## Output

```json
{
  "connector": {
    "id": "reference",
    "name": "Reference local file",
    "version": "1.0.0",
    "contract": 1,
    "auth": "file",
    "capabilities": ["accounts", "transactions"],
    "mode": "read-only"
  },
  "accounts": [
    {
      "externalId": "ref-checking",
      "name": "Reference checking",
      "kind": "bank",
      "currency": "ILS",
      "balance": 12345.67,
      "asOf": "2026-12-08"
    }
  ],
  "transactions": [
    {
      "externalId": "ref-tx-1",
      "accountExternalId": "ref-checking",
      "date": "2026-12-08",
      "amount": -42.5,
      "currency": "ILS",
      "description": "Reference coffee"
    }
  ],
  "asOf": "2026-12-08"
}
```

## Rules

- `mode` must be `read-only`; a write connector is rejected.
- `contract` is `1`. A future contract gets a new number and a separate validator.
- Ids are stable per source (`^[A-Za-z0-9_.:-]{1,80}$`) and unique inside the output; Penny uses
  them to dedupe a re-run.
- Dates are `YYYY-MM-DD`; amounts are non-zero; currency is the ISO code (or a declared custom
  code); a balance may be `null` when the source does not provide one.
- A transaction must point at an account in the same output.
- Maximum 200 accounts and 50,000 transactions per run. Larger sources should be split by date.
- No credential, token or password belongs in the output.

## Add a connector

1. Copy `connectors/reference-connector.mjs` to `connectors/<id>.mjs`.
2. Replace `readSource` with the code that reads the user's own export.
3. Keep the descriptor truthful, especially `auth` and `version`.
4. Run `node connectors/<id>.mjs --json --file <sample>` and paste the output into a test under
   `tests/`; a connector without a synthetic fixture is not accepted.
5. Do not touch the core: if the contract is not enough, open an issue for contract v2.

## Good first task

Add a read-only connector for a source you can export yourself (a local CSV/JSON or a documented
read API), without touching the core:

1. Copy `connectors/reference-connector.mjs` to `connectors/<id>.mjs` and replace `readSource`.
2. Add a synthetic fixture and a `tests/connector-sdk.test.ts` case for it.
3. Run `node connectors/<id>.mjs --json --file <fixture>` and include the output in the PR.

The contract test and `docs/CONNECTOR-SDK.md` are the acceptance criteria. Open an issue with the
source name if the contract is missing a field; do not add a private write path.
