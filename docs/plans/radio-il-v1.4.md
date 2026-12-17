# תוכנית מימוש — radio_il 1.4.0: טלוויזיה כשמע בקול בלבד

מצב: טיוטה. תאריך: 17.12.2026. גרסה חיה: 1.3.1.
שער התוכנית (כלל הבעלים): סוכן שיפור (opus) ואחריו סוכן QA (opus), לפני שהבעלים רואה אותה.

## 1. הבעיה

"טלוויזיה כשמע" מוריד את כל השידור, תמונה וקול יחד. דוח הטלפון (1.3.0, 39/39): `audio=muxed` בכל הערוצים.
הצריכה ברמה הנמוכה ביותר: 206–562MB לשעה. ערוץ הריאליטי: כ-1.7GB לשעה. ערוץ החופשה: כ-0.8GB לשעה.
קול בלבד היה עולה כ-30–60MB לשעה.

## 2. הראיה (בדיקת הבעלים בטלפון, 17.12.2026)

שני סוכני חשיבה (opus), כל אחד לבד, מצאו בקוד של yt-dlp (`extractor/redge.py`) שמקור השידור של Redge
(`r.il.cdn-redge.media`) מגיש את אותו `.livx` בכמה דרכים. מחליפים רק את המקטע הראשון בנתיב:
`livehls` (HLS), `livedash` (DASH), `livess` (Smooth), `sc` (קול בלבד, כמו רדיו).

הבעלים פתח ב-Chrome בטלפון:
| כתובת | תוצאה |
|---|---|
| `https://r.il.cdn-redge.media/livedash/oil/freetv/live/channel16/live.livx` | קובץ ירד (כנראה מניפסט DASH) |
| `https://r.il.cdn-redge.media/sc/oil/freetv/live/channel16/live.livx` | **קול מתנגן בנגן של Chrome** |
| `https://kancdn.medonecdn.net/livedash/oil/kancdn-live/live/kan11/live.livx` | קובץ ירד (כנראה מניפסט DASH) |

| `https://kancdn.medonecdn.net/sc/oil/kancdn-live/live/kan11/live.livx` | **404**. הופנה ל-`n-160-4.cdn.avcom-bezeq.tv/webcache/redge-il/sc/...` ושם 404 |

מסקנה: `sc` קיים ב-Redge של FreeTV, ולא בכאן. ערוצי כאן (כאן 11, מכאן 33, כאן חינוכית) נשארים ב-HLS.

## 3. הרעיון

לכל ערוץ שכתובתו בצורה `https://r.il.cdn-redge.media/livehls/oil/<path>/live.livx/playlist.m3u8`,
לנגן קודם את `https://r.il.cdn-redge.media/sc/oil/<path>/live.livx`
כזרם קול רגיל ב-`<audio src>` (כמו תחנת רדיו). אם הוא נכשל, המנוע עובר לזרם הבא: ה-HLS של היום.
- אותו שרת, אותו נתיב, כתובת ציבורית בלי אסימון. אין עקיפה של DRM, אסימון או חסימה גאוגרפית.
- אין שרת ואין proxy. הכלל "בלי שרת" נשמר.
- `<audio src>` אינו דורש CORS (המנוע אינו קובע `crossOrigin`). ניגון ברקע: כמו רדיו רגיל.
- כיסוי צפוי: 28 ערוצים עם זרם `livehls/oil` על `r.il.cdn-redge.media` (נתיבים `freetv`, `ch14`, `calcala-live`). לכל ערוץ זרם sc אחד, שנגזר מזרם ה-livehls הראשון שמתאים, ונכנס ראשון לפני כל הזרמים, גם ב-`reshet-13` (שם Redge הוא הזרם השני). הבעלים בדק רק `freetv`. כאן ושאר המארחים נשארים ב-HLS.

## 4. שלבים

כל שלב הוא commit אחד ועובר `npm run verify`.

