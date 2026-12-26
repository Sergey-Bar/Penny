# תוכנית מימוש: מתקין רזה + אפליקציית לוויה (Companion) לנייד

## מטרה והחלטות שאושרו

1. **מתקין רזה** למחשב: קובץ התקנה קטן שמתקין פעם אחת "מנהל התקנה" מקומי; משם האפליקציה מורידה מ-GitHub רק את הרכיבים שחסרים או השתנו, ומתעדכנת לבד. אין הורדה חוזרת של מתקין מלא בכל גרסה.
2. **אפליקציית Android/iOS** לקריאה בלבד: תמונת מצב מרוכזת של Penny, לא לקוח מלא.
3. **חיבור ישיר דרך Tailscale בלבד**: אין שרת תיווך של Penny, אין ענן, אין push דרך APNs/FCM בשלב הראשון.
4. **live רק כשהאפליקציה פתוחה**: polling כל 10 שניות עם ETag, ותמיד תמונת snapshot אחרונה עם חותמת זמן. אין התראות רקע.
5. **הפצה בחנויות בלבד** (Google Play ו-App Store). אין APK להורדה מ-GitHub.
6. **סקופ מערכות ההפעלה**: Windows, Linux ו-macOS. כרגע אין תעודות חתימה; לכן Windows/Linux נתמכים, ו-macOS נבנה ונבדק אבל אינו נתמך רשמית עד Developer ID + notarization.
7. **צרפתית מלאה (10/10)**: צרפתית היא locale ראשית מלאה באתר ובאפליקציה, עם כיסוי מלא ללא נפילה לאנגלית, ביקורת דובר צרפתית ילידי, ואישור משפטי/פיננסי. אין לפרסם עמוד או מחרוזת צרפתיים חלקיים.

## מצב קיים שרלוונטי לתוכנית

- העדכון היום מוריד את כל `Penny-Setup-<version>.exe` ובודק `SHA256SUMS.txt` חתום ב-Ed25519: `desktop/update.cjs`, `desktop/main.cjs`.
- המתקין אורז Electron + Next standalone + PostgreSQL יחד: `desktop/electron-builder.yml`, `scripts/build-desktop.mjs`, `.github/workflows/release.yml`.
- קיים PWA, ויש תשתית device-auth עם Ed25519, challenge חד-פעמי ו-refresh tokens: `packages/db/src/sync/device-auth.ts`, `packages/db/migrations-postgres/0016_device_auth.sql`. היא עדיין לא מחוברת ל-routes של אפליקציה; `docs/v3/sync.md` מסמן את הלקוח הנייד כעבודה פתוחה.
- `docs/remote-access.md` מגדיר Tailscale Serve כ-`proxy` עם allowlist; Cloudflare Access לא מתאים לסקופ הנייד בגרסה הראשונה.

---

## חלק א': מתקין רזה ומערכת עדכונים

### א1. מודל ההפצה

להוסיף רכיב native קטן בשם `launcher/` (Rust, בלי תלות ב-Node/Electron) שרלוונטי לכל הפלטפורמות:

- **`penny-installer`** — המתקין הרזה שמורידים מ-GitHub. מתקין את ה-launcher, קיצורי דרך ורישום Uninstall. אינו מכיל Electron, Node או PostgreSQL. יעד מדיד: פחות מ-15MB.
- **`penny-launcher`** — נקודת הכניסה הקבועה של האפליקציה. אחראי על: קריאת manifest, הורדה ואימות רכיבים, בחירת הגרסה הפעילה, הרצת Electron, עדכון, rollback וניקוי גרסאות ישנות.
- **אשף ההתקנה/התקדמות** — חלון native מינימלי (למשל `egui`, MIT/Apache) עם התקדמות, השהיה/המשך, מקום בדיסק ושגיאות. אין WebView.

רכיבים ב-release (כל אחד נארז לפי פלטפורמה/ארכיטקטורה):

| רכיב | תוכן | תדירות שינוי |
|---|---|---|
| `runtime` | Electron/binaries של Node המובנה | רק כשמשדרגים Electron |
| `desktop` | `desktop/main.cjs`, `navigation.cjs`, `embedded-postgres.cjs`, i18n, icons | לעיתים |
| `server` | `.next/standalone`, `public`, migrations, `node_modules` | כמעט כל גרסה |
| `postgres` | PostgreSQL 17 ל-platform/arch | נדיר |

- האריזה ב-Windows: ZIP. ב-macOS/Linux: `tar.zst` כדי לשמור הרשאות וסימלינקים.
- שמות קבצים יציבים וצפויים לפי `<version>/<platform>-<arch>/<component>`; אין URLs חיצוניים בתוך manifest.

### א2. Manifest חתום

להוסיף `scripts/release/manifest.mjs` (או דומה) ולהפיק בכל release:

```json
{
  "schema": 1,
  "version": "4.1.0",
  "tag": "v4.1.0",
  "publishedAt": "2026-..-..T..:..:..Z",
  "minLauncher": "1.0.0",
  "components": [
    { "id": "runtime", "platform": "win32-x64", "version": "45.4.1", "file": "Penny-4.1.0-runtime-win32-x64.zip", "sha256": "...", "size": 123 },
    { "id": "desktop", "version": "4.1.0", "file": "...", "sha256": "...", "size": 12 },
    { "id": "server", "platform": "win32-x64", "version": "4.1.0", "file": "...", "sha256": "...", "size": 45 },
    { "id": "postgres", "platform": "win32-x64", "version": "17.x", "file": "...", "sha256": "...", "size": 30 }
  ],
  "dbSchema": { "max": 0 }
}
```

