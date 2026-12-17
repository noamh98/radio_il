# תוכנית מימוש — radio_il 1.5.0: מעבר שקט לשמע בלבד ב-4 ערוצים, ובדיקת שידורים בכל מסך

מצב: גרסה 1 אושרה 17.12.2026; שלב 0 בוצע (1.4.1). **גרסה 2 עברה שיפור (opus) ו-QA (opus); הבעלים אישר את ההיקף. סעיף 3ד גובר על כל טקסט סותר.** גרסה חיה: 1.4.1.
שער התוכנית (כלל הבעלים): סוכן שיפור (opus) ואחריו סוכן QA (opus). הבעלים אישר מראש ("מאשר הכל") את ההיקף של סעיף 2.

## 1. הבעיה

ב-1.4.0 שישה ערוצים ב"טלוויזיה כשמע" מנגנים קודם זרם `sc` (שמע בלבד, Redge). השרת מתחיל לאט בבקשה הראשונה:
כ-10 שניות. השידור הרגיל (HLS) מתחיל מיד, אבל צורך פי 10 נתונים.

### 1א. תוצאת שלב 0 (דוח הבעלים, 1.4.1, 17.12.2026)

ריצה תקפה: `warm-fetch` 10.1–10.7 שניות בכל 6 השורות (שרת קר). `fetch` מסתיים רק כשהשרת מוכן.

| ערוץ | warm-fetch | native | native-again |
|---|---|---|---|
| קשת 12 | 10671 | 374 | 374 |
| רשת 13 | 10369 | 10822 | 10515 |
| עכשיו 14 | 10132 | 461 | 10452 |
| ערוץ הכנסת | 10142 | 378 | 360 |
| ערוץ 16 | 10205 | 393 | 10436 |
| ערוץ 10 כלכלה | 10251 | FAIL(AbortError) | FAIL(AbortError) |

לפי השער: שיטה א נכשלת (רשת 13, ערוץ 10); שיטה ב נכשלת; `native-again` > 5000 בשלוש שורות. **החימום לא עובד באופן אמין. ההחלטה חוזרת לבעלים.**
הבנה: מיד אחרי החימום הניגון מהיר ב-4 מתוך 6. אבל "החום" נעלם כשהחיבור נסגר, ורשת 13 איטי גם אחרי חימום.

## 10. החלטת הבעלים אחרי שלב 0 (17.12.2026): "מעבר שקט רק ב-4 ערוצים"

**נפתר בשלב 0:** `fetch` במצב `no-cors` מסתיים רק כשהשרת מוכן (כ-10 שניות). מיד אחריו `<audio>` מתחיל אחרי 0.37–0.46 שניות ב-4 ערוצים.

## 2. החלטות הבעלים (17.12.2026)

1. **מעבר שקט רק ב-4 ערוצים** (אחרי שלב 0): קשת 12, עכשיו 14, ערוץ הכנסת, ערוץ 16. רשת 13 וערוץ 10 כלכלה: בלי שינוי מ-1.4.0.
2. **"בדיקת שידורים" בסוף כל מסך.** היום הקישור קיים רק בדף הרדיו (`Home.tsx:153-157`).
3. **בדיקה מקיפה עם קובץ md.** בדף הבדיקה: כפתור שמריץ את כל הקבוצות (רדיו, טלוויזיה, טלוויזיה כשמע) ברצף, ובסוף מוריד קובץ Markdown לשליחה.
4. **שמירת העדפות:** להשאיר כמו שזה (בחירה 3). אין גיבוי ואין סנכרון.

## 3. הרעיון