| # | שלב | תוצר | קבצים |
|---|---|---|---|
| 1 | גזירת זרם הקול | `src/data/scAudio.ts` · `scAudioUrl(url)` טהורה: מחזירה את כתובת `sc` או `null`. רק המארח `r.il.cdn-redge.media`, רק `https`, רק הצורה המדויקת. `toTvAudio` מוסיף אותה ראשונה (`format: 'aac'`, בלי `audioOnly`), ואחריה הזרמים של היום | `src/data/scAudio.ts` + בדיקה, `src/data/index.ts`, `src/data/stations.schema.test.ts`, `src/diagnostics/sets.test.ts` (עדכון הציפיות: ב-tv-audio כל ערוץ = זרם sc אם יש, ואחריו בדיוק הזרמים של הערוץ עם `audioOnly`; ל-sc אין `audioOnly`) |
| 2 | ערוצי 13 היקרים | `tv.json`: לריאליטי ולחופשה כתובת `index.m3u8` (המאסטר) ראשונה; הכתובת של היום נשארת שנייה | `src/data/tv.json` |
| 3 | דוח הבדיקה | פונקציה טהורה `probePathFor(stream, mode)`. במצב `audio-lowest`, זרם שאינו HLS נבדק בנגן `<audio>` של הדפדפן (כמו `probeNative`, עם רכיב audio): בלי קריאת master ובלי hls.js. הוא מדווח `native=…`, `hlsjs=null`, `audio=sc bitrate=unknown`. `AudioProbe.path` מקבל ערך `'sc'`. תיקון: רמה בלי codecs מדווחת `unknown`, לא `audio-only` (`probeHlsJs`) | `src/diagnostics/probe.ts`, `summary.ts` + בדיקות (לא `sets.test.ts`) |
| 4 | "קול בלבד" בנגן המלא | מנוע: לזרם שאינו HLS בתחנה מקבוצת `tvAudio`, `connect` קובע `setAudioInfo({ path: 'direct', bitrate: null })` (שורה אחת, בלי await חדש; ה-HLS של הגיבוי מחליף אותו כרגיל). `AudioPath` מקבל `'direct'`. `NowPlaying`: כש-`path==='direct'` מוצג "קול בלבד" בלי מספר. `shouldWarnCellular` מחזיר false כש-`path==='direct'` | `src/player/engine.ts`, `src/player/audioRendition.ts` (הטיפוס בלבד), `src/player/dataCost.ts`, `src/pages/NowPlaying.tsx` + בדיקות |
| 5 | שחרור 1.4.0 | גרסה, מסמכים (HANDOFF, AGENTS, ARCHITECTURE, MAP, README), סקירה סופית (opus), דחיפה ל-`main` | מסמכים, `package.json`, `package-lock.json` |

גל א (במקביל): 1, 2. גל ב (במקביל): 3, 4 (קבצים נפרדים). גל ג: 5. אין שני שלבים על אותו קובץ באותו גל.

## 5. בדיקות

| שלב | בדיקות (חייבות להיכשל על הקוד הישן) |
|---|---|
| 1 | `scAudioUrl maps a Redge livehls url to sc`; `returns null for a Kan url (no sc there: 404 on the phone)`; `returns null for other hosts, http, or another path`; `maps the ch14 and calcala-live paths`; `toTvAudio puts the sc stream first and keeps the HLS streams after it`; `reshet-13 gets sc first, then cloudfront, then Redge HLS`; `exactly 28 tvAudio entries get an sc stream`; `tv channels themselves do not change` (בדיקת שמירה, לא רגרסיה) |
| 2 | בדיקת הסכמה הקיימת (https, מבנה) |
| 3 | `probePathFor returns native-audio for an aac stream in audio-lowest mode`; `audioText labels an sc path` (`audio=sc bitrate=unknown`); `a level without codecs reports unknown` |
| 4 | `engine reports path direct for a non-HLS stream of a tvAudio station and clears it when the HLS fallback starts`; `no cellular warning on the direct path` |

## 6. סיכונים