- Manifest נחתם ב-Ed25519 עם אותו מפתח release קיים; המפתח הציבורי מוטמע ב-installer/launcher. כותבים גם `update-manifest.json.sig` (base64) וגם `SHA256SUMS.txt` + חתימתו.
- Launcher מאמת חתימת manifest לפני כל שימוש בשדות; בונה בעצמו את כתובת ההורדה מ-`tag` + שם קובץ מאומת, ומסרב ל-URL מלא, `..`, נתיב מוחלט או סימלינק שיוצא מתיקיית היעד.
- טעינה stable: `https://github.com/Sergey-Bar/Penny/releases/latest/download/update-manifest.json` ואז אותו release עבור `.sig` והרכיבים. אין תלות ב-GitHub API (rate limit).
- `dbSchema` משמש להחלטת rollback: אם גרסה חדשה כבר החילה migration, לא מחליפים אוטומטית חזרה לגרסה שאינה תואמת.

### א3. זרימת התקנה, עדכון ו-rollback

**התקנה ראשונה**
1. המשתמש מריץ את המתקין הרזה; הוא מתקין את ה-launcher תחת תיקיית המשתמש ומפנה קיצורי דרך אל ה-launcher.
2. ה-launcher מוריד את ה-manifest, מאמת חתימה, בוחר את רכיבי הפלטפורמה, בודק מקום בדיסק ומוריד ל-staging עם resume ו-retry.
3. כל קובץ נבדק לפי `size` ו-`sha256` **לפני** חילוץ; החילוץ לתיקיית staging, ואז החלפה אטומית של `state.json` (הגרסה הפעילה + הקודמת).
4. רק אחרי הצלחה מלאה נוצרים/מתעדכנים קיצורי דרך והאפליקציה עולה. כשל באמצע משאיר את המצב הקודם ללא שינוי.

**עדכון**
- ה-launcher הוא הבעלים היחיד של בדיקת/הורדת/החלת עדכונים. Electron לא מוריד ואינו מריץ מתקין.
- ה-launcher בודק manifest ברקע רק כשהאפליקציה פתוחה ופתוחה/unlocked וההגדרה "עדכונים אוטומטיים" פעילה (כדי לא לפנות ל-GitHub בזמן שהאפליקציה נעולה). את מצב ההגדרה מעביר Electron דרך בקרת loopback מאומתת בטוקן אקראי לכל הפעלה.
- המורד רק רכיבים שה-`sha256`/`version` שלהם שונים מהמותקן. עדכון שרת בלבד אינו מוריד Electron מחדש.
- כשהמשתמש בוחר "הפעל מחדש לעדכון" או שהאפליקציה נסגרת: ה-launcher ממתין ליציאת Electron, מבצע החלפה אטומית, מריץ מחדש, ושומר את הסט הקודם לחזרה.
- **Rollback**: אם הסט החדש לא כותב אות "ready" (לאחר `/api/health/ready`) בתוך timeout או קורס שוב, ה-launcher חוזר לסט הקודם פעם אחת. אם `dbSchema` החדש גדול ממה שהסט הקודם תומך בו — אין rollback אוטומטי; מציגים הודעת שחזור ומשאירים את קבצי הגיבוי.
- **מיגרציית DB**: לפני החלפת גרסה שמעלה סכמה, מוודאים שקיים snapshot/gיבוי כמו היום; ה-launcher לא מוחק את תיקיית הנתונים לעולם.

### א4. שינויי קוד ב-Electron ובבנייה

- `desktop/main.cjs` יעבור לקבל מה-launcher את המיקומים דרך משתני סביבה (`PENNY_APP_ROOT`, `PENNY_SERVER_DIR`, `PENNY_POSTGRES_DIR`, `PENNY_DATA_DIR`, `PENNY_LAUNCHER_CONTROL`) במקום להסתמך על `app.isPackaged`/`process.resourcesPath`; ה-launcher מריץ את `runtime` עם תיקיית `desktop` כפרמטר.
- שמירת מיקום הנתונים הקיים: `%APPDATA%\Penny\data`, `~/Library/Application Support/Penny/data`, ותיקיית הנתונים ב-Linux — ללא מיגרציה destructive.
- אייקונים/שם/גרסה: `BrowserWindow` icon, Dock icon ב-macOS, וגרסת `desktop` מ-`package.json`/משתנה סביבה מה-launcher, כדי ש-runtime הגנרי לא יוצג כ-Electron.
- `desktop/update.cjs`: להסיר את הורדת/הרצת ה-Setup ולהשאיר/להעביר בדיקת זמינות ובקרת עדכון ל-launcher. ה-Settings update card יציג מצב מה-launcher (זמין, מוריד, מוכן, restart).
- `desktop/electron-builder.yml` ו-`scripts/build-desktop.mjs`: להפיק תיקיות unpacked לכל רכיב ולבנות ארכיונים + manifest, במקום NSIS/DMG מלאים; להשאיר wrapper התקנה דק לפלטפורמה.
- Linux: אריזה דקה כ-AppImage/launcher שמתקין ל-`~/.local/share/Penny` ויוצר `.desktop`; macOS: `.dmg` דק עם launcher שעדיין דורש חתימה/notarization כדי להיות נתמך.

### א5. תאימות לאחור והגירה מהמתקין הישן

- ב-release המעבר, עדיין לפרסם קובץ בשם `Penny-Setup-<version>.exe` (עכשיו המתקין הרזה) עם `SHA256SUMS.txt` חתום, כדי שה-updater הישן יוריד, יאמת ויריץ `/S` כרגיל.
- המתקין החדש חייב לתמוך ב-`/S`, לזהות התקנה קיימת, לעצור/להמתין לסגירת האפליקציה הישנה, להחליף קיצורי דרך ולהשאיר את תיקיית הנתונים. אחרי המעבר, המתקין הישן לא ייקרא יותר.
- אתרי ההורדה ממשיכים להשתמש ב-`data-download-file` + `releases/latest`; `website/assets/site.js` יזהה את שמות הנכסים החדשים. אין לשנות ידנית עמודי HTML.
- יש לעדכן את בדיקות ה-E2E שמדמות assets של release (`e2e/home*.spec.ts`) ואת `scripts/release/check.mjs` להתאמה.

