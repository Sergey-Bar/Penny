# תוכנית Backend PostgreSQL 10/10 ל-Penny v3

**מטרה:** להשלים את ה-Backend של Penny כך שכל runtime של v3 יעבוד מול PostgreSQL בלבד, עם גבולות טרנזקציה ואבטחה ברורים, נכונות כספית מדויקת, עמידות בתקלות, ביצועים מדידים, בדיקות ותיעוד ברמת release gate.

**סטטוס:** מוכן למימוש. התוכנית משמרת את ADR 0004, 0006 ו-0008, את תוכנית ה-port ב-`docs/v3/legacy-port.md`, את חוזי ה-release וה-website, ואת ה-UI והנתיבים הקיימים.

---

## 1. קריטריוני קבלה

העבודה תחשב שלמה רק כאשר כל אלה מתקיימים:

1. **PostgreSQL בלבד ב-v3:** אין ייבוא של שכבת SQLite תחת `src/app/api/v3`, `src/app/v3`, `src/server/v3` או תהליך ה-worker של v3. SQLite נשאר רק כ-ETL חד-פעמי וכ-runtime של ה-rollback v2.2, מחוץ ל-build של v3.
2. **נכונות כספית:** אין המרת כסף ל-`number` ב-JS. כל חישוב עובר ב-`@penny/core/money` או ב-`numeric(18,2)` ב-SQL; ה-API מחזיר decimal strings.
3. **כתיבה עקבית:** כל mutation עוברת ב-use-case אחד עם טרנזקציה אחת, audit בתוכה, ו-idempotency key. כשל אחרי commit לא מייצר כתיבה כפולה.
4. **אבטחה:** כל טבלה עם `workspace_id` תחת RLS מאולץ; כל route נבדק מול מטריצת תפקידים; token של מכשיר אינו bearer ארוך-טווח; אין סודות בלוגים, ב-error envelope או ב-metrics.
5. **עמידות:** `statement_timeout`, `lock_timeout`, `idle_in_transaction_session_timeout`, pool מוגבל, retry מוגדר, graceful shutdown, readiness אמיתי, גיבוי מוצפן ומאומת, ו-restore drill אוטומטי.
6. **ביצועים:** שמירה על התקציבים הקיימים (p95 <= 500ms ב-36k לאינטראקציות) ותיעוד p95 ו-`EXPLAIN` ב-36k/100k/1M; אין רגרסיה מעל 10%.
7. **שערים:** `test:v3` (PostgreSQL 17), `check:backend`, `check:architecture`, `check:openapi`, `check:migrations`, `check:data-integrity`, `check:export-wipe`, `security:gate`, `qa:all` ו-release contract ממשיכים לעבור. אין מחיקת בדיקה, דילוג על gate או העלאת תקציב כדי "להרגיע" build.

---

## 2. אילוצים שנשמרים במדויק

- **Monolith מודולרי:** לא מוסיפים שירות API נפרד, לא מעבירים ל-ORM, ולא מחליפים את ה-Next route handlers. השכבות הן `route -> application service -> repository -> PostgreSQL`.
- **אין תשתית חדשה:** אין Redis, BullMQ, Kafka, PgBouncer או תור חיצוני. `pg-boss` על אותו PostgreSQL הוא התור היחיד (ADR 0006).
- **סכמה קיימת:** migrations הם forward-only עם checksum; לא עורכים migration קיימת. שינוי schema הוא expand/contract ותואם ל-N-1 application במהלך release.
- **חוזי API:** לא שוברים את צורות התגובה או את שמות הנתיבים שהלקוח כבר משתמש בהם. שינויים הם additive; שגיאות נשארות בצורה שהלקוח כבר קורא (`error`, `code`, `requestId`).
- **פרטיות:** אין amounts, תיאורים, שמות חשבון או מזהי בנק ב-logs, metrics או הודעות שגיאה. אין telemetry חיצוני.
- **ADR 0008:** הצפנת דיסק/volume היא חובה; סודות נשארים מוצפנים application-side עם envelope key; אין להסתמך על `pgcrypto` בלבד או על env בקובץ compose.
- **מחוץ לתחום:** שינוי כללי מיסוי/כספים, redesign של UI, ספקי Open Banking חדשים, native client, App Store/Play, והצהרת PITR כברירת מחדל.

