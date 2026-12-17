# תוכנית מימוש — radio_il 1.5.0: התחלה מיידית ומעבר שקט לשמע בלבד

מצב: עברה שיפור (opus) ו-QA (opus). **אושרה על ידי הבעלים 17.12.2026 ("מאשר הכל"). השער אחרי שלב 0 נשאר בתוקף.** תאריך: 17.12.2026. גרסה חיה: 1.4.0.
שער התוכנית (כלל הבעלים): סוכן שיפור (opus) ואחריו סוכן QA (opus), לפני שהבעלים רואה אותה.

## 1. הבעיה

ב-1.4.0 שישה ערוצים ב"טלוויזיה כשמע" מנגנים קודם זרם `sc` (שמע בלבד, Redge). דוח הטלפון: 6/6 מנגנים.
אבל שרת ה-`sc` מתחיל לאט בבקשה הראשונה. בדיקת הבעלים (17.12.2026, Chrome בטלפון, קשת 12):
פעם ראשונה 10 שניות, פעם שנייה מיד אחריה 2 שניות. באפליקציה: 11 שניות. בדוח הבדיקה: 0.6–10.7 שניות.
מסקנה: "התחלה קרה" בשרת. השידור הרגיל (HLS) מתחיל אחרי 1–3 שניות, אבל צורך בערך פי 10 נתונים.

החלטת הבעלים (17.12.2026): "התחלה מיידית ומעבר שקט". השידור הרגיל מתחיל מיד; כשהשמע בלבד מוכן,
האפליקציה עוברת אליו. מחיר שהבעלים שמע: בערך 1MB לכל הפעלה, וקפיצה קטנה בשמע.
**תיקון אחרי סוכן השיפור:** המחיר האמיתי כ-2–3MB לכל הפעלה (hls.js טוען כ-4 מקטעים מראש, 0.7–0.9Mbps), והתוכן קופץ קדימה כ-15–25 שניות במעבר (HLS מנגן כ-4 מקטעים אחרי השידור החי; sc קרוב לחי). הבעלים מקבל את המספרים המתוקנים לפני האישור.

**ספק שצריך להוכיח קודם:** לא ידוע אם `fetch` מחמם את השרת (ייתכן שהכותרות מגיעות לפני הנתונים, הפניה לשרת מטמון אחר, חיבור נפרד). ב-1.4.0 ה-`fetch` של הבדיקה נעצר אחרי 8 שניות ודווח `cors=blocked`, ולכן הדוח לא מראה אם הוא מחמם. שלב 0 מודד בטלפון לפני שבונים.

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
4. **כשל.** אם החימום נכשל או עבר את המגבלה: נשארים ב-HLS. נפילה לנגן ה-rendition מתחילה את החימום מחדש.
   כשל ב-HLS המוסט: לנגן מיד את ה-sc קר, בלי חימום, עם `LOAD_LIMIT_MS` (המסלול של 1.4.0); אחר כך הסדר הרגיל. כשל ב-sc אחרי המעבר: `fail()` מעביר ל-1. `scFailed` (נוקה רק ב-`play()`, כמו `renditionFailed`): אחרי כשל sc, סבב ניסיון חוזר מנגן HLS בלי חימום.
5. **השהיה והמשך.** `resume` מתחבר מחדש (כמו היום) — שוב HLS מיידי וחימום. אם השרת עדיין חם, החימום מסתיים מהר והמעבר מוקדם.

כלל `generation`: כל צעד אסינכרוני (החימום, המעבר) בודק את ה-`generation` שלו. ביטול החימום (`abort` + בדיקת `generation`)
רק ב-`clearTimers()` וב-`release()` — זה מכסה `play`, `pause`, טיימר שינה, השהיה מבחוץ (שיחת טלפון), `stop`, `connect`, `fail`.
6. **"מעביר לשמע בלבד".** `AudioInfo` (ב-engine.ts) מקבל `warming?: boolean`; ההשוואה ב-`setAudioInfo` כוללת אותו. `warming` נדלק כשהחימום
   מתחיל ונכבה בכישלון, בזמן, בביטול או במעבר. `AudioPath` לא משתנה (`audioRendition.ts` משותף לבדיקה).

