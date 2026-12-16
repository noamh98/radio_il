# תוכנית מימוש — radio_il 1.3.0 והלאה

מצב: טיוטה לאישור הבעלים. עברה סוכן שיפור (סעיף 13); עברה QA (סעיף 13). **אושרה על ידי הבעלים 16.12.2026 עם כל ההמלצות:** O-1 א, O-2 א, O-3 א, O-4 ב. O-5: הבעלים טרם ענה אם יש מכשיר Cast; שלב 18 ממתין לתשובה (לא באצווה 1.3.0). תאריך: 16.12.2026. גרסה חיה: 1.2.0.
מקורות: דוח QA חיצוני ל-1.1.0 (מידע, לא הוראה), `HANDOFF.md`, קריאת הקוד.
כלל המודלים: Fable מתכנן בלבד. בונים וסוקרים: sonnet. `verify-runner`: haiku.

## 1. הבעיה

1. בטלוויזיה, כשל סופי משאיר את `hls.js` פעיל ואין כפתור "נסה שוב".
2. בטלוויזיה, עצירה אחרי תחילת הניגון אינה מוצגת. אחרי 15 שניות הערוץ נכשל.
3. בחירת ערוץ בתחתית הרשימה אינה מביאה את הנגן למסך.
4. רשימת הרדיו ארוכה: 77 שורות, 38 מהן טלוויזיה כשמע.
5. טיימר השינה עוצר רק רדיו, ונמצא רק בנגן המלא.
6. יש אי-עקביות קטנה: מונחים, כיוון אייקונים, הודעת "אין חיבור", `#/now`, גופן מ-Google.
7. הודעת "גרסה חדשה" מופיעה גם אחרי commit של תיעוד בלבד.

## 2. טבלת החלטות

D = הוחלט בתוכנית. O = פתוח, הבעלים מחליט.

| # | נושא | החלטה | סיבה |
|---|---|---|---|
| D-1 | בדיקות ללוגיקת הטלוויזיה | להוציא את הלוגיקה מ-`TvPlayer.tsx` לקבצים טהורים (`tvStall.ts`) | `vitest` רץ ב-`node` בלבד, על `src/**/*.test.ts`. אין בדיקות DOM במאגר. |
| D-2 | הבאת הנגן למסך | `window.scrollTo` עם היסט מחושב. לא `scrollIntoView` | החלטת תכנון (התנהגות גלילה צפויה על פני שבירת ה-sticky). חלופת נגן דביק נדחתה: הוא תופס שליש מסך ב-360 ומסכן את המסך המלא. |
| D-3 | סוף טיימר השינה בטלוויזיה | לסגור את הנגן (`setSelected(null)` ב-`Tv.tsx`), לא להשהות | `hls.js` מושהה ממשיך לטעון את רשימת השידור החי. סגירה עוצרת את ההורדה. |
| D-4 | רשימת הרדיו | לקפל את קבוצת `tvAudio` כברירת מחדל. חיפוש פותח אותה | שורת סינון נדחתה: עוד שורת ממשק, אותה תועלת. |
| D-5 | קיצורי דרך ב-manifest | רק יעדים קבועים. לא מועדפי המשתמש | ה-manifest נבנה בזמן build. אין API שמעדכן `shortcuts` מ-`localStorage`. |
| D-6 | Heebo | חבילת `@fontsource-variable/heebo` (רישיון OFL, קובץ אחד לכל תת-קבוצה `hebrew`/`latin`). אם ה-precache חורג מ-150KB: `@fontsource/heebo` 400/500/700 | אין בקשה ל-Google. הגופן נשמר ב-precache. |
| D-7 | חלון צף | כפתור רק אם `document.pictureInPictureEnabled`. שגיאה נתפסת בשקט | בלי תמיכה אין שינוי בממשק. |
| D-8 | ביטול בדיקה באמצע | `AbortSignal` ב-`probe.ts` בלבד | `audioRendition.ts` משותף למנוע (אזור סכנה) ויש לו מגבלת 5 שניות משלו. |
| D-9 | פרסום האצווה | דחיפה אחת ל-`main` בסוף שלב 13 | הודעת "גרסה חדשה" אחת בלבד. |
| D-10 | דיווח `Access-Control-Allow-Origin` (הצעת ה-QA ל-Cast) | נדחה כפי שנכתב | הדפדפן אינו חושף את הכותרת הזאת ל-JavaScript. השדה `cors=` כבר קיים בדוח (`summary.ts`). |
| O-1 | תוכן הקיצורים | א. "התחנה האחרונה" + "טלוויזיה". ב. 4 תחנות קבועות | **א**. מתאים לכל שינוי במועדפים. |
| O-2 | שורת "האזנת לאחרונה" | א. עד 4 תחנות שאינן במועדפים. ב. לוותר | **א**. המועדפים כבר נותנים הקשה אחת; השורה משלימה רק את השאר. |
| O-3 | כיוון "הקודם/הבא" | א. כמו Android: שורה `dir="ltr"`, "הבא" מימין ופונה ימינה. ב. להשאיר RTL | **א**, אחרי שהבעלים משווה להתראה בטלפון. |
| O-4 | לוגואים אמיתיים | א. קבצים ב-`public/logos`. ב. תמונה מחוללת (צבע + קיצור) למסך הנעילה | **ב**. המאגר והאתר ציבוריים; לוגו הוא סימן מסחרי. "שימוש אישי" אינו מכסה הפצה ציבורית. |
| O-5 | Cast | יש לבעלים Chromecast או Google TV? | אם אין: לוותר. אם יש: שלב 18. |