**א. מעבר שקט.** קבוע `WARM_SWITCH_IDS` ב-`src/data/index.ts`: `keshet-12-audio`, `now-14-audio`, `knesset-audio`, `channel-16-audio`
(לכל אחד `streams[0]` sc, `streams[1]` HLS).
1. **התחלה.** לתחנה ברשימה, המנוע מנגן מיד את `streams[streamIndex + 1]` (HLS, hls.js, האיכות הנמוכה ביותר).
2. **חימום.** באותו רגע `warmUp(scUrl, signal)` משיטה א (`fetch` במצב `no-cors`, `scWarmUp.ts`, כבר קיים מ-1.4.1). `WARM_TIMEOUT_MS` = 20000, מיוצא מ-`scWarmUp.ts` ומשותף לבדיקה.
3. **מעבר מיד, בלי פער.** `warmUp` מבטל את הבקשה ב-`finally` לפני שהתוצאה חוזרת (`scWarmUp.ts:36`). הבדיקה בטלפון עשתה בדיוק
   ביטול → רכיב חדש → `src` → `play()` וקיבלה 0.37–0.46 שניות. לכן המעבר קורא ל-`connect({ direct: true })` ישירות בהמשך של
   ה-`await warmUp(...)`, בלי טיימר, בלי השומר ובלי `await` נוסף לפני `media.src = sc`. לא מחזיקים את בקשת החימום פתוחה (לא נמדד).
   אם החימום מסתיים כשהמצב לא `loading`/`playing` או ה-`generation` השתנה — אין מעבר.
   `connect({ direct: true })` עובר דרך `release()` (סדר `selfPausing`/`load()` נשמר), `loading`, `stateSince`, השומר ו-`setAudioInfo(direct)`.
   `streamIndex` נשאר 0 (ה-sc) כל זמן ה-HLS. כל השימושים ב-`stream` בתוך `connect()` (`useNative`, `direct`, `renditionFailed`, `renditionOf`) קוראים את הזרם שמנגן בפועל.
   קבוע `SC_SWITCH_LIMIT_MS = 5000`: אחרי מעבר, השומר משתמש בו במקום `LOAD_LIMIT_MS` (בפועל 6–7 שניות, השומר בודק כל 2 שניות).
   אם ה-sc לא מתחיל — `fail('sc-switch-timeout')`, `scFailed`, חזרה ל-HLS.
4. **כשל.** חימום שנכשל או עבר את המגבלה: נשארים ב-HLS. כשל ב-HLS המוסט: לנגן מיד את ה-sc קר, בלי חימום, עם `LOAD_LIMIT_MS`
   (מסלול 1.4.0); אחר כך הסדר הרגיל. כשל ב-sc אחרי המעבר: `fail()` מעביר ל-1. `scFailed` (נוקה רק ב-`play()`, כמו `renditionFailed`):
   עם `scFailed`, `connect()` באינדקס 0 מדלג על ה-sc ומנגן את `streams[1]` מוסט, בלי חימום.
5. **השהיה, המשך, ניסיון חוזר.** `resume` מתחבר מחדש: שוב HLS מיד וחימום חדש. בקשת 12 ובערוץ הכנסת השרת נשאר כנראה חם אחרי
   סגירה, ולכן החימום עשוי להסתיים מהר, גם לפני ש-HLS ניגן; אז המעבר מיד (המצב `loading`). בעכשיו 14 ובערוץ 16 — שוב כ-10 שניות HLS.
   כל סבב ניסיון חוזר מתחיל חימום חדש, חוץ מאחרי `scFailed`.
6. **ביטול.** ביטול החימום (`abort` + בדיקת `generation`) רק ב-`clearTimers()` וב-`release()` — זה מכסה `play`, `pause`, טיימר שינה,
   השהיה מבחוץ (שיחת טלפון), `stop`, `connect`, `fail`.
7. **הזרקה.** `EngineDeps.warmUp?: (url, signal) => Promise<WarmUpResult>` ו-`EngineDeps.warmSwitch?: (stationId) => boolean`. `browser.ts`
   מחבר `warmUp` עם `fetch` של הדפדפן, ו-`(id) => WARM_SWITCH_IDS.includes(id)`. המנוע לא מייבא מ-`src/data`. בלי `warmUp` או `warmSwitch`,
   או לתחנה שלא ברשימה — סדר 1.4.0 (sc קודם, קר).
8. **"עובר לשמע בלבד…".** `AudioInfo` (ב-engine.ts) מקבל `warming?: boolean`; ההשוואה ב-`setAudioInfo` כוללת אותו. נקבע רק כ-`true` ונשמט
   אחרת (בדיקות `toEqual` קיימות נשארות תקפות). ה-`setAudioInfo` ב-`engine.ts:221` שומר את `warming`. `AudioPath` לא משתנה.