### א6. Release pipeline

ב-`.github/workflows/release.yml`:

1. job לכל פלטפורמה (Windows/macOS/Linux) שמייצר את ארבעת הרכיבים לארכיטקטורות הרלוונטיות.
2. job ל-Rust שמייצר installer/launcher לכל פלטפורמה ומריץ `cargo test`.
3. `attest` על כל הנכסים; `publish` מוריד artifacts, מייצר manifest, חותם ב-`PENNY_UPDATE_SIGNING_KEY` הקיים, מייצר `SHA256SUMS.txt` + `.sig`, בודק checksums לפני העלאה, ומעלה הכל ל-release.
4. `npm run check:release` נשאר שער; להוסיף בדיקות manifest/חתימה/שמות נכסים ל-`tests/`.
5. לשמור על `SHA256SUMS.txt` שכולל גם את source archives (`tar.gz`/`zip`) כי מתקיני Docker משתמשים בהם.

### א7. בדיקות קבלה למתקין

- מתקין נקי ב-Windows/Linux/macOS (CI runners) יוצר התקנה עובדת; אין קבצים מיותרים מחוץ ל-`%LOCALAPPDATA%\Programs\Penny`, תיקיית המשתמש ו-start menu/desktop.
- manifest עם חתימה שגויה, hash שגוי, קובץ חסר, path traversal, סימלינק עוקף או disk מלא — נדחה, והגרסה הקודמת ממשיכה לעבוד.
- שדרוג מגרסה קודמת משמר נתונים, משתמש באותו port/origin, ומעביר קיצורי דרך.
- עדכון שמשנה רק `server` אינו מוריד `runtime`/`postgres`.
- rollback עובד לכישלון הפעלה; אינו מתרחש אחרי migration לא תואמת.
- התקנה לא מפעילה הורדות בזמן שהאפליקציה נעולה או שההגדרה כבויה.
- macOS נשאר מסומן "לא נתמך" כל עוד אין Developer ID/notarization; אין לטעון אחרת באתר או ב-README.

---

## חלק ב': אפליקציית לוויה לנייד

### ב1. ארכיטקטורה ובחירות

- **Expo (React Native) עם prebuild** בתיקיית `mobile/` (כפי שכבר מתוכנן ב-`docs/adr/0007-monorepo-lite.md`), TypeScript, ניווט native, בלי WebView.
- מייבאת רק `@penny/contracts`, `@penny/core`, `@penny/design`; לא `src/server`, לא `src/app`.
- מצב קריאה בלבד, ללא כתיבה, ללא offline queue, ללא WebPush, ללא analytics/crash SDK, ללא Expo Updates (עדכוני אפליקציה רק דרך החנויות).
- תקשורת: HTTPS ישירות ל-Core של המשתמש ב-Tailscale MagicDNS (`https://<host>.ts.net`). בדיקות production מסרבות `http`, IP, localhost, דומיין שאינו `.ts.net` או redirect ל-origin אחר. דורש ש-Penny ב-Core יהיה במצב Remote `proxy` (Tailscale Serve) והאפליקציה תותקן על מכשיר שנמצא ב-tailnet.
- **אין SSE/WebSocket**: תנועת הבנק אינה real-time; polling עם `If-None-Match` אמין יותר מול Tailscale/מעברי רשת וחוסך סוללה. אפשר להוסיף SSE בעתיד רק אם יידרש.

### ב2. חוזה ה-Snapshot

להוסיף `packages/contracts/src/companion.ts` עם Zod + טיפוסים משותפים ל-server/דפדפן/נייד. השדות המותרים (ברירת מחדל):

- `schemaVersion`, `revision` (עוגן ל-ETag), `generatedAt`, `dataAsOf`, `sync: { state, lastSuccessAt }`.
- `currencyView`: מטבע בסיס `ILS`, שווי נטו כמערך מחרוזות עשרוניות (`amount`, `currency`) כולל פירוט לפי מטבע; אין חיבור בין מטבעות.
- `month`: `from`, `to`, `income`, `expense`, `net`, וכן תקציב חודשי/נותר רק אם מחושב מאותם כללי התקציב הקנוניים של Penny (לא להמציא חישוב חדש ב-route).
- `goals`: `{ count, saved, target }`.
- `alerts`: ספירה לפי `kind` ו-`severity` בלבד.

מצבי התצוגה (`live`, `stale`, `offline`, `locked`, `revoked`) נקבעים על ידי הלקוח; ה-server מחזיר 423 כאשר ה-Core נעול.

**אסור ב-payload**: שמות חשבונות, מספרי חשבון/כרטיס, שמות בתי עסק, תיאורי תנועות, מזהי תנועות, קטגוריות, טקסט חופשי מהשרת, טוקנים או מידע זיהוי. בדיקת חוזה ו-snapshot test יאשרו רשימת שדות סגורה.

- החישוב בשירות ייעודי ב-`@penny/db`/application layer שמשתמש ב-`getTodaySummary` ובשירותי התקציב הקיימים; אין SQL כספי חדש ב-route.
- מטמון קצר בזיכרון (כ-10-15 שניות) לכל workspace; `revision` נגזר מהתוכן/גרסת הנתונים, ו-`If-None-Match` מחזיר 304 בלי body. `Cache-Control: no-store` על תשובות 200.

### ב3. זיהוי, צימוד והרשאות

- להשתמש ב-primitives הקיימים של `device-auth` (Ed25519, challenge חד-פעמי 5 דקות, access token 15 דקות, refresh token 30 יום עם rotation וזיהוי שימוש חוזר), אבל **להשלים אותם**:
  - חתימת בקשה תכלול method, path+query קנוני, SHA-256 של body, timestamp ו-nonce; להוסיף `device_request_nonces` (או מנגנון חד-פעמי שקול) נגד replay.
  - scope ייעודי `companion:read` בלבד. אין `sync:write`, אין הרשאת admin.
  - token נישא ב-`Authorization` ונשמר בשרת רק כ-hash; המפתח הפרטי נשאר במכשיר.
