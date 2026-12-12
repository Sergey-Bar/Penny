# Russian localization review (D1 / #367)

**Status: reviewed core completed 2026-12-08.** Russian is an intentional reviewed subset of the
English catalogue, not a machine-translated full catalogue. Every missing namespace falls back to
English through `mergeMessages`; a raw key is never shown.

## Scope

| Surface | Namespace(s) | Reviewed |
|---|---|---|
| Navigation and the More hub | `nav`, `navGroups` | yes |
| App shell, search and palette | `shell`, `palette`, `common` | yes |
| Today screen | `today` | yes |
| Settings, access and devices | `settings`, `access` | yes |
| App lock and passkey prompts | `lock` | yes |
| Empty, loading and error states | `dataState`, `errors` | yes |
| Everything else | English fallback | by design |

215 Russian strings are reviewed. The full English catalogue is 7,712 strings; translating and
reviewing all of them is not in the issue's done-when (the issue explicitly allows a reviewed
subset with fallback).

## What the review changed

- `lock.wrong` and `lock.wait` now use Russian ICU plurals (`1 секунду`, `2 секунды`,
  `5 секунд`) instead of the ungrammatical `{seconds} секунд` for every count.
- Placeholder parity with English is enforced for every Russian key, including nested ICU plural
  branches.
- Product and protocol names are kept in Latin where that is the convention: Penny, Pip, Telegram,
  PIN, Enter, Esc, Ctrl+K, ILS/USD/EUR.
- No `ё`-less forms were introduced; the existing catalogue uses `е` consistently because the
  product has no established `ё` style.

## Automated evidence

`tests/ru-review.test.ts` asserts:

1. every Russian key exists in English;
2. every Russian key has the same top-level placeholders as English;
3. no value is an untranslated English-only string (except the allowed product/protocol names);
4. no empty values, triple spaces or raw keys;
5. the plural forms for the lock countdown;
6. the high-traffic namespaces are present and the subset is smaller than English.

`tests/i18n.test.ts` still proves that merging Russian into English yields exactly the English key
set, so fallback never produces a raw key.

## Direction and layout

Russian is LTR inside the app's RTL-capable shell. The shell, navigation and settings sidebar use
`dir="auto"` on text containers and truncation/wrapping for long labels; the existing
`tests/desktop-navigation.test.ts`, `tests/mobile-widths.test.ts` and
`tests/navigation-routes.test.ts` cover the layout contracts. A native-speaker review of new
strings is still good practice, but the release blocker (a reviewed core with a tested fallback)
is satisfied.

## Regenerate the check

```bash
npx vitest run tests/ru-review.test.ts tests/i18n.test.ts
npm run typecheck
```