---

## 3. פערים מאומתים שמובילים את התוכנית

| # | פער | ראיה | סיכון |
|---|---|---|---|
| 1 | runtime מעורב SQLite/PostgreSQL, כולל auth ו-proxy | `docs/v3/legacy-port.md:5-20`; `src/proxy.ts:163-181`; `src/server/lib/user-access.ts:266-346` | אי אפשר להצהיר PostgreSQL-only; שני מודלי אבטחה וגיבוי |
| 2 | financial arithmetic ב-`Number` | `packages/db/src/repositories/core.ts:163-186` | עיגול, אובדן סנט, ערבוב מטבעות ב-net worth |
| 3 | שגיאות domain הופכות ל-500 | `packages/db/src/repositories/core.ts:511-515`; `src/server/lib/api-error.ts:100-110` | 500 במקום 400/404/409; טשטוש תקלות אמיתיות |
| 4 | חוזה שגיאה לא תואם בין contract ל-routes | `packages/contracts/src/errors.ts:26-37` מול `src/server/lib/api-error.ts:31-36` | לקוחות לא יכולים לסמוך על קוד יציב |
| 5 | idempotency קיים ב-SQLite ל-v2, לא ב-v3 | `src/server/lib/http/idempotency.ts`; `src/app/api/v3/transactions/manual/route.ts`; `src/lib/api/core.ts:18-19` | retry של offline queue יוצר כפילות |
| 6 | שכבת DB בלי timeout/classification/cancellation | `packages/db/src/client.ts:126-158` | תלייה תחת עומס, connect storm, כשל לא מסווג |
| 7 | pg-boss אינו מפעיל את העבודות בפועל | `packages/db/src/queue.ts:27-60`; grep מראה שימוש רק ב-index | אין durability, retries, DLQ או heartbeat אמיתי |
| 8 | observability ו-health על SQLite/שטחי | `src/server/observability/metrics.ts:18-31`; `src/app/api/v3/health/route.ts:7-22` | אין מדידה של pool, queue, backups, migrations |
| 9 | device token הוא bearer ארוך-טווח | `docs/v3/sync.md:101-108` | גניבת token = גישה עד revoke/expiry |
| 10 | גיבוי/restore ידניים; PITR לא מסופק | `docs/v3/postgres.md:106-117` | RPO/RTO לא מדידים; תקלה בדיסק מסכנת נתונים |

---

## 4. ארכיטקטורת יעד וחוקים

```
src/app/api/v3/**            HTTP adapter דק: parse, auth, validate, call service, envelope
src/server/v3/http/**        route kit, principal/workspace resolution, idempotency, error mapping
src/server/v3/services/**    use-case אחד לכל פעולה; בעל הטרנזקציה וה-audit
src/server/v3/workers/**     pg-boss worker, scheduler, outbox dispatcher, graceful shutdown
src/server/v3/ops/**         health, metrics, backup, maintenance
packages/contracts/**        Zod DTOs, error envelope, idempotency ו-pagination contracts
packages/db/src/runtime/**   pool, transaction, workspace context, retry, timeout, DbError
packages/db/src/repositories/** SQL בלבד; מקבלים tx; לא פותחים connections
packages/db/src/jobs/**      typed job registry, outbox, queue wrapper
```

**חוקים מחייבים:**