## 3. מצב נוכחי (נקרא בקוד)

| נושא | קובץ · סמל | מה יש |
|---|---|---|
| 1.2.0 הושלם | `audioRendition.ts` · `resolveAudioRendition`; `dataCost.ts`; `useMeteredConnection.ts` | מסלול שמע נפרד, עלות נתונים והודעת סלולר. הצעות QA 1, 2, 5 סגורות. חסרה הוכחה בטלפון. |
| כשל טלוויזיה | `TvPlayer.tsx` · `fail` | בשידור האחרון: `setStatus('failed')` בלבד. `hls.destroy()` רץ רק בניקוי ה-effect. |
| עצירה | `TvPlayer.tsx` · `stallCheck`, `TV_STALL_LIMIT_MS` | `setInterval` של 5 שניות. אין מאזין `waiting`. השכבה "טוען…" רק ב-`status === 'loading'`. |
| בחירת ערוץ | `Tv.tsx` · `setSelected`; `UpdateBanner.tsx` | רק מסגרת השורה משתנה. רק העיגול (44px) מנגן; ברדיו כל השורה מנגנת. `UpdateBanner` הוא `sticky top-0`: היסט קבוע יסתיר את ראש הנגן. |
| טיימר שינה | `SleepTimerButton.tsx` · `sleepTimer`, `onEnd` | המופע ברמת המודול (שורה 6), כבר משותף לכל המסכים. `onEnd` קורא רק ל-`getEngine().pause()`. מוצג רק ב-`NowPlaying.tsx`. |
| רשימת הרדיו | `Home.tsx` · `sections`; `stations.schema.ts` · `radioGroupOrder`, `groupLabels.tvAudio` | כל הקבוצות פתוחות תמיד. |
| תחנה אחרונה | `prefs.ts` · `Prefs.lastStationId`, `parsePrefs`, `set`; `Home.tsx` · `RestoredMiniPlayer` | תחנה אחת בלבד. `set` משווה רק `favorites` ו-`lastStationId` ויוצא אם אין שינוי. `NowPlaying.tsx:30` מציג "לא נבחרה תחנה" וקישור לרשימה כשאין תחנה במנוע. אין כפתור ניגון במצב הזה. |
| מונחים | `PlayButton.tsx` (`עצור את`) מול `TvPlayer.tsx` (`השהיה`) | שני מונחים לאותה פעולה. |
| אייקונים | `icons.tsx` · `NextIcon`, `PrevIcon` | "הבא" פונה שמאלה (היגיון RTL). |
| לא מקוון | `Home.tsx` · `useOnline` + `Alert`; `check-pwa.cjs` | רק בדף הבית. `check-pwa.cjs` דורש שהטקסט יופיע פעם אחת בדיוק. |
| גופן | `index.html` (3 קישורים ל-Google), `vite.config.ts` · `CSP`, `globPatterns`; `check-pwa.cjs` | `globPatterns` אינו כולל `woff2`. `check-pwa.cjs` סופר כל בקשה חיצונית (גם Google Fonts) כ"בקשת שידור". |
| manifest | `vite.config.ts` · `VitePWA.manifest` | אין `shortcuts`. |
| פרסום | `.github/workflows/deploy.yml` · `on.push` | אין `paths-ignore`. |
| בדיקת שידורים | `Diagnostics.tsx` · `run`, `cancelled`; `probe.ts` · `probeStream` | הביטול נבדק רק בין בדיקות. `probeStream` אינו מקבל אות ביטול. |
| Media Session בטלוויזיה | `mediaSession.ts` · `claimMediaSession` | `play/pause/stop` בלבד. `nexttrack/previoustrack` מבוטלים. `artwork: []`. |

