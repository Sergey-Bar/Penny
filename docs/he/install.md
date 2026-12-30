<div dir="rtl">

‏[🏠 README](../../README.md) · [📚 מפתח התיעוד](../README.he.md) · [🚀 התקנה](install.md) · [📥 ייבוא](importing.md) · [🔒 פרטיות](privacy.md)

# 🚀 התקנה והפעלה

אפליקציית שולחן העבודה (Windows 10/11 x64 ו-Linux x64) מריצה את מלוא חוויית v5 על PostgreSQL מקומי, כולל סנכרון בנקים, טלגרם, גיבוי אוטומטי וייבוא Excel. Docker וקוד המקור נשארים חלופות מלאות, במיוחד ל-macOS.

סנכרון אוטומטי דורש חשבון בנק בלי אימות דו-שלבי (מלבד ONE ZERO).

## אפליקציית שולחן עבודה (Windows 10/11 x64 ו-Linux x64)

אין צורך ב-Node.js או בטרמינל. ב-macOS אין מותקן דק נתמך; משתמשים ב-Docker או ב-source.

המתקין הדק הקבוע נמצא במקום הורדה קנוני אחד — דף [`installer-v1`](https://github.com/Sergey-Bar/Penny/releases/tag/installer-v1), שאינו release האחרון של האפליקציה ואינו משתנה עם גרסאות חדשות. שם נמצאים שלושת קובצי הפלטפורמה, `SHA256SUMS.txt`, `SHA256SUMS.txt.sig` וה-SBOM:

| מערכת | קובץ ב-`installer-v1` | בהפעלה הראשונה |
| --- | --- | --- |
| Windows 10/11 x64 | `Penny-Installer-win32-x64.exe` | אם SmartScreen מזהיר: **More info** ואז **Run anyway** |
| Linux x64 (Debian/Ubuntu) | `Penny-Installer-linux-x64.deb` | מתקינים עם מנהל החבילות; החבילה אינה חתומה, ולכן מאמתים SHA-256 |
| Linux x64 (ארכיון) | `Penny-Installer-linux-x64.tar.gz` | מחלצים ומריצים `./penny-installer` |

המתקין נבנה פעם אחת מה-tag של ה-GA וקפוא; גרסאות אפליקציה עתידות מפרסמות רק רכיבים, `update-manifest.json`, חתימות, סכומי ביקורת ו-SBOM, ולעולם לא מתקין חדש. המתקין אינו חתום, קורא בזמן ההתקנה את `update-manifest.json` החתום, מוריד ומאמת רק את הרכיבים שהשתנו (`runtime`, `desktop`, `server`, `postgres`, `launcher`), ומתקין את הלאנצ'ר. הוא אינו נחסם על `minLauncher`; הלאנצ'ר המותקן אוכף אותו ומפנה חזרה לאותו דף `installer-v1` כאשר נדרש לאנצ'ר חדש. הרצה חוזרת מאמתת את הגרסה האחרונה ומורידה/מחלצת מחדש רכיבים כדי לתקן קבצים חסרים או פגומים. קובץ המתקין והנתונים שלכם אינם נמחקים.

חבילת ה-`.deb` היא bootstrap בלבד: `apt remove penny-installer` מסיר רק אותה; את Penny מסירים דרך "Uninstall Penny" או Settings, וגם אחרי הסרת ה-bootstrap.

- קבצי האפליקציה: `%LOCALAPPDATA%\Programs\Penny` ב-Windows, `~/.local/lib/penny` ב-Linux.
- נתונים: `%APPDATA%\Penny\data` ב-Windows, `~/.local/share/Penny/data` ב-Linux desktop.
- התקנה ניסיונית קודמת ב-`~/.local/share/Penny` מעבירה רק את קבצי האפליקציה; `data/` לא נגעת.

**בדיקת הקובץ (Windows):**

<div dir="ltr">

```powershell
Get-FileHash .\Penny-Installer-win32-x64.exe -Algorithm SHA256
```

</div>

משווים את התוצאה לשורה המתאימה ב-`SHA256SUMS.txt` שבדף `installer-v1` (חתום ב-`SHA256SUMS.txt.sig`). ב-Linux משתמשים ב-`sha256sum`.

**עדכונים והסרה:**

- העדכון העצמי מוריד רק רכיבים שהשתנו, מאמת כל קובץ, שומר גרסה חדשה כ-pending ומפעיל אותה רק אחרי
  שהמעטפת מדווחת `ready`. כשל לפני זה מחזיר את הקודמת; אם הסכימה במסד השתנתה (`dbSchema.max`)
  אין rollback אוטומטי, ואם הגיבוי שלפני המיגרציה נכשל האפליקציה לא עולה והגרסה הקודמת נשארת.
- הסרה: Settings → Apps → Penny → Uninstall או `penny-launcher.exe --uninstall` ב-Windows;
  `~/.local/lib/penny/penny-launcher --uninstall` או פריט **Uninstall Penny** ב-Linux. הנתונים נשמרים
  אלא אם מעבירים `--delete-data` **וגם** `--yes`; `--silent` לבדו לא גורר מחיקת נתונים. ההסרה מאמתת
  את סימן הבעלות, דוחה קישורים סימבוליים/חפיפה בין התקנה לנתונים, עוצרת תהליכים בבעלות Penny ולפני
  מחיקה, ומשמרת קבצים לא מזוהים. מיקום `--install-dir` מותאם נשמר ומוסר ממנו ולא ממיקום ברירת המחדל.
- דוחות התקנה שקטה נכתבים ל-`%TEMP%\Penny-installer.log` וקודי היציאה: 0 הצלחה, 1 שגיאה, 2 ביטול.

## ‏Docker

<div dir="ltr">

```bash
# macOS / Linux
curl -fsSL https://raw.githubusercontent.com/Sergey-Bar/Penny/main/install-docker.sh | bash
```

```powershell
# Windows (PowerShell)
irm https://raw.githubusercontent.com/Sergey-Bar/Penny/main/install-docker.ps1 | iex
```

</div>

‏Penny נפתחת ב-`http://127.0.0.1:41234`. לעדכון מריצים את אותה פקודה. קובצי ייבוא מניחים בתיקייה `imports/`.

## קוד מקור

<div dir="ltr">

```bash
git clone https://github.com/Sergey-Bar/Penny.git
cd Penny
npm install
npm run setup
```

</div>

‏`npm run setup` בונה את האפליקציה, מתקין שירות שעולה עם המחשב ופותח את `http://penny.localhost:41234`.

| הפקודה                   | מה היא עושה                        |
| ------------------------ | ---------------------------------- |
| `npm run service:status` | האם השירות רץ                      |
| `npm run service:reload` | בנייה מחדש והפעלה                  |
| `npm run service:logs`   | צפייה בלוגים                       |
| `npm run uninstall`      | הסרת השירות. התיקייה `data/` נשמרת |

## איפה הנתונים

- **אפליקציית שולחן עבודה:** `%APPDATA%\Penny\data` ב-Windows ו-`~/.local/share/Penny/data` ב-Linux.
- ‏**Docker:** ב-volume בשם `penny-data`.
- **קוד מקור:** `data/`, או `PENNY_DATA_DIR` אם הגדרתם.

גיבוי מוצפן: ב-Docker ובקוד המקור **הגדרות ← נתונים ← גיבוי ושחזור מלא**. באפליקציית שולחן העבודה יוצרים אותו בעמוד **נתונים**, והוא נשמר על אותו דיסק, ולכן כדאי להוריד ולשמור עותק במקום אחר.

## תקלות נפוצות

| מה קורה                      | מה עושים                                                     |
| ---------------------------- | ------------------------------------------------------------ |
| הפורט 41234 תפוס             | `netstat -ano \| findstr :41234` ועוצרים את התהליך שתפס אותו |
| `penny.localhost` לא נפתח    | נכנסים ל-`http://127.0.0.1:41234`                            |
| סנכרון נכשל עם דף Cloudflare | מייבאים את קובץ החודש מהבנק                                  |
| משהו נראה ישן אחרי עדכון     | `Ctrl+F5`                                                    |
| Docker is not running        | מפעילים את Docker Desktop ומריצים שוב                        |

הפירוט הטכני המלא (באנגלית): [install.md](../install.md).

</div>