- **יצירת צימוד**: במסך Desktop (Settings → Devices/pair) המנהל יוצר challenge דרך route מאומת-מנהל. ה-route מחזיר גם את ה-host של Tailscale (מ-`data/remote-access.json`) ואת קוד האימות הקצר; המסך מציג QR עם `{v:1, host, challenge, code}` בן 5 דקות. אין להשתמש ב-Cloudflare mode או host לא `.ts.net`.
- **השלמת צימוד**: ה-app סורק QR (עם הקלדה ידנית כגיבוי), מייצר מפתח Ed25519, חותם על ה-challenge, ושולח `POST /api/v3/companion/pair` עם המפתח הציבורי. השרת מאמת חתימה, צורך את ה-challenge, בודק שה-Core פתוח, ורושם device עם scope `companion:read`. מוחזרים access+refresh tokens פעם אחת בלבד.
- ה-QR אינו token קבוע; הוא grant חד-פעמי. המסך מציג גם קוד אימות + hostname, וה-app מחייב התאמת host וקוד לפני שליחה. ה-device מופיע מיד ב-Settings וניתן לבטל.
- **Routes** (תחת `/api/v3/companion`):
  - `POST /pair` (challenge-bound, מוגן rate-limit),
  - `POST /token` (refresh עם rotation; דורש גם חתימת מכשיר),
  - `GET /snapshot` (חתימה + scope + ETag),
  - יצירת challenge נשארת ב-route אדמין נפרד.
- **מחסום ה-proxy/app-lock**: ה-proxy צריך לאפשר ל-native routes לעבור את בדיקת ה-Tailscale/Access identity, אבל לא את שכבת ה-device-auth. **אסור** לעקוף את ה-app lock: אם ה-Core נעול, `/snapshot` מחזיר 423 `core_locked` בלי לקרוא נתונים פיננסיים; `/pair` ו-`/token` נכשלים גם הם. אין "unlock מרחוק" ואין מפתח נתונים נגיש למכשיר.
- שלילת מכשיר: `DELETE /api/v3/devices/:id` קיים; להבטיח שהוא מבטל גם access/refresh של מכשירי companion ומתעדכן ב-audit. ה-app שמקבל 401 אחרי כשל refresh מוחק מיד את המטמון והמפתחות וחוזר למסך צימוד.
- עדכון `docs/v3/sync.md`, `docs/v3/threat-model.md`, `docs/remote-access.md` ו-`docs/security.md` עם המודל החדש, כולל המגבלה ש-revocation חוסמת גישה מיידית אבל מחיקת נתונים מקומית היא best-effort עד שהמכשיר מתחבר.

### ב4. חוויית האפליקציה

מסכים:

1. **הסבר פרטיות + Tailscale**: למה נדרש Tailscale, מה נשמר במכשיר, קישור להתקנת Tailscale. כפתור "יש לי Tailscale".
2. **צימוד**: סריקת QR / הדבקת קוד; אישור host וקוד; יצירת מפתח; בקשת ביומטריה.
3. **נעילה**: Face ID / Touch ID / BiometricPrompt עם נפילה לקוד המכשיר; נעילה בהפעלה קרה, בחזרה מרקע אחרי timeout (ברירת מחדל 60 שניות), ומסך פרטיות מטושטש מיד בכניסה לרקע (app switcher).
4. **תמונת מצב**: כרטיס שווי נטו (ILS בנפרד ממטבעות אחרים), החודש (הכנסות/הוצאות/נטו/תקציב), יעדים, ספירת התראות, ומצב סנכרון. תמיד מוצג `dataAsOf` בגודל בולט + סטטוס: `מעודכן`, `ישן`, `לא מקוון`, `המכשיר נעול`, `מנותק`.
5. **הגדרות**: שם מכשיר, מנעול, שפה (עברית/אנגלית/רוסית/צרפתית), ניתוק/מחיקת נתונים מקומית, אודות/גרסאות, הסבר פרטיות. אין מסך התראות push.

התנהגות רענון:

- כשהאפליקציה ב-foreground וב-interactive: polling כל 10 שניות עם `If-None-Match`; 304 אינו משנה את התצוגה. בכניסה מחדש ל-foreground — רענון מיידי. ברקע — עצירה מלאה.
- backoff על שגיאות: 10→20→40→60 שניות עם jitter; timeout לבקשה כ-8 שניות.
- "live" מוצג רק אם השרת נגיש, פתוח, והתשובה האחרונה התקבלה ממש לאחרונה (למשל <30 שניות). אין להסתיר סטטוס ישן או להציג snapshot שנשמר כ"live".
- תשובת 423: מציגים את ה-snapshot השמור עם סימון "המכשיר נעול" ואת זמן ההתרעננות האחרון; לא מנסים לעקוף.
- כשה-Core לא נגיש: snapshot שמור + "לא מקוון"; אין queue ואין כתיבה.
- אם `schemaVersion`/גרסת אפליקציה מינימלית אינם נתמכים: הודעת "נדרש עדכון" מהחנות, בלי קריסה.

### ב5. פרטיות ואבטחה במכשיר