**ב. בדיקת שידורים בכל מסך רשימה.** קומפוננטה `src/components/CheckLink.tsx` (`set: CheckSet`; הקישור, ומתחתיו `VersionTag`) מחליפה את
הקישור ואת `VersionTag` ב-`Home` (`Home.tsx:153-158`), ונוספת בסוף `Tv` ו-`TvAudio`, עם אותו מרווח תחתון (`h-4`) כדי שהנגן המוקטן לא יסתיר אותה.
הקישורים: `#/check?set=radio`, `#/check?set=tv`, `#/check?set=tv-audio`. ב-`src/diagnostics/sets.ts` שתי פונקציות טהורות: `isCheckRoute(hash)`
(true ל-`#/check` ול-`#/check?…`) ו-`setFromHash(hash): CheckSet` (ערך לא מוכר או חסר → `radio`). `App.tsx:19` משתמש ב-`isCheckRoute`.
`Diagnostics.tsx:53`: `useState(() => setFromHash(location.hash))`. בחירת קבוצה בדף לא משנה את הכתובת. הנגן המלא (`#/now`) ודף הבדיקה עצמו — בלי קישור.
מגע 44px, טוקנים בלבד.

**ג. בדיקה מקיפה וקובץ md.** בדף הבדיקה כפתור "בדיקה מקיפה" (52px). הוא מריץ את שלוש הקבוצות ברצף, באותו מנגנון ובאותו כפתור "עצור"
(ביטול עוצר הכול). לפני ההתחלה: `Alert` ענבר "הבדיקה המקיפה מורידה הרבה נתונים ונמשכת כמה דקות. עדיף Wi-Fi." (תמיד, לא רק בסלולר).
בסוף: פונקציה טהורה `toMarkdownReport(runs, meta)` ב-`src/diagnostics/markdownReport.ts` בונה מסמך: כותרת, שורות `version`/`ua`/`date`,
טבלת סיכום (קבוצה, מנגנים/סך הכול), ולכל קבוצה הדוח הקיים (`toReport`) בתוך בלוק קוד. ההורדה: `Blob` (`text/markdown`) + `<a download>` לקובץ
`radio-il-check-<YYYY-MM-DD>.md`. כפתור "שליחה" נוסף רק אם `navigator.canShare({{ files }})` (שיתוף הקובץ). ריצה שבוטלה: בלי קובץ.
ה-CSP: `blob:` כבר מותר ב-`media-src`; ההורדה היא ניווט לקישור `blob:` מקומי — לבדוק ב-`check:pwa` שאין חסימה.

