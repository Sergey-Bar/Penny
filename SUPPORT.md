# Support

Penny is self-hosted. Support is best-effort for a household that runs its own instance.

## First response

We aim to acknowledge a support request within **3 business days**. The target is an
acknowledgement, not a fix. A reproducible bug with logs and the release version gets a faster
diagnosis.

## Known issues

The public issue list is the source for open bugs, workarounds and planned fixes. Use the issue
templates and include the Penny version, OS, browser, the failing screen and the relevant sync or
server log. Do not paste bank credentials, tokens or full account numbers.

## Recovery guides

- In-app: `/help` for the core flows and `/settings/sync-logs` for a failed sync or dead-letter job.
- Repository: `docs/qa/runbooks.md` for backup/restore, lockout, migration failure, disk full and
  source outage; `docs/qa/incident-response.md` for a security or data incident.
- A failed upgrade: the Docker updater keeps `penny:previous`; a source install restores the
  encrypted backup from `data/backups/`.

## Feedback loop

Feature requests and feedback use the same public issue list; label them `enhancement` or
`feedback`. A recurring request becomes a roadmap item with an owner and a release phase. Security
reports do not go through the public list; follow `SECURITY.md`.

## What support is not

Support is not financial, tax, legal or investment advice, and it is not a licence or a guarantee
of suitability. Penny never moves money or contacts a bank on the household's behalf.