- **טוקנים ומפתחות**: access token בזיכרון בלבד; refresh token ומפתח Ed25519 פרטי ב-`expo-secure-store` (Keychain/Keystore, `WhenUnlockedThisDeviceOnly`). לא ב-AsyncStorage, לא בלוגים. יש לתעד במדויק שה-Ed25519 אינו מובטח כ-hardware-bound בכל המכשירים; אין לטעון ל-Secure Enclave.
- **מטמון**: SQLite מוצפן ב-SQLCipher דרך `expo-sqlite` עם `useSQLCipher: true`; לבדוק `PRAGMA cipher_version` בעלייה ולסרב לשמור אם אינו זמין (fail closed). מפתח DB אקראי 32 בתים ב-SecureStore. קובץ ה-DB מוחרג מ-iCloud/Google backup.
- **נעילה ביומטרית**: `expo-local-authentication`, עם fallback ל-device passcode; אין biometric prompt לכל בקשה — המפתח נטען לזיכרון רק אחרי פתיחה מוצלחת, והאפליקציה ננעלת לפי timeout.
- **הגנת מסך**: `expo-screen-capture` למניעת צילום/הקלטה (best effort), מסך פרטיות ב-app switcher, אין העתקת סכומים ל-clipboard בגרסה הראשונה.
- **רשת**: ATS קפדני ב-iOS, `usesCleartextTraffic=false`/network security config ב-Android, אימות TLS דרך מאגר המערכת, איסור redirects חוצי-origin, בלי WebView, בלי deep-link שנושא טוקן. ה-host היחיד שמור אחרי צימוד.
- **מינימום הרשאות**: מצלמה רק לצימוד (עם אפשרות הקלדה ידנית), ביומטריה; אין מיקום, אנשי קשר, התראות, רקע או מדיה.
- **ללא טלמטריה**: אין Sentry/Firebase/analytics/ads; אין בקשת התראות. יש לנהל allowlist לתלויות ולהוכיח היעדר SDKs אוספים.
- **מחיקה**: ניתוק/שלילה/401 סופי מוחקים DB, מפתחות, טוקנים וקבצי זמניים. ב-iOS Keychain שורד הסרה — בעלייה נקייה בלי DB יש למחוק שאריות מפתח ולבקש צימוד מחדש. ב-Uninstall האפליקציה עצמה מוסרת את ה-sandbox.
- **מודל איום מתועד**: מכשיר אבוד/גנוב נעול, snapshot בשרת לא נחשף דרך proxy, מכשיר שנשלל אינו מקבל tokens חדשים, גנבת refresh token מפעילה rotation/reuse-detection. אין הגנה מפני מכשיר פרוץ או root/jailbreak; לציין במפורש.

### ב6. הפצה בחנויות ועמידה בדרישות

- **תנאי מקדים**: חשבון Apple Developer Program (כולל macOS runner לחתימה) וחשבון Google Play Console. בלעדיהם אין פרסום; אפשר לפתח ולבדוק ב-simulator/emulator ובהפצה פנימית בלעדית, אבל לא לשחרר.
- חתימה: מפתחות חתימה ב-GitHub secrets/environments מוגנים, לא בריפו; Play App Signing; iOS archive + TestFlight לפני production.
- חתימות חנויות: Android `aab` (לא APK ציבורי), iOS archive. אין OTA updates.
- **פרטיות בחנויות**: טופס Data Safety של Google ו-Privacy Nutrition Label של Apple — "לא נאסף מידע על ידי המפתח", תעבורה מוצפנת, הנתונים נשלחים רק לשרת של המשתמש; אין tracking; `PrivacyInfo.xcprivacy` בלי tracking domains. להזכיר ש-Tailscale/Apple/Google הם צדדים חיצוניים בתשתית, לא מקבלי נתוני Penny. דף תיאור האפליקציה, מסמכי הפרטיות וצילומי המסך בחנויות מופקים גם בצרפתית (/fr/).
- **Demo למבקרי חנויות**: מסך/מצב "צפייה בדמו" עם snapshot סטטי מקומי, ברור שאינו נתוני משתמש, כדי שמבקר יוכל לראות את המוצר בלי Tailscale. אם הביקורת דורשת חיבור אמיתי, להוסיף רק לאחר החלטה נפרדת שרת דמו קריא ב-HTTPS עם נתונים סינתטיים — לא לפתוח את ייצור המשתמש.
- מסמכי אתר: להוסיף עמודי privacy/help/store links דרך `scripts/site/content/*.mjs` בשתי השפות, `npm run site:build`, ולשמור על `check:docs-parity`.

### ב7. בדיקות קבלה לנייד

- בדיקות חוזה: שום שדה אסור אינו יכול להיכנס ל-snapshot; כל סכום הוא מחרוזת עשרונית; אין חיבור מטבעות; תאריכי `asOf` נכונים.
- בדיקות שרת (Postgres אמיתי): צימוד תקין/פג/שימוש חוזר/חתימה שגויה, scope חסר, token פג/מבוטל, refresh rotation + reuse detection, replay nonce, RLS בין workspaces, ETag/304, 423 כשנעול, rate limit, שלילה מיידית.
- בדיקות אפליקציה: יחידה לקומפוננטות/state machine/backoff/פורמט מטבעות, בדיקת SQLCipher release build, נעילה/biometric mock, מעבר live→stale→offline→locked→revoked, וידוא שאין טוקנים/סכומים בלוגים, וידוא `usesCleartextTraffic=false` ו-ATS. בדיקות נפרדות ל-fr: פורמט תאריכים/מטבע, plural `one/many/other`, RTL לא נפגע, וכל המסכים בצרפתית ללא fallback.
- E2E על emulator/simulator עם שרת בדיקה: צימוד QR, snapshot, 304, 423, שלילה מרחוק, מחיקה מקומית. בדיקת מכשיר אמיתי אחד לכל פלטפורמה לפני הפצה.
- בדיקת חנות: Privacy manifest, Data Safety, Demo mode, צילומי מסך בלי נתונים אמיתיים, היעדר הרשאות מיותרות.

---

## חלק ג': תמיכה מלאה בצרפתית (אתר + אפליקציה) — 10/10

### ג1. יעד האיכות ומדיניות