1. **Workspace context נקבע רק מ-principal מאומת.** `x-workspace-id` נבדק מול membership; אסור לקחת `workspaceId` מה-body או מה-query. ב-single-user mode נקבע לפי ה-env המוגדר.
2. **טרנזקציה אחת ל-use-case.** ה-service פותח `withWorkspaceTransaction(ctx, fn)`; ה-repository מקבל `tx` ואינו קורא `withWorkspace` שוב. `SET LOCAL` קובע `app.current_workspace`, `app.actor`, `app.request_id` וזמני timeout. RLS הוא defense in depth, לא התחליף ל-authorization.
3. **Repository לא זורק שגיאת API.** הוא זורק `DomainError` עם קוד/סטטוס/retryable, או מחזיר תוצאה עסקית. route לא ממיר SQLSTATE בעצמו.
4. **Money הוא bigint/minor או decimal string.** `numeric` נשאר ב-SQL; ב-JS משתמשים ב-`@penny/core/money` בלבד. אין `Number(amount)`, `parseFloat`, `toFixed` או סכימת מטבעות שונים בלי המרה מפורשת.
5. **כל mutation עם side effect מקבלת `Idempotency-Key`.** התוצאה והכתיבה נשמרות באותה טרנזקציה. retry של אותו key מחזיר את אותה תשובה; אותו key עם payload אחר מחזיר 409.
6. **Side effects מחוץ ל-DB עוברים outbox.** push, notifications, enqueue של עבודה או email נכתבים ל-`outbox_events` בתוך הטרנזקציה, ו-dispatcher שולף עם `FOR UPDATE SKIP LOCKED`. ה-handler חייב להיות idempotent.
7. **Migrations תואמות ל-N-1.** expand -> backfill -> switch -> contract. migration ארוך משתמש ב-`lock_timeout`; `CREATE INDEX CONCURRENTLY` יקבל מסלול מחוץ ל-transaction עם checksum ושער נפרד.
8. **תצפית בלי מידע אישי.** metric labels הם route/status/queue/class בלבד; logs כוללים requestId ו-route, לא amount/description/account/token.

---

## 5. סדר ביצוע מפורט

### שלב 0 — חוזה, ADR ושערי היגיינה

**משימות**

1. כתוב `docs/adr/0009-postgres-backend-contract.md` שמאשר את הארכיטקטורה והחוקים בסעיף 4, כולל החלטה מפורשת ש-v3 runtime לא פותח SQLite.
2. עדכן את `@penny/contracts`:
   - יישר את `apiErrorSchema` לצורה הקיימת `{ error: string, code, requestId?, retryable?, fields?, details? }` ושמור על `API_ERROR_CODES` יציב.
   - הוסף schemas ל-`Idempotency-Key`, cursor pagination, ו-principal/workspace DTOs.
   - הוסף בדיקת תאימות (compatibility) שמוכיחה שה-UI הקיים ממשיך לקרוא שגיאות.
3. הוסף `scripts/qa/check-backend-hygiene.mjs` עם baseline מתועד שרק קטן:
   - `pg`/`pg-boss` רק ב-`packages/db` (ובסקריפטים תפעוליים מאושרים);
   - יצירת pool רק ב-`src/server/v3/db.ts` או CLI/ETL;
   - אין `Number`/`parseFloat` על שדות כספיים ב-`packages/db` וב-`src/server/v3` (baseline של המקרים הקיימים);
   - אין SQL עם interpolated request values; identifiers דינמיים מותרים רק מ-allowlist קבוע;
   - אין import של SQLite ב-v3 surfaces או ב-worker.
4. הוסף `tests/v3/helpers/postgres.ts` ו-`tests/v3/helpers/api.ts`: DB חדש לכל test suite או template, הרצת route handlers אמיתיים, כשל (לא skip) אם אין PostgreSQL.
5. הוסף introspection gate ל-RLS ב-`tests/v3`: כל טבלה עם `workspace_id` חייבת RLS enabled+forced, policy, והרשאות (grants) נכונות ל-`penny_app`.

**קבלה:** השערים רצים בלי שינוי התנהגות; ה-baseline מתועד וקטן בכל PR עוקב.

---

### שלב 1 — שכבת PostgreSQL runtime

**משימות**

1. פצל את `packages/db/src/client.ts` ל-`runtime/config.ts`, `runtime/pool.ts`, `runtime/transaction.ts`, `runtime/errors.ts` (או קבצים מקבילים באותו package):
   - `DbConfig` עם `max`, `connectionTimeoutMillis`, `idleTimeoutMillis`, `keepAlive`, `statement_timeout`, `lock_timeout`, `idle_in_transaction_session_timeout`, `application_name`.
   - `withTransaction` עם `SET LOCAL` לזמנים; `withWorkspaceTransaction(ctx, fn)` שקובע workspace/actor/request id.
   - `DbError` עם סיווג SQLSTATE: retryable (`40001`, `40P01`), timeout (`57014`), unavailable (`08000`/`08006`/`53300`), constraint (`23xxx`), והמרה ל-`ApiError`/`DomainError` בשכבת השירות.
   - AbortSignal לביטול query כשהבקשה נותקת; אין השארת connection תקוע.
   - retry helper עם jitter: reads ו-idempotent writes בלבד, עד 3 ניסיונות, לעולם לא אחרי timeout שאינו ודאי.
   - שמות savepoint דטרמיניסטיים ממונה, לא random interpolation.
