# תוכנית מימוש — radio_il 1.4.0: לשונית "טלוויזיה כשמע" עם שמע בלבד

מצב: גרסה 2, עברה שיפור (opus, פעמיים) ו-QA (opus). **אושרה על ידי הבעלים 17.12.2026.** גרסה חיה: 1.3.1.
שער התוכנית (כלל הבעלים): סוכן שיפור (opus) ואחריו סוכן QA (opus), לפני שהבעלים רואה אותה.

## 1. הבעיה ובקשות הבעלים

1. "טלוויזיה כשמע" מוריד את כל השידור, תמונה וקול יחד. דוח הטלפון (1.3.0, 39/39): `audio=muxed` בכל הערוצים.
   הצריכה ברמה הנמוכה ביותר: 206–562MB לשעה. שמע בלבד היה עולה כ-30–60MB לשעה.
2. בקשות הבעלים (17.12.2026):
   - ב"טלוויזיה כשמע" יהיו רק 9 ערוצים: כאן 11, קשת 12, רשת 13, עכשיו 14, i24NEWS עברית, ערוץ הכנסת,
     ערוץ 16, ערוץ 10 כלכלה, הידברות.
   - "טלוויזיה כשמע" תהיה לשונית נפרדת, כמו "רדיו" ו"טלוויזיה". היום היא קבוצה בדף הרדיו.
   - ערוצים בערבית יוצאים מהכול: תחנת הרדיו `a-shams` (א-שמס, הקבוצה `arabic`) וערוץ הטלוויזיה `makan-33` (מכאן 33).
     כאן רק"ע (רוסית) וערוץ 9 (רוסית) אינם בערבית ונשארים.

## 2. הראיה (בדיקת הבעלים בטלפון, 17.12.2026)

שני סוכני חשיבה (opus), כל אחד לבד, מצאו בקוד של yt-dlp (`extractor/redge.py`) שמקור השידור של Redge
(`r.il.cdn-redge.media`) מגיש את אותו `.livx` בכמה דרכים. מחליפים רק את המקטע הראשון בנתיב:
`livehls` (HLS), `livedash` (DASH), `livess` (Smooth), `sc` (שמע בלבד, כמו רדיו).

| כתובת שהבעלים פתח ב-Chrome | תוצאה |
|---|---|
| `https://r.il.cdn-redge.media/livedash/oil/freetv/live/channel16/live.livx` | קובץ ירד (כנראה מניפסט DASH) |
| `https://r.il.cdn-redge.media/sc/oil/freetv/live/channel16/live.livx` | **קול מתנגן בנגן של Chrome** |
| `https://kancdn.medonecdn.net/livedash/oil/kancdn-live/live/kan11/live.livx` | קובץ ירד |
| `https://kancdn.medonecdn.net/sc/oil/kancdn-live/live/kan11/live.livx` | **404** (הופנה ל-`avcom-bezeq.tv/webcache/redge-il/sc/...`) |

מסקנה: `sc` קיים ב-Redge של FreeTV, ולא בכאן.

## 3. הרעיון

1. **רשימה קבועה.** `TV_AUDIO_IDS` (9 מזהים, בסדר הזה: `kan-11`, `keshet-12`, `reshet-13`, `now-14`, `i24-he`, `knesset`, `channel-16`, `economy-10`, `hidabroot`) ב-`src/data/index.ts`. רק הערוצים האלה נגזרים ל-`<tv-id>-audio`.
   המזהים של 9 הערוצים לא משתנים. מועדף של ערוץ שיוצא (מהרשימה, או בערבית) נמחק בשקט (`parsePrefs` מסנן מזהים לא מוכרים): זו בחירת הבעלים.
