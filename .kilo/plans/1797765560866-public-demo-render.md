# תוכנית: דמו ציבורי ב-Render במקום Vercel

## מטרה

להעלות את Penny כדמו ציבורי אינטראקטיבי עם משק הבית המדומה הקיים, לקריאה בלבד, בלי Vercel, כך שכל פרסום גרסה (`vX.Y.Z`) יעדכן את הדמו אוטומטית.

## מצב נוכחי שעליו נשענים

- תשתית הדמו כבר קיימת בקוד ואין צורך לבנות מצב דמו חדש:
  - `src/server/demo/mode.ts` — על Render (`RENDER`) האפליקציה תמיד במצב דמו וקריאה בלבד.
  - `src/server/demo/seed/` — יוצר משק בית מדומה (דנה ויואב) במסד חדש.
  - `src/proxy.ts` — חוסם כתיבות API במצב קריאה בלבד עם `DEMO_BLOCKED_MESSAGE` (למעט תצוגות מקדימות והעדפות UI מכוונות).
  - `Dockerfile` — ממלא `/data` במצב דמו; ב-Render זהו filesystem זמני, כך שכל deploy/restart מקבל זרע חדש.
- `render.yaml` כבר מגדיר שירות Render חינמי מבוסס image, עם `PENNY_DEMO=1`, `PENNY_DEMO_READONLY=1`, בדיקת בריאות `/api/health` ו-`previews: off`.
- `.github/workflows/release.yml` כבר כולל את `demo-image` (בונה ודוחף `ghcr.io/<owner>/penny:<tag>` ו-`:latest`) ואת `deploy-render` (קורא ל-Render deploy hook עם ה-image המדויק של ה-tag). ב-`v3.1.0` ה-release עבר בהצלחה, אך ה-secret `RENDER_DEPLOY_HOOK_URL` לא קיים בחשבון, ולכן אין כרגע deploy אוטומטי.
- הבעיה הנוספת: `render.yaml` משתמש בשם `penny-demo`, אבל `penny-demo.onrender.com` כבר תפוס על ידי אפליקציה אחרת. לכן יש לשנות את שם השירות לפני יצירת ה-Blueprint.
- באתר ובמסמכים הקישורים עדיין מצביעים ל-Vercel, וכפתור הדמו באתר מושבת (`is-off` / "לא זמין כעת").

## החלטות

- אירוח: Render Free, שירות image-backed, באמצעות `render.yaml` וה-workflow הקיים. אין צורך ב-workflow חדש כל עוד משחררים מ-`Sergey-Bar/Penny`, כי שם ה-release המלא עובר.
- כתובת: שם השירות יוחלף ל-`penny-finance-demo`, כלומר `https://penny-finance-demo.onrender.com` (אם השם תפוס בעת יצירת השירות, לבחור שם זהה-אורך ולעדכן את כל הקישורים).
- קריאה בלבד נשארת נאכפת בשרת בלבד; לא מוסיפים הסתרת כפתורים או לוגיקת read-only חדשה ב-UI.
- `vercel.json` והתמיכה ההיסטורית ב-Vercel בקוד נשארים כרגע; מפסיקים להשתמש ב-Vercel כספק אירוח ומוחקים את הפרויקט הישן לאחר ההעברה.

## משימות בסדר ביצוע

1. **תיקון תצורת Render**
   - ב-`render.yaml` לשנות `name: penny-demo` ל-`name: penny-finance-demo`.
   - להשאיר `image.url: ghcr.io/sergey-bar/penny:latest`, את משתני הסביבה ואת `previews: off`.
   - לעדכן דוגמאות שם השירות/URL ב-`deploy/demo/README.md` וב-`docs/install.md` (למשל `penny-finance-demo.onrender.com`).

2. **החזרת קישורי הדמו באתר ובמסמכים**
   - להחליף את `https://penny-finance-demo.vercel.app` ב-`https://penny-finance-demo.onrender.com` ב:
     - `README.md`, `README.en.md`
     - `e2e/home.spec.ts`, `e2e/home-en.spec.ts` (כולל `DEMO_URL` והציפייה ב-no-JS)
   - להפעיל מחדש את כפתור הדמו ב-`website/index.html`, `website/en/index.html`, `website/ru/index.html`: להחליף את `span.opt-demo.is-off` בקישור `<a class="start-opt opt-demo" href="https://penny-finance-demo.onrender.com/">` עם התווית "נסו אותי" / "Try the demo" / המקבילה ברוסית, ולהסיר `aria-disabled`, `role="img"` וטקסט "לא זמין כעת".
   - להחזיר את דפי ההפניה `website/demo/index.html`, `website/en/demo/index.html`, `website/ru/demo/index.html` מ"לא זמין" להפניה ל-URL החי (meta refresh + JS + קישור גלוי), תוך שמירה על `noindex`.
   - לא לשכתב תיאורים היסטוריים ב-`whats-new-releases.mjs` שמזכירים את Vercel.
   - לפי חוזה האתר: לערוך מקור/תבנית ולא רק פלט בנוי, ואז להריץ `npm run site:build` ולשמור את הפלט שנוצר.