2. עדכן את `src/server/v3/db.ts`:
   - אתחול config פעם אחת, הפרדה בין app pool ל-owner pool, סגירה ב-shutdown, `dbReady()` לבדיקת readiness.
   - אל תיצור pool בזמן import בטסטים; הזרק client ל-services.
3. שדרג את `packages/db/src/migrate.ts` בלי לשנות checksums קיימים:
   - תמיכה ב-`lock_timeout` לכל migration;
   - תמיכה מפורשת ב-migration לא-טרנזקציוני ל-`CREATE INDEX CONCURRENTLY` (למשל directive מתועד בראש הקובץ) יחד עם advisory lock;
   - הודעת כשל שמבדילה בין migration תלויה, migration שהשתנתה, ו-version חדש מהאפליקציה.
4. העבר את `packages/db/src/repositories/core.ts` לדפוס החדש:
   - service פותח טרנזקציה; repository מקבל `tx`;
   - החלף את חישובי ה-`Number` ב-`@penny/core/money`/decimal strings, כולל Today, net worth וסכימת חשבונות מטבע שונים;
   - החלף `throw new Error("Unknown account")` וכדומה ב-`DomainError` עם קוד מתאים; הוסף בדיקות 400/404.
5. הוסף בדיקות `tests/v3/db-runtime.test.ts`: rollback, timeout, pool exhaustion -> 503, retry על deadlock, ביטול request, התאוששות אחרי הפעלה מחדש של PostgreSQL, וסגירה נקייה.

**קבלה:** אין תלייה תחת pool מלא; כל שגיאת DB מסווגת; Today/net-worth מדויקים ובדוקים גם במטבע זר.

---

### שלב 2 — גבול HTTP אחיד

**משימות**

1. בנה `src/server/v3/http/define-route.ts` (route kit):
   - `authenticate(request)` מחזיר `Principal` (user/device/local) ו-`WorkspaceContext` מאומת;
   - validate body/query/params מול Zod schema מ-`@penny/contracts`;
   - קרא ל-service אחד; המרת `DomainError` ל-`{error, code, requestId, retryable?, fields?}`;
   - `Cache-Control: no-store` לכל תגובת נתוני בית; `Retry-After` ל-503;
   - מטריקות לפי route קבוע (לא לפי path דינמי עם ID).
2. העבר את אימות ה-workspace ל-`resolveWorkspaceContext`: בדיקת membership/role; הסר הסתמכות על `v3WorkspaceId(request)` בנתיבים חדשים. שמור תאימות ל-single-user/local mode.
3. העבר את כל `/api/v3/*` בהדרגה ל-route kit. כל route שעדיין לא הועבר נרשם ב-baseline של `check-backend-hygiene`; אסור להוסיף route חדש מחוץ ל-kit.
4. יישר את `src/server/lib/api-error.ts` עם ה-contract; הסר SQLite mappings מנתיבי v3 (הם נשארים ל-v2 rollout). הוסף מיפוי מפורש ל-`23505` -> 409, `23503` -> 409, `23514` -> 400, timeout -> 503, בלי להחזיר טקסט פנימי.
5. הוסף `audit_log` actor fields (`actor_type`, `actor_id`, `request_id`) ב-expand migration; service כותב actor אמיתי במקום `'user'` קבוע. שמור עמודת `actor` הישנה לתאימות.
6. הוסף `tests/v3/route-authz.test.ts`: מטריצה של כל route ומתודה מול unauthenticated/viewer/editor/admin/device, כולל ניסיון לעקוף `x-workspace-id` ול-`workspace_id` מה-body.

**קבלה:** אף route לא מחזיר 500 על קלט משתמש; כל route מופיע ב-policy/OpenAPI ונבדק ב-authorization matrix.