| סיכון | הפחתה |
|---|---|
| `sc` אינו קיים לחלק מערוצי Redge | המנוע עובר לזרם הבא. דוח הבדיקה מראה איזה ערוץ עובד. |
| sc לא עונה | עיכוב של 15 שניות (`LOAD_LIMIT_MS`) בכל הקשה ובכל סבב ניסיון חוזר. אם הדוח מראה timeout, מסירים את sc לאותו נתיב או ערוץ. |
| כתובת sc מפנה למטמון אחר (כמו בכאן: `avcom-bezeq.tv/webcache/redge-il/sc/...`) | `<audio>` עוקב אחרי הפניות בלי CORS. אם המטמון עונה 404, המנוע עובר לזרם הבא מיד. הדוח מראה את זה. |
| sc נקטע אחרי שהתחיל לנגן (`ended` / תקיעה) | המנוע עובר ל-HLS עד ההקשה הבאה. הנגן המלא מפסיק להראות "קול בלבד" (שלב 4), כך שהבעלים רואה את זה. |
| שלב 2 משנה גם את נגן הטלוויזיה (תפריט איכות, זמן התחלה) | הבעלים מריץ גם את הבדיקה "טלוויזיה" ופותח את ערוץ הריאליטי (סעיף 8). |
| `sc` משדר קצב גבוה (למשל 256kbps) | הדוח מראה. גם 256kbps הם כ-115MB לשעה: עדיין פחות מהיום. |
| תוכן שונה או השהיה גדולה ב-`sc` | הבעלים מאזין ומשווה (סעיף 8). |
| ה-ID במועדפים משתנה | לא משתנה: `<tv-id>-audio` נשאר. רק רשימת הזרמים משתנה. |
| הפורמט האמיתי הוא MP3 ולא AAC | `format` משמש רק להבחנה HLS / לא HLS. `<audio>` מזהה את התוכן לבד. |

## 7. מחוץ לתחום

- נגן DASH (Shaka) לערוצי כאן: ה-`livedash` של כאן הוריד קובץ. רעיון לגרסה הבאה.
- שרת, proxy, Cloudflare Worker, ממסר בבית.
- שינוי ב-`audioRendition.ts` (חוץ מהטיפוס `AudioPath`), ב-`lowestLevel.ts`, ב-`audioOnlyBuffer.ts`. במנוע: רק השורה של שלב 4.

## 8. בדיקה לבעלים (בטלפון)

1. הרץ "טלוויזיה כשמע" בדף הבדיקה ב-Wi-Fi. שלח את הדוח.
2. נגן ערוץ 16 מ"טלוויזיה כשמע". בנגן המלא כתוב "קול בלבד".
3. צא מהאפליקציה ונעל את המסך 5 דקות. הקול ממשיך.
4. נגן כאן 11 כשמע. הוא עדיין בשידור הרגיל (אין `sc` בכאן). מדוד בערך כמה שניות עד שיש קול.
5. נגן ערוץ 14 כשמע, ואחריו ערוץ כלכלה 10 כשמע. בנגן המלא כתוב "קול בלבד" (נתיבים שלא נבדקו: `ch14`, `calcala-live`).
5א. הרץ גם את הבדיקה "טלוויזיה" ושלח את הדוח.
6. פתח את ערוץ הריאליטי במסך הטלוויזיה. בדוק שיש תמונה ושתפריט האיכות נפתח.
7. נגן ערוץ 16 כשמע 30 דקות. בסוף בדוק שבנגן המלא עדיין כתוב "קול בלבד".
8. במסך הנעילה לחץ השהיה. חכה 2 דקות. לחץ נגן. הקול חוזר.

הערה: הבדיקה "טלוויזיה כשמע" תיקח בערך פי 1.7 מבעבר (28 שורות נוספות).

## 9. שערי התוכנית

| שער | סוכן · מודל | תוצאה |
|---|---|---|
| שיפור | `general-purpose` לקריאה בלבד · opus | 3 חובה + 4 כדאי, כולם נכנסו: עדכון בדיקות קיימות וגלים (1), בדיקת sc בנגן audio בלי hls.js (3), `path: 'direct'` במנוע בשביל "קול בלבד" ובלי אזהרת סלולר (4), סיכוני מעבר וזמן, מספרים מדויקים, בדיקות טלפון נוספות. |
| QA | — | ממתין |
