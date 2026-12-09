# Perceived speed (I21 / #404)

Measured on a production build (`next start`, local demo data) with Playwright at 1280×900. The
measure is from navigation start to the page wrapper reaching opacity 1 (`.page-in`). The page
shell is never left transparent: `.page-in` is a 140 ms `pageIn` fade and is disabled under
`prefers-reduced-motion`.

| Page | Time to visible content |
|---|---|
| / | 1,946 ms (cold first navigation) |
| /transactions | 461 ms |
| /budget | 792 ms |
| /accounts | 441 ms |
| /investments | 469 ms |
| /pension | 557 ms |
| /tax | 446 ms |
| /household | 443 ms |
| /settings | 474 ms |
| /insights | 649 ms |

p50 474 ms, p95 1,946 ms, budget 2,000 ms. Re-run:

```bash
node scripts/parity/perf-pages.mjs http://localhost:41235
```

The first navigation is the cold start; subsequent pages are under 800 ms. The old 5–8 second
low-contrast wait came from the dev compiler and a long opacity animation; the production build
caps the page fade at 140 ms and renders the shell immediately.