## 4. שלבים

כל שלב הוא commit אחד. כל שלב עובר `npm run verify`.

### אצווה 1.3.0

| # | שלב | תוצר | תלוי ב- |
|---|---|---|---|
| 1 | כשל טלוויזיה | `src/components/tvRetry.ts` טהור. בכשל סופי: `clearInterval(stallCheck)`, `clearTimeout(timer)`, `hls.destroy()` ו-`hlsRef.current = null`, `claim.setPlaying(false)`, ניקוי `src`. הניקוי של ה-effect נשאר אידמפוטנטי. כפתור "נסה שוב" ב-`Alert` (מונה `attempt` בתלויות ה-effect, `streamIndex` חוזר ל-0) | — |
| 2 | עצירה בטלוויזיה | `tvStall.ts`: פונקציה טהורה `stallStep`. ספינר על `waiting` אחרי התחלה. קפיצה אחת ל-`hls.liveSyncPosition` (אם אין: `startLoad()`) אחרי 8 שניות. כשל אחרי 15 שניות. פער טיימר גדול (דף ברקע) מאפס את המדידה. השהיה בזמן הספינר מסירה אותו | 1 |
| 3 | בחירת ערוץ | `Tv.tsx` עוטף את `TvPlayer` ב-`div ref` (לא נוגע ב-`TvPlayer.tsx`). `tvScroll.ts` · `scrollTopFor(rectTop, scrollY, stickyHeight)`: ההיסט = גובה האלמנטים ה-sticky העליונים, נמדד בזמן הלחיצה ב-`Tv.tsx` (סריקת `getComputedStyle(el).position === 'sticky'` עם `top: 0`, בלי לגעת ב-`UpdateBanner.tsx`). אם הנגן כבר גלוי ואינו מוסתר: מחזיר `scrollY` (אין גלילה). `behavior` לפי `prefers-reduced-motion`. כל השורה מנגנת. נגיעה שנייה באותו ערוץ אינה טוענת מחדש. בשורה הפעילה: "מנגן עכשיו" בצבע `live`. ברשת סלולרית: `Alert` אחד מעל הנגן (`useMeteredConnection`) | — |
| 4 | תיקונים קטנים | מונח "השהיה/הפעלה" ב-`PlayButton` (`playButtonLabel.ts`). כיוון אייקונים לפי O-3 (ברירת מחדל: אפשרות א; אחרי ההשוואה בטלפון אפשר לבטל ב-commit אחד). `OfflineNotice` ב-`App.tsx` לכל המסכים; ה-`Alert` ב-`Home.tsx` נמחק באותו commit. `#/now` מציג את התחנה האחרונה בהשהיה (`lastStationFor` ב-`prefs.ts`). במצב הזה נוסף כפתור ניגון שקורא ל-`engine.play(lastStation)` | — |
| 5 | Heebo מקומי | `@fontsource-variable/heebo` (קובץ אחד לכל תת-קבוצה; אם חורג מ-150KB: `@fontsource/heebo` 400/500/700). `woff2` ב-`globPatterns`. CSP: `font-src 'self' data:` (Vite מטמיע קבצים מתחת ל-4KB כ-`data:`); `https://fonts.googleapis.com` יוצא מ-`style-src`. שם המשפחה משתנה ("Heebo Variable"), ולכן `--font-sans` ב-`index.css` משתנה איתו. `index.html` בלי 3 הקישורים. `check-pwa.cjs` מסנן מארחי גופנים מספירת "בקשות שידור" ובודק שאין בקשה אליהם | — |
| 6 | פרסום רק לשינוי באפליקציה | `paths-ignore` ב-`deploy.yml`: `docs/**`, `**/*.md`, `.claude/**` | — |
| 7 | ביטול בדיקה | `export waitForPlayback(el, onFatal, signal)`. `probeStream(…, signal)` בודק `signal.aborted` לפני ה-`fetch` הראשון ומחזיר `{cancelled: true}` (טיפוס איחוד `ProbeResult | ProbeCancelled` שמוגדר ב-`probe.ts`; `summary.ts` לא משתנה). בקשת כותרות שכבר יצאה (עד 8 שניות) אינה מבוטלת. `Diagnostics.tsx` אינו מוסיף תוצאה מבוטלת לדוח. יציאה מהדף או "עצור" מבטלים את הבדיקה הנוכחית | — |
| 8 | טיימר שינה בכל מקום | `sleepTimerStore.ts` טהור: `createSleepTimerStore(deps)`, `onEnd` מוזרק, `onSleepEnd` למאזינים. המופע היחיד ב-`sleepTimerInstance.ts` (מחבר `getEngine().pause()`). ל-`SleepTimerButton` פרמטר אופציונלי `compact`; ברירת המחדל לא משתנה, ולכן `NowPlaying.tsx` לא משתנה. כפתור קומפקטי ב-`MiniPlayer`. כפתור מתחת לנגן הטלוויזיה. סוף הטיימר סוגר את הטלוויזיה (D-3). הרשימה נפתחת מעל הכפתור | 3 |
| 9 | קיפול "טלוויזיה כשמע" | כותרת הקבוצה היא כפתור `aria-expanded`. סגורה כברירת מחדל. חיפוש פותח | 4 |
| 10 | קיצורי manifest | `shortcuts` לפי O-1: `./#/now`, `./#/tv`. `check-pwa.cjs` בודק שהם בתוך `scope` | 4, 5 |
| 11 | "האזנת לאחרונה" (O-2) | `Prefs.recent` (עד 5, בלי מפתח חדש: שדה חסר = רשימה ריקה). `setLastStation` מוסיף ל-`recent`. בדיקת השוויון ב-`set` כוללת `recent`. `parsePrefs` מסנן מזהים לא מוכרים. שורה מעל המועדפים, בלי תחנות מועדפות | 4, 9 |
| 12 | חלון צף | `tvPip.ts` · `canPip`. `PipIcon`, כפתור "חלון צף", `requestPictureInPicture()`. בניקוי: `exitPictureInPicture()` | 2, 4 |
| 13 | שחרור 1.3.0 | `package.json` → 1.3.0, מסמכים (סעיף 10), דחיפה אחת ל-`main` | 1–12 |