## 3. שלבים

כל שלב הוא commit אחד ועובר `npm run verify`.

| # | שלב | תוצר | קבצים |
|---|---|---|---|
| 0 | מדידה בטלפון (שחרור 1.4.1) | `scWarmUp.ts` משותף למנוע ולבדיקה. בסט `tv-audio`, לכל זרם sc, בסדר הזה: (1) `warmUp` בשיטה א (`warm-fetch`, ומבדיל `FAIL(timeout)` מ-`FAIL(network)`); (2) `probeNative` (= `native`, השדה שהפסיקה קוראת); (3) מיד אחר כך `probeNative` שוב (`native-again`); (4) רק אז `probeHeaders`. שדה חדש אופציונלי `ProbeResult.warm?: { fetch: Outcome; again: Outcome }`. השורה, עם `outcomeField`: `warm-fetch=ok(…ms) native=ok(…ms) native-again=ok(…ms)`. **שער:** הריצה תקפה רק אם בשורת sc אחת לפחות `warm-fetch` > 3000ms או `native` > 5000ms (פגשה שרת קר). אחרת: לחזור אחרי 15 דקות בלי האזנה. **שיטה א:** `native` < 3000ms בכל 6 השורות. **שיטה ב:** יש שורה עם `native` > 5000ms, וכל השורות `native-again` < 3000ms. אם `native-again` > 5000ms בשורה כלשהי של ריצה תקפה — החימום לא עובד, וההחלטה חוזרת לבעלים | `src/diagnostics/probe.ts`, `summary.ts` + בדיקות (כולל עדכון `probe.test.ts:61`: תגים `['audio','audio']`, 2 fetch), `src/player/scWarmUp.ts` + בדיקה (שיטה א), `package.json`, `package-lock.json` (1.4.1), שורה ב-HANDOFF |
| 1 | חימום בנגן נסתר (רק אם שלב 0 בחר בשיטה ב) | `warmUpByMedia(url, { createAudio, signal, timeoutMs })` → `Promise<boolean>`: `<audio>` מושתק, `preload='none'`; true באירוע `playing`, ואז שחרור (pause → removeAttribute('src') → load()); false ב-`error`, בזמן או בביטול; משחרר את הרכיב בכל מקרה | `src/player/scWarmUp.ts` + בדיקה |
| 2 | המנוע | `EngineDeps.warmUp?` (מוזרק; `browser.ts` מחבר את השיטה שנבחרה בשלב 0). ב-`connect()`: לתחנת tvAudio שהזרם הנוכחי שלה הוא sc ועוד לא "חומם" בחיבור הזה — מנגנים את ה-HLS הבא ומפעילים חימום; בהצלחה, מעבר ל-sc. מצב פנימי `warmingFor` (url) ו-`AbortController`. בלי חימום ובלי הסטה רק כש-`deps.warmUp` חסר (סדר 1.4.0: sc קודם). עם `scFailed`, `connect()` באינדקס 0 מדלג על ה-sc ומנגן את `streams[1]` מוסט, בלי חימום. ה-`setAudioInfo` ב-`engine.ts:221` שומר את `warming`. `warming` נקבע רק כ-`true` ונשמט אחרת, כדי שבדיקות `toEqual` קיימות יישארו תקפות | `src/player/engine.ts` + `engine.test.ts`, `src/player/browser.ts` |
| 3 | הנגן המלא | בזמן ש-HLS מנגן והחימום רץ (`audioInfo.warming`): שורה "עובר לשמע בלבד…" במקום שורת עלות הנתונים, ובלי הודעת סלולר. `shouldWarnCellular(..., path, warming)` | `src/player/dataCost.ts` + בדיקה, `src/pages/NowPlaying.tsx` |
| 4 | שחרור 1.5.0 | גרסה, מסמכים (AGENTS — HLS choice; HANDOFF; ARCHITECTURE; radio-il-player SKILL — כלל החימום), סקירה סופית (opus), דחיפה ל-`main` | מסמכים, `package.json`, `package-lock.json` |

