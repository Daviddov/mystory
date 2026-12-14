# העלאת האתר ל-Google Cloud Run

המדריך מסביר איך לבנות את האתר כקונטיינר (Docker) ולהריץ אותו ב-Cloud Run. האירוח ב-Vercel ממשיך לעבוד כמו קודם: אותו קוד מתאים לשניהם.

מה כבר מוכן בקוד:

- `next.config.ts` עם `output: "standalone"`: הבנייה מייצרת שרת עצמאי (`.next/standalone/server.js`) עם רק החבילות שהוא צריך, כולל `sharp` והגופנים של ייצוא ה-PDF.
- `Dockerfile` בשורש הפרויקט: בנייה בשלושה שלבים על Node 22 (Debian slim), השרת רץ כמשתמש לא-root, על פורט 8080.
- `.dockerignore`: לא נכנסים לאימג' `node_modules`, `.next`, `.git`, קבצי `.env*`, התיקייה `data/`, הסקריפטים והבדיקות.
- Vercel Analytics ו-Speed Insights נטענים רק כשהאתר רץ ב-Vercel. ב-Cloud Run הם לא נטענים, כך שאין בקשות שנכשלות ל-`/_vercel/insights/*`.

## 1. דרישות מוקדמות (פעם אחת)

1. להתקין את [gcloud CLI](https://cloud.google.com/sdk/docs/install) ולהתחבר:

   ```bash
   gcloud auth login
   ```

2. ליצור פרויקט (או לבחור קיים), ולחבר אליו חשבון חיוב (Billing). בלי חשבון חיוב Cloud Run לא עובד, גם במסגרת השימוש החינמי.

   ```bash
   gcloud projects create mystory-prod --name="mystory"
   gcloud config set project mystory-prod
   ```

3. להפעיל את השירותים הדרושים:

   ```bash
   gcloud services enable run.googleapis.com artifactregistry.googleapis.com \
     cloudbuild.googleapis.com secretmanager.googleapis.com
   ```

4. לבחור אזור. המלצה: `me-west1` (תל אביב), הכי קרוב למשתמשים בישראל. חלופה: `europe-west1` (בלגיה), שבחלק מהשירותים זול יותר. כדאי לבדוק בדף התמחור של Cloud Run את המחיר בכל אזור.

   ```bash
   gcloud config set run/region me-west1
   ```

5. ליצור מאגר אימג'ים ב-Artifact Registry:

   ```bash
   gcloud artifacts repositories create mystory --repository-format=docker --location=me-west1
   ```

## 2. חובה: מצב Supabase

מערכת הקבצים של קונטיינר ב-Cloud Run **זמנית**: כל מה שנכתב אליה נמחק כשהמופע נכבה, וכל מופע רואה רק את העותק שלו. לכן המצב המקומי (קובצי JSON ומדיה בתיקייה `data/`) **לא מתאים לפרודקשן** ב-Cloud Run. התיקייה `data/` בכלל לא נכנסת לאימג'.

בפרודקשן צריך להגדיר את שלושת המשתנים של Supabase (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). הוראות ההקמה של Supabase נמצאות ב-README.md.

## 3. משתני סביבה

יש שני סוגים, וחשוב לא לבלבל ביניהם:

- **משתני בנייה** (build args): נכתבים לתוך קוד הדפדפן בזמן `next build`, ולכן חייבים לעבור בבנייה: משתנה `NEXT_PUBLIC_*` שמוגדר רק בשירות Cloud Run מגיע מאוחר מדי לקוד הדפדפן. ה-Dockerfile שומר את אותם ערכים גם כמשתני סביבה באימג' הסופי, כי קוד השרת קורא חלק מהם בזמן ריצה (למשל `src/lib/config.ts` ו-`src/proxy.ts` קוראים אותם לפי שם מחושב, ו-Next לא מטמיע קריאה כזו בבנייה). כך הבנייה והריצה תמיד תואמות, ואין צורך להגדיר אותם שוב ב-`gcloud run deploy`. כל אלה ציבוריים מטבעם (גם ה-anon key של Supabase), ולכן מותר שיישמרו באימג'.
- **משתני ריצה**: מוגדרים בשירות Cloud Run. **סודות** עוברים דרך Secret Manager ולא נכתבים לאימג' ולא לפקודות.

### משתני בנייה (`--build-arg`, נשמרים גם באימג' לזמן הריצה)

| משתנה | חובה? | הערה |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | **חובה** | הכתובת הציבורית עם https, למשל `https://mystory.example.co.il`. ב-Vercel יש גיבוי אוטומטי (`VERCEL_PROJECT_PRODUCTION_URL`); ב-Cloud Run אין. במצב Supabase הבנייה נכשלת בלעדיו (גם אם הוא ריק או רק רווחים). במצב מקומי האתר עולה, אבל כל הקישורים הקנוניים, מפת האתר והשיתופים מצביעים על `localhost` (ובלוג מופיעה שגיאה `[config] NEXT_PUBLIC_SITE_URL is not set`). בבנייה הראשונה משתמשים בכתובת ה-run.app של השירות (סעיף 4). |
| `NEXT_PUBLIC_SUPABASE_URL` | **חובה** | |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **חובה** | ציבורי, מותר כ-build arg. |
| `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` | רשות | סטטיסטיקה של Plausible. |
| `NEXT_PUBLIC_PLAUSIBLE_SRC` | רשות | כתובת סקריפט של Plausible בהתקנה עצמית. |
| `NEXT_PUBLIC_ENABLE_SW` | לא צריך | רק לפיתוח; בפרודקשן ה-service worker פעיל ממילא. |
| `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` | רשות | ציבוריים (תגית meta). נכנסים לדפי הספרייה שנבנים מראש, לכן עוברים בבנייה (ונשמרים באימג' כמו השאר). |

כדי לשנות אחד מהערכים האלה צריך לבנות אימג' חדש. ערך שמוגדר ב-`--set-env-vars` אמנם גובר בזמן ריצה על הערך שבאימג', אבל קוד הדפדפן ודפי הספרייה שנבנו מראש נשארים עם הערך מהבנייה, ולכן לא להגדיר אותם שם.

### סוד אחד גם בזמן הבנייה: `SUPABASE_SERVICE_ROLE_KEY`

דפי הספרייה (`/`, `/books`, דפי קטגוריות ועוד) נבנים מראש בזמן הבנייה וקוראים את הספרייה מ-Supabase, ולכן הבנייה צריכה את מפתח ה-service role. בלעדיו הבנייה במצב Supabase נכשלת. הוא **לא** עובר כ-build arg (זה היה נשמר באימג'), אלא כ-BuildKit secret: הוא זמין רק לפקודת הבנייה ולא נשמר באף שכבה של האימג'. ה-Dockerfile כבר מוכן לזה (`id=supabase_service_role_key`). ראו סעיף 4. בזמן ריצה הוא מגיע מ-Secret Manager (סעיף 5), לא מהאימג'.

**הגדרת Supabase חלקית עוצרת את הבנייה:** אם ניתן רק חלק משלושת הערכים (הסוד `supabase_service_role_key`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`), הבנייה נכשלת עם הודעת `ERROR: partial Supabase config` במקום לבנות בשקט אימג' במצב מקומי. צריך לתת את שלושתם (פרודקשן), או אף אחד מהם (בנייה במצב מקומי, למשל לבדיקה המקומית בסעיף 4).

### משתני ריצה: סודות (Secret Manager)

| משתנה | מתי צריך |
| --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | **חובה** במצב Supabase. |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | קבצי המדיה (תמונות, הקראה, וידאו) ב-Cloudflare R2. מפתח R2 עם הרשאת Object Read & Write לדלי בלבד. בלעדיהם המדיה נשמרת ב-Supabase Storage. |
| `AUTH_SECRET` | חותם את עוגיית ההתחברות במצב מקומי. במצב Supabase לא בשימוש, אבל לא מזיק להגדיר. |
| `TEXT_API_KEY` | כתיבת סיפורים וניקוד (Gemini). |
| `TTS_API_KEY` | הקראה (Gemini TTS). |
| `IMAGE_API_KEY` | איורים. |
| `VIDEO_API_KEY` | איורים חיים (Veo). |
| `ANTHROPIC_API_KEY` | זיהוי טקסט (OCR) בייבוא, ו-Claude אם נבחר. |
| `CRON_SECRET` | הסיפור היומי המתוזמן (`POST /api/generate/daily`). |

### משתני ריצה: הגדרות רגילות (`--set-env-vars`)

`R2_ACCOUNT_ID` ו-`R2_BUCKET` (יחד עם שני הסודות של R2; מאז 14.12.2026 המדיה נמצאת בדלי `mystory-media`), `ADMIN_EMAILS`, `PODCAST_OWNER_EMAIL`, `AI_WEEKLY_QUOTA`, `TEXT_PROVIDER`, `TEXT_MODEL`, `ANTHROPIC_MODEL`, `NIKUD_PROVIDER`, `DICTA_API_URL`, `TTS_PROVIDER`, `TTS_VOICE`, `TTS_MODEL`, `TTS_ALLOWED_VOICES`, `IMAGE_PROVIDER`, `IMAGE_MODEL`, `IMAGE_SIZE`, `VIDEO_PROVIDER`, `VIDEO_MODEL`, `RATE_LIMIT_*`, `COST_*`. הפירוט של כל אחד נמצא ב-`.env.example`.

**אסור להגדיר בפרודקשן:** `ALLOW_DEV_LOGIN` (כניסת פיתוח בלי סיסמה), `DATA_DIR`.

את `PORT`, `HOSTNAME` ו-`NODE_ENV` לא צריך להגדיר: ה-Dockerfile קובע אותם, ו-Cloud Run מעביר `PORT=8080` בעצמו.

### יצירת הסודות ב-Secret Manager

```bash
# פעם אחת לכל סוד. הפקודה מחכה לערך: להדביק אותו, Enter, ואז Ctrl+D
# (כך הערך לא נשאר בהיסטוריית הפקודות).
gcloud secrets create SUPABASE_SERVICE_ROLE_KEY --data-file=-
# וכך גם TEXT_API_KEY, TTS_API_KEY, IMAGE_API_KEY, VIDEO_API_KEY, ANTHROPIC_API_KEY, CRON_SECRET, AUTH_SECRET
```

צריך לתת לחשבון השירות של Cloud Run (ושל Cloud Build, בשביל הבנייה) הרשאת `Secret Manager Secret Accessor` על הסודות:

```bash
PROJECT_NUMBER=$(gcloud projects describe "$(gcloud config get project)" --format='value(projectNumber)')
for SA in "${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
          "${PROJECT_NUMBER}@cloudbuild.gserviceaccount.com"; do
  gcloud projects add-iam-policy-binding "$(gcloud config get project)" \
    --member="serviceAccount:${SA}" --role="roles/secretmanager.secretAccessor"
done
```

## 4. בנייה

### הדרך המומלצת: `gcloud builds submit` עם קובץ cloudbuild.yaml

`gcloud run deploy --source .` משתמש ב-Dockerfile אוטומטית, אבל **לא** מאפשר להעביר build args ו-secrets לבנייה, ולכן הוא לא מתאים לאתר הזה (הקוד בדפדפן ייבנה בלי כתובת Supabase, והבנייה תיכשל בלי מפתח ה-service role). במקום זה בונים עם Cloud Build וקובץ הגדרות.

לשמור את הקובץ הזה בשם `cloudbuild.yaml` (מחוץ לגיט, או בתוכו: אין בו סודות) ולמלא את הערכים:

```yaml
steps:
  - name: gcr.io/cloud-builders/docker
    entrypoint: bash
    env:
      - DOCKER_BUILDKIT=1
    secretEnv: [SUPABASE_SERVICE_ROLE_KEY]
    args:
      - -c
      - |
        docker build \
          --secret id=supabase_service_role_key,env=SUPABASE_SERVICE_ROLE_KEY \
          --build-arg NEXT_PUBLIC_SITE_URL=${_SITE_URL} \
          --build-arg NEXT_PUBLIC_SUPABASE_URL=${_SUPABASE_URL} \
          --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=${_SUPABASE_ANON_KEY} \
          --build-arg NEXT_PUBLIC_PLAUSIBLE_DOMAIN=${_PLAUSIBLE_DOMAIN} \
          -t ${_IMAGE} .
images: ["${_IMAGE}"]
availableSecrets:
  secretManager:
    - versionName: projects/$PROJECT_ID/secrets/SUPABASE_SERVICE_ROLE_KEY/versions/latest
      env: SUPABASE_SERVICE_ROLE_KEY
substitutions:
  _IMAGE: me-west1-docker.pkg.dev/${PROJECT_ID}/mystory/web:latest
  _SITE_URL: ""
  _SUPABASE_URL: https://xxxx.supabase.co
  _SUPABASE_ANON_KEY: ""
  _PLAUSIBLE_DOMAIN: ""
options:
  dynamicSubstitutions: true
  machineType: E2_HIGHCPU_8
```

את `_SUPABASE_ANON_KEY` חובה למלא (ה-anon key מלוח הבקרה של Supabase); אם הוא נשאר ריק, הבנייה תיכשל בכוונה בגלל הגדרת Supabase חלקית (סעיף 3). ערך שכולו רווחים נחשב ריק.

גם את `_SITE_URL` חובה למלא: זו הכתובת שאליה מצביעים הקישורים הקנוניים, מפת האתר, השיתופים והקישור במייל ההתחברות. הוא ריק בכוונה בתבנית, ובמצב Supabase בנייה עם `_SITE_URL` ריק נכשלת עם הודעה ברורה (במקום לבנות אתר שמצביע על כתובת לא נכונה). בבנייה הראשונה, לפני שיש דומיין משלכם, משתמשים בכתובת ה-run.app של השירות. ל-Cloud Run יש כתובת קבועה מראש בצורה `https://mystory-PROJECT_NUMBER.me-west1.run.app` (שם השירות, מספר הפרויקט והאזור), ואת מספר הפרויקט מקבלים כך:

```bash
gcloud projects describe $(gcloud config get project) --format='value(projectNumber)'
```

אחרי ההעלאה הראשונה (סעיף 5) לבדוק שזו אכן הכתובת של השירות:

```bash
gcloud run services describe mystory --region me-west1 --format='value(status.url)'
```

אם הכתובת שונה, לעדכן את `_SITE_URL`, לבנות מחדש ולהעלות שוב. את הכתובת הזו (ואחר כך גם את הדומיין שלכם, סעיף 7) צריך להוסיף ב-Supabase לרשימת כתובות ההפניה (Authentication, URL Configuration, Redirect URLs); אחרת הקישור במייל ההתחברות לא יחזיר לאתר.

ואז:

```bash
gcloud builds submit --config cloudbuild.yaml .
```

(`dynamicSubstitutions: true` נדרש כי `_IMAGE` משתמש ב-`${PROJECT_ID}` בתוך substitution של המשתמש; בהרצה ידנית של `gcloud builds submit` בלי האפשרות הזו הוא לא מוחלף. `machineType` מקצר את הבנייה; אפשר להוריד אותו ולהשתמש במכונה ברירת המחדל, הזולה והאיטית יותר.)

### בדיקה מקומית (לא חובה)

```bash
docker build -t mystory-local .
docker run --rm -p 8080:8080 -e AUTH_SECRET=local-only mystory-local
# http://localhost:8080
```

בלי משתני Supabase האימג' עולה במצב מקומי עם ספרייה ריקה: טוב לבדיקה שהקונטיינר עובד, לא לפרודקשן. במצב הזה ההתחברות נדחית, אלא אם מוסיפים `-e ALLOW_DEV_LOGIN=1` לפקודת `docker run` (כניסת פיתוח בלי סיסמה: רק לבדיקה במחשב המקומי, **אף פעם** באתר ציבורי).

## 5. העלאה ל-Cloud Run

```bash
gcloud run deploy mystory \
  --image me-west1-docker.pkg.dev/$(gcloud config get project)/mystory/web:latest \
  --region me-west1 \
  --allow-unauthenticated \
  --port 8080 \
  --memory 1Gi \
  --cpu 1 \
  --min-instances 0 \
  --max-instances 2 \
  --concurrency 40 \
  --timeout 300 \
  --cpu-throttling \
  --set-env-vars "ADMIN_EMAILS=me@example.com" \
  --set-secrets "SUPABASE_SERVICE_ROLE_KEY=SUPABASE_SERVICE_ROLE_KEY:latest,TEXT_API_KEY=TEXT_API_KEY:latest,TTS_API_KEY=TTS_API_KEY:latest,IMAGE_API_KEY=IMAGE_API_KEY:latest,VIDEO_API_KEY=VIDEO_API_KEY:latest,ANTHROPIC_API_KEY=ANTHROPIC_API_KEY:latest,CRON_SECRET=CRON_SECRET:latest,AUTH_SECRET=AUTH_SECRET:latest"
```

(להשמיט מ-`--set-secrets` סוד שלא נוצר. את משתני ה-`NEXT_PUBLIC_*` וה-`*_SITE_VERIFICATION` לא מעבירים כאן: הם כבר באימג' מהבנייה, סעיף 3.)

הסבר הדגלים:

| דגל | למה |
| --- | --- |
| `--min-instances 0` | אין מופע פעיל כשאין גולשים, ולכן אין תשלום. המחיר: "התנעה קרה" של כמה שניות בבקשה הראשונה אחרי הפסקה. |
| `--max-instances 2` | תקרה לעלות ולמספר המופעים. ראו גם "מצב בזיכרון של כל מופע" למטה. |
| `--memory 1Gi` | `sharp` (עיבוד תמונות) ויצירת PDF צורכים זיכרון; 512Mi עלול לקרוס. |
| `--timeout 300` | הנתיבים הארוכים באתר (יצירת ספר, תרגום, הקראה, הנפשה) מוגדרים עם `maxDuration = 300` שניות, הערך הגבוה ביותר בקוד. אפשר להעלות עד 3600 אם צריך. |
| `--concurrency 40` | כמה בקשות מופע אחד מטפל בהן במקביל (ברירת המחדל 80). ערך נמוך יותר מגן על הזיכרון כשיש עיבוד תמונות או PDF במקביל. |
| `--cpu-throttling` | חיוב לפי בקשה (request-based billing): משלמים על CPU רק בזמן טיפול בבקשה. הזול ביותר. ראו את ההערה הבאה. |

**הערה חשובה על `--cpu-throttling` ויצירת ספרים:** `/api/generate` ו-`/api/generate/daily` מחזירים תשובה מיד וממשיכים לעבוד ברקע (`after()` של Next.js). עם `--cpu-throttling` ה-CPU מוגבל מאוד אחרי שהתשובה נשלחה, כך שיצירת ספר ברקע עלולה להיתקע או להיקטע. אם משתמשים ביצירת ספרים באתר, להחליף ל-`--no-cpu-throttling` (חיוב לפי מופע, יקר יותר כשמופע פעיל) או לבדוק בפועל שהיצירה מסתיימת.

### הסיפור היומי המתוזמן (רשות)

אם רוצים את הסיפור היומי, ליצור משימה ב-Cloud Scheduler שקוראת ל-`POST https://<הדומיין>/api/generate/daily` עם הכותרת `Authorization: Bearer <CRON_SECRET>`.

## 6. מגבלות שחשוב להכיר

### מגבלת גודל בקשה: 32 MiB

ב-Cloud Run, בקשת HTTP/1 (כמו העלאת קובץ מהדפדפן) מוגבלת ל-**32 MiB**. האתר עצמו מקבל העלאות גדולות יותר, ו**ההגבלות האלה לא שונו בקוד**. ב-Cloud Run כל העלאה מעל 32 MiB תיכשל לפני שהיא מגיעה לאתר (שגיאת 413):

| מה | המגבלה באתר | ב-Cloud Run |
| --- | --- | --- |
| ייבוא "תמונות / PDF" (`/api/import/pages`, `IMPORT_LIMITS.pagesRequestBytes` ב-`src/lib/importers/limits.ts`) | עד 80MB לבקשה | **נכשל מעל 32 MiB** |
| ייבוא חבילת zip (`/api/import/package`, `IMPORT_LIMITS.packageBytes`) | עד 50MB | **נכשל מעל 32 MiB** |
| Server Actions (`serverActions.bodySizeLimit` ב-`next.config.ts`) | עד 50mb | **נכשל מעל 32 MiB** |
| גבול ה-proxy (`proxyClientMaxBodySize` ב-`next.config.ts`) | 85mb | לא רלוונטי מעל 32 MiB |
| העלאת אודיו בסטודיו ובהקלטות (`AUDIO_MAX_BYTES`) | 25MB | עובד |
| תמונה בודדת (`IMPORT_LIMITS.imageBytes`) | 15MB | עובד |

בפועל: ייבוא ספר גדול צריך להתחלק לכמה העלאות קטנות, או להיעשות מהמחשב המקומי (סקריפטי `_push-*`).

### מצב בזיכרון של כל מופע

כמה דברים באתר שמורים בזיכרון של תהליך השרת, ולכן **נפרדים בכל מופע** ונמחקים כשהמופע נכבה:

- מגבלות הקצב (`RATE_LIMIT_*`, `src/lib/rate-limit.ts`): עם 2 מופעים כל מופע סופר לבד, כלומר בפועל עד פי 2 מהמגבלה.
- ההגנה מפני הרצה כפולה של אותה פעולה על אותו ספר (ה-`running` בנתיבי הסטודיו: כתיבה, איור, תרגום, הנפשה, גרסאות, פרטים) ונעילת הספר (`src/lib/book-lock.ts`): עובדות רק בתוך מופע אחד.
- מטמון הדפים: דפי הספרייה נשמרים במטמון (ISR) על הדיסק של כל מופע. כשעורכים ספר, רק המופע שטיפל בעריכה מרענן את הדפים מיד; מופע אחר יראה את השינוי עד יממה אחר כך (`revalidate = 86400`). מופע חדש מתחיל מהגרסה שנבנתה באימג'.

`--max-instances 1` מבטל את רוב הבעיות האלה (במחיר של פחות קיבולת). זה בחירה סבירה לאתר בגודל הנוכחי.

### מערכת קבצים זמנית

כל קובץ שהשרת כותב לדיסק נמחק כשהמופע נכבה, ולכן מצב Supabase חובה (סעיף 2). גם כלי הסנכרון "push" מהאדמין קורא את `.env.supabase` מהמחשב המקומי ולא מיועד לרוץ בשרת.

### מפתח ההצפנה של Server Actions

Next.js יוצר מפתח הצפנה חדש בכל בנייה. כל המופעים מאותו אימג' חולקים אותו מפתח, אבל דף שנפתח לפני העלאת גרסה חדשה עלול לקבל שגיאה "Failed to find Server Action" עד רענון. אם זה מפריע, אפשר לקבע מפתח קבוע עם `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`. לפי התיעוד של Next.js 16 (`node_modules/next/dist/docs/01-app/02-guides/self-hosting.md`) המפתח נקבע בזמן הבנייה ונכתב לתוצרי הבנייה, ובזמן ריצה משתנה סביבה באותו שם גובר על הערך שבתוצרים. לכן מעבירים אותו בשני המקומות, ותמיד כסוד:

1. יוצרים מפתח (בסיס 64 של 32 בתים) ושומרים אותו ישר ב-Secret Manager, בלי להציג אותו:

   ```bash
   openssl rand -base64 32 | tr -d '\n' | gcloud secrets create NEXT_SERVER_ACTIONS_ENCRYPTION_KEY --data-file=-
   ```

2. בנייה: ה-Dockerfile מקבל אותו כ-BuildKit secret אופציונלי (`id=server_actions_encryption_key`), בדיוק כמו מפתח ה-service role, ולא כ-build arg (build arg לא מוגדר ב-Dockerfile ולכן היה נזרק בשקט, ובכל מקרה היה נשמר בהיסטוריית האימג'). ב-`cloudbuild.yaml` (סעיף 4) מוסיפים את הסוד ל-`secretEnv` ול-`availableSecrets`, ולפקודה:

   ```
   --secret id=server_actions_encryption_key,env=NEXT_SERVER_ACTIONS_ENCRYPTION_KEY \
   ```

3. ריצה: מוסיפים ל-`--set-secrets` בסעיף 5 את `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY=NEXT_SERVER_ACTIONS_ENCRYPTION_KEY:latest`.

שימו לב: כיוון ש-Next.js כותב את המפתח לתוצרי הבנייה, הוא נמצא גם בקבצים שבתוך האימג'. לכן האימג' צריך להישאר ב-Artifact Registry פרטי. בלי הסוד הבנייה עובדת כרגיל, עם מפתח חדש בכל בנייה.

## 7. דומיין משלכם

הדומיין של האתר הוא `my1story.top` (נקנה ב-Spaceship). מיפוי דומיין ישיר של Cloud Run לא זמין באזור me-west1, ו-Firebase Hosting מעביר לשירות רק את העוגייה `__session`, מה שהיה שובר את ההתחברות ואת ההתקדמות בשיעורים. לכן הדומיין עובר דרך Cloudflare (חינם), ו-Worker מעביר כל בקשה לשירות ב-Cloud Run כמו שהיא.

1. ב-Cloudflare: להוסיף את האתר `my1story.top` בתוכנית Free ולהעתיק את שני ה-nameservers שהוא נותן.
2. ב-Spaceship: בניהול הדומיין, להחליף את ה-Nameservers לשני אלה של Cloudflare (העדכון לוקח מדקות עד כמה שעות).
3. ב-Cloudflare, Workers & Pages: ליצור Worker ולהדביק בו את [deploy/cloudflare-worker.js](../deploy/cloudflare-worker.js). אם כתובת ה-run.app של השירות משתנה, לעדכן בו את `ORIGIN`.
4. בהגדרות ה-Worker, Settings ← Domains & Routes ← Add Custom Domain: להוסיף `my1story.top` ו-`www.my1story.top`. Cloudflare יוצר את רשומות ה-DNS ואת תעודת ה-HTTPS לבד. `www` מופנה לכתובת בלי `www`.
5. ב-Supabase, Authentication ← URL Configuration: לשנות את Site URL ל-`https://my1story.top` ולהוסיף `https://my1story.top/**` ל-Redirect URLs (להשאיר גם את כתובת ה-run.app).
6. לבנות מחדש (סעיף 4) ולהעלות (סעיף 5). ב-`cloudbuild.yaml` הערך `_SITE_URL` כבר `https://my1story.top`, כך שהקישורים הקנוניים, מפת האתר, השיתופים והקישור במייל ההתחברות יצביעו על הדומיין. לפני שהדומיין עובד אפשר לבנות עם כתובת ה-run.app: `--substitutions=_SITE_URL=https://mystory-PROJECT_NUMBER.me-west1.run.app`.

בתוכנית החינמית של Cloudflare, ה-Workers מוגבלים ל-100 אלף בקשות ביום (כל טעינת עמוד היא כמה בקשות). כשהתנועה תגדל, התוכנית בתשלום עולה כ-5 דולר לחודש.

## 8. עלות ושכבת חינם

ל-Cloud Run יש שכבת שימוש חינמית חודשית (בקשות, זמן CPU וזיכרון), ועם `--min-instances 0` אתר עם תנועה קטנה עשוי להישאר בתוכה או קרוב אליה. הסכומים והמגבלות משתנים ותלויים באזור, לכן **יש לבדוק בדף התמחור הרשמי של Cloud Run** (וגם של Artifact Registry, Cloud Build ו-Secret Manager, שגם להם יש חיוב משלהם). כדאי להגדיר התראת תקציב (Budget alert) בחשבון החיוב.