### אחר כך

| # | גרסה | שלב | צעד ראשון |
|---|---|---|---|
| 14 | 1.4.0 | "המשך כשמע": כפתור ב-`TvPlayer` שמנגן את `<tv-id>-audio` במנוע וסוגר את הווידאו | עיצוב מחדש של הצעת QA 6: אי אפשר להציג הצעה כשהדף ברקע. |
| 15 | 1.4.0 | Media Session לטלוויזיה: `nexttrack/previoustrack` בין ערוצים. השהיה מעל 60 שניות: `stopLoad()`; הפעלה: `startLoad(-1)` | להרחיב את `claimMediaSession` בפרמטר `handlers` קיים. |
| 16 | 1.4.0 | תמונה מחוללת למסך הנעילה (O-4 ב): canvas → `data:` עם צבע וקיצור התחנה | ה-CSP כבר מתיר `img-src data:`. הוכחה רק בטלפון. |
| 17 | 1.5.0 | מונה MB יומי לטלוויזיה ולטלוויזיה כשמע, מ-`FRAG_LOADED` (בייטים אמיתיים) | לרדיו רגיל אין ספירת בייטים ב-`<audio>`; יוצג "לא נמדד". |
| 18 | 1.6.0 | Cast (רק אם O-5 = יש מכשיר): Cast Web Sender SDK, `script-src https://www.gstatic.com` | לבדוק ערוץ אחד עם `cors=ok` מול המכשיר של הבעלים. סקריפט של Google נטען רק בדף הטלוויזיה. |
| — | מאוחר | לוגואים אמיתיים | רק אם הבעלים בוחר O-4 א. תקציב: עד 300KB ב-precache. |
| — | מאוחר | "מצב נהיגה" | נדחה כמסך נפרד. כפתורי ההגה (Bluetooth) כבר עובדים דרך Media Session. הבעלים בודק אותם קודם. |
| — | מאוחר | שם תוכנית / שיר | ICY דורש כותרת `Icy-MetaData` (preflight של CORS) וחיבור שני לשידור: לא אפשרי בלי שרת. לוח שידורים: בדיקת `fetch` אחת מהטלפון לכתובת לוח של התאגיד, בדף הבדיקה. |
| — | מאוחר | חיפוש ומועדפים בדף הטלוויזיה; ניגודיות קווי הכרטיסים (`--color-line`) | שינוי טוקן דורש אישור מוקאפ מהבעלים. |

## 5. תזמור ושערים