**ד. תיקוני QA (גוברים על 3א–3ג).**
1. **חזרה מדף הבדיקה.** קישורי החזרה ב-`Diagnostics.tsx` (שורות 105, 153, 229) חוזרים למסך של הקבוצה: radio→`#/`, tv→`#/tv`, tv-audio→`#/tvaudio`. פונקציה טהורה `backHrefFor(set)` ב-`sets.ts` + בדיקה. הטקסט: "חזרה".
2. **`WARM_TIMEOUT_MS`.** מיוצא מ-`scWarmUp.ts`; `probe.ts` מייבא אותו ומוחק את הקבוע המקומי (`probe.ts:10`). `probe.ts` נכנס לשלב 2.
3. **כשל ב-HLS המוסט.** דגל חד-פעמי `coldSc`: כשל ב-HLS המוסט מציב `coldSc = true` וקורא ל-`connect()` באינדקס 0 (sc בלי חימום, `LOAD_LIMIT_MS`); `connect()` מנקה אותו.
4. **`scFailed`.** נקבע רק כשה-sc לא התחיל (המצב `loading`), כמו `renditionFailed`. עם `scFailed`, `connect()` באינדקס 0 קובע `streamIndex = 1` ואז מנגן (בלי חימום). בדיקה: `with scFailed the cycle plays streams[1] once, then retries`.
5. **`warming` נכבה.** חימום שנכשל או עבר את הזמן: `setAudioInfo` בלי `warming`. בדיקה: `a failed warm-up clears warming`. החימום מתחיל אחרי `release()` של `connect()`.
6. **שלב 3.** `showsDataCost(station, state, warming?)` וגם `shouldWarnCellular(..., path, warming?)`. בזמן החימום אין הודעת סלולר (החלטת מוצר: 2–4MB בלבד).
7. **ההורדה.** בסוף הבדיקה המקיפה: כפתור "הורדת הדוח" (52px), בלחיצה. `URL.revokeObjectURL` אחרי השהיה קצרה. אין שינוי ב-`check:pwa`: CSP לא חל על הורדות, וה-service worker לא מטפל ב-`blob:`. השער: בדיקה 7 של הבעלים.
8. **השיתוף.** קובץ `radio-il-check-<date>.txt` עם `text/plain` (התוכן Markdown); אם `canShare({ files })` שלילי — `navigator.share({ text })`; בלי share — רק הורדה. שם קובץ ההורדה: `.md`.
9. **מנגנון הריצה.** `runSet(set, signal)` מחזיר תוצאות או "בוטל"; הבדיקה המקיפה קוראת לו לשלוש הקבוצות עם אותו `AbortController` (כפתור "עצור" ו-unmount כמו היום). התוצאות: `Record<CheckSet, ProbeResult[]>`; המסך מראה את הקבוצה שרצה עכשיו (מפתחות React ייחודיים לכל קבוצה).
10. **`toMarkdownReport(runs, meta)`** מחזיר `null` כשאחת הריצות בוטלה. `meta` כולל `date` (בלי `new Date()` בפנים). `reportFileName(date)` טהורה, לפי תאריך Asia/Jerusalem (לא `toISOString`). קובץ בדיקה: `src/diagnostics/markdownReport.test.ts`.
11. **ההודעה לפני הבדיקה המקיפה:** "הבדיקה המקיפה נמשכת כ-10 דקות ומורידה עד כמה מאות מגה-בייט. עדיף Wi-Fi. השאירו את המסך דלוק." (הערכה: 6–10 דקות בדרך כלל, עד כ-55 דקות במקרה הגרוע.)
12. **מיקום הקישור.** ב-`Tv.tsx` אין נגן קטן: `CheckLink` בתוך `main`. ב-`TvAudio.tsx`: לפני ה-`h-4` הקיים.

## 4. שלבים

כל שלב הוא commit אחד ועובר `npm run verify`.

| # | שלב | תוצר | קבצים |
|---|---|---|---|
| 0 | מדידה | בוצע (1.4.1) | — |
| 1 | שיטה ב | מבוטל | — |
| 2 | המנוע | סעיפים 3א, 3ד | `src/player/engine.ts` + `engine.test.ts`, `src/player/scWarmUp.ts` (ייצוא `WARM_TIMEOUT_MS` בלבד), `src/diagnostics/probe.ts` (ייבוא הקבוע בלבד), `src/player/browser.ts`, `src/data/index.ts` (`WARM_SWITCH_IDS` בלבד) + `src/data/stations.schema.test.ts` |
| 2א | בדיקה בכל מסך + בדיקה מקיפה | סעיפים 3ב, 3ג, 3ד | `src/components/CheckLink.tsx` (חדש), `src/pages/Home.tsx`, `src/pages/Tv.tsx`, `src/pages/TvAudio.tsx`, `src/App.tsx`, `src/pages/Diagnostics.tsx`, `src/diagnostics/sets.ts` + `sets.test.ts`, `src/diagnostics/markdownReport.ts` (חדש) + `markdownReport.test.ts` |
| 3 | הנגן המלא | בזמן `audioInfo.warming`: שורה "עובר לשמע בלבד…" במקום שורת עלות הנתונים, ובלי הודעת סלולר. `shouldWarnCellular(..., path, warming)` | `src/player/dataCost.ts` + בדיקה, `src/pages/NowPlaying.tsx` |
| 4 | שחרור 1.5.0 | גרסה, מסמכים (AGENTS — HLS choice: מעבר שקט רק ב-4 ערוצים; Routing: `?set=`; Diagnostics: הבדיקה המקיפה וקובץ md; MAP: `markdownReport.ts`; HANDOFF: כותרת גרסה; HANDOFF; ARCHITECTURE; radio-il-player SKILL — כלל החימום), סקירה סופית (opus), דחיפה ל-`main` | מסמכים, `package.json`, `package-lock.json` |