3. **בדיקות מקומיות לפני מיזוג ל-`main`**
   - `npm run check:release`
   - `npm run site:build`
   - `npm run check:docs-parity`
   - `npm run check:seo`
   - `npm run check:links`
   - `npx vitest run tests/hosted-demo.test.ts tests/demo-guard.test.ts`
   - בדיקת ה-site/e2e הרלוונטית לכפתור הדמו (`e2e/home.spec.ts`, `e2e/home-en.spec.ts`) אם הסביבה מאפשרת.

4. **מיזוג לדף הראשי**
   - למזג/לדחוף את השינויים ל-`main` של המאגר שממנו יופעל Render (`Sergey-Bar/Penny`). ה-Blueprint קורא את `render.yaml` מ-`main`, וה-release tags חייבים להיות על `main`.

5. **הפיכת חבילת GHCR לציבורית**
   - לוודא שקיימים images מ-`v3.1.0` (`ghcr.io/sergey-bar/penny:v3.1.0` ו-`:latest`).
   - ב-GitHub → Packages → `penny` → Settings → Visibility לשנות ל-Public, אחרת Render לא יוכל למשוך את ה-image.
   - אם החבילה חייבת להישאר פרטית: להגדיר credential של GHCR ב-Render ולהגדיר `image.creds` בהתאם.

6. **הקמת השירות ב-Render (חד-פעמי, דורש חשבון Render)**
   - Render → **New → Blueprint** → לבחור את המאגר `Sergey-Bar/Penny` → להחיל את `render.yaml` → לבחור תוכנית **Free**.
   - להמתין שה-health check יעבור ולוודא שהכתובת היא `https://penny-finance-demo.onrender.com`.
   - Render → השירות → **Settings → Deploy Hook** → להעתיק את ה-URL הסודי.

7. **חיבור ה-deploy האוטומטי**
   - ב-GitHub של המאגר: **Settings → Secrets and variables → Actions → New repository secret**:
     - שם: `RENDER_DEPLOY_HOOK_URL`
     - ערך: ה-deploy hook מ-Render.
   - זהו ה-secret היחיד החסר עבור ה-job הקיים `deploy-render`.
   - להפעיל deploy ראשון עם ה-image הקיים, למשל דרך Render Manual Deploy או קריאה ל-hook עם `imgURL=ghcr.io%2Fsergey-bar%2Fpenny%3Av3.1.0`, או הרצה חוזרת של ה-job `deploy-render` מה-release של `v3.1.0`.

8. **אימות חי**
   - `GET https://penny-finance-demo.onrender.com/api/health` מחזיר 200 ו-version תואם.
   - `GET .../api/health/ready` מחזיר 200.
   - בדפדפן (עברית ואנגלית): מוצג משק הבית המדומה, הניווט וכל המסכים המרכזיים עובדים.
   - קריאה בלבד: בקשות כתיבה לנתונים מוחזרות 403 עם הודעת הדמו (למשל `POST /api/profiles`, `POST /api/lock`, `POST /api/data/wipe`, `DELETE /api/data/transactions`), בעוד `GET /api/summary` מחזיר 200. תצוגות מקדימות והעדפות UI מותרות כפי שהוגדר בקוד.
   - אין קריאות לבנק/AI/Telegram, ובדיקת העדכונים כבויה (`PENNY_UPDATE_CHECK=0`).
   - אחרי deploy/restart נוסף: הנתונים חוזרים לזרע הדמו הנקי (filesystem זמני).

9. **הערכות לגרסאות הבאות**
   - לא נדרשת פעולה ידנית: דחיפת tag חתום `vX.Y.Z` מפעילה את `release.yml`, ואחרי `publish` ירוצו `demo-image` ו-`deploy-render` עם ה-image של אותו tag.
   - לאמת בגרסה הבאה שה-job `deploy-render` עבר ושהשירות ב-Render מצביע על ה-tag החדש.

10. **פרישת Vercel**
    - לאחר שהדמו ב-Render חי: למחוק את הפרויקט הישן ב-Vercel Dashboard. `vercel.json` יכול להישאר בינתיים כדי למנוע deploy מקרי מהישן.

## סיכונים והערות

- Render Free נרדם אחרי חוסר תנועה ובעת awakening יש השהיה; ה-filesystem זמני ומאפס את הדמו בכל deploy/restart — זה מכוון.
- ה-deploy האוטומטי תלוי בהצלחת ה-release המלא (`publish`); אם בעתיד יופעל דמו ממאגר fork ללא secrets של release, יהיה צורך ב-workflow נפרד שמופעל ב-tag. עבור `Sergey-Bar/Penny` אין צורך בכך.
- אין לשנות את שכבת ההגנה על כתיבות ב-`src/proxy.ts` או להסתיר פעולות ב-UI; הדמו נשאר "כל ה-UI, בלי עריכה" באמצעות אותה שכבת guard קיימת.
