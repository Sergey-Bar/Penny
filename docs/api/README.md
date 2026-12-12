# API reference

The machine contract is [openapi.json](openapi.json), generated from the route manifest. The
manifest is `tests/fixtures/route-policy.json`; `npm run check:openapi` fails when the document and
the manifest drift, and `tests/route-manifest.test.ts` fails on an undeclared route.

Base URL: `http://127.0.0.1:3000` (the dev server binds to localhost). Every route except the four
documented anonymous endpoints requires a session cookie or the quick-add device token.

## Error envelope

Every route is wrapped by `handle` in `src/server/lib/api-error.ts`. A failure is JSON:

```json
{ "error": "code", "message": "human text", "requestId": "..." }
```

`error` is the stable code the client translates; `message` is a fallback, never the source of
truth. A route never returns an HTML error page or a stack trace. The request id is also written to
the log line for the same request.

## Policy per route

The manifest declares, for every path and method:

- allowed roles: `anon`, `device`, `viewer`, `editor`, `admin`;
- whether the route is workspace-scoped;
- the body limit in bytes;
- the rate limit (or `null`);
- the request content type for multipart routes.

`tests/security/authz.test.ts` runs the real proxy against this table; the route is denied unless
the role and workspace scope match. The four anonymous endpoints are fixed by test:
`/api/access`, `/api/health`, `/api/health/ready`, `/api/lock/unlock`.

## Idempotency

Retryable money mutations accept an idempotency key through
`src/server/lib/http/idempotency.ts`. The first request runs and stores its response; a retry with
the same key and body replays it; a retry with a different body is rejected; an in-progress key is
rejected; a 5xx is not cached.

## Pagination, sort and filter

List routes use the shared contract in `src/server/lib/http/list.ts`. A route declares a default and
maximum page size, the sort keys it can order by and the default order. `limit`, `offset`, `sort`
and `order` outside that contract return a 400 with `invalid_limit`, `invalid_offset`,
`invalid_sort` or `invalid_order`; a hand-edited URL never reaches SQL as NaN or an unknown ORDER
BY column. `/api/transactions` and `/api/inbox` use it today, and the inbox response returns the
applied `limit`/`offset`.

## Versioning

The API is local and versioned with the app. A breaking change to a route shape or an endpoint
removal needs a version note in `CHANGELOG.md` and a migration path for the client; CI runs
`check:openapi:break` against the PR base on every pull request.

## Useful commands

```bash
npm run check:openapi        # document matches the manifest
npm run check:openapi:break -- --base <old.json>
npm run test -- tests/openapi.test.ts tests/api-contract.test.ts
npm run qa:all
```