---

### שלב 3 — Idempotency, concurrency ו-outbox

**משימות**

1. הוסף migration חדשה (המספר הבא הפנוי) ל-`idempotency_keys`:
   - מפתח ייחודי `(workspace_id, actor_key, route, key)`;
   - `request_hash`, `status_code`, `response_body jsonb`, `expires_at`;
   - RLS policy כמו טבלאות workspace; אינדקס cleanup על `expires_at`.
2. מימוש `runIdempotent(ctx, key, request, fn)` בטרנזקציה:
   - `pg_advisory_xact_lock(hashtextextended(...))` על המפתח;
   - אם קיים completed: hash זהה -> החזר תשובה שמורה; hash שונה -> 409 `idempotency_conflict`;
   - אחרת הרץ את ה-use-case, שמור response בתוך אותה טרנזקציה, ופרסם.
   - כך crash לפני commit משאיר מקום ל-retry נקי, ואין מצב `in_progress` תקוע.
   - הגבל גודל response (למשל 1MB); נתיבי GET/export אינם נכנסים למנגנון.
3. שמור על `Idempotency-Key` שהלקוח הראשון שולח ב-`src/lib/api/core.ts`; ודא ש-retry של offline queue משתמש באותו key. הוסף תמיכה בשרת לכל mutation של v3; לאחר שילוב הלקוח, אכוף נוכחות key ל-mutations (עם `Retry-After`/400 ברור).
4. הוסף optimistic concurrency ל-aggregates mutable שאין להם version: השתמש בעמודת `version` קיימת או הוסף אותה; בדוק `If-Match`/`version` והחזר 409 עם הגרסה הנוכחית. אל תאפשר last-write-wins על כסף.
5. הוסף `outbox_events` (workspace, topic, payload, attempts, available_at, leased_until, dead_at) + dispatcher worker:
   - כתיבה בתוך הטרנזקציה העסקית;
   - שליפה עם `FOR UPDATE SKIP LOCKED`;
   - retry עם backoff, DLQ, ומדדי queue;
   - handlers idempotent לפי `event_id`.
6. הוסף `tests/v3/idempotency.test.ts` ו-`tests/v3/concurrency.test.ts`: שני retries במקביל, replay אחרי אובדן תשובה, payload שונה, rollback, עדכון אבוד, double-post של העברה, ו-outbox פעם אחת.

**קבלה:** אין כתיבה כפולה תחת retry/concurrency; audit ואירועי outbox נוצרים בדיוק פעם אחת לכל commit.

---

### שלב 4 — הפיכת v3 ל-PostgreSQL-only

**משימות**

1. **Platform/auth first** (תלות של כל השאר; לרשום את קדימת הסדר ב-`docs/v3/legacy-port.md`):
   - העבר users, memberships, sessions, 2FA/passkeys, app-lock sessions, rate-limit counters ו-auth audit ל-PostgreSQL.
   - שמור על hashing/אימות הקיימים; אל תשנה אלגוריתמים בסבב זה. העבר session tokens כ-hash בלבד, HttpOnly/SameSite/secure כפי שהם כיום.
   - ETL של טבלאות ה-auth; cutover חד-פעמי עם backup; ביטול sessions בעת שינוי סיסמה/2FA/הרשאה; cleanup של sessions שפגו.
   - `PENNY_V3=1` מסרב לפתוח SQLite ל-auth. הוסף בדיקה שמסירה את קובץ ה-SQLite לחלוטין.
2. **Jobs:** החלף את תור ה-SQLite ב-`pg-boss` כ-source of truth:
   - typed job registry עם שם, schema, timeout, retry/backoff, priority, concurrency ו-DLQ;
   - scheduler רץ רק ב-worker, לא ב-HTTP process; singleton/idempotency key לכל bucket;
   - worker נפרד ל-Core/Linux/Docker, ו-process/thread נפרד ל-embedded; graceful stop;
   - העבר/ארכב jobs קיימים לפי ADR 0006; עבודה שאי אפשר למפות נכשלת ב-ETL ולא נעלמת.
   - שמור `job_runs`/audit מקומי רק אם נדרש לתצוגה; אל תשכפל את מצב התור.
