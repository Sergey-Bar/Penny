# תוכנית שחרור 3.4.0 / 3.5.0 / 4.0.0 — Premium Full-Stack, Website, Settings, Backend

## מטרה והחלטות עליונות

- שלוש גרסאות עוקבות מעל `v3.3.0` (PR #817, `07205190`): **3.4.0** חוויית מוצר/אתר/הגדרות, **3.5.0** עומק פיננסי + חיזוק Backend, **4.0.0** GA אחרי סגירת פערים.
- כל גרסה יוצאת דרך PR ל-`main`, CI ירוק, tag חתום (`git tag -s`), Release workflow ירוק ואישור environment `release` (כמו ב-3.2.0/3.3.0). אין bump לגרסה בלי עדכון `CHANGELOG.md`, `CHANGELOG.he.md`, `CHANGELOG.ru.md`, `scripts/site/content/whats-new-releases.mjs`, `package.json`, `package-lock.json`, `sonar-project.properties`, `ROADMAP.md`, ולאחר `site:build` גם `build-offers.py website` ו-`translate-ru.mjs`.
- **Pip מוסר מהאתר הציבורי בלבד** (`website/**`, `scripts/site/**`, `scripts/site/content/**`). באפליקציה Pip נשאר, אך מוזז תחת AI במקום דף הגדרות נפרד.
- **4.0.0 לא יפורסם עם הוכחות מומצאות**: אם חסרים pentest/משפטי-פרטיות/סקירה רוסית native/בטא-מכשירים, משחררים `4.0.0-rc` או עוצרים ב-3.5.0. אין לשנות את שערי `docs/qa/evidence/external`.

## מצב פתיחה (מאומת בקוד)

- Release אחרון: `v3.3.0`; 22/22 דומיינים ב-`docs/v3/legacy-port.json` מסומנים `ported`, אך חלקם כיסוי בסיסי: `connections` (alerts/watchlist), `documents` (inbox/vault list), `assets-insurance` (insurance/credit/shares), `ai` (threads/memory/status), `summary-reports` (חלק מ-routes), `setup` (חסר bank/ai/test), `platform-support`.
- 241 קובצי legacy נשארו כ-rollback; `npm run check:legacy-port` עובר.
- Settings: `src/components/settings/settings-sidebar.tsx` — 6 קבוצות, 23 פריטים; כפילויות: `settings/remote` מכיל `TelegramSettings` וגם `/settings/telegram`; `settings/privacy` משכפל `AppLock/PrivacyMode/RemoteAccess/DeviceTokens/UpdateCheck/Usage` גם ב-`v3/settings`; `settings/general` מכיל Notification channels/Bill reminders בזמן ש-`settings/notifications` מכיל PushSettings ו-`settings/data` מכיל quiet hours; `/settings/bank` ו-`/settings/aggregators` הם redirects; `/settings/legacy` הוא מסמך משפחתי ולא הגדרה; `/settings/releases` מכיל שורות ללא פעולה (desktop/docker/source).
- Website Pip: `website/assets/pip.js` + `website/assets/boopface/**`; אזכורים ב-`scripts/site/build-pages.mjs`, `docs-1.mjs`, `docs-2.mjs`, `docs-3.mjs` (`pip-assistant`), `faq.mjs`, `features-3.mjs`, `guide-depth.mjs`, `legal-2.mjs`, `legal-7.mjs`, `whats-new-releases.mjs`; CSS/loader של `site-shell`/`site.js`.
- דוחות:`docs/v3/status.md`, `docs/v3/legacy-port.json`, `archive`/CI gates: `check:release`, `check:seo`, `check:docs-parity`, `check:legacy-port`, `check:v3:inventory`, `check:scraper-isolation`, `test:contract`, e2e/site-trust.

---

## גרסה 3.4.0 — Premium Product Surface, Settings IA, Website, Pip Removal

### A. הסרת Pip מהאתר הציבורי

1. אתר/נכסים:
   - למחוק `website/assets/pip.js` ואת נכסי `website/assets/boopface/**` אם אין להם שימוש באתר; להסיר את הטעינה מ-`site.js`/`site-chrome.js`/תבניות `scripts/site/build-pages.mjs` ואת כללי CSS `.pip-*` ממקור ה-CSS (ואז לבנות מחדש; אין לערוך HTML/`site.bundle.css` ביד).
   - לוודא ש-`website/assets/docs-search.js`, nav templates, home hub cards ו-`index.html`/`en/index.html`/`ru/index.html` לא מרנדרים Pip.
2. תוכן ותיעוד ציבורי:
   - להסיר את רשומת `slug: "pip-assistant"` מ-`scripts/site/content/docs-3.mjs`, להסיר קישורי `pip-assistant` מ-`docs-1.mjs`, `docs-2.mjs`, `features-3.mjs`, `guide-depth.mjs`, `build-pages.mjs` (related/links/hub cards).
   - להסיר את קבוצת ה-Q&A של Pip מ-`faq.mjs` (להשאיר AI/MCP/Telegram); להסיר את אזכורי "Pip data"/`penny.site.pip.hidden` מ-`legal-2.mjs` ו-`legal-7.mjs`; לעדכן `whats-new-releases.mjs` של 3.4.0 (ולהימנע מ-Pip בכותרות נוכחיות).
   - ליצור redirect קבוע `docs-pip-assistant.html` → `docs-ai-and-mcp.html` (ובאנגלית תחת `website/en/`) או להסיר מהמיפוי; לעדכן `sitemap.xml`, `assets/docs-index.json`, `tests/site-docs.test.ts` ובדיקות קישורים/ניווט.
3. בדיקת מנע: להוסיף `tests/site-no-pip.test.ts` שסורקת `website/**` (HTML/JS/JSON/XML) ואת `scripts/site/content/**` ומכשילה על `pip.js`, `pip-pet`, `docs-pip-assistant`, `PENNY_PIP`, `penny.site.pip` (למעט היסטוריית changelog אם הוחלט להשאיר; מומלץ להסיר גם מה-release notes הנוכחיים).

### B. ארגון מחדש של הגדרות (UI/UX + ניקוי דפים)

מבנה יעד: **5 קבוצות, עד 4–5 פריטים**, מקור יחיד `SETTINGS_GROUPS` + redirects לאחור. אין לשכפל כרטיסים בין `/settings/*` ל-`/v3/settings`.

1. **Personal** (`groupPersonal`):
   - `/settings/general` — ברירת מחדל לתנועות, יעד חודשי, סנכרון, התראות חיוב/ערוצים, אימוץ/התקנה, מייל, benefit personalization, categorization. לפצל לקלפים/אקורדיונים ברורים; להסיר כפילויות מ-`notifications`/`data`.
   - `/settings/appearance` — theme, pet, comfort, sidebar, ושפה (`#language`); למזג Language לתוך Appearance ולהפנות `/settings/language` → `/settings/appearance#language`; להשאיר `/settings/accessibility` כפריט נפרד (חשיבות נגישות).
2. **Money setup** (`groupMoney`):
   - `/settings/currencies`
   - `/settings/categories` — למזג לתוכו Tags (`?tab=tags`), עם redirect `/settings/tags` → `/settings/categories?tab=tags`.
   - `/settings/payees`
   - `/settings/account-groups`
3. **Connections & alerts** (`groupConnections`):
   - `/settings/connections` (bank/card/import/aggregators; ה-redirects `/settings/bank`, `/settings/aggregators` נשארים)
   - `/settings/rules`
   - `/settings/sync-logs`
   - `/settings/notifications` — לאחד PushSettings + ערוצי התראות + bill reminders + quiet hours (להסירם מ-General/Data).
   - `/settings/remote` — Remote access + Telegram (`#telegram`); למזג `/settings/telegram` → redirect ל-`/settings/remote#telegram`.
4. **AI, household & security** (`groupAssistAccess`):
   - `/settings/ai` — ספקי AI + Pip memory section (`#pip`); למזג `/settings/pip` → redirect ל-`/settings/ai#pip`; להשאיר `/v3/pip` רק אם הוא נגיש מתוך AI/More ולא כפריט ראשי כפול.
   - `/settings/household` — Household profiles + קישור ל-`/v3/household/legacy` (להעביר את `LegacyDocument` מ-`/settings/legacy`, להשאיר redirect).
   - `/settings/devices` — devices & pair.
   - `/settings/privacy` — security/privacy-only (AppLock, PrivacyMode, LAN, data exposed summary, link ל-remote/notifications; להסיר `RemoteAccessCard`/`DeviceTokensCard`/`UpdateCheckCard`/`UsageStatsCard` כפולים ולהפנות).
5. **Data & updates** (`groupData`):
   - `/settings/data` — export/import/backup/restore/auto-backup/diagnostics/wipe/danger; להעביר Quiet hours ל-Notifications.
   - `/settings/releases` — גרסה/ערוץ/changelog + **פעולות אמיתיות** ל-desktop/docker/source (קישורים/העתקת פקודה/הורדה), להסיר את `UpdateCheckCard` הכפול מ-`privacy`/`general` ולהפנות ל-`/settings/releases`.

יישום:
- לעדכן `SETTINGS_GROUPS`, `SETTINGS_HELP`, `SettingsIndex`, `SettingsNavList`, `tests/settings-ia.test.ts`, `tests/navigation-routes.test.ts` (5 קבוצות, ≤5, בדיקת אין route יתום פרט ל-redirects מוצהרים).
- ליצור `SettingsShell` משותף ל-`/settings/*` ול-`/v3/settings`; `/v3/settings` מציג את `SettingsIndex` + קיצורי נתונים במקום כפילות כרטיסים.
- להוסיף `tests/settings-dead-pages.test.ts`: כל route ב-`SETTINGS_GROUPS` מרנדר כותרת/פעולה; redirects מוכרזים; אין דף שמפנה ל-`/settings` בלי תוכן; אין `href="#"`/כפתור ללא handler בשורות releases.
- לוודא RTL/מובייל/חיפוש/קיפול, `aria-current`, focus, axe; `theme-hygiene` נקי.

### C. חוויית התקנה, שדרוג ושימוש (Full-stack)

- **First-run/Onboarding**: לוודא `/v3` מפנה/מציע `/v3/setup` כשחסרים נתוני setup; לחדש wizard מבוסס `/api/v3/setup/status|onboarding|recommended` עם שמירת התקדמות, resume, דילוג, convincing empty states; לשלב Recommended setup עם תוויות ברורות.
- **Install/Upgrade**: להפוך את `InstallPrompt` ל־flow מלא (iOS/Android/desktop); ב-`/settings/releases` להציג זמינות עדכון, ערוץ stable/beta, הורדה/העתקת פקודה, בדיקת גיבוי לפני עדכון; להבטיח `update` endpoint/API תקין ומצב offline.
- **App shell**: לחדד היררכיה בניווט v3 (קבוצות/כותרות, קיצורי Today/Money/Plan), חיפוש/command palette, מצבי loading/error/empty עקביים (`QueryState`), offline queue סטטוס, toast/undo, Sheet/Dialog עקביים, safe-area, נגישות RTL/מקלדת.
- **הסרת כפילויות UI**: `/v3/settings` לא משכפל כרטיסים; `SettingsFrame` אחיד; להסיר קישורים כפולים/מתים.

### D. Backend hardening ל-3.4.0

- להשלים routes חסרים/פערים בדומיינים חלקיים (ללא legacy import ב-`src/app/v3`, `src/app/api/v3`):
  - `setup`: `/api/v3/setup/ai`, `/api/v3/setup/bank`, `/api/v3/setup/bank/test` (בעדיפות אם קיימת תשתית credentials; אחרת להחזיר 501 מוסבר ולהוריד מהניווט עד 구현—אסור כפתור מת).
  - `documents`: status/apply/match endpoints בהתבסס על repository; `inbox` actions (approve/ignore) עם audit/idempotency.
  - `connections`/`import`/`assets-insurance`/`ai`: השלמת פערים שהוזכרו בסעיף מצב פתיחה; כל POST/PATCH/DELETE עם `defineRoute`, roles, `idempotent`, `withWorkspace`, `audit_log`.
- בדיקות parity/integration ב-`tests/v3/*` לכל endpoint חדש; `check:legacy-port`, `test:contract`, `v3:inventory`, `route-authz` ירוקים.

### E. שחרור 3.4.0

1. עדכון גרסה/צ'יינג'לוג/תרגומים/Whats New/site build + `build-offers.py` + `translate-ru.mjs`.
2. לעדכן `e2e/site-trust.spec.ts` (גרסה/count של Whats New) ולהוסיף specs ל-Settings/Pip removal/onboarding/install.
3. PR → CI ירוק → merge → `git tag -s v3.4.0` → Release workflow ירוק + אישור `release`.

---

## גרסה 3.5.0 — Financial Depth + Backend Reliability

### A. פיננסים (Full-stack)

1. **Tax center**: 25%/30% tracks (כולל בעל מניות מהותי), surtax, rental 10%, lots/cost basis FIFO, forms checklist 1320/1325/867/135, tax reservation; חיבור what-if לנתוני אחזקות אמיתיים; `2027` tax pack + source/checked date + staleness banner; בדיקות golden ל-2026/2027 ואי-המצאת נתונים.
2. **Planning inputs**: להבטיח שכל שדה מציג מקור/תאריך/as-of, overrides נשמרים ומאודיטים, חסרים מוצגים במפורש, אין ברירת מחדל שקטה; בדיקות UI/DB.
3. **Pension/Insurance/Investments**: להשלים routes/UI לנתוני פנסיה/קרנות, דמי ניהול, הפקדות, תקרות, מסלולים, גיל פרישה, קצבה מול הון; ביטוחים/כפילויות/מסמכים; אחזקות ידניות, עלות/שווי/תשואה/דיבידנד/מס.
4. **Safe-to-spend**: חיבור מחושב יחיד ל-Today/Home (ללא מספר שני ב-tax/projections), עם Goals pace, budgets/tags, התראות שקטות ותחזית; בדיקות חישוב.
5. **Data flows**: reconcile/import, duplicates, category/owners/tags, trash/restore, monthly summary, exports (OFX/XLSX/JSON/CSV/backup) עקביים בין v2/v3.

### B. Backend reliability / data integrity

- כל write: transaction + `withWorkspace` + `audit_log` + idempotency; בדיקות denial/RLS/cross-workspace.
- חיזוק `defineRoute`/outbox/jobs/worker/backup-restore: retries, timeout, error redaction, no silent fallback; `check:scraper-isolation` ו-`v3-db` ירוקים.
- להשלים parity tests SQLite-vs-Postgres לכל דומיין שהושלם; להסיר dead exports/`@unfinished`; `check:complexity`, `check:duplication`, `check:backend-hygiene` ירוקים.
- להשלים migration/backup/restore drill אחרי כל שינוי schema.

### C. שחרור 3.5.0

אותם צעדי release (גרסה/צ'יינג'לוג מתורגם/Whats New/site rebuild/e2e/PR/CI/tag חתום/Release+אישור).

---

## גרסה 4.0.0 — GA Cleanup

1. **Legacy runtime removal**: רק אחרי שכל הבדיקות/ה-UI לא מייבאים legacy; להסיר בהדרגה את 241 הק קבצים/stores הישנים, לעדכן `docs/v3/legacy-port.json` ו-`check:legacy-port` ל-0 imports, להסיר `src/server/db`/SQLite route wrappers שלא בשימוש, ולשמור גיבוי rollback ב-tag 3.5.0.
2. **Polish**: הוספת/תיקון i18n he/en/ru, dead translation keys, `knip` 0, `check:docs-parity`, `check:seo`, a11y axe, bundle/perf targets, offline/PWA e2e, cross-platform desktop smoke (Windows/macOS), install/upgrade e2e.
3. **GA gates (חייבים להיות אמיתיים)**: `docs/qa/evidence/external` (pentest, legal/privacy, native Russian review, real-device/beta, signing/notarization) + `qa:all`, `security:gate`, `restore:drill`; רק אז `v4.0.0` signed tag + release. אם חסר——לא משחררים 4.0.0; מפרסמים `v4.0.0-rc` ומתעדים את החסר.

---

## Validation Matrix (לכל גרסה)

- Quick: `npm run typecheck`, `lint`, `format:check`, `knip`, `check:openapi`, `check:docs`, `check:docs-parity`, `check:seo`, `check:claim`, `check:encoding`, `check:legacy-port`, `check:complexity`, `check:duplication`, `check:backend-hygiene`, `check:release`, `check:v3:inventory`, `check:scraper-isolation`.
- Tests: `npm run test:contract`, `npx vitest run --project v3 …`, `npx vitest run --project components`, `npm run test:security`; e2e/visual/a11y.
- Site: `npm run site:build`, `python scripts/site/build-offers.py website`, `node scripts/site/translate-ru.mjs`, `npm run site:check`/`check:site-weight`, `tests/site-docs`, `tests/site-no-pip`.
- Release: CI green → signed tag → Release workflow → approve `release` → verify release assets/URL; local `main` clean/synced.
- Risk/rollback: PR-only, feature flags/retired routes redirects, DB migrations reversible, backup-before-repair; אין מחיקת legacy/SQLite לפני soak ו-tag rollback.