כלל: שני שלבים אינם נוגעים באותו קובץ באותו גל. כל סוכן עובד ב-worktree משלו. המתזמר משלב commit אחד בכל פעם.
גל א (במקביל): 1, 3, 4, 5, 6, 7. גל ב (במקביל): 2, 8, 9, 10. גל ג (במקביל): 11, 12. גל ד: 13.

| # | סוכן · מודל | קבצים בבעלות בלעדית | שער חוסם |
|---|---|---|---|
| 1 | `player-engineer` · sonnet | `src/components/TvPlayer.tsx`, `src/components/tvRetry.ts` + בדיקה | `verify` · צילומי 360/390 של מצב הכשל · `ux-reviewer` |
| 2 | `player-engineer` · sonnet | `TvPlayer.tsx`, `src/components/tvStall.ts` + בדיקה | `verify` · בדיקות `tvStall` נכשלות על הקוד הישן · `ux-reviewer` |
| 3 | `screen-builder` · sonnet | `src/pages/Tv.tsx`, `src/pages/tvScroll.ts` + בדיקה | `verify` · צילומים 360/390 אחרי בחירת הערוץ האחרון, עם `UpdateBanner` גלוי ובלעדיו · `ux-reviewer` |
| 4 | `screen-builder` · sonnet | `PlayButton.tsx`, `playButtonLabel.ts` + בדיקה, `icons.tsx`, `NowPlaying.tsx`, `App.tsx`, `Home.tsx`, `OfflineNotice.tsx` (חדש), `src/state/prefs.ts` + `prefs.test.ts` | `verify` · `check:pwa` · צילומי 4 מסכים במצב לא מקוון · צילום 360 של "הבא" אחרי O-3 · `ux-reviewer` |
| 5 | `screen-builder` · sonnet | `vite.config.ts`, `index.html`, `src/index.css`, `src/main.tsx`, `package.json`, `package-lock.json`, `scripts/check-pwa.cjs` | `verify` · `check:pwa` (אין בקשה ל-`fonts.g*`, הגופן נטען לא מקוון) · צילומים |
| 6 | `screen-builder` · sonnet | `.github/workflows/deploy.yml`, `.claude/skills/radio-il-release/SKILL.md` | `verify` · קריאת ה-YAML על ידי סוקר |
| 7 | `player-engineer` · sonnet | `src/diagnostics/probe.ts`, `src/pages/Diagnostics.tsx`, `probe.test.ts` | `verify` · הבדיקה נכשלת על הקוד הישן |
| 8 | `screen-builder` · sonnet | `src/player/sleepTimerStore.ts` + בדיקה, `src/player/sleepTimerInstance.ts`, `SleepTimerButton.tsx`, `MiniPlayer.tsx`, `Tv.tsx` | `verify` · צילומים (מיני, טלוויזיה, רשימה פתוחה ב-360x780) · ב-360: שם התחנה במיני לפחות 90px, כפתור טיימר 44px, כפתור ניגון 52px · `ux-reviewer` |
| 9 | `screen-builder` · sonnet | `Home.tsx`, `src/state/sections.ts` + בדיקה | `verify` · צילומים סגור/פתוח/חיפוש · `ux-reviewer` |
| 10 | `screen-builder` · sonnet | `vite.config.ts`, `scripts/check-pwa.cjs` | `verify` · `check:pwa` |
| 11 | `screen-builder` · sonnet | `src/state/prefs.ts` + בדיקה, `Home.tsx` | `verify` · צילומים · `ux-reviewer` |
| 12 | `player-engineer` · sonnet | `TvPlayer.tsx`, `icons.tsx`, `tvPip.ts` + בדיקה | `verify` · צילום שורת הכפתורים ב-360 (אין גלישה אופקית) · `ux-reviewer` |
| 13 | מתזמר · sonnet; `verify-runner` · haiku | `package.json`, `package-lock.json` (שני שדות `version` בשורש), `HANDOFF.md`, `AGENTS.md`, `ARCHITECTURE.md`, `docs/MAP.md`, `README.md`, `.claude/skills/radio-il-player/SKILL.md` | `verify` + `check:pwa` על ה-HEAD הסופי · `ux-reviewer` על כל האצווה |

שלב 6: `screen-builder` הוא הסוכן הזמין הקרוב ביותר; אין סוכן תשתית. `verify-runner` רק מריץ את השער.

## 6. בדיקות לכתיבה

כל בדיקת רגרסיה חייבת להיכשל על הקוד הישן (stash לתיקון, הרצה חוזרת).

