# תוכנית מימוש — radio_il 1.5.0: התחלה מיידית ומעבר שקט לשמע בלבד

מצב: טיוטה. תאריך: 17.12.2026. גרסה חיה: 1.4.0.
שער התוכנית (כלל הבעלים): סוכן שיפור (opus) ואחריו סוכן QA (opus), לפני שהבעלים רואה אותה.

## 1. הבעיה

ב-1.4.0 שישה ערוצים ב"טלוויזיה כשמע" מנגנים קודם זרם `sc` (שמע בלבד, Redge). דוח הטלפון: 6/6 מנגנים.
אבל שרת ה-`sc` מתחיל לאט בבקשה הראשונה. בדיקת הבעלים (17.12.2026, Chrome בטלפון, קשת 12):
פעם ראשונה 10 שניות, פעם שנייה מיד אחריה 2 שניות. באפליקציה: 11 שניות. בדוח הבדיקה: 0.6–10.7 שניות.
מסקנה: "התחלה קרה" בשרת. השידור הרגיל (HLS) מתחיל אחרי 1–3 שניות, אבל צורך בערך פי 10 נתונים.

החלטת הבעלים (17.12.2026): "התחלה מיידית ומעבר שקט". השידור הרגיל מתחיל מיד; כשהשמע בלבד מוכן,
האפליקציה עוברת אליו. מחיר שהבעלים שמע: בערך 1MB לכל הפעלה, וקפיצה קטנה בשמע.
**תיקון אחרי סוכן השיפור:** המחיר האמיתי כ-2–3MB לכל הפעלה (hls.js טוען כ-4 מקטעים מראש, 0.7–0.9Mbps), והתוכן קופץ קדימה כ-15–25 שניות במעבר (HLS מנגן כ-4 מקטעים אחרי השידור החי; sc קרוב לחי). הבעלים מקבל את המספרים המתוקנים לפני האישור.

**ספק שצריך להוכיח קודם:** בדוח 1.4.0 הבדיקה כבר שלחה `fetch` (CORS) לכתובת ה-sc לפני הניגון, ובכל זאת ערוץ הכנסת וערוץ 10 התחילו אחרי כ-10.5 שניות. ייתכן ש-`fetch` אינו מחמם את השרת (הכותרות מגיעות לפני הנתונים, הפניה לשרת מטמון אחר, חיבור נפרד). לכן שלב 0 מודד בטלפון לפני שבונים.

## 2. הרעיון

לתחנה מקבוצת `tvAudio` שהזרם הראשון שלה הוא `sc` (`format !== 'hls'`, נגזר ב-`scAudioUrl`):
1. **התחלה.** המנוע מנגן מיד את זרם ה-HLS הראשון של התחנה (האינדקס שאחרי ה-sc), כמו היום בגיבוי:
   hls.js, האיכות הנמוכה ביותר, `audioOnlyBuffer`.
2. **חימום.** באותו רגע, `warmUp(scUrl, signal)` מחמם את השרת. השיטה נבחרת לפי שלב 0: (א) `fetch(scUrl, { mode: 'no-cors', cache: 'no-store', credentials: 'include' })`, או (ב) רכיב `<audio>` שני, מושתק ונסתר, שמנגן את ה-sc עד האירוע `playing` ואז משתחרר (אותו סוג בקשה כמו הנגן; בערך 10 שניות שמע = כ-100KB).
   התשובה האטומה מגיעה כשהשרת התחיל לשלוח, כלומר כשהוא "חם". אז החימום מבטל את ההורדה (`abort`), כדי לא לבזבז נתונים.
   מגבלת זמן לחימום: 20 שניות. `fetch` אינו דורש CORS במצב `no-cors`; ה-CSP מתיר `connect-src https:`.
3. **מעבר.** כשהחימום הצליח, באותו `generation`, והמצב `loading` או `playing` — עוברים מיד, דרך `connect({ direct: true })`:
   `streamIndex` נשאר 0 (ה-sc) כל זמן ה-HLS; חיבור "מוסט" מנגן את `streams[1]`. המעבר קורא ל-`connect` עם הדגל, ולכן עובר דרך
   `release()` (סדר `selfPausing`/`load()` נשמר), `loading`, `stateSince`, השומר ו-`setAudioInfo(direct)` — אין קוד מעבר נפרד.
   קבוע `SC_SWITCH_LIMIT_MS = 5000`: אחרי מעבר, השומר משתמש בו במקום `LOAD_LIMIT_MS`. אם ה-sc לא מתחיל תוך 5 שניות —
   `fail('sc-switch-timeout')`, `scFailed`, חזרה ל-HLS עד ההקשה הבאה.
4. **כשל.** אם החימום נכשל או עבר את המגבלה: נשארים ב-HLS. כשל ב-HLS המוסט: `fail()` מעביר ל-`streamIndex 1` (בלי חימום).
   כשל ב-sc אחרי המעבר: `fail()` מעביר ל-1. `scFailed` (נוקה רק ב-`play()`, כמו `renditionFailed`): אחרי כשל sc, סבב ניסיון חוזר מנגן HLS בלי חימום.