- צרפתית (`fr`) היא locale ראשית במעמד מלא: לכל מחרוזת user-facing ולכל עמוד ציבורי יש גרסה צרפתית מלאה. **אסור** שיופיע אנגלית, עברית או רוסית כנפילה בצרפתית.
- רף 10/10 פירושו תרגום מקצועי שנבדק על ידי דובר צרפתית ילידי עם ידע פיננסי/משפטי ישראלי; תרגום מכונה מותר רק כטיוטה. לפני אישור כזה אין להציג "תמיכה מלאה בצרפתית" ואין להעלות צרפתית חלקית לאוויר.
- מדריך סגנון צרפתי ב-`docs/i18n/glossary.md`: פנייה ב-`vous`, מונחים ישראליים עם המונח העברי בסוגריים בפעם הראשונה (למשל pension (פנסיה)), שמות מוצר באנגלית (Penny, Pip, Tailscale, iOS/Android), כתיב אחיד, גרש טיפוגרפי, מרכאות « », רווחים בלתי-נפרדים לפני `: ; ! ?` ובתוך מרכאות, ומטבע `₪` לפי `fr-FR`.
- כל שינוי בטקסט מקור או מחרוזת חדשה מחייב עדכון צרפתי באותו change. אין "לתרגם אחר כך": השערים נכשלים במקום להציג אנגלית.

### ג2. תשתית locale אחת לכל המשטחים

- באתר: מודול מרכזי `scripts/site/locales.mjs` עם `he`, `en`, `ru`, `fr` (prefix, html lang, dir, locale, name, helpers ל-hreflang/alternates/URL). להחליף את הרשימות והתנאים הפזורים (`["he","en","ru"]`, `lang === "he" ? ... : ...`) ב-`build-pages.mjs`, `build-calculators.mjs`, `build-trust.mjs`, `site-chrome.mjs`, `build-og.mjs`, `website/site.js`, `scripts/qa/check-*.mjs`.
- באפליקציה: `src/i18n/routing.ts` הוא המקור (`locales` כולל `fr`), וכל צרכן קורא ממנו; אין union נפרד עם `"he" | "en" | "ru"`. להוסיף `fr` ל-`src/app/manifest.ts` (`Accept-Language`), ל-`src/i18n/request.ts`, ל-`desktop/i18n.cjs`, ול-launcher/אשף ההתקנה.
- בורר השפה באתר ובאפליקציה מציג `Français`; `dirFor("fr") === "ltr"`; ה-hreflang, `og:locale` (`fr_FR`), JSON-LD `inLanguage`, sitemap, RSS ו-`x-default` כוללים `fr` בכל עמוד.

### ג3. אתר: כיסוי מלא, לא "עמודים נבחרים"

- `/fr/**` משקף **כל** עמוד ב-`/en/**`: בית, פיצ'רים, מדריכים, השוואות, FAQ, מחשבונים (כולל `calculators/<slug>.html`), מאמרי למידה, מרכז הידע, מרכז האמון/משפט, What's New, מפת דרכים, 404 ועמודי redirect. אין עמוד בלי twin צרפתי.
- להכליל את מנגנון התרגום של `scripts/site/translate-ru.mjs` למנוע `translate-locale.mjs` עם translation memory נפרד (`ru-translations.json`, `fr-translations.json`). במצב `fr`: חסר מקטע = כשל build (לא fallback לאנגלית), אין `data-machine="1"` ואין הערת "תרגום אוטומטי" אחרי ביקורת; ה-translation memory נשמר ב-repo.
- לטפל בכל המחרוזות שנוצרות בתוך הבנייה ולא רק ב-HTML המקור: `ui-strings.mjs`, `legal-1..7.mjs` (שדה `fr` מחובר לכל עמוד), `whats-new-strings.mjs`, `whats-new-releases.mjs`, `calculators.mjs`, `guide-depth.mjs`, `feature-depth.mjs`, `help.mjs`, `faq.mjs`, `compare.mjs`, `docs-*.mjs`.
- **תיקון חובה ב-`website/assets/calc-core.js`**: היום `const he = lang !== "en"` גורם ל-French להציג תוויות בעברית. להחליף למפות תוויות מפורשות לכל locale (he/en/ru/fr), גם בתוצאות ה-no-JS שנוצרות ב-`build-pages.mjs`/`build-calculators.mjs`. לבדוק תוויות מחשבון, יחידות, סימני מטבע, אחוזים ותאריכים ב-fr.
- תוכן שמקורו באפליקציה: להוסיף `fr` ל-`Text` ול-`src/content/learn.ts` לכל המאמרים, להריץ `export-learn.mjs`, ולבנות עמודי למידה צרפתיים. `data/benefits.json`: להוסיף `translations.fr` ו-`disclosure.fr` לכל הצעה, להריץ מחדש את מחולל עמודי ההטבות ולעדכן בדיקות.
- חיפוש וניווט: אינדקס החיפוש, תוויות `data-docs-suggest`, `site-docs-nav.js`, כפתורי המחשבונים וטבלאות ההשוואה צריכים מחרוזות ותוצאות חיפוש צרפתיות; קישורי השפה בכותרת/פוטר/`site.js` חייבים לעבוד גם בעמודים מקוננים ובעמודי redirect.
- SEO ותוכן חזותי: תמונות OG צרפתיות לכל עמוד trust, `whats-new.xml` צרפתי, `lastmod` וסימני hreflang ב-sitemap. לבדוק כיסוי גליפים ב-`rubik-latin` עבור `œ/Œ`, אקצנטים, מרכאות וגרש; אם חסר — להוסיף subset latin-ext/preload. לבדוק שהטקסט הצרפתי הארוך לא נחתך בכרטיסים, כפתורים, טבלאות וניווט מובייל.
- אחרי כל שינוי תוכן: `npm run site:build` ואחסון כל `website/fr/**` וה-HTML המעודכן של he/en/ru באותו change (חוזה האתר).

### ג4. אפליקציה: UI, תוכן נוצר ופורמטים