| שלב | קובץ | בדיקות |
|---|---|---|
| 1 | `tvRetry.test.ts` | `nextOnFail moves to the next stream`; `nextOnFail on the last stream asks to destroy and fail`; `a fatal error after the last stream returns action 'fail'`; `retry starts again from the first stream`; `attempt restarts at stream 0` |
| 2 | `tvStall.test.ts` | `no action while the position moves`; `jumps to the live edge once after 8 s without movement`; `fails after 15 s without movement`; `does not jump twice in one stall`; `a paused video never fails`; `a long timer gap resets the measurement`; `a healthy 30 s re-arms the jump`; `a pause while waiting clears the spinner` |
| 3 | `tvScroll.test.ts` | `scrollTopFor subtracts the offset`; `scrollTopFor never returns a negative value`; `no scroll when the player is already in view` |
| 4 | `playButtonLabel.test.ts`, `prefs.test.ts` | `uses השהיה for an active state`; `uses הפעלה for a stopped state`. ל-`#/now`: `lastStationFor returns the saved station when the engine has none`; `lastStationFor returns null for an unknown id` |
| 5 | `scripts/check-pwa.cjs` | שלב חדש: אין בקשה ל-`fonts.googleapis.com` או `fonts.gstatic.com`; `woff2` ברשימת ה-precache; ה-CSP אינו מכיל `fonts.` |
| 7 | `probe.test.ts` | `el` מזויף (`EventTarget` עם `play`/`currentTime`), בלי רשת: `an aborted signal ends waitForPlayback at once`; `an aborted probe reports cancelled before any fetch` |
| 8 | `sleepTimerStore.test.ts` | עם `onEnd` מזויף, בלי `getEngine`: `onSleepEnd calls every listener`; `a removed listener is not called`; `the end calls onEnd once and then the listeners` |
| 9 | `sections.test.ts` | `tvAudio starts collapsed`; `a search query opens every group`; `the count stays visible when collapsed` |
| 10 | `scripts/check-pwa.cjs` | `shortcuts.length === 2` (נכשל על ה-manifest הישן); כל `shortcuts[].url` בתוך `scope`; לכל קיצור `name` |
| 11 | `prefs.test.ts` (גם המאגר, לא רק פונקציות טהורות) | `recent keeps the newest first, at most 5`; `recent drops unknown ids`; `old saved data without recent loads as empty`; `recentToShow leaves out favorites`; `setLastStation adds the station to recent and saves it`; `a change in recent alone notifies and saves`; `toggleFavorite keeps recent` (בדיקת שמירה, לא רגרסיה). לעדכן את 4 הבדיקות הקיימות עם `toEqual` כך שיכללו `recent: []` |
| 12 | `tvPip.test.ts` | `canPip is false without pictureInPictureEnabled`; `canPip is false for the native HLS path without the API` |

שלבים 5 ו-10: הבדיקות ב-`check-pwa.cjs` אינן רצות ב-`verify` ולא ב-CI. שער השלב מריץ `npm run check:pwa` ידנית.

שלבים 6 ו-13: אין קוד אפליקציה. ההוכחה היא `verify` והריצה ב-Actions.

## 7. סיכונים

| סיכון | הפחתה |
|---|---|
| הקפיצה לקצה השידור מחמירה את הגמגום בכאן 11 | קפיצה אחת לכל עצירה. ספים כקבועים. הוכחה רק בטלפון (סעיף 11). ביטול = revert של commit אחד. |
| טיימר מואט ברקע (חלון צף) מכשיל ערוץ תקין | `stallStep` מודד לפי `Date.now()`, ופער גדול מאפס את המדידה. בדיקה בשם. |
| `paths-ignore` חוסם פרסום של commit מעורב | הכלל חל רק כשכל הקבצים ב-commit הם מסמכים. `workflow_dispatch` נשאר. |
| קיצור `#/now` אינו מנגן לבד | Chrome מחליט על ניגון אוטומטי. אם נחסם: התחנה מוצגת בהשהיה, הקשה אחת. לא מבטיחים לבעלים ניגון אוטומטי. |
| Android מעדכן קיצורים באיחור (WebAPK) | לכתוב ב-README: עד יום. אם לא הופיעו: הסרה והתקנה מחדש. |
| חלון צף נסגר במעבר ללשונית הרדיו | צפוי: `Tv.tsx` יורד מהמסך. לכתוב ב-README. |
| שורת הכפתורים בטלוויזיה צפופה ב-360 | `flex-wrap` קיים. צילום 360 הוא שער חוסם בשלב 12. |
| הגופן המקומי מגדיל את ה-precache | תקציב: עד 150KB. `check-pwa.cjs` מדווח את הגודל. |
| הקשה על כל השורה בטלוויזיה מפעילה וידאו בטעות (300–570MB לשעה בסלולר) | שלב 3: `Alert` אחד מעל הנגן ברשת סלולרית (`useMeteredConnection` קיים). |
| שינוי `Prefs` מוחק מועדפים | אותו מפתח `radio-il:prefs:v1`. `parsePrefs` סלחני. בדיקה בשם. מזהי תחנות אינם משתנים. |