2. **שמע בלבד.** לכל ערוץ ברשימה שיש לו זרם `https://r.il.cdn-redge.media/livehls/oil/<path>/live.livx/playlist.m3u8`,
   הזרם הראשון הוא `https://r.il.cdn-redge.media/sc/oil/<path>/live.livx`, כזרם קול רגיל ב-`<audio src>` (כמו תחנת רדיו).
   אם הוא נכשל, המנוע עובר לזרם הבא: ה-HLS של היום.
   - כיסוי: 6 מתוך 9 — קשת 12, רשת 13 (Redge הוא הזרם השני שם), עכשיו 14 (`ch14`), ערוץ הכנסת, ערוץ 16,
     ערוץ 10 כלכלה (`calcala-live`). כאן 11, i24NEWS והידברות נשארים ב-HLS (מארחים אחרים).
   - אותו שרת, אותו נתיב, כתובת ציבורית בלי אסימון. אין עקיפה של DRM, אסימון או חסימה גאוגרפית. אין שרת ואין proxy.
   - `<audio src>` אינו דורש CORS (המנוע אינו קובע `crossOrigin`). ניגון ברקע: כמו רדיו רגיל.
3. **לשונית שלישית.** `Tabs` מקבל לשונית "טלוויזיה כשמע" (`#/tvaudio`).
   - `radioStations` נשאר: רדיו + 9 הרשומות של tvAudio. ממנו נבנים המזהים המוכרים של המועדפים, הנגן המלא ו-Media Session.
     ייצוא חדש ב-`src/data/index.ts`: `tvAudioStations` (9 הרשומות, לפי הסדר של `TV_AUDIO_IDS`). `Home` בונה קבוצות וחיפוש
     מ-`broadcastRadioStations`. המועדפים, "האזנת לאחרונה" והנגן הקטן המשוחזר ב-`Home` נשארים על `radioStations`.
   - דף חדש `src/pages/TvAudio.tsx`: כותרת h1 "טלוויזיה כשמע" ו-`<Tabs active="tvaudio" />`. רשימה אחת של 9 שורות
     `tvAudioStations`, בלי כותרות קבוצה. כל שורה: הקשה מנגנת, כוכב מועדף 44px לפחות. בלי חיפוש, בלי "האזנת לאחרונה"
     ובלי מועדפים בדף הזה. למטה: `MiniPlayer`, או הנגן הקטן המשוחזר של התחנה האחרונה (כל תחנה, כמו ב-Home).
     `RestoredMiniPlayer` עובר לקובץ `src/components/RestoredMiniPlayer.tsx`, ו-Home מייבא אותו.
   - `Tabs`: הטיפוס `'radio' | 'tv' | 'tvaudio'`, `tabs` מיוצא, `aria-label="מעבר בין המסכים"`. `App.tsx`: `#/tvaudio` לפני `<Home />`.
     הודעת אין רשת וכפתור "חזרה" של Android עובדים בלי שינוי. רק טוקנים, בלי hex ובלי ימין/שמאל פיזי.
   - "הבא"/"הקודם" (בנגן המלא ובמסך הנעילה) נשארים בתוך הלשונית: `sameTab(list, station)` ב-`neighbors.ts`.
     החץ "חזרה" בנגן המלא מוביל ל-`#/tvaudio` כשהתחנה מקבוצת tvAudio, אחרת ל-`#/`.
   - מונח אחד: "טלוויזיה כשמע" לקבוצה (`groupLabels.tvAudio`) וללשונית; "שמע בלבד" לנתיב בלי תמונה (כמו היום).

## 4. שלבים

כל שלב הוא commit אחד ועובר `npm run verify`.