גלים: א: 2 ו-2א במקביל (בלי קבצים משותפים; HANDOFF רק בידי המתאם אחרי הגל). ב: 3 (תלוי בטיפוס משלב 2). ג: 4.

## 5. בדיקות (חייבות להיכשל על הקוד הישן, חוץ מבדיקות שמירה)

| שלב | בדיקות |
|---|---|
| 2 | Fixture: id `keshet-12-audio`, `[{url: sc, format:'aac'}, {url: m3u8, format:'hls', audioOnly:true}]`. `a station in the list plays its HLS at once and starts a warm-up`; `the switch sets media.src to the sc url right after the warm-up resolves, without advancing timers`; `after a successful warm-up it reports path direct`; `a warm-up that ends while HLS is still loading switches at once`; `a failed warm-up keeps HLS`; `pause during the warm-up aborts it and never switches`; `an outside pause (phone call) aborts the warm-up (signal.aborted) and never switches`; `pause() (sleep timer) aborts the warm-up`; `a station change during the warm-up drops the old switch (generation)`; `the switch does not enter paused (selfPausing through release)`; `sc that does not start within SC_SWITCH_LIMIT_MS (advance ≥ 6000ms) goes back to HLS, and the retry cycle skips sc without a warm-up`; `HLS fatal while warming plays the sc cold, without a warm-up, and never replays the failed HLS first`; `warming stays true after hls.js loads and after onBitrate`; `NotAllowedError on the switch play() → paused`; `resume after pause plays HLS again and starts a second warm-up`; `only stations in WARM_SWITCH_IDS warm and switch`. בדיקות שמירה: `without warmUp in deps the 1.4.0 order stays (sc first)`; `reshet-13 and economy-10 keep sc first, cold`; `a tvAudio station with HLS first (no sc) never warms`. נתונים: `every WARM_SWITCH_IDS id is in tvAudioStations, streams[0] is not hls and streams[1] is hls` |
| 2א | `setFromHash reads radio, tv and tv-audio`; `setFromHash falls back to radio for a missing or unknown set`; `isCheckRoute accepts #/check with and without ?set= and rejects #/checkx`; `toMarkdownReport has the version line, a summary row per set and each set's report in a code block`; `a cancelled run produces no markdown`; `backHrefFor returns the screen of each set`. ידני (סוקר UX): צילומים 360/390 של סוף שלושת המסכים ושל דף הבדיקה עם הכפתור החדש |
| 3 | `no cellular warning while warming` (עם `path: 'lowest-level'`, `warming: true`); `dataCost line hidden while warming` |

## 6. סיכונים

| סיכון | הפחתה |
|---|---|
| מחיר נתונים עד המעבר | 4 הערוצים: HLS 540p, 928kbps (כ-116KB לשנייה). כ-2–4MB לכל הפעלה (10.5 שניות + 4 מקטעים מראש; אורך מקטע לא ידוע). |
| שקט וקפיצה במעבר | שקט כ-0.4–0.5 שניות (נמדד). קפיצה קדימה כ-4 מקטעים (כ-8–25 שניות; לא נמדד). פעם אחת בכל הפעלה, כ-10 שניות אחרי ההקשה. |
| המנוע מוסיף פער לפני המעבר והשרת "מתקרר" | המעבר בהמשך ישיר של ה-`await`, בלי טיימר ובלי `await` נוסף. בדיקה בשם. |
| ה-sc לא מתחיל אחרי המעבר | מגבלה 5 שניות (בפועל 6–7), חזרה ל-HLS, `scFailed`. |
| Media Session | במעבר playing → loading → playing; Media Session מציג `loading` כ"מנגן" (`mediaSession.ts:33`); המטא-דאטה משתנה רק עם `station.id`. במסך האפליקציה "מתחבר…" לרגע. |
| מעבר כשהמסך נעול | מותר (אותו רכיב שכבר ניגן, הפעלה דביקה). שער: בדיקה 3 של הבעלים. אם השמע נעצר — 1.5.1: מעבר רק כשהדף גלוי, או ב-`visibilitychange` הבא. |
| שבירת כלל `generation` | בדיקות בשם. החימום מבוטל ב-`release()`/`clearTimers()`. |
| ערוץ 10 כלכלה (`native=FAIL(AbortError)` בדוח 1.4.1) | לא משתנה. הבעלים מדווח אם הוא לא מנגן. |