## 8. מחוץ לתחום

1. שרת, proxy, עקיפת DRM, אסימון או חסימה גאוגרפית. ערוצים בתשלום.
2. Remote Playback API: לא עובד עם `hls.js` (מקור MSE).
3. מעבר אוטומטי לחלון צף ביציאה מהאפליקציה: לא אומת ב-PWA.
4. אנימציית גלי קול: קישוט, צורכת סוללה.
5. מצב בהיר. שינוי טוקני צבע.
6. שינוי במנוע הרדיו (`engine.ts`) ובבחירת השמע (`audioRendition.ts`, `lowestLevel.ts`).

## 9. השינוי המסוכן ביותר

שלב 2. הוא משנה את ההתנהגות של ניגון חי, ואי אפשר להוכיח אותו במכולה (שרתי השידור חסומים).
הפחתה: (1) הלוגיקה בקובץ טהור עם 8 בדיקות. (2) `TvPlayer.tsx` רק מבצע את הפעולה ש-`stallStep` מחזיר. (3) המסלול המובנה של הדפדפן אינו קופץ, רק נכשל כמו היום. (4) הבעלים צופה בכאן 11 עשר דקות בסלולר לפני סגירת האצווה. (5) commit נפרד, קל לביטול.

## 10. מסמכים

| מסמך | מה מתעדכן | שלב |
|---|---|---|
| `HANDOFF.md` | יומן סשן, גרסה 1.3.0, אזורי סכנה: `tvStall.ts`, `sleepTimerStore.ts` | 13 |
| `AGENTS.md` | פסקת הטלוויזיה (נסה שוב, קפיצה, חלון צף), טיימר שינה, גופן מקומי, `paths-ignore` | 13 |
| `ARCHITECTURE.md` | מודול הטלוויזיה, הסרת שורת Google Fonts, צימוד `sleepTimerStore` ↔ `Tv.tsx` | 13 |
| `docs/MAP.md` | שורות חדשות: `tvStall.ts`, `tvScroll.ts`, `sleepTimerStore.ts`, `OfflineNotice.tsx` | 13 |
| `README.md` | קיצורי דרך, חלון צף, טיימר. תיקון: קשת 12 מנגן באפליקציה (היום כתוב "רק באתר הרשמי") | 13 |
| `.claude/skills/radio-il-release/SKILL.md` | commit של מסמכים בלבד אינו מפרסם | 6 |
| `.claude/skills/radio-il-player/SKILL.md` | כללי `tvStall` וחלון צף | 13 |

## 11. רשימת בדיקה לבעלים (בטלפון)

לפני הכול: הרץ "טלוויזיה כשמע" בדף הבדיקה ושלח את הדוח. הוא חסר מאז 1.2.0.

| שלב | בדיקה |
|---|---|
| 1 | פתח ערוץ. עבור למצב טיסה. חכה להודעה בצבע ענבר. כבה מצב טיסה. לחץ "נסה שוב". הערוץ מנגן. |
| 2 | צפה בכאן 11 עשר דקות ברשת סלולרית. רשום: כמה פעמים הופיע "טוען…", והאם הערוץ נכשל. |
| 3 | גלול לסוף הרשימה. לחץ על ערוץ. הנגן נראה בראש המסך. בשורה כתוב "מנגן עכשיו". |
| 4 | נגן תחנה. פתח את ההתראה. השווה את כיוון "הבא" להתראה (O-3). עבור למצב טיסה ופתח כל מסך: ההודעה מופיעה. |
| 5 | פתח את האפליקציה במצב טיסה. הגופן נראה כמו תמיד. |
| 8 | בטלוויזיה: הפעל טיימר של 15 דקות. בסוף הזמן הנגן נסגר. ברדיו: הפעל את הטיימר מהנגן הקטן. |
| 9 | בדף הרדיו: "טלוויזיה כשמע" סגורה. לחיצה פותחת. חיפוש "ערוץ 9" מוצא את הערוץ. |
| 10 | לחיצה ארוכה על אייקון האפליקציה. שני קיצורים מופיעים (אולי אחרי יום). כל קיצור פותח את המסך שלו. |
| 11 | נגן תחנה שאינה במועדפים. חזור לדף הבית. התחנה מופיעה ב"האזנת לאחרונה". |
| 12 | פתח ערוץ. לחץ "חלון צף". עבור למסך הבית של הטלפון. הווידאו ממשיך שתי דקות. דווח אם הכפתור לא מופיע. |
| 5 | במצב טיסה: אין בקשה ל-Google, והמשקל של הגופן נראה כמו תמיד. |
| 7 | בדף הבדיקה: התחל בדיקה. לחץ "עצור" באמצע. הדוח אינו מציג שידור מבוטל כ"נכשל". |
| 8 | ברדיו: הפעל טיימר של 15 דקות. נעל את המסך. אחרי 16 דקות אין קול. |
| 11 | לפני העדכון: רשום את המועדפים. אחרי העדכון: אותם מועדפים, באותו סדר. |
| 12 | בזמן חלון צף: עבור ללשונית הרדיו. החלון נסגר, והרדיו אינו מתחיל לבד. |
| 2 | בזמן טלוויזיה: לחץ "השהיה" בהתראה. הווידאו נעצר, הרדיו אינו מתחיל. |
| 13 | שורת הגרסה מציגה 1.3.0. הודעת "גרסה חדשה" הופיעה פעם אחת. |