גל א: 0 ושחרור 1.4.1 → דוח מהטלפון → שער. גל ב: 1 (אם שיטה ב). גל ג: 2. גל ד: 3 (תלוי בטיפוס משלב 2). גל ה: 4.

## 4. בדיקות (חייבות להיכשל על הקוד הישן)

| שלב | בדיקות |
|---|---|
| 0 | `the sc line reports warm-fetch, native and native-again with outcomeField`; `sc probe order: warm-up fetch (no-cors), then audio element, then a second audio element; probeHeaders last`; `a signal aborted during the warm-up returns cancelled`; `warmUp uses mode no-cors, cache no-store, credentials include`; `warmUp resolves true when the response arrives and aborts the body`; `false on a network error`; `false after the time limit (reported as timeout), and the request is aborted`; `false at once when the signal is aborted` |
| 1 | `warmUpByMedia: true on playing and the element is released`; `false on error`; `false after the limit, released`; `false at once when aborted` |
| 2 | `a tvAudio station with sc first plays its HLS at once and starts a warm-up`; `after a successful warm-up it switches to sc and reports path direct`; `a failed warm-up keeps HLS`; `pause during the warm-up aborts it and never switches`; `a station change during the warm-up drops the old switch (generation)`; `if sc fails after the switch, the engine falls back to HLS`; `a warm-up that ends while HLS is still loading switches at once`; `an outside pause (phone call) aborts the warm-up (signal.aborted) and never switches`; `pause() (sleep timer) aborts the warm-up`; `the switch does not enter paused (selfPausing through release)`; `sc that does not start within SC_SWITCH_LIMIT_MS (advance ≥ 6000ms) goes back to HLS, and the retry cycle skips sc without a warm-up`; `HLS fatal while warming plays the sc cold, without a warm-up, and never replays the failed HLS first`; `warming stays true after hls.js loads and after onBitrate`; `a tvAudio station with HLS first (no sc) never warms` (בדיקת שמירה); `NotAllowedError on the switch play() → paused`; `without warmUp in deps the 1.4.0 order stays (sc first)` (בדיקת שמירה). Fixture: `[{url: sc, format:'aac'}, {url: m3u8, format:'hls', audioOnly:true}]` |
| 3 | `no cellular warning while warming`; `dataCost line hidden while warming` |

## 5. סיכונים

| סיכון | הפחתה |
|---|---|
| `fetch` במצב `no-cors` לשרת השמע נחסם או נכשל בטלפון | החימום מחזיר false; נשארים ב-HLS (יקר, אבל עובד). דוח הבדיקה לא משתנה; הבעלים רואה "שמע בלבד" או לא בנגן המלא. |
| התשובה מגיעה מהר אבל השרת עדיין לא "חם" (כותרות לפני נתונים) | שלב 0 מודד את זה לפני בנייה. המעבר עוצר את ה-HLS מיד; אם ה-sc לא מתחיל תוך 5 שניות (בפועל 6–7, כי השומר בודק כל 2 שניות), חוזרים ל-HLS ולא מנסים sc שוב עד הקשה. שקט מרבי: כ-7 שניות + התחלת HLS. |
| שקט של כ-2 שניות, וקפיצה קדימה של כ-15–25 שניות בתוכן, בזמן המעבר | HLS מנגן כ-15–25 שניות אחרי השידור החי; sc קרוב לחי. פעם אחת בכל הפעלה. הבעלים מאשר את המספרים המתוקנים. |
| בזבוז: HLS עד המעבר | בפועל כ-2–3MB לכל הפעלה (hls.js טוען כ-4 מקטעים מראש), לא 1MB. טווח: תלוי באורך המקטע, שלא ידוע במאגר. עדיין זול מאוד לעומת שעה ב-HLS (310–420MB). |
| שבירת כלל `generation` (צליל אחרי השהיה) | בדיקות 2 בשם. החימום מבוטל ב-`release()`. |
| Media Session / הודעת מסך הנעילה מהבהבת במעבר | במעבר המצב עובר playing → loading → playing. Media Session מציג `loading` כ"מנגן" (`mediaSession.ts:33`). המטא-דאטה משתנה רק עם `station.id` (`:88`). במסך האפליקציה "מתחבר…" וסמל טעינה יופיעו לכמה שניות. |
| מעבר כשהמסך נעול | מותר (אותו רכיב שכבר ניגן, הפעלה דביקה מההקשה; סבב הניסיון החוזר כבר קורא ל-`play()` ברקע). שער: בדיקה 3 של הבעלים. אם בה השמע נעצר — 1.5.1: מעבר רק כשהדף גלוי; אם החימום הסתיים כשהדף מוסתר, המעבר קורה ב-`visibilitychange` הבא ל-`visible`. |