3. **Domain port לפי הרישום:** connections, import, documents, summary/reports, pension/insurance/investments, household, tax/rights, ai-mcp (platform-support כבר הועבר בשלב 4.1). לכל domain ב-PR אחד או בסדרת PRים קטנים:
   - repository+service+route v3 עם RLS ו-audit;
   - parity test מול SQLite fixture (או מול golden fixture אם legacy אינו זמין);
   - workspace isolation, authorization, idempotency ו-restore/export coverage;
   - הקטנת `legacy-port` baseline רק כאשר קובץ legacy באמת מוסר מהשימוש.
4. העבר את `src/server/observability/metrics.ts` מ-SQLite ל-PostgreSQL/in-process counters; metrics לא יכולים לפתוח DB משלהם.
5. הוסף כלל CI: `check:legacy-port` + `check-backend-hygiene` נכשלים אם v3 route/worker מייבא SQLite או יוצר pool נוסף.

**קבלה:** התקנה נקייה ללא `penny.db` מריצה את כל משטח v3, ה-API, ה-auth וה-jobs; v2.2 נשאר rollback נפרד בלבד.

---

### שלב 5 — אבטחה

**משימות**

1. **RLS ו-role:** הרחב את בדיקת ה-introspection כך שתבדוק גם טבלאות ילד, views עם `security_invoker`, grants של `penny_app` (DML/sequence בלבד), ואי-יכולת `BYPASSRLS`/`SUPERUSER`/`CREATE` על schema. הוסף בדיקה שה-app role לא יכול לקרוא workspace אחר גם ב-SQL ישיר.
2. **Device auth:** הוסף מצב מאובטח ל-pairing:
   - רישום מפתח Ed25519 של המכשיר;
   - challenge חד-פעמי עם expiry וצריכה חד-פעמית;
   - access token קצר-טווח (כ-15 דקות) ו-refresh token מסתובב עם זיהוי reuse וביטול משפחת טוקנים;
   - חתימה על method+path+hash(body)+timestamp עם חלון clock skew מתועד;
   - שמור תאימות ל-bearer הקיים עד cutover מתוזמן, ואז בטל אותו. בדוק replay, token revoked, device של workspace אחר ו-clock skew.
3. **Rate limiting ב-PostgreSQL:** טבלת token-bucket אטומית ל-auth, pairing, push, sync וכבדים; fail-closed ב-auth, תשובת 429 עם `Retry-After`. بدون זיכרון מקומי כסמכות.

4. **Audit:** ודא ש-audit_log append-only (אין UPDATE; מחיקה רק דרך wipe מורשה או retention job עם actor system), actor/request_id נשמרים, ו-retention מתועד.
5. **Secrets/redaction:** הרץ את כל ה-error/response/log paths דרך redaction; הוסף בדיקה שמזריקה סיסמה/token ל-error ומאמתת שהוא לא מופיע ב-log, ב-envelope, ב-diagnostics או ב-backup manifest. שמור על key rotation journal ו-ADR 0008.
6. **Authorization objects:** לכל route עם מזהה יש בדיקת ownership/workspace מעבר ל-RLS; במיוחד profile, private account, document, device, conflict.

**קבלה:** בדיקות security/authz/replay/revocation עוברות; אין ממצא high/critical; threat model מעודכן.

---

### שלב 6 — תפעול, גיבוי והתאוששות

**משימות**

1. **Health:** שמור על `/api/health` ו-`/api/health/ready` עם תאימות לאחור:
   - liveness לא נוגע ב-DB;
   - readiness בודק connection, migrations pending/changed, role privileges, queue heartbeat, גיל הגיבוי האחרון ומקום דיסק;
   - תשובה ציבורית מינימלית (ok/code), פירוט מאחורי owner/ops auth;
   - startup לא מגיש traffic עד ש-migrations/role/seed מוכנים.
