# משרות הנדסת חשמל בישראל (גרסה חדשה)

אתר סטטי + סורק אוטומטי. הכל רץ בחינם על GitHub (Actions לסריקה, Pages לאירוח). אין שרת, אין מסד נתונים, אין סיסמאות.

## איך זה בנוי

| חלק | מה הוא עושה |
|---|---|
| `scraper/run.mjs` | סורק את כל ~170 החברות (6 במקביל), ממזג עם המצב הקודם, מסווג ומייצא קבצי JSON |
| `scraper/lib/` | המתאמים לאתרי הקריירה (Workday, Comeet, Greenhouse, Lever, Ashby, SmartRecruiters, Oracle, Eightfold ועוד) והסיווג לפי ניסיון ותאריך. נלקחו מהאתר הקודם ותוקנו |
| `scraper/lib/comeet-public.mjs` | חדש: קורא את דפי Comeet הציבוריים. החליף 47 חיבורים שהיו שבורים |
| `scraper/data/` | רשימת החברות (`companies.json`) והגדרות החיבור (`connections.json`) |
| `site/` | האתר עצמו: HTML, CSS ו-JS פשוטים, בלי ספריות חיצוניות |
| `.github/workflows/scan.yml` | סריקה כל 10 דקות, שמירת מצב בענף `data`, ופרסום ל-GitHub Pages |

## הפעלה ראשונה (פעם אחת, כ-5 דקות)

1. צור ב-GitHub מאגר **ציבורי** חדש (ציבורי = דקות Actions ו-Pages ללא הגבלה וללא תשלום).
2. העלה אליו את תוכן התיקייה הזו לענף `main`.
3. ב-Settings → Pages: תחת Source בחר **GitHub Actions**.
4. ב-Settings → Actions → General: ודא ש-Actions מופעל.
5. ב-Actions → scan-and-publish → **Run workflow**. אחרי כ-3 דקות האתר עולה בכתובת `https://<שם-משתמש>.github.io/<שם-מאגר>/`.

מכאן הכל אוטומטי. GitHub עלול לעכב ריצות מתוזמנות בכמה דקות בשעות עומס, כך שבפועל הסריקה היא כל 10-20 דקות.

**חשוב:** GitHub משבית ריצות מתוזמנות במאגר ציבורי אחרי 60 יום בלי פעילות. אם זה קורה תקבל מייל, ומספיק ללחוץ "Enable workflow" בלשונית Actions.

## הרצה מקומית

```
npm ci
npm test
node scraper/run.mjs --state state --site site
cd site && python3 -m http.server 8000
```

## הוספת חברה

הוסף שורה ל-`scraper/data/companies.json` עם `type: "discover"` וכתובת עמוד הקריירה. הסורק מזהה לבד את מערכת הגיוס (Workday, Comeet, Greenhouse וכו'). אם החברה משתמשת ב-Comeet, אפשר להגדיר ב-`connections.json`:
`{"kind": "comeet-public", "board": "https://www.comeet.com/jobs/<slug>/<uid>"}`.
אחרי השינוי הרץ `npm test` ואת הסורק עם `--only <id>`.

## אבטחה

- האתר סטטי לגמרי: אין שרת, אין התחברות, אין מסד נתונים, אין סודות. אין מה לפרוץ אליו.
- מדיניות CSP מחמירה: רק קוד מהאתר עצמו, בלי סקריפטים חיצוניים, בלי טפסים.
- כל טקסט מהחברות מוכנס לדף כטקסט בלבד (`textContent`), כך שקוד זדוני באתר של חברה לא יכול לרוץ אצל המשתמשים. קישורים מאושרים רק אם הם http/https.
- ה-Workflow רץ עם הרשאות מינימליות, כל Action נעול ל-commit מסוים (SHA), ותלויות npm נעולות ב-`package-lock.json` ומותקנות בלי הרצת סקריפטים.
- הסורק מזדהה בכנות, מכבד חסימות (403) והגבלות קצב (429) ולא מנסה לעקוף אותן. חברה שחוסמת נשארת עם המשרות הקודמות שלה עד 14 יום, ומסומנת בעמוד מצב החיבורים.