## 6. מחוץ לתחום

- שינוי ב-`scAudioUrl`, ברשימת 9 הערוצים, בלשונית.
- חפיפה (crossfade) ושני רכיבים שמנגנים יחד: אין מעבר בלי שקט. רכיב החימום של שיטה ב מושתק, מנגן לבד עד `playing` ומשתחרר. אם שיטה ב נבחרת, שלב 4 מעדכן ב-AGENTS את השורה "one `<audio>`".
- שרת, proxy.

## 7. בדיקה לבעלים (בטלפון)

0. לפני הכול (1.4.1): לא להאזין 15 דקות. לפתוח `#/check`, להריץ "טלוויזיה כשמע" ב-Wi-Fi, להעתיק ולשלוח את הדוח. הריצה ארוכה יותר: עד כדקה לכל ערוץ שמע בלבד (כ-5 דקות נוספות).
1. לא להאזין לקשת 12 חמש דקות. ללחוץ עליו ב"כשמע". לרשום כמה שניות עד שיש קול.
2. לפתוח את הנגן המלא. לחכות 15 שניות. לרשום: היה שקט קצר? כמה שניות? הופיע לרגע "מתחבר…"? האם כתוב "שמע בלבד"?
3. לא להאזין לערוץ 13 חמש דקות. ללחוץ עליו ולנעול את המסך מיד. אחרי דקה: האם יש קול? לפתוח את המסך ואת הנגן המלא: האם כתוב "שמע בלבד"?
4. להשהות 2 דקות. להמשיך. לרשום כמה שניות עד שיש קול.

## 8. שערי התוכנית

| שער | סוכן · מודל | תוצאה |
|---|---|---|
| שיפור | `general-purpose` לקריאה בלבד · opus | 6 חובה + 1 כדאי, כולם נכנסו: שלב 0 למדידה בטלפון ושער לפני המנוע (החימום לא מוכח; דוח 1.4.0 רומז שלא), מעבר דרך `connect()` עם `streamIndex` מוגדר וביטול במקום אחד, מעבר גם ב-`loading` ומגבלת 5 שניות ל-sc, `warming` ב-`AudioInfo` ולא ב-`AudioPath`, מספרים מתוקנים (2–3MB, קפיצה 15–25 שניות), כלל מעבר כשהמסך נעול ורשימת בדיקה מדויקת, בדיקות עם ה-fakes הקיימים. |
| QA | `general-purpose` לקריאה בלבד · opus | 44 טענות נבדקו, 9 נכשלו. 3 חוסמים, כולם תוקנו: שער מדיד לשלב 0 (ריצה תקפה רק אם פגשה שרת קר; ספים מספריים לשיטה א / ב), שלב 1 מתאר עכשיו את שיטה ב, וכלל אחד אחרי כשל sc. תיקונים: כשל ב-HLS המוסט מנסה sc קר, `warming` נשמר אחרי ה-await, תיאור נכון של Media Session, פורמט שורה עם `outcomeField`, בדיקות קיימות שמשתנות, קבצי 1.4.1, סדר `probeHeaders` אחרון, "מתחבר…" ברשימת הבעלים, זמן הריצה. פסיקה: עובר אחרי תיקונים. |