2. **Graceful lifecycle:** הוסף `src/server/v3/lifecycle.ts` לעצירת קבלת בקשות, drain ל-inflight עם timeout, עצירת worker/scheduler, סגירת pools; חבר ל-Docker stop, Electron quit ו-service scripts. לפני מימוש Next lifecycle קרא את `node_modules/next/dist/docs/` לפי AGENTS.
3. **Backups:**
   - job מתוזמן שמייצר `pg_dump -Fc` מוצפן עם ה-key hierarchy הקיים (AES-256-GCM, מפתח מה-keychain/owner-only file, לא מ-env), checksum, metadata (גיל/גודל/גרסה, בלי ערכי בית);
   - אימות: `pg_restore --list` לכל גיבוי, ו-restore drill מלא ל-DB זמני בתדירות מוגדרת;
   - retention (למשל 7 יומי + 4 שבועי), אל תמחק גיבוי קודם לפני שהחדש אומת, preflight מקום דיסק;
   - PITR נשאר אופציונלי בבעלות המפעיל; הוסף runbook/סקריפטים ל-WAL archiving בלי להצהיר שהוא ברירת מחדל.
4. **Observability:** metrics endpoint מוגן/loopback עם RED, pool, slow queries, queue depth/oldest job/failures/DLQ, backup age, migration state; structured logs עם requestId/route/status/duration/actor-type. הפעל `pg_stat_statements` ו-slow query log ב-compose, ותעד את פקודות הבדיקה.
5. **Maintenance:** תזמן `ANALYZE` אחרי ETL/wipe, מעקב bloat/unused indexes, vacuum policy; אל תשבור autovacuum.
6. **בדיקות chaos/ops:** `tests/v3/` או `tests/chaos` — DB restart באמצע בקשה, worker שנהרג באמצע job, כשל כתיבת גיבוי, שחזור מ-DB זמני, disk-full מדומה, readiness לפני migration.

**קבלה:** RPO/RTO מתועדים ומדידים; אין job אבוד או כפול; האפליקציה חוזרת מעצמה אחרי DB restart; גיבוי מאומת ו-restore עובר.

---

### שלב 7 — ביצועים וסקייל

**משימות**

1. מדוד קודם: הרץ `bench:v3` ב-36k/100k/1M ושמור p95 ו-`EXPLAIN (ANALYZE, BUFFERS)` ב-`qa/reports`; הגדר תקציב לכל endpoint בהתאם ל-baseline הקיים, לא לפי ניחוש.
2. הוסף keyset pagination כ-additive (`nextCursor`, `hasMore`) לרשימות גדולות (transactions, conflicts, journal) בלי להסיר `total`/`offset` שהלקוח משתמש בו. העדף index על `(workspace_id, date, id)`/עמודות המיון האמיתיות.
3. הוסף prepared statements רק ל-queries חמים שנמדדו; אל תוסיף caching לנתונים פיננסיים mutable. reference data cache מותר רק עם invalidation מפורשת.
4. בדוק N+1 בסשנים הקיימים; החלף ל-set-based queries היכן שמוכח. אל תוסיף index בלי plan לפני/אחרי; אל תשכפל indexes.
5. כוון pool לפי profile: embedded קטן, Core Server דרך env; הוסף בדיקת עומס שמראה שה-queue לא מרעיב את ה-API.

**קבלה:** 36k interactions נשארים תחת 500ms p95; 100k/1M מתועדים; אין רגרסיה >10% מול baseline.

---

### שלב 8 — תיעוד ושערים סופיים

**משימות**

1. עדכן `docs/architecture.md`, `docs/v3/postgres.md`, `docs/v3/sync.md`, `docs/v3/core-server.md`, `docs/v3/maintenance.md`, `docs/v3/threat-model.md` ו-`docs/testing.md`; הוסף ADR 0009.
2. הפק OpenAPI מחדש (`npm run docs:openapi`) וודא שכל route חדש/policy מסונכרן; עדכן `docs/schema-reference.md` בשכבת schema.
3. הוסף ל-`package.json`:
   - `check:backend` — hygiene + architecture + openapi + migrations (ללא Docker); בדיקות RLS/role רצות ב-`test:v3`;
   - `test:backend:concurrency` / `test:backend:chaos` רק אם עוזר להרצה ממוקדת; כולם נכללים ב-`test:v3` או ב-CI.