- `src/i18n/messages/fr.json` בקובץ מלא: אותם מפתחות בדיוק כמו `en.json`, אותם placeholders, אין מחרוזות ריקות, ואין fallback לאנגלית. `request.ts` טוען `fr` ישירות (מותר merge הגנתי רק אם שער ה-CI מוכיח 0 מפתחות חסרים).
- להרחיב את כל רשימות השפות והוולידציות: `src/lib/types/settings.ts`, `src/app/api/settings/route.ts`, `src/app/api/v3/settings/route.ts`, `packages/db/src/repositories/settings.ts`, `src/server/db/queries/settings.ts` (כולל מיגרציה/בדיקת CHECK אם קיימת), `src/lib/api/core.ts` (`uiLang`), `src/components/settings/language-card.tsx`, `src/components/v3/preferences-card.tsx`, `v3-shell.tsx`, `src/app/api/v3/push/test/route.ts`. לעדכן grid לבחירת 4 שפות בלי לשבור מובייל. להסיר/להפוך בדיקות שמניחות ש-`fr` אינו נתמך, למשל `tests/settings-queries.test.ts`, `tests/desktop-shell-helpers.test.ts`, `tests/benefits-catalog.test.ts` ו-`tests/i18n.test.ts`.
- פורמטים: להוסיף `fr-FR` ל-`src/lib/formatters.ts`, `src/lib/money.ts`, `formatNumber`, כל helper-י `dateLocale` ו-`Intl.DateTimeFormat`; לבדוק ILS, אחוזים, מספרים גדולים ותאריכים בצרפתית. בדיקות ICU plural חייבות לכסות `one/many/other` לפי `Intl.PluralRules("fr")` (למשל 0, 1, 2, 1 000 000).
- **טקסטים שנוצרים בשרת** — לבצע inventory ולתרגם בפועל, לא להסתפק ב-UI dictionary:
  - Pip: `src/lib/pip.ts` (`PipLocale` היום רק he/en), `src/server/pip/{tools,answers,briefing,planner,knowledge,calculators,agent,facts,eval}.ts` — תשובות דטרמיניסטיות, תקצירים, שמות כלים, פרומפטים ל-AI, מאגר הידע ופרומפט `src/server/ai/ask.ts`.
  - Telegram bot: `src/server/bot/format.ts` (`BotLocale`) וכל הודעות/כפתורים/תקצירים.
  - התראות, הצעות ויומן: `src/server/insights/suggestion-feed.ts`, `src/server/calendar/calendar.ts`, `src/server/push.ts`, הודעות push, `src/lib/benefits` (`BENEFIT_LOCALES`) ותוויות מוצרים/בנקים שהם טקסט ולא שם פרטי.
  - שגיאות סנכרון/API שמוצגות למשתמש (`src/hooks/use-sync-error-text.ts`, `src/lib/sync`, `uiLang`) והודעות סטטוס בממשק.
  - כלל: טקסטים שמייצגים שמות עצם (בנקים, קרנות, מותגים) אינם מתורגמים; כל משפט, תווית או הודעת מערכת הם כן. יש להוסיף בדיקת סריקה שמאתרת `locale === "he" ? ... : ...` או אובייקטי `{he, en}` עם טקסט משתמש ללא `fr`.