## 12. עדשות כיסוי

| עדשה | מה נבדק | תוצאה |
|---|---|---|
| אבטחה, בלי שרת | CSP, מקורות חיצוניים, עקיפות | שלב 5 מצמצם את ה-CSP (יוצא Google Fonts). שלב 18 מרחיב אותו (`gstatic`): רק באישור O-5. אין proxy ואין עקיפה באף שלב. |
| עלות נתונים | הורדה נסתרת | שלב 1 עוצר הורדה אחרי כשל. שלב 7 עוצר בדיקה. שלב 8 סוגר טלוויזיה בסוף הטיימר. שלב 9 מקטין הפעלה בטעות של ערוץ כבד. חלון צף ממשיך להוריד וידאו: כתוב ב-README. |
| ממשק, RTL, נגישות | טוקנים, ענבר, מגע, תכונות לוגיות | כל כפתור חדש 44px לפחות. שורת טלוויזיה שלמה 72px. אין אדום: כשל ולא-מקוון ב-`Alert` ענבר. `aria-expanded` בקיפול. גלילה מכבדת `prefers-reduced-motion`. מחרוזות חדשות בעברית מופיעות בצילומים לאישור הבעלים. |
| בעלות ושערים | קובץ אחד = סוכן אחד בגל | נקודות חמות: `TvPlayer.tsx` (1→2→12), `Tv.tsx` (3→8), `Home.tsx` (4→9→11), `vite.config.ts` (5→10), `icons.tsx` (4→12), `App.tsx` ו-`index.css` (4, 5 בלבד). לכל שלב שער חוסם בסעיף 5. |

## 13. שערי התוכנית

| שער | סוכן · מודל | תוצאה |
|---|---|---|
| שיפור | `general-purpose` לקריאה בלבד · sonnet | 6 חובה + 1 כדאי, כולם נכנסו: שמירת `recent` במאגר (11), בדיקות בלי רשת ובלי DOM (7, 8), רשימת קבצים מלאה ו-`check:pwa` (4), היסט sticky ו-ref בלי `TvPlayer.tsx` (3), ניקוי מלא בכשל (1, 2), שורות בדיקה לבעלים. הערות קטנות: `font-src data:`, סינון גופנים ב-`check-pwa.cjs`, גופן משתנה, קבצים חסרים בשלבים 12 ו-13. |
| QA | `general-purpose` לקריאה בלבד · sonnet | כ-66 טענות נבדקו, 1 נכשלה (כפתור במצב "לא נבחרה תחנה" ב-`NowPlaying`). 0 חוסמים. 6 תיקונים ו-8 הערות, כולם נכנסו: `package-lock.json` בשלב 13, בדיקת קיצורים שנכשלת על הקוד הישן, חבילת גופן אחידה ו-`--font-sans`, מדידת sticky בלי `UpdateBanner.tsx`, כפתור ניגון במצב הריק, מספר הבדיקות בסעיף 9, טיפוס הביטול ב-`probe.ts`, עדכון בדיקות `prefs` קיימות, `style-src`, ברירת מחדל ל-O-3, `check:pwa` ידני, נתיב `tvRetry.ts`, מקור D-2. פסיקה: עובר אחרי תיקונים. |