4. חבר את כל הבדיקות החדשות ל-job `v3-db` הקיים ב-CI וב-release workflow; אל תוסיף job כפול. `qa:all` נשאר gate מלא ל-L0-L3.
5. הגדר Definition of Done לכל PR backend: typecheck, lint, format, tests, migration/RLS/idempotency/export-wipe, diff coverage 90%, עדכון docs/OpenAPI, ואין שינוי ב-release contract ללא בקשת release נפרדת.

---

## 6. מטריצת בדיקות מחייבת

| שכבה | בדיקות חדשות/מורחבות |
|---|---|
| יחידה | money/date invariants, `DomainError` mapping, idempotency hash |
| DB integration | migrations, RLS introspection, role grants, transaction rollback, timeout, retry, pool exhaustion |
| API contract | כל route ב-route-policy/OpenAPI, invalid input -> 400 לא 500, error envelope, no-store |
| Authorization | route x method x role/device/local; workspace spoofing; object ownership |
| Concurrency | duplicate idempotency, lost update, transfer pair, outbox exactly-once, sync lock |
| Jobs | retry/backoff/timeout/DLQ, worker crash mid-job, graceful stop, scheduler singleton |
| Ops | readiness, DB restart, backup verify/restore, retention, disk-full failure |
| Scale | 36k/100k/1M p95 + plans, keyset pagination correctness |
| Security | token replay, rotation/reuse, revoke, rate limit, secret redaction, SQL injection attempts |

---

## 7. סיכונים וגלגול לאחור

| סיכון | מיטיגציה |
|---|---|
| cutover של auth עלול לנתק משתמשים | ETL עם backup, חלון תחזוקה, session migration/revoke מתועד, v2 rollback נשאר זמין |
| migration נועל טבלה גדולה | `lock_timeout`, expand/contract, index concurrently במסלול נפרד, בדיקת migration על עותק |
| idempotency תופס נפח | retention + cleanup job, הגבלת גודל response, RLS |
| outbox/job נשלח פעמיים | handlers idempotent לפי event/job key; DLQ גלוי |
| שינוי API שובר UI | שמירת צורות קיימות; בדיקות contract + build; שינויים additive בלבד |
| ביצועים נפגעים מ-index/query חדש | מדידה לפני/אחרי; אין index בלי plan; baseline חוסם רגרסיה |

**גלגול לאחור:** כל שלב נשלח בנפרד. migration היא forward-only; rollback ברמת המוצר הוא החזרת build קודם עם schema תואם (expand/contract) או שחזור מגיבוי מאומת. אין dual-write בין PostgreSQL ל-SQLite.

---

## 8. מחוץ לתחום במפורש

- לא בונים microservice או API gateway חדש.
- לא מוסיפים ORM, Redis, broker או שכבת cache חיצונית.
- לא משנים חוקי כספים/מיסוי, לא מוסיפים ספקי בנק ולא כותבים תוכן שיווקי.
- לא מחליפים את ה-UI או את מבנה הנתיבים הקיימים.
- לא מצהירים על PITR כברירת מחדל; מספקים runbook אופציונלי.
- לא מבצעים release bump או פרסום; אלה לפי `AGENTS.md` ובבקשה נפרדת.

---

## 9. הגדרת סיום (Definition of Done)

- [ ] `check-backend-hygiene` עובר וה-baseline קטן; אין SQLite ב-v3 runtime.
- [ ] כל `/api/v3` עובר route kit, Zod, error envelope ו-authorization matrix.
- [ ] כל mutation עם idempotency + audit + outbox באותה טרנזקציה.
- [ ] אין המרת כסף ל-`number`; בדיקות exact/golden עוברות.
- [ ] RLS coverage, role grants וטבלאות ילד נבדקים אוטומטית.
- [ ] pg-boss מפעיל scheduler/workers עם retry/DLQ/heartbeat ו-graceful shutdown.
- [ ] health/readiness/metrics/logs/backup/restore עובדים ומתועדים.
- [ ] `test:v3` על PostgreSQL 17, `check:backend`, `qa:all`, `security:gate`, `check:openapi`, `check:migrations`, `check:data-integrity`, `check:export-wipe` ו-release gates עוברים.
- [ ] ADR 0009, docs ו-OpenAPI מעודכנים; אין שינוי לא-מתועד ב-release contract.