5. **השהיה והמשך.** `resume` מתחבר מחדש (כמו היום) — שוב HLS מיידי וחימום. אם השרת עדיין חם, החימום מסתיים מהר והמעבר מוקדם.

כלל `generation`: כל צעד אסינכרוני (החימום, המעבר) בודק את ה-`generation` שלו. ביטול החימום (`abort` + בדיקת `generation`)
רק ב-`clearTimers()` וב-`release()` — זה מכסה `play`, `pause`, טיימר שינה, השהיה מבחוץ (שיחת טלפון), `stop`, `connect`, `fail`.
6. **"מעביר לשמע בלבד".** `AudioInfo` (ב-engine.ts) מקבל `warming?: boolean`; ההשוואה ב-`setAudioInfo` כוללת אותו. `warming` נדלק כשהחימום
   מתחיל ונכבה בכישלון, בזמן, בביטול או במעבר. `AudioPath` לא משתנה (`audioRendition.ts` משותף לבדיקה).

## 3. שלבים

כל שלב הוא commit אחד ועובר `npm run verify`.

| # | שלב | תוצר | קבצים |
|---|---|---|---|
| 0 | מדידה בטלפון (שחרור 1.4.1) | `scWarmUp.ts` משותף למנוע ולבדיקה. בסט `tv-audio`, לכל זרם sc: (1) `warmUp` בשיטה א ואז `probeNative`; (2) מיד אחר כך `probeNative` שוב. שורת הדוח: `warm-fetch=ok(…ms) native-after=…ms native-again=…ms`. **שער:** שלב 2 נבנה רק אם בדוח (אחרי 5 דקות בלי האזנה) `native-again` קצר (מתחת ל-3 שניות) ב-4 מ-6 לפחות. אם גם `native-after` קצר — שיטה א; אחרת שיטה ב. אם גם `native-again` ארוך — החימום לא עובד בטלפון, וההחלטה חוזרת לבעלים | `src/diagnostics/probe.ts`, `summary.ts` + בדיקות, `src/player/scWarmUp.ts` + בדיקה |
| 1 | חימום טהור (שיטה ב, אם נבחרה) | `src/player/scWarmUp.ts` · `warmUp(url, { fetch, signal, timeoutMs })` → `Promise<boolean>`: true כשהתשובה הגיעה; מבטל את ההורדה; false בכשל, בזמן או בביטול. כל התלויות מוזרקות | `src/player/scWarmUp.ts` + בדיקה (שיטה א כבר בשלב 0) |
| 2 | המנוע | `EngineDeps.warmUp?` (מוזרק; `browser.ts` מחבר את `warmUp` עם `fetch` של הדפדפן). ב-`connect()`: לתחנת tvAudio שהזרם הנוכחי שלה הוא sc ועוד לא "חומם" בחיבור הזה — מנגנים את ה-HLS הבא ומפעילים חימום; בהצלחה, מעבר ל-sc. מצב פנימי `warmingFor` (url) ו-`AbortController`. בלי חימום (`warmUp` חסר, או אחרי שה-sc נכשל): ההתנהגות של 1.4.0 | `src/player/engine.ts` + `engine.test.ts`, `src/player/browser.ts` |
| 3 | הנגן המלא | בזמן ש-HLS מנגן והחימום רץ (`audioInfo.warming`): שורה "עובר לשמע בלבד…" במקום שורת עלות הנתונים, ובלי הודעת סלולר. `shouldWarnCellular(..., path, warming)` | `src/player/dataCost.ts` + בדיקה, `src/pages/NowPlaying.tsx` |
| 4 | שחרור 1.5.0 | גרסה, מסמכים (AGENTS — HLS choice; HANDOFF; ARCHITECTURE; radio-il-player SKILL — כלל החימום), סקירה סופית (opus), דחיפה ל-`main` | מסמכים, `package.json`, `package-lock.json` |

גל א: 0 ושחרור 1.4.1 → דוח מהטלפון → שער. גל ב: 1 (אם שיטה ב). גל ג: 2. גל ד: 3 (תלוי בטיפוס משלב 2). גל ה: 4.

## 4. בדיקות (חייבות להיכשל על הקוד הישן)

