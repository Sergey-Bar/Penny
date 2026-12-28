# מדריך Penny אישי בענן (Vercel + Neon)

English: [Cloud guide in English](../cloud.md)

אפשר להריץ את Penny כאפליקציה אישית ופרטית בענן **בחשבונות Vercel ו-Neon שלכם**. המאגר לא מספק שירות מתארח ולא שולח נתונים לפרויקט Penny. Local-first נשאר ברירת המחדל; פרופיל הענן הוא אופציונלי ומוגבל במכוון.

## 1. מה מקבלים והמגבלות

- אפליקציית Penny פרטית בחשבון Vercel שלכם עם נתונים במסד ה-PostgreSQL שלכם ב-Neon.
- התחברות חובה עם הרשאות סדנה (membership) ואימות דו-שלבי.
- כל המסכים על PostgreSQL: הזנה ידנית, ייבוא קובץ תנועות, בית, תנועות, תקציב, דוחות, תכנון, מס, משק בית וכלי Finance 360, ייצוא ומחיקה.
- העלאת מסמכים וקבלות נשמרת ב-PostgreSQL בחתיכות של עד 3MB (קובץ שלם עד 41MB).
- התקנת PWA והתראות דחיפה עם מפתחות VAPID שלכם; ספקי AI מאוחסנים עם מפתח שלכם; API מכשיר לקריאה בלבד.
- **לא נתמך בענן ומוסתר עם הסבר:** סנכרון אוטומטי של בנקים ופנסיה, בוטים של טלגרם/דוא״ל, AI מקומי (Ollama/CLI), PostgreSQL מוטמע, גיבוי ושחזור `pg_dump`, הגדרות LAN/Tailscale/Cloudflare tunnel, מעדכן הדסקטופ ו-OAuth ל-MCP מרוחק. במקום סנכרון ייבאו קובץ תנועות.
- רכיב `@sergienko4/israeli-bank-scrapers` נשאר תחת הודעת PolyForm Noncommercial; הענן לא כולל סקרייפינג בנקים ואינו מוסיף טענת שימוש מסחרי. ראו [NOTICE.md](../../NOTICE.md).
- הענן הוא תשתית אישית בבעלותכם: הנתונים בחשבונות שלכם ולא בשירות של Penny.

## 2. דרישות מקדימות

- חשבונות GitHub, Vercel ו-Neon (תוכניות אישיות חינמיות מספיקות; בדקו את המגבלות העדכניות של הספק).
- Node.js 22+ ו-Git במחשב.
- תוכנית Vercel Hobby מיועדת לשימוש אישי לא מסחרי; בדקו את תנאי Vercel העדכניים.

## 3. Fork ושכפול

עשו Fork למאגר ב-GitHub ואז שכפלו את ה-Fork:

```bash
git clone https://github.com/<your-user>/Penny.git
cd Penny
npm ci
```

## 4. יצירת מסד ב-Neon

צרו פרויקט ב-Neon ומסד בשם `penny`. העתיקו שני מחרוזות חיבור: כתובת **ישירה (owner)** (בלי `-pooler` בשם המארח) וכתובת **pooled**. אל הדביקו כתובות בצ׳אט, ב-issue, ב-commit או בצילום מסך.

## 5. הגדרה חד-פעמית

הגדירו את כתובת ה-owner הישירה רק בטרמינל המקומי והריצו את ההגדרה האידמפוטנטית:

```bash
export PENNY_OWNER_DATABASE_URL="postgresql://owner:password@ep-example.region.aws.neon.tech/penny?sslmode=require"
npm run cloud:setup
```

הפקודה מבקשת סיסמה ל-`penny_app` ופרטי מנהל ראשון. היא מיישמת את כל המיגרציות של PostgreSQL, יוצרת את התפקיד המוגבל `penny_app` (`NOBYPASSRLS`, הרשאות DML בלבד), מזריעה את משק הבית, יוצרת את המנהל הראשון, מאמתת את אבטחת התפקיד ואת ה-RLS, ומדפיסה רק כתובות מוסתרות ושמות משתני סביבה. אין לקבל סודות בשורת הפקודה. בטוח להריץ שוב.

צרו מפתח הצפנה וסוד cron מקומית:

```bash
openssl rand -base64 32
openssl rand -hex 32
```

השתמשו בערך הראשון ל-`PENNY_DATA_KEY` (או בשם התאימות `PENNY_V3_DATA_KEY`) ובשני ל-`PENNY_CRON_SECRET`. אל תשמרו אותם ב-Git.

## 6. פריסה ב-Vercel

ייבאו את ה-Fork ל-Vercel עם שורש המאגר כשורש הפרויקט. הגדירו **משתני סביבה של Production בלבד**:

| משתנה                                                | חובה | ערך                                                                    |
| ---------------------------------------------------- | ---- | ---------------------------------------------------------------------- |
| `PENNY_PROFILE`                                      | כן   | `cloud`                                                                |
| `PENNY_DATABASE_APP_URL`                             | כן   | כתובת ה-**pooled** של Neon למשתמש `penny_app` עם `sslmode=verify-full` |
| `PENNY_DATA_KEY`                                     | כן   | 32 בתים אקראיים (נוצר למעלה)                                           |
| `PENNY_CRON_SECRET`                                  | כן   | סוד אקראי המגן על `/api/v3/cron`                                       |
| `PENNY_ALLOWED_HOSTS`                                | לא   | שמות מארח נוספים מופרדים בפסיקים אם יש דומיין משלכם                    |
| `PENNY_VAPID_PUBLIC_KEY` / `PENNY_VAPID_PRIVATE_KEY` | לא   | מפתחות התראות דחיפה                                                    |
| מפתח AI מאוחסן                                       | לא   | למשל מפתח Anthropic או OpenAI                                          |
| `PENNY_DB_POOL`                                      | לא   | בריכת חיבורים קטנה; ברירת מחדל בענן היא 2                              |