- Desktop ו-launcher: `desktop/i18n.cjs` (הודעות טעינה/שגיאה/עדכון, `LOCALES`, `normalizeLocale`) + מחרוזות אשף ההתקנה/עדכון שתוכנן בחלק א'. להוסיף `fr` ל-`MESSAGES` ולבדיקות `desktop-shell-helpers.test.ts`.
- אפליקציית המובייל המתוכננת (חלק ב') נולדת עם `fr` מלא: מחרוזות, תאריכים/מטבע, RTL לא רלוונטי, מסמכי חנות ו-Privacy בצרפתית, וצילומי מסך צרפתיים. ה-snapshot משתמש בקודי enum ומתורגם במכשיר; אין טקסט חופשי מהשרת.
- תוויות חנויות: App Store/Google Play metadata, Privacy Policy ועמודי help חייבים להיות בצרפתית דרך `scripts/site/content` ואתר `/fr/`.

### ג5. שערי איכות, ביקורת ושמירה על 10/10

- שער כיסוי אתר: להרחיב `check-docs-parity` לארבע שפות (he/en/ru/fr), להוסיף `check:fr` שדורש 100% מעמודי he/en (כולל calculators, trust, learn, whats-new), `check:legal` ו-`check:seo` בודקים `hreflang=fr`, canonical, OG, JSON-LD, sitemap, RSS, וקישורי שפה. `check:ru` ממשיך לעבוד כרגיל.
- שער כיסוי אפליקציה: `tests/i18n.test.ts` ו-`check:localization` דורשים key parity מלא ל-`fr.json`, placeholders זהים, אין ערכים ריקים, plural branches נכונים, ואין fallback. להוסיף סריקת hardcoded-language ל-`src/**`, `desktop/**` ו-`scripts/site/**`.
- **אישור ביקורת**: קובץ review (למשל `scripts/site/content/fr-review.json` ו-`src/i18n/messages/fr.review.json`) עם hash של התוכן/המחרוזות, שם המבקר, תאריך ואישור; כל שינוי בתוכן מבטל את האישור עד ביקורת מחודשת. בדיקות CI נכשלות על תוכן צרפתי לא-מאושר. זה מונע "רקבון תרגום" ומגן על רף 10/10.
- ביקורת אנושית: מתרגם/עורך צרפתי ילידי עובר על כל האתר והאפליקציה; עורך משפטי/פיננסי צרפתי מאשר privacy/terms/disclaimer/risk, מחשבוני מס/פנסיה והטבות. מתעדים את הביקורת ב-review files. אין לטעון 10/10 לפני שזה קרה.
- בדיקות אוטומטיות: בדיקות יחידה ל-plural/format/glossary; Playwright על `/fr/` (בית, פיצ'ר, מדריך, מחשבון, trust, למידה) ב-desktop/מובייל, axe, `lang="fr"`, overflow/visual snapshot; בדיקת חיפוש צרפתי וקישורי שפה; בדיקות redirection ו-404. בדיקות שפה קיימות ל-he/en/RTL ממשיכות לעבור.
- בדיקת שפה שלילית: להריץ חיפוש/בדיקה שכל עמוד `/fr/` אינו מכיל את הערת "machine translation", אינו מפנה ל-`/en/` שלא כקישור "English", ואין בו מחרוזות UI באנגלית מהמילון (למעט allowlist מותגים/מספרים/קוד).

### ג6. סיכונים ופתרונות לצרפתית

- **דרישת מומחה חיצוני**: בלי מתרגם ילידי וביקורת משפטית צרפתית אי אפשר להשיג 10/10 אמיתי. אם עדיין אין — מתרגמים טיוטה, מריצים preview פנימי, ורק אחרי אישור מפרסמים.
- **נפח וגרירת רגליים**: האתר והאפליקציה כוללים תוכן משפטי, 25+ מחשבונים, מדריכי למידה ותוכן AI/Pip. לכן מריצים את זה כתוכנית תרגום עם inventory, translation memory, סקריפט סריקה ו-review hash — לא כתרגום ידני מפוזר.
- **שבירת ru/he/en**: אין לשכתב מנגנון קיים בלי בדיקות parity; מוסיפים fr דרך מודול locale מרכזי ומריצים regenerate מלא. `calc-core.js` ו-`site-chrome` הם הסיכונים הגבוהים ביותר ולכן מקבלים בדיקות ייעודיות.
- **טיפוגרפיה צרפתית**: רווחים בלתי-נפרדים, גרש ומרכאות עלולים להיראות שגויים או לגרום overflow; בודקים גליפים, bidi/`lang`, ויזואל ו-screen reader.

---

## סדר עבודה מוצע

1. **החלטות ומסמכים**: ADR ל-thin installer ול-companion; עדכון `docs/v3/threat-model.md`, `docs/v3/sync.md`, `docs/remote-access.md`; הוספת חוזה `packages/contracts/src/companion.ts`; הוספת עמודת צרפתית ל-`docs/i18n/glossary.md`.
2. **Manifest ובנייה**: פיצול `scripts/build-desktop.mjs` לרכיבים, מחולל manifest + חתימה, עדכון release workflow, שמירה על `Penny-Setup-<version>.exe` למעבר ותאימות אתר/בדיקות.
3. **Launcher/Installer native (Rust)**: אימות/הורדה/staging/state/rollback/control, התאמת `desktop/main.cjs` למיקומים חדשים, אריזות Windows/Linux, macOS מאחורי שער חתימה.
4. **הגירת המתקין הקיים**: בדיקת התקנה קודמת → מתקין רזה → עדכון אוטומטי, שימור נתונים; עדכון `docs/install.md`, README, `scripts/release/check.mjs`, עמודי אתר.
5. **API לנייד**: הרחבת device-auth (nonce, canonical path, helper ל-route), routes pairing/token/snapshot, שירות snapshot קנוני, מטמון/ETag, מחסומי app-lock/Tailscale, בדיקות Postgres.
6. **אפליקציית Expo**: שלד workspace, שכבת אבטחה (SecureStore/SQLCipher/biometric/screenshot), צימוד, snapshot, polling, states, ניתוק/wipe, i18n he/en/ru/fr ו-RTL, נגישות.
7. **צרפתית מלאה**: מודול locale מרכזי, translation memory ו-review gates, תרגום האתר כולו (כולל מחשבונים, trust, learn, benefits, OG/search), `fr.json` מלא, כל הטקסטים שנוצרים בשרת (Pip, bot, התראות, benefits), Desktop/launcher, פורמטים `fr-FR`, ביקורת ילידית ומשפטית. אין פרסום צרפתי חלקי.
8. **חנויות**: חשבונות מפתחים, pipeline חתימה, Demo mode, מסמכי פרטיות (he/en/ru/fr), TestFlight/Play internal, ואז הגשה. אין לפרסם APK ציבורי.
9. **שערים סופיים**: `check:release`, `check:docs-parity`, `check:fr`, `check:localization`, `check:legal`, `check:seo`, `site:build`, `test:v3`, `typecheck`, `lint`, `cargo test`, E2E מתקין, בדיקות מכשיר, עדכון CHANGELOG.

## מחוץ לסקופ / סיכונים מכוונים

- אין שרת תיווך, חשבון Penny, ענן, push notifications, WebSocket/SSE, או סנכרון כתיבה בנייד בגרסה הראשונה.
- אין תמיכה ב-Cloudflare Access או ב-LAN חשוף באפליקציית הנייד; Tailscale הוא דרישת מוצר.
- המתקין הראשוני אינו חתום Authenticode/Gatekeeper. חתימת ה-manifest מגנה על כל מה שמוריד לאחר מכן, אבל לא על קובץ ההתקנה הראשון עצמו; SmartScreen ימשיך להזהיר, ו-macOS לא נתמך רשמית עד חתימה ונוטריזציה.
- אם ה-Core נעול או כבוי, הנייד מציג snapshot שמור בלבד; אין עקיפת app-lock ואין unlock מרחוק.
- מחיקה מרחוק היא best-effort: שלילה חוסמת מיידית, אבל מחיקת המטמון במכשיר קורית בחיבור הבא; מכשיר שישאר אופליין לא יימחק.
- אין rollback אוטומטי אחרי migration לא תואמת; יש להישען על גיבוי/שחזור.
- חנויות האפליקציות דורשות חשבונות מפתחים וסקירה; ייתכן שיידרש שרת דמו ציבורי נפרד אם מבקרים ידחו Demo מקומי.
- תמיכה צרפתית מלאה תלויה בביקורת ילידית ומשפטית; עד שלא תסתיים, צרפתית נשארת מחוץ להפצה (אין להעלות עמודים/מחרוזות חלקיים) והשערים חוסמים שחרור.