| שלב | בדיקות |
|---|---|
| 0 | `the sc line reports warm-fetch, native-after and native-again`; `warmUp uses mode no-cors, cache no-store, credentials include` |
| 1 | `warmUp resolves true when the response arrives and aborts the body`; `false on a network error`; `false after the time limit, and the request is aborted`; `false at once when the signal is aborted` |
| 2 | `a tvAudio station with sc first plays its HLS at once and starts a warm-up`; `after a successful warm-up it switches to sc and reports path direct`; `a failed warm-up keeps HLS`; `pause during the warm-up aborts it and never switches`; `a station change during the warm-up drops the old switch (generation)`; `if sc fails after the switch, the engine falls back to HLS`; `a warm-up that ends while HLS is still loading switches at once`; `an outside pause (phone call) aborts the warm-up (signal.aborted) and never switches`; `pause() (sleep timer) aborts the warm-up`; `the switch does not enter paused (selfPausing through release)`; `sc that does not start within SC_SWITCH_LIMIT_MS goes back to HLS and the retry cycle does not warm again`; `HLS fatal while warming goes to streams[1] without a warm-up`; `NotAllowedError on the switch play() → paused`; `without warmUp in deps the 1.4.0 order stays (sc first)` (בדיקת שמירה). Fixture: `[{url: sc, format:'aac'}, {url: m3u8, format:'hls', audioOnly:true}]` |
| 3 | `no cellular warning while warming`; `dataCost line hidden while warming` |

## 5. סיכונים

| סיכון | הפחתה |
|---|---|
| `fetch` במצב `no-cors` לשרת השמע נחסם או נכשל בטלפון | החימום מחזיר false; נשארים ב-HLS (יקר, אבל עובד). דוח הבדיקה לא משתנה; הבעלים רואה "שמע בלבד" או לא בנגן המלא. |
| התשובה מגיעה מהר אבל השרת עדיין לא "חם" (כותרות לפני נתונים) | שלב 0 מודד את זה לפני בנייה. המעבר עוצר את ה-HLS מיד; אם ה-sc לא מתחיל תוך 5 שניות, חוזרים ל-HLS ולא מנסים sc שוב עד הקשה. שקט מרבי: כ-5 שניות + התחלת HLS. |
| שקט של כ-2 שניות, וקפיצה קדימה של כ-15–25 שניות בתוכן, בזמן המעבר | HLS מנגן כ-15–25 שניות אחרי השידור החי; sc קרוב לחי. פעם אחת בכל הפעלה. הבעלים מאשר את המספרים המתוקנים. |
| בזבוז: HLS עד המעבר | בפועל כ-2–3MB לכל הפעלה (hls.js טוען כ-4 מקטעים מראש), לא 1MB. עדיין זול מאוד לעומת שעה ב-HLS (310–420MB). |
| שבירת כלל `generation` (צליל אחרי השהיה) | בדיקות 2 בשם. החימום מבוטל ב-`release()`. |
| Media Session / הודעת מסך הנעילה מהבהבת במעבר | המנוע נשאר באותה תחנה ובמצב `playing`; אין שינוי מטא-דאטה. |
| מעבר כשהמסך נעול | מותר (אותו רכיב שכבר ניגן, הפעלה דביקה מההקשה; סבב הניסיון החוזר כבר קורא ל-`play()` ברקע). שער: בדיקה 3 של הבעלים. אם בה השמע נעצר — 1.5.1: מעבר רק כשהדף גלוי; אם החימום הסתיים כשהדף מוסתר, המעבר קורה ב-`visibilitychange` הבא ל-`visible`. |

## 6. מחוץ לתחום

- שינוי ב-`scAudioUrl`, ברשימת 9 הערוצים, בלשונית.
- שני רכיבי `<audio>` וחפיפה (crossfade): אין מעבר בלי שקט.
- שרת, proxy.

## 7. בדיקה לבעלים (בטלפון)

0. לפני הכול (1.4.1): לא להאזין 5 דקות. לפתוח `#/check`, להריץ "טלוויזיה כשמע", להעתיק ולשלוח את הדוח.
1. לא להאזין לקשת 12 חמש דקות. ללחוץ עליו ב"כשמע". לרשום כמה שניות עד שיש קול.
2. לפתוח את הנגן המלא. לחכות 15 שניות. לרשום: היה שקט קצר? כמה שניות? האם כתוב "שמע בלבד"?
3. לא להאזין לערוץ 13 חמש דקות. ללחוץ עליו ולנעול את המסך מיד. אחרי דקה: האם יש קול? לפתוח את המסך ואת הנגן המלא: האם כתוב "שמע בלבד"?
4. להשהות 2 דקות. להמשיך. לרשום כמה שניות עד שיש קול.

## 8. שערי התוכנית

| שער | סוכן · מודל | תוצאה |
|---|---|---|
| שיפור | `general-purpose` לקריאה בלבד · opus | 6 חובה + 1 כדאי, כולם נכנסו: שלב 0 למדידה בטלפון ושער לפני המנוע (החימום לא מוכח; דוח 1.4.0 רומז שלא), מעבר דרך `connect()` עם `streamIndex` מוגדר וביטול במקום אחד, מעבר גם ב-`loading` ומגבלת 5 שניות ל-sc, `warming` ב-`AudioInfo` ולא ב-`AudioPath`, מספרים מתוקנים (2–3MB, קפיצה 15–25 שניות), כלל מעבר כשהמסך נעול ורשימת בדיקה מדויקת, בדיקות עם ה-fakes הקיימים. |
| QA | — | ממתין |