## 7. מחוץ לתחום

שיטה ב (נגן נסתר), חפיפה, שרת, proxy, שינוי ברשימת 9 הערוצים או ב-`scAudioUrl`, גיבוי וסנכרון העדפות (הבעלים בחר להשאיר כמו שזה).

## 8. בדיקה לבעלים (בטלפון)

0. בוצע (דוח 1.4.1, סעיף 1א).
1. לא להאזין לקשת 12 חמש דקות. ללחוץ עליו ב"כשמע". לרשום כמה שניות עד שיש קול (צפוי: 1–3).
2. לפתוח את הנגן המלא. לחכות 20 שניות. לרשום: הופיע "עובר לשמע בלבד…"? אחרי כמה שניות היה שקט קצר? כמה זמן? הופיע "מתחבר…"? בסוף כתוב "שמע בלבד"?
3. לא להאזין לעכשיו 14 חמש דקות. ללחוץ עליו ולנעול את המסך מיד. אחרי דקה: יש קול? לפתוח את המסך ואת הנגן המלא: כתוב "שמע בלבד"?
4. ערוץ הכנסת: לנגן, להשהות 2 דקות, להמשיך. לרשום כמה שניות עד שיש קול, והאם אחרי כ-10 שניות כתוב "שמע בלבד".
5. לא להאזין לרשת 13 חמש דקות. ללחוץ עליו. צפוי כמו היום (שקט עד כ-10 שניות, אחר כך "שמע בלבד"). לרשום כמה שניות.
6. בסוף כל אחד משלושת המסכים (רדיו, טלוויזיה, "כשמע") ללחוץ "בדיקת שידורים". לבדוק שנפתחת הקבוצה של אותו מסך. ללחוץ "חזרה" ולוודא שחוזרים לאותו מסך.
7. ב-Wi-Fi, בלי לנעול את המסך: בדף הבדיקה ללחוץ "בדיקה מקיפה". לחכות לסוף. ללחוץ "הורדת הדוח" ולבדוק שירד קובץ `radio-il-check-….md`. לבדוק אם הופיע כפתור "שליחה". לשלוח את הקובץ.

## 9. שערי התוכנית

| שער | סוכן · מודל | תוצאה |
|---|---|---|
| גרסה 1: שיפור, QA | opus, opus | בוצעו (ראו היסטוריית git של הקובץ). |
| גרסה 2: שיפור | `general-purpose` לקריאה בלבד · opus | 5 חובה + 2 כדאי, כולם נכנסו: מעבר בהמשך ישיר של החימום (כמו שנמדד), הזרקת הרשימה למנוע ו-`stream` שמנגן בפועל, מספרים מדוח 1.4.1, רשימת בעלים מעודכנת (כולל רשת 13), ניקוי סתירות מגרסה 1, השהיה/המשך/ניסיון חוזר, fixture ובדיקות שמירה. |
| גרסה 2: תוספת שיפור (סעיף 3ב) | opus | נכנס: `isCheckRoute` (בלעדיו `#/check?set=` פותח את הרדיו), `setFromHash` כערך התחלתי, `CheckLink` מחליף את הקישור הקיים, מרווח מתחת לנגן הקטן, בדיקת חזרה ברשימת הבעלים. |
| גרסה 2: QA | `general-purpose` לקריאה בלבד · opus | 52 טענות נבדקו, 14 נכשלו או חסרות. 1 חוסם (קישורי החזרה בדף הבדיקה) ו-12 תיקונים, כולם בסעיף 3ד. פסיקה: עובר אחרי תיקונים. |
