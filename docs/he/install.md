<div dir="rtl">

‏[🏠 README](../../README.md) · [📚 מפתח התיעוד](../README.he.md) · [🚀 התקנה](install.md) · [📥 ייבוא](importing.md) · [🔒 פרטיות](privacy.md)

# 🚀 התקנה והפעלה

לסנכרון בנקים, טלגרם, גיבוי אוטומטי וייבוא Excel בוחרים **Docker** או **קוד מקור**. אפליקציית שולחן העבודה (v3) מייבאת כרגע קובצי CSV בלבד.

סנכרון אוטומטי דורש חשבון בנק בלי אימות דו-שלבי (מלבד ONE ZERO).

## אפליקציית שולחן עבודה

אין צורך ב-Node.js או בטרמינל.

| מערכת         | הקובץ ב[גרסה האחרונה](https://github.com/Sergey-Bar/Penny/releases/latest) | בהפעלה הראשונה                                         |
| ------------- | -------------------------------------------------------------------------- | ------------------------------------------------------ |
| Windows 10/11 | `Penny-<version>-installer-win32-x64.exe`                                  | אם SmartScreen מזהיר: **More info** ואז **Run anyway** |
| Linux x64     | `Penny-<version>-installer-linux-x64.tar.gz`                               | מחלצים ומריצים `./penny-installer`                     |
| macOS         | `Penny-<version>-installer-darwin-<arch>.tar.gz`                           | **טרם אומת.** עדיף Docker או קוד מקור                  |

**בדיקת הקובץ (Windows):**

<div dir="ltr">

```powershell
Get-FileHash .\Penny-<version>-installer-win32-x64.exe -Algorithm SHA256
```

</div>

משווים את התוצאה לשורה המתאימה ב-`SHA256SUMS.txt`. ב-macOS ובלינוקס משתמשים ב-`sha256sum`.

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

- **אפליקציית שולחן עבודה:** `%APPDATA%\Penny\data` ב-Windows, `~/Library/Application Support/Penny/data` ב-Mac, ו-`~/.local/share/Penny/data` בלינוקס.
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