| # | שלב | תוצר | קבצים |
|---|---|---|---|
| 1 | נתונים: רשימה, גזירה, ערבית | `TV_AUDIO_IDS` (9). `src/data/scAudio.ts` · `scAudioUrl(url)` טהורה: מחזירה כתובת `sc` או `null` (רק `r.il.cdn-redge.media`, רק `https`, רק הצורה המדויקת). `toTvAudio` מוסיף את זרם ה-sc ראשון (`format: 'aac'`, בלי `audioOnly`), ואחריו הזרמים של הערוץ עם `audioOnly`. מחיקת `a-shams` מ-`stations.json` ו-`makan-33` מ-`tv.json`. הקבוצה `arabic` יוצאת מהסכמה, מ-`radioGroupOrder` ומ-`groupLabels`. גם `tvAudio` יוצאת מ-`radioGroupOrder`. `groupLabels.tvAudio = 'טלוויזיה כשמע'`. ייצוא `tvAudioStations` | `src/data/index.ts`, `src/data/scAudio.ts` + בדיקה, `src/data/stations.json`, `src/data/tv.json`, `src/data/stations.schema.ts`, `src/data/stations.schema.test.ts`, `src/diagnostics/sets.test.ts` (ציפיות חדשות: tv-audio = 9 ערוצים; זרם sc אם יש, ואחריו בדיוק הזרמים של הערוץ), `src/state/sections.test.ts` ו-`src/state/sections.ts` (אין קבוצה מקופלת כברירת מחדל: `collapsedByDefault = []`; הקיפול הידני נשאר) |
| 2 | לשונית ודף | לפי סעיף 3.3. `Home.tsx`: קבוצות וחיפוש מ-`broadcastRadioStations`. קיצורי ה-manifest לא משתנים. `check-pwa.cjs`: במצב לא מקוון עוברים ל-`#/tvaudio`, ה-h1 "טלוויזיה כשמע", והודעת אין רשת פעם אחת | `src/components/Tabs.tsx` + `tabs.test.ts`, `src/App.tsx`, `src/pages/TvAudio.tsx` (חדש), `src/components/RestoredMiniPlayer.tsx` (חדש), `src/pages/Home.tsx`, `scripts/check-pwa.cjs` |
| 3 | דוח הבדיקה | פונקציה טהורה `probePathFor(stream, mode)`. במצב `audio-lowest`, זרם שאינו HLS נבדק בנגן `<audio>` של הדפדפן: בלי קריאת master ובלי hls.js. הוא מדווח `native=…`, `hlsjs=null`, `audio=sc bitrate=unknown`. `AudioProbe.path` מקבל ערך `'sc'`. `probeNative` מקבל פרמטר תג (`audio`/`video`). תיקון: רמה בלי codecs מדווחת `unknown`, לא `audio-only`. `Diagnostics.tsx`: `AudioLine` (sc → "שמע בלבד (sc)"), `LevelLine` (codecs לא ידועים → "לא ידוע"), `setNotes['tv-audio']` ("שמע בלבד כשיש, אחרת האיכות הנמוכה ביותר") | `src/diagnostics/probe.ts`, `src/diagnostics/summary.ts` + בדיקות, `src/pages/Diagnostics.tsx` |
| 4 | "שמע בלבד" בנגן המלא | מנוע: ב-`connect()`, אחרי `let useNative` (`engine.ts:198`): `if (stream.format !== 'hls' && station.group === 'tvAudio') this.setAudioInfo({ path: 'direct', bitrate: null })` (שורה אחת, לפני כל await; `:189` מנקה בכל זרם חדש, וה-HLS של הגיבוי קובע `lowest-level`). `AudioPath` מקבל `'direct'`. `NowPlaying`: כש-`path==='direct'` מוצג "שמע בלבד" בלי מספר. `shouldWarnCellular(station, state, metered, path?: AudioPath | null)` מחזיר false כש-`path==='direct'`; `NowPlaying.tsx:89` מעביר `audioInfo?.path`. שורה נפרדת `<p className="text-center text-sm text-muted">שמע בלבד</p>` מחוץ לבלוק עלות הנתונים (שם `bitrate: null` מסתיר הכול). `sameTab` ב-`neighbors.ts`; `NowPlaying` ו-`browser.ts`: לתחנה מקבוצת tvAudio הרשימה היא `tvAudioStations` (סדר הדף); לשאר `orderStations(broadcastRadioStations, favorites)` (סדר הרדיו כמו היום). החץ "חזרה" ב-`NowPlaying` לפי הקבוצה | `src/player/engine.ts` + `engine.test.ts`, `src/player/audioRendition.ts` (הטיפוס בלבד), `src/player/dataCost.ts` + בדיקה, `src/pages/NowPlaying.tsx`, `src/player/neighbors.ts` + `neighbors.test.ts`, `src/player/browser.ts` |
| 5 | שחרור 1.4.0 | גרסה, מסמכים, סקירה סופית (opus), דחיפה ל-`main` | `package.json`, `package-lock.json`, AGENTS.md (Data: `toTvAudio` רק ל-`TV_AUDIO_IDS`, sc ראשון; HLS choice: הנתיב `direct`/sc; Routing: `#/tvaudio`), `ARCHITECTURE.md:8, :38`, `docs/MAP.md:8` (ערוץ חדש נכנס לכשמע רק דרך `TV_AUDIO_IDS`), `.claude/skills/radio-il-streams/SKILL.md:13`, HANDOFF, README |