## 9. תוצאת שלב 0 (דוח הבעלים, 1.4.1, 17.12.2026)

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

סעיף זה גובר על כל טקסט סותר למעלה.

1. **היקף.** קבוע `WARM_SWITCH_IDS` ב-`src/data/index.ts`: `keshet-12-audio`, `now-14-audio`, `knesset-audio`, `channel-16-audio`
   (הערוצים שבהם `native` אחרי החימום היה מתחת ל-0.5 שניות). רק בהם: HLS מיד + חימום בשיטה א + מעבר.
   `reshet-13-audio` ו-`economy-10-audio`: בלי שינוי מ-1.4.0 (sc קודם, קר, `LOAD_LIMIT_MS`).
2. **השיטה.** שיטה א בלבד (`warmUp` מ-`scWarmUp.ts`, כבר קיים מ-1.4.1). שלב 1 (שיטה ב) מבוטל.
3. **מעבר מיד אחרי החימום.** החום נעלם כשהחיבור נסגר (`native-again` איטי בשלוש שורות). לכן המעבר קורה באותו רגע שהחימום מסתיים,
   בלי המתנה. אם החימום מסתיים כשהמצב כבר לא `loading`/`playing` — אין מעבר.
4. **שאר התוכנית בתוקף** (סעיפים 2.3–2.6, שלב 2 ושלב 3, הבדיקות של שלב 2 ו-3, הסיכונים, רשימת הבדיקה של הבעלים).
   בבדיקות של שלב 2 נוספות: `only stations in WARM_SWITCH_IDS warm and switch`; `reshet-13 and economy-10 keep sc first, cold` (בדיקת שמירה).
5. **שלבים:** שלב 2 (מנוע + `WARM_SWITCH_IDS` + `browser.ts` מחבר את `warmUp`), שלב 3 (נגן מלא), שלב 4 (שחרור 1.5.0, סקירה סופית opus).
   גלים: א: 2. ב: 3. ג: 4. קבצים נוספים לשלב 2: `src/data/index.ts` (הקבוע בלבד) + בדיקה ב-`src/data/stations.schema.test.ts`.
7. **בקשת הבעלים (17.12.2026): "בדיקת שידורים" בסוף כל מסך.** היום הקישור קיים רק בדף הרדיו (`Home.tsx:153-157`).
   קומפוננטה `src/components/CheckLink.tsx` (הקישור + `VersionTag`) בסוף `Home`, `Tv` ו-`TvAudio`. הקישור פותח את הקבוצה של המסך:
   `#/check?set=radio`, `#/check?set=tv`, `#/check?set=tv-audio`. `App.tsx` מזהה `#/check` גם עם `?set=`. `Diagnostics.tsx` קורא את
   `set` מהכתובת כערך התחלתי (ערך לא מוכר → `radio`). פונקציה טהורה `setFromHash(hash)` + בדיקה. שלב חדש **2א**, בגל א במקביל לשלב 2
   (קבצים נפרדים: `CheckLink.tsx`, `Home.tsx`, `Tv.tsx`, `TvAudio.tsx`, `App.tsx`, `Diagnostics.tsx`, `src/diagnostics/sets.ts` + בדיקה).
   צילומים 360/390 של סוף שלושת המסכים.
6. **ערוץ 10 כלכלה:** בדוח 1.4.1 `native=FAIL(AbortError)` פעמיים; ב-1.4.0 ניגן אחרי 10.7 שניות. לא משנים עכשיו; הבעלים מדווח אם הוא לא מנגן.

| שער (גרסה 2) | סוכן · מודל | תוצאה |
|---|---|---|
| שיפור | — | ממתין |
| QA | — | ממתין |
