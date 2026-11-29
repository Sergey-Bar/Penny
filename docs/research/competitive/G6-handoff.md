# G6 — Handoff & backlog

> **סטטוס:** טיוטת handoff. **בעלים:** Product + Research. **תאריך:** 2026-11-29. **רענון:** 2027-02-28.

## 1. מטרה

להעביר את המחקר למוצר/הנדסה בלי לאבד ראיה, הקשר או בעלות.

## 2. חבילת handoff

| תוצר | קובץ | סטטוס |
|---|---|---|
| Charter/codebook | `D0-charter.md`, `D0-codebook.md` | מוכן |
| Market map | `D1-market-map.md` | מוכן |
| Source/evidence | `data/source-register.csv`, `data/evidence-library.csv` | 249 ראיות |
| Feature inventory | `data/feature-inventory.csv` | 249 שורות |
| Capability matrix | `D5-capability-matrix.md`, `data/capability-matrix.csv` | טיוטה |
| Regulatory | `D6-regulatory-matrix.md` | Legal פתוח |
| JTBD | `D7-jtbd-segment-needs.md` | desk-only |
| Requirements | `D8-prioritized-requirements.md`, `data/requirements.csv` | 20 דרישות |
| Strategy/readout | `D9-strategy-memo.md`, `D10-executive-readout.md` | טיוטה |
| Methodology | `D11-methodology-qa.md` | מוכן |
| Monitoring | `D12-monitoring-dashboard.md` | מפרט |
| Domain | `D13`-`D18` | מפרטים |
| Gap register | `D22-gap-register.md` | ממופה |
| Insight/personalization | `D23`, `D24` | מפרטים |
| Acceptance | `D25-release-acceptance-tests.md` | 18 תרחישים |

## 3. Backlog — Wave 0

| סדר | ID | דרישה | בעלים | תלות | Definition of Done |
|---|---|---|---|---|---|
| 1 | REQ-INS-002 | Evidence contract | Product/Data | — | כל תובנה עם מקור/as-of/confidence |
| 2 | REQ-INS-001 | Unified Insight | Product/Eng | REQ-INS-002 | ישות אחת + dedupe + lifecycle |
| 3 | REQ-INS-003 | Lifecycle/caps | Product | REQ-INS-001 | 3/day, 10/week, היסטוריה |
| 4 | REQ-DATA-001 | Coverage score | Data/Product | — | ציון לפי דומיין + "מה חסר" |
| 5 | REQ-DATA-002 | Full export | Eng/Data | — | ייצוא/שחזור מלא |
| 6 | REQ-PRV-001 | Memory management | Product/UX | — | צפייה/עריכה/מחיקה |
| 7 | REQ-PER-002 | Notification preferences | Product/Eng | — | ערוץ/שקט/digest/stop-all |
| 8 | REQ-PER-001 | Personalization profile | Product/UX | REQ-INS-001 | פרופיל editable + איפוס |
| 9 | REQ-PEN-001 | Clearinghouse import | Data/Eng | R-03 | מוצרים/דמי ניהול/פערים |
| 10 | REQ-DATA-003 | Ingestion parity (4 modes) | Eng/Data | — | API/scrapers/files/manual באותה תצוגה; health/fallback |

## 4. Backlog — Wave 1

| ID | דרישה | בעלים | תלות |
|---|---|---|---|
| REQ-PEN-002 | Pension fee comparison | Product | REQ-PEN-001 |
| REQ-INS-004 | Insurance coverage/duplicates | Product/Legal | REQ-DATA-001 |
| REQ-BIZ-001 | Self-employed VAT/reserve | Product/Legal | REQ-DATA-002 |
| REQ-CNT-001 | FI dashboard | Product | REQ-INS-002 |
| REQ-LEG-001 | Rights eligibility | Product/Legal | REQ-DATA-001 |
| REQ-MKT-001 | Quote provenance | Data/Product | R-19 |
| REQ-MKT-002 | Movers attribution | Content/Data | REQ-MKT-001 |
| REQ-MKT-003 | Short risk panel | Product/Legal | REQ-MKT-001 |
| REQ-MKT-004 | Paper ledger | Product/Eng | REQ-MKT-001 |
| REQ-CNT-002 | Tax-aware fund comparison | Product/Legal | REQ-INS-002 |

## 5. תלויות חוסמות

| תלות | חוסם | בעלים | תאריך |
|---|---|---|---|
| Legal sign-off 4 מצבי קליטה | REQ-DATA-003 | Legal | G4 |
| אין AISP חדש | REQ-DATA-003 | Sponsor | G4 |
| מפרט מסלקה | REQ-PEN-001 | Data | G4 |
| Job Size הנדסי | D8 | Eng | G5 |
| Kano/ראיונות | D8 סופי | Product | G5 |
| OCR עברי | REQ-INS-004 | Data | G4 |

## 6. Acceptance לשחרור

- [ ] P0 gaps closed (D22).
- [ ] D25 תרחישי P0 עברו.
- [ ] Legal sign-off לדגלים.
- [ ] נגישות IS 5568 + WCAG 2.2 AA.
- [ ] ייצוא/מחיקה 100%.
- [ ] אין route לביצוע/ייעוץ.
- [ ] Evidence rate 100%.
- [ ] Monitoring dashboard פעיל.

## 7. בעלים

| תחום | בעלים |
|---|---|
| Research | Research Lead |
| Product | Product Lead |
| Eng | Eng Lead |
| Legal | Legal |
| Data | Data Lead |
| UX | UX Lead |
| Content | Content Lead |

## 8. תאריכים

| אבן דרך | תאריך | סטטוס |
|---|---|---|
| G0 charter | 2026-11-29 | חלקי |
| G2 pilot | 2026-11-29 | provisional |
| G3 evidence | 2026-11-29 | 22/24 |
| G4 matrix/legal | 2026-12-15 | פתוח |
| G5 requirements | 2026-12-20 | טיוטה |
| G6 handoff | 2026-12-31 | טיוטה |
| Beta | 2027-02 | מתוכנן |
| Refresh | 2027-02-28 | מתוכנן |

## 9. החלטות פתוחות

1. R-07 P0/P1.
2. תאימות 4 מצבי הקליטה; אין AISP חדש.
3. D-15/D-16 approval.
4. Legal budget.
5. Beta segment.
6. Kano scope.

## 10. כלל יציאה

אין מעבר ל-Wave 0 implementation לפני:

- Sponsor מאשר D9/D10.
- Legal מאשר את 4 מצבי הקליטה ואת הפרטיות.
- Eng מאשר Job Size.
- Product מאשר owners.
- P0 acceptance מתועד.