שלב 2 ושלב 3 תלויים ברשימה של שלב 1. לכן: גל א: 1. גל ב (במקביל): 2, 3, 4 (קבצים נפרדים). גל ג: 5.

## 5. בדיקות

| שלב | בדיקות (חייבות להיכשל על הקוד הישן) |
|---|---|
| 1 | `scAudioUrl maps a Redge livehls url to sc`; `maps the ch14 and calcala-live paths`; `returns null for a Kan url (no sc there: 404 on the phone)`; `returns null for other hosts, http, or another path`; `only the 9 chosen channels become tv-audio entries`; `toTvAudio puts the sc stream first and keeps the HLS streams after it`; `reshet-13 gets sc first, then cloudfront, then Redge HLS`; `exactly 6 tv-audio entries get an sc stream`; `no station or channel is in Arabic: stationSchema rejects group 'arabic'; a-shams and makan-33 gone`; `tv-audio entries follow TV_AUDIO_IDS order and every id exists in tv.json with a stream` (בדיקת שמירה); עדכון בדיקות קיימות: `stations.schema.test.ts:38` (ערוצים '11, 12, 13, 14, 15, 23' בלי '33'), `:70-82` (נכתבת מחדש על 9 המזהים; `audioOnly` רק על זרמי HLS), `:100` (`broadcastRadioStations`), `sets.test.ts:73-79`, `sections.test.ts:18-48`; `no tv channel stream is changed by the derivation (tv.json has no sc url; tvChannels streams equal tv.json minus makan-33)` (בדיקת שמירה, לא רגרסיה) |
| 2 | `tabs.test.ts`: `tabs.map(t => t.href)` שווה `['#/', '#/tv', '#/tvaudio']`; `check:pwa` (לא מקוון ב-`#/tvaudio`); צילומים 360/390 של שלוש הלשוניות |
| 3 | `probePathFor returns native-audio for an aac stream in audio-lowest mode`; `audioText labels an sc path` (`audio=sc bitrate=unknown`; בדיקת שמירה); `toReport on an sc result with native set and hlsjs null`; `a level without codecs reports unknown`; עדכון `summary.test.ts:50-53` |
| 4 | `engine reports path direct for a non-HLS stream of a tvAudio station and clears it when the HLS fallback starts`; `no cellular warning on the direct path`; `next after the last tv-audio entry is the first tv-audio entry, and a radio station never steps into tv-audio` |

## 6. סיכונים

| סיכון | הפחתה |
|---|---|
| `sc` אינו קיים לחלק מ-6 הערוצים | המנוע עובר לזרם הבא. דוח הבדיקה מראה איזה ערוץ עובד. |
| sc לא עונה | עיכוב של 15 שניות (`LOAD_LIMIT_MS`) בכל הקשה ובכל סבב ניסיון חוזר. אם הדוח מראה timeout, מסירים את sc לאותו ערוץ. |
| כתובת sc מפנה למטמון אחר (כמו בכאן) | `<audio>` עוקב אחרי הפניות בלי CORS. אם המטמון עונה 404, המנוע עובר לזרם הבא מיד. |
| sc נקטע אחרי שהתחיל לנגן (`ended` / תקיעה) | המנוע עובר ל-HLS. אם גם ה-HLS נכשל, סבב הניסיון החוזר מתחיל שוב מ-sc (`engine.ts:320`). הנגן המלא מפסיק להראות "שמע בלבד" (שלב 4), כך שהבעלים רואה את זה. |
| `sc` משדר קצב גבוה (למשל 256kbps) | גם 256kbps הם כ-115MB לשעה: עדיין פחות מהיום. |
| תוכן שונה או השהיה גדולה ב-`sc` | הבעלים מאזין ומשווה (סעיף 8). |
| מועדפים של ערוצים שיוצאים נמחקים | בחירת הבעלים. המזהים של הערוצים שנשארים לא משתנים. |
| הפורמט האמיתי הוא MP3 ולא AAC | `format` משמש רק להבחנה HLS / לא HLS. `<audio>` מזהה את התוכן לבד. |
| 3 לשוניות צפופות ב-360 | צילום 360 הוא שער חוסם בשלב 2. אם "טלוויזיה כשמע" גולשת: "כשמע". |

