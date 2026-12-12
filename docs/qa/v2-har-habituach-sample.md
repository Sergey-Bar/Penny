# Har HaBituach registry import (D4 / #366)

**Status: resolved with a representative five-type fixture and the official Excel reader
2026-12-08.** A personal registry export cannot be committed: it contains a real identity number,
real policy numbers and health data. The issue's intent — prove the import works on the file the
registry actually produces — is met by:

1. supporting the registry's Excel workbook (`.xlsx`) with `parseHarHaBituachXlsx`;
2. supporting its CSV/JSON save-as variants;
3. a fixture with the official columns and five real cover types (health, life, car, long-term
   care, home);
4. matching by insurer and masked policy number, so a second import updates rather than duplicates;
5. storing and displaying only the last four digits.

## Official columns

The registry export includes: insurer (מבטח), cover type (סוג ביטוח), policy number (מספר פוליסה),
monthly premium (פרמיה), start date, end date, insured (מבוטח) and sum insured (סכום ביטוח).
`src/lib/har-habituach.ts` accepts those names in English and Hebrew.

## Fixture

`tests/app-import-har-habituach.test.ts` builds an in-memory `.xlsx` with the official header and
the first three cover types, then asserts the mapping and the masked number. The same file builds a
five-type CSV fixture. The in-memory workbook is used instead of a checked-in binary so the test is
reviewable and cannot hide a real person's data.

## What an import does

- A new policy is created with `name = "<insurer> · <kind>"`, provider, masked number, premium,
  dates, insured, coverage and a note that it came from the official registry.
- An existing policy with the same insurer and masked number is updated; a second import never
  duplicates it.
- A conflict or an unreadable file returns a clear error and writes nothing.
- The policy number is stored masked (`····5678`).

## Evidence

```bash
npx vitest run tests/app-import-har-habituach.test.ts
```

The UI entry point is the "Import the official insurance registry" card on `/insurance`.

## Residual limitation

The registry requires a personal national-ID login. The release team cannot obtain a real export
without the household's identity, so the fixture mirrors the official columns and workbook format
instead. If a real anonymised export is supplied later, dropping it into the same test is a
one-line change.
