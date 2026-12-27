<div dir="rtl">

<div align="center">

<img src="../website/assets/og-he.png" width="70%" alt="Penny">

</div>

# תיעוד Penny

חזרה ל-[README](../README.md) ([English](../README.en.md)) · [English](README.md)

התיעוד הטכני באנגלית. מדריכי ההתקנה, הייבוא והפרטיות, המפתח הזה, ה-README, ‏CONTRIBUTING, ‏ROADMAP ותחזית האפיקים קיימים גם בעברית.

## שימוש ב-Penny

**מדריכים בעברית:** [🚀 התקנה](he/install.md) · [📥 ייבוא](he/importing.md) · [🔒 פרטיות](he/privacy.md)

| עמוד                                       | מה יש בו                                                             |
| ------------------------------------------ | -------------------------------------------------------------------- |
| [install.md](install.md)                   | אפליקציית דסקטופ, Docker, הרצה מהמקור, גיבויים, הסרה ופתרון בעיות    |
| [features.md](features.md)                 | כל מה ש-Penny עושה, בפירוט                                           |
| [BENEFITS.md](BENEFITS.md)                 | לשונית ההטבות, קטלוג השותפים המשותף וכללי ההתאמה המקומיים            |
| [importing.md](importing.md)               | ייבוא קבצי Excel ו-CSV מהבנק                                         |
| [pension-report.md](pension-report.md)     | דוח הפנסיה                                                           |
| [property-data.md](property-data.md)       | נתוני נדל"ן                                                          |
| [mcp.md](mcp.md)                           | חיבור סוכן AI: קריאה כברירת מחדל, טיוטות באישור                      |
| [remote-access.md](remote-access.md)       | גישה ל-Penny מחוץ לרשת הביתית (Tailscale Serve או Cloudflare Access) |
| [self-host-remote.md](self-host-remote.md) | מארח Linux תמידי, LUKS, Tailscale Serve, גיבויים ותרגולי שחזור       |
| [security.md](security.md)                 | מה נשמר, מה יוצא מהמחשב ואיך זה מוגן                                 |

## תרומה ותפעול

| עמוד                                           | מה יש בו                                                       |
| ---------------------------------------------- | -------------------------------------------------------------- |
| [../CONTRIBUTING.md](../CONTRIBUTING.md)       | איך שולחים PR ומה ה-CI בודק ([English](../CONTRIBUTING.en.md)) |
| [testing.md](testing.md)                       | חמש שכבות הבדיקה ואיך מריצים אותן                              |
| [backend-operations.md](backend-operations.md) | Runbook: עבודות רקע, שלמות נתונים, גיבויים ו-Rollout           |
| [pip-operations.md](pip-operations.md)         | Runbook ל-Pip, סוכן משק הבית                                   |
| [../SECURITY.md](../SECURITY.md)               | דיווח על פרצה ומדיניות האבטחה של הפרויקט                       |
| [../CHANGELOG.md](../CHANGELOG.md)             | מה השתנה בכל גרסה                                              |
| [../ROADMAP.md](../ROADMAP.md)                 | מפת הדרכים של הקהילה, באנגלית                                  |
| [../ROADMAP.he.md](../ROADMAP.he.md)           | מפת הדרכים בעברית                                              |
| [roadmap/](roadmap/)                           | מערכת Issues ו-Projects, ספר התורם ומשימות התחלה               |

## תוכנית v3.0

| עמוד                                             | מה יש בו                                                                   |
| ------------------------------------------------ | -------------------------------------------------------------------------- |
| [v3/status.md](v3/status.md)                     | מצב המימוש, שערים ירוקים, שערים פתוחים וחסמים חיצוניים                     |
| [v3/fresh-install.md](v3/fresh-install.md)       | התקנה חדשה על PostgreSQL, לקוח PWA והחלטת אי-שדרוג                         |
| [v3/phase-0.md](v3/phase-0.md)                   | שער שלב 0: החלטות, מלאי, מודל איומים, אשף שדרוג ובעלות                     |
| [v3/phase-1.md](v3/phase-1.md)                   | מצב שלב 1 והעבודה שנותרה לפני השער                                         |
| [v3/inventory.md](v3/inventory.md)               | משטח v2.2 הקפוא: 130 מיגרציות, כל טבלה, API ומסך                           |
| [v3/threat-model.md](v3/threat-model.md)         | נכסים, גבולות אמון, STRIDE ואיומי מיגרציה וסנכרון                          |
| [v3/upgrade-wizard.md](v3/upgrade-wizard.md)     | מצבי שדרוג, מסכים, נוסח, נגישות וקריטריוני קבלה                            |
| [v3/reference-review.md](v3/reference-review.md) | רישום clean-room של דפוסים שאומצו, נשקלו או נדחו                           |
| [v3/team-plan.md](v3/team-plan.md)               | תפקידים, בעלי שלבים, RACI והרשאות החלטה                                    |
| [v3/packages.md](v3/packages.md)                 | חבילות משותפות לכסף, תאריכים, FX וחוזי API וסנכרון                         |
| [v3/control-tower.md](v3/control-tower.md)       | מגדל השליטה, תצוגות שמורות, פעולות מרובות וטוקנים                          |
| [v3/postgres.md](v3/postgres.md)                 | בסיס PostgreSQL, RLS, ETL, אימות ופקודות                                   |
| [v3/core-server.md](v3/core-server.md)           | Core Server, סודות, גיבויים וגבולות                                        |
| [v3/upgrade-service.md](v3/upgrade-service.md)   | שירות השדרוג, התקדמות, טוקן וחזרה                                          |
| [v3/sync.md](v3/sync.md)                         | טוקני מכשיר, סנכרון בסמכות השרת ומדיניות קונפליקט                          |
| [v3/final-release.md](v3/final-release.md)       | היקף v3.0.0-v3.0.5, שערים, שדרוג, rollback, מדיניות patch ופריטים חיצוניים |

## עיצוב ומחקר

למתחזקים ולסקרנים. אלה הערות עבודה וייתכן שיפגרו אחרי הקוד.

| עמוד                                                 | מה יש בו                                                    |
| ---------------------------------------------------- | ----------------------------------------------------------- |
| [adr/](adr)                                          | רשומות החלטות ארכיטקטורה                                    |
| [strategy/](strategy)                                | כיוון המוצר, מחקר שוק ורישום פערים                          |
| [data-sources-research.md](data-sources-research.md) | אפשרויות לנתונים טריים בלי סקרייפינג                        |
| [std.md](std.md)                                     | תיעוד בדיקות מערכת (נוצר אוטומטית)                          |
| [usability-test.he.md](usability-test.he.md)         | תסריט בדיקת שמישות (עברית, [English](usability-test.en.md)) |

</div>