## 7. מחוץ לתחום

- נגן DASH (Shaka) לכאן 11: ה-`livedash` של כאן הוריד קובץ. רעיון לגרסה הבאה.
- שרת, proxy, Cloudflare Worker, ממסר בבית.
- שינוי ב-`audioRendition.ts` (חוץ מהטיפוס `AudioPath`), ב-`lowestLevel.ts`, ב-`audioOnlyBuffer.ts`. במנוע: רק השורה של שלב 4.
- הכתובות של ערוצי 13 (הריאליטי, החופשה): הם יוצאים מ"טלוויזיה כשמע". בטלוויזיה הם לא משתנים.

## 8. בדיקה לבעלים (בטלפון)

1. בדוק ש-3 לשוניות מופיעות: רדיו, טלוויזיה, טלוויזיה כשמע. בדף הרדיו אין ערוצי טלוויזיה ואין קבוצת ערבית. בטלוויזיה אין מכאן 33.
2. הרץ "טלוויזיה כשמע" בדף הבדיקה ב-Wi-Fi. שלח את הדוח (9 ערוצים, 16 שורות: `playing x/16`).
3. נגן ערוץ 16 כשמע. בנגן המלא כתוב "שמע בלבד".
4. נגן עכשיו 14, ואחריו ערוץ 10 כלכלה. בנגן המלא כתוב "שמע בלבד" (נתיבים שלא נבדקו: `ch14`, `calcala-live`).
5. צא מהאפליקציה ונעל את המסך 5 דקות. הקול ממשיך.
6. נגן ערוץ 16 כשמע 30 דקות. בסוף בדוק שבנגן המלא עדיין כתוב "שמע בלבד".
7. במסך הנעילה לחץ השהיה. חכה 2 דקות. לחץ נגן. הקול חוזר.
8. נגן כאן 11 כשמע. הוא בשידור הרגיל (אין `sc` בכאן). מדוד בערך כמה שניות עד שיש קול.

## 9. שערי התוכנית

| שער | סוכן · מודל | תוצאה |
|---|---|---|
| שיפור (גרסה 1) | `general-purpose` לקריאה בלבד · opus | 3 חובה + 4 כדאי, כולם נכנסו: עדכון בדיקות קיימות וגלים, בדיקת sc בנגן audio בלי hls.js, `path: 'direct'` במנוע, סיכוני מעבר וזמן, מספרים מדויקים, בדיקות טלפון נוספות. |
| שיפור (גרסה 2, אחרי בקשות הבעלים) | `general-purpose` לקריאה בלבד · opus | 4 חובה + 3 כדאי, כולם נכנסו: `radioStations` נשאר (מועדפים לא נמחקים), "הבא/הקודם" וחזרה בתוך הלשונית, רשימת הבדיקות הקיימות שנשברות וסדר 9 הערוצים, תוכן מדויק לדף החדש, `tabs.test.ts` ו-`check:pwa` לא מקוון, מסמכים בשמות, מונח אחד ("טלוויזיה כשמע", "שמע בלבד"). |
| QA | `general-purpose` לקריאה בלבד · opus | 46 טענות נבדקו, 6 נכשלו. 0 חוסמים. כל התיקונים נכנסו: `Diagnostics.tsx` בשלב 3, חתימה ל-`shouldWarnCellular`, שורת "שמע בלבד" נפרדת, סימון בדיקות שמירה, בדיקת `tv.json` אחרי מחיקת מכאן 33, תיאור נכון של סבב הניסיון החוזר, 16 שורות בדוח, מקום מדויק לשורה במנוע, תג ב-`probeNative`, סדר "הבא/הקודם" לפי הדף, AGENTS.md. פסיקה: עובר אחרי תיקונים. |