אל תוסיפו את `PENNY_DATABASE_URL` או כתובת owner ל-Vercel: readiness דוחה `cloud_owner_url_present` וזמן הריצה מתעלם מפרטי owner. `vercel.json` מכבה preview deployments ומאפשר production רק ל-`main`. רשומת ה-cron השעתית קוראת ל-`/api/v3/cron` עם הסוד; היא מריצה עבודת outbox מוגבלת ואינה צריכה worker ארוך-טווח.

## 7. התחברות והפעלת אימות דו-שלבי

פתחו את הפריסה ב-`/access`, התחברו עם המנהל הראשון שנוצר ב-`cloud:setup`, ואז הפעילו אימות דו-שלבי בהגדרות ושמרו את קודי השחזור מחוץ לרשת. אין נקודת הרשמה פתוחה; עד שקיים מנהל readiness מחזיר `auth_not_configured` ונתיבי הנתונים חסומים.

## 8. הוספה וצפייה בנתונים

השתמשו ב**ייבוא תנועות** להעלאת קובץ, עברו על התנועות ואז פתחו בית, תנועות, תקציב, דוחות ותכנון. העלו קבלות ומסמכים דרך העלאה בחתיכות; הקבצים נשמרים ב-PostgreSQL (`workspace_files`) ולעולם לא בדיסק של השרת. אם תרצו בטלפון, התקינו את ה-PWA מתפריט הדפדפן. הגדרות LAN, Tailscale ו-Cloudflare tunnel אינן רלוונטיות בענן; Vercel כבר מגיש HTTPS.

## 9. גיבוי ושחזור

- שחזור ענף או היסטוריה ב-Neon הוא הגיבוי של המסד בענן. צרו ענף לפני שינויים מסוכנים ושחזרו ממנו בעת הצורך.
- הגדרות > נתונים מציע ייצוא JSON של נתוני משק הבית.
- `pg_dump` וגיבוי/שחזור `.pennyv3` זמינים רק ב-desktop/server ומחזירים את הקוד הקבוע `cloud_unsupported_pg_dump` בענן. לגיבוי מוצפן מלא מקומי הריצו את ה-CLI המקומי מול כתובת המסד הישירה; אל תריצו אותו ב-Vercel. הפקודה מסרבת לרוץ תחת `VERCEL` או `PENNY_PROFILE=cloud` ואינה מדפיסה סודות:

```bash
export PENNY_OWNER_DATABASE_URL="postgresql://owner:password@ep-example.region.aws.neon.tech/penny?sslmode=require"
export PENNY_BACKUP_KEY="$(openssl rand -base64 32)"
npm run cloud:backup
```

שמרו את `PENNY_BACKUP_KEY` מחוץ לרשת; בלעדיו לא ניתן לשחזר את קובץ `.dump.enc` המוצפן.

## 10. פתרון תקלות

בדיקת המוכנות זמינה ב-`/api/v3/health/ready`. קודים קבועים ומה לעשות:

- `cloud_owner_url_present`: הסירו `PENNY_DATABASE_URL` מ-Vercel; רק כתובת `penny_app` ה-pooled שייכת לשם.
- `cloud_database_tls_required`: השתמשו ב-`sslmode=verify-full` (או `PENNY_DATABASE_SSL=verify-full`).
- `role_unsafe`: `PENNY_DATABASE_APP_URL` חייב להתחבר כ-`penny_app` המוגבל שנוצר ב-`cloud:setup`.
- `migrations_pending`: הריצו שוב `npm run cloud:setup` עם כתובת ה-owner הישירה.
- `auth_not_configured`: צרו מנהל ראשון ב-`cloud:setup`; הענן לא פותח הרשמה.
- `db_unavailable`: בדקו שהמסד ער ושהכתובת נגישה. הבקשה הראשונה אחרי השהיה אוטומטית של Neon עשויה להימשך רגע בזמן ההתעוררות.
- העלאות: כל חתיכה עד 3MB וקובץ שלם עד 41MB; חתיכה גדולה מדי מחזירה `storage_chunk_too_large` (413).
- פיצ׳רים לא נתמכים מחזירים 501 עם קוד כגון `cloud_unsupported_bank_scraping`, `cloud_unsupported_pg_dump` או `cloud_unsupported_local_ai` ומסבירים היכן להריץ אותם: desktop או server. הענן אינו מפעיל מצב דמו אוטומטית ואינו מאפשר preview deployments.

## 11. מארחים אחרים

כל מארח Node.js 22+ עם HTTPS קבוע ומסד PostgreSQL 15+ מנוהל יכול להריץ את אותו חוזה משתני סביבה עם `PENNY_PROFILE=server` (או `PENNY_PROFILE=cloud` כששומרים על יכולות מצומצמות). השתמשו בפרופיל `server` רק במקום שבו זמין worker/מכולה מתמידים לסקרייפינג ולגיבויים. המסלולים שנבדקו הם Vercel + Neon (cloud) ו-Docker/Core Server (server); מארחים אחרים אינם נטענים כטענה.
