---
description: העלאה לסביבת production
---

# תהליך העלאה לייצור (Deployment)

## ⚡ העלאה מहירה ל-Netlify

> [!IMPORTANT]
> **כאשר המשתמש מבקש "להעלות לאוויר" או "לעשות deployment":**
> תמיד תן לו את הפקודה המשולבת הזו **בשורה אחת** להעתקה והרצה:

### פקודת העלאה (להעתקה):

```powershell
git add .; git commit -m "תיאור השינוי"; git push origin main
```

**החלף את "תיאור השינוי"** בתיאור קצר של מה ששונה.

הפרויקט מתארח ב-**Netlify** שמתעדכן אוטומטית מ-Git - **Netlify יעשה את השאר!**

---

## 🔁 כפתור הפרסום בעמוד הניהול

גולשים רואים כל שמירה מיד. גוגל וכלי ה-AI רואים אותה רק אחרי בנייה. בסיום העריכה לוחצים פעם אחת על "סיימתי, לפרסם", ו-`netlify/functions/publish.mjs` מבקשת בנייה אחת.

- רק מי שמחובר לעורך יכול לפרסם. אם לא השתנה תוכן, אין בנייה.
- כל פריסה מוצלחת לאתר החי עולה קרדיטים, וכשהם נגמרים Netlify משהה את האתר. לכן לא מפרסמים אחרי כל שמירה.
- הפעלה: יוצרים Build hook לענף `main` ושומרים את כתובתו במשתנה `BUILD_HOOK_URL`, סודי, ל-Functions ול-Production בלבד, ואז פורסים מחדש.
- הכתובת סודית. הריפו ציבורי, ואסור לכתוב אותה בו.

---

## 📋 תהליך מפורט

### 1. בדוק מה השתנה
```powershell
git status
```

### 2. הוסף את כל השינויים
```powershell
git add .
```

### 3. צור commit עם הודעה
```powershell
git commit -m "תיאור השינוי שלך"
```

### 4. העלה ל-GitHub
```powershell
git push origin main
```

### 5. המתן ל-Netlify (1-2 דקות)
Netlify **אוטומטית**:
- ✅ מזהה את ה-push
- ✅ מריץ `npm run build`
- ✅ מעלה את `dist/` לאוויר
- ✅ מעדכן את https://hadas-toda.co.il

---

## 🧪 אימות לפני העלאה (אופציונלי)

אם רוצה לבדוק **לפני** להעלות:

```powershell
npm run build; npm run preview
```

פתח: http://localhost:4173

**בדוק:**
- ✅ העמוד נראה טוב
- ✅ אין שגיאות
- ✅ הכל עובד

---

## 📊 בדיקת סטטוס Deploy

### באתר Netlify:
1. כנס ל-Netlify Dashboard
2. לחץ על "Deploys"
3. תראה:
   - 🟢 **Published** - האתר עלה בהצלחה
   - 🟡 **Building** - בתהליך build
   - 🔴 **Failed** - יש שגיאה (בדוק logs)

### ב-Git:
```powershell
git log --oneline -5
```
תראה את ה-commits האחרונים

---

## ⏱️ זמנים צפויים

| שלב | זמן |
|-----|-----|
| `git push` | מיידי (~2 שניות) |
| Netlify build | 30-60 שניות |
| פרסום חי | 1-2 דקות **סה"כ** |

---

## 🔧 Troubleshooting

### Build נכשל ב-Netlify
1. בדוק את ה-logs ב-Netlify Dashboard
2. נסה לבנות מקומית:
   ```powershell
   npm run build
   ```
3. אם יש שגיאה - תקן ו-commit שוב

### Git push נכשל
```powershell
# אם יש conflict - pull קודם
git pull origin main

# פתור conflicts ואז
git push origin main
```

### אתר לא מתעדכן
- ✅ ודא ש-commit הגיע ל-GitHub
- ✅ בדוק ב-Netlify שה-deploy רץ
- ✅ נקה cache בדפדפן (Ctrl+Shift+R)

---

## ✅ Checklist לפני העלאה

- [ ] `git status` - בדקת מה משתנה
- [ ] `npm run build` עובד מקומית (אופציונלי)
- [ ] ההודעה ב-commit ברורה
- [ ] לא מעלה קבצים רגישים (.env וכו')

---

## 💡 טיפים

### Commit Messages טובים:
```powershell
git commit -m "הוספת skill של בדיקת נגישות"
git commit -m "תיקון ניגודיות בעמוד Contact"
git commit -m "עדכון תוכן blog על ADHD"
```

### העלאה מהירה של הכל:
```powershell
git add .; git commit -m "עדכון"; git push
```

### ביטול commit אחרון (אם טעית):
```powershell
git reset --soft HEAD~1
```

---

## 🎯 סיכום

**העלאה רגילה:**
```powershell
git add .; git commit -m "עדכון אתר"; git push origin main
```

**זמן עד שהאתר חי:** ~1-2 דקות

**לינק לבדיקה:** https://hadas-toda.co.il
