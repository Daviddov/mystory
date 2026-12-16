# The lesson path — audit and design (2026-12-15)

## What a lesson was before

Every lesson (one per theme, 19 per language) was five parallel modes — לימוד,
מילים, תרגול, מבחן, דיבור — over the theme's words in corpus-frequency order,
with a list of library pages at the bottom of the overview. Found by going
through every lesson:

1. **No story.** A word was first met on a card. The library was reached only
   at the very end, as single pages ("עמוד 10" of a book) out of context.
2. **Words unrelated to any story.** Stage 1 was the theme's commonest words;
   nothing connected them to the books offered below.
3. **No order between the parts.** The five modes were equal tiles; the end of
   a mode sent the learner to "another unfinished mode", whichever came first,
   and "continue" on the lesson index jumped straight into a mode.
4. **Books opened from a lesson were never counted.** The study reader did not
   mark a book started, so "ספרים שפתחתם" stayed at 0 for lesson readers
   (only the pre-teach screen wrote `learner_books`).
5. **Lessons the library cannot open.** Arabic clothes (4 words) and objects
   (16) had no published book using enough of their words; Arabic feelings and
   English greetings/clothes had only weak matches (2-3 words, or one long
   book with 50+ words a page).
6. Not changed, noted: lessons 1, 3, 4 and 16 have only 5 teachable Arabic
   words and Arabic clothes 4 (the meaning tables decide what is teachable);
   "מילים נפוצות" is 66-74 words in 9-10 stages, too big for one lesson. The
   dev server shows 503 for every picture when R2 credentials are not in its
   environment — configuration, not code.

## What a lesson is now

**story → word review → games → stories to read → quiz**
(`learn/src/components/lesson/flow.ts`). The overview shows the five steps with
the one to do now highlighted; "מילים" (the word list) and "דיבור והגייה" stay
as extras beside the path.

1. **Story** — `/learn/lesson/<theme>/story`. An existing library book whenever
   one fits, opened in the study reader with the lesson's words marked in the
   text and a bar with the words to look for and the next step. Chosen by
   `learn/src/lib/lessons/story.ts`: published, mostly illustrated, uses enough
   of the lesson's words (2-4 depending on lesson size), scored by distinct
   lesson words, repetition, short pages, short book
   (`learn/src/lib/lessons/anchor.ts`). Hand picks with a reason in
   `picks.ts`. Where no book fits, a story written for the lesson
   (`tales.ts`) in the style of the library book "מילה ועוד מילה": Gili and
   Yusuf (Arabic) or Gili and her cousin Sam from London (English), each new
   word said in the story and explained, a refrain on every page, and all the
   words back on the last page. Its words are buttons that say them aloud.
2. **Word review** — the "לימוד" mode. The lesson's words are reordered so the
   story's words come first: stage 1 reviews the story.
3. **Games** — the "תרגול" mode, plus the lesson's word games in /learn/games.
4. **Stories to read** — `/learn/lesson/<theme>/books`: up to six whole library
   books that use at least two of the lesson's words, never the opening story,
   each opened in the reader with the words marked. Skipped when there are none.
5. **Quiz** — the "מבחן" mode.

Opening the story or a reading book records the step and marks the book
started in `learner_books`. The end of each mode leads to the next step of the
path, and the lesson counts as done when the whole path is.

Re-run the table: `npx tsx --conditions=react-server learn/scripts/audit-lessons.ts`

## Every lesson, after

### Arabic (Hebrew interface)

| # | lesson | words / stages | opening story | story words | reading books |
|---|---|---|---|---|---|
| 1 | אני ואתה | 5 / 1 | tale "אני, זה ואנחנו" (picked) | 5: أنا هذا نفسها نفسي نحن | 6 |
| 2 | פעלים | 33 / 5 | book "מכלוף וזכוכית המגדלת" [makhluf-venisim-zchuchit-hamagdelet] | 14: قالت قال هناك بدأ سألت سأل ضحك نظر رأى ضحكت وجد عاد يسأل وقف | 6 |
| 3 | שאלות | 5 / 1 | book "מכלוף והגביר שלא ישן" [makhluf-venisim-hagvir-shelo-yashen] | 4: ماذا كيف أين كم | 6 |
| 4 | נימוסים | 5 / 1 | book "אהלן ומרחבא, משה אריה בא!" [hmph-hmvplah-shl-mshh-aryh] (picked) | 3: صباح مرحبا شكرا | 6 |
| 5 | משפחה | 22 / 3 | book "תינוק חדש בבית" [tynvk-chdsh-bbyt] | 8: بابا جدة ماما طفل أختي ولد عائلة أخي | 6 |
| 6 | אוכל | 18 / 3 | book "רק מתוק! רק מתוק!" [rak-matok-rak-matok] | 8: طعام كعكة جزر حلوى خبز سكر حساء خيار | 6 |
| 7 | הגוף | 17 / 3 | book "מכלוף וחנניה שקפא" [makhluf-venisim-chananya-shekafa] (picked) | 6: شعر ظهر قدم أصابع بطن وجهه | 6 |
| 8 | בית | 16 / 2 | book "עכבר בבית!" [storyweaver-876-mouse-in-the-house] (picked) | 5: منزل باب بيت سرير طاولة | 6 |
| 9 | איפה | 16 / 2 | book "מכלוף ונסים ביער" [makhluf-venisim-bayaar] | 10: على بعد تحت طريق هنا أعلى قبل فوق خلف أمام | 6 |
| 10 | תיאור | 8 / 1 | book "תינוק חדש בבית" [tynvk-chdsh-bbyt] | 4: صغيرة كبيرة صغير كبير | 6 |
| 11 | חיות | 18 / 3 | book "נח והציפור השקטה" [noach-vehatzipor-hashketa] | 4: فيل طائر قرد زرافة | 6 |
| 12 | צבעים | 14 / 2 | book "הצבעים הקטנים" [storyweaver-225439-alsbbaghan-alsaghiran] | 8: لون حمراء أخضر أحمر خضراء أزرق أبيض أصفر | 6 |
| 13 | מספרים | 9 / 2 | book "מכלוף והגביר שלא ישן" [makhluf-venisim-hagvir-shelo-yashen] | 5: واحدة واحد أول عشرة نصف | 6 |
| 14 | זמן | 8 / 1 | book "ספר לפוצ'קו" [storyweaver-101537-sefer-lepuchku] | 4: اليوم يوم وقت دائما | 6 |
| 15 | טבע | 20 / 3 | book "מכלוף ונסים ביער" [makhluf-venisim-bayaar] | 8: شجرة أشجار شمس غابة قمر أوراق ضوء رعد | 6 |
| 16 | רגשות | 5 / 1 | tale "מה גילי מרגישה היום?" | 5: سعيدة سعادة غضب خائفة خوف | 5 |
| 17 | בגדים | 4 / 1 | tale "גילי, יוסף והרוח" | 4: قبعة معطف مظلة أحذية | 0 |
| 18 | דברים | 16 / 2 | tale "הקופסה של יוסף" | 12: صندوق هدية كرة كتاب قلم رسم قطار سيارة باص سلة حبل دراجة | 5 |
| 19 | מילים נפוצות | 74 / 10 | book "הגן שבו שום דבר לא נשאר במקום" [hagan-shebo-shum-davar] | 16: أحد يبدو صرخ المعلمة صرخت أشياء ابتسمت بهدوء أخيرا همست تطير قلت قفز قرب فكرت ابتسم | 6 |

### English (Hebrew interface)

| # | lesson | words / stages | opening story | story words | reading books |
|---|---|---|---|---|---|
| 1 | אני ואתה | 11 / 2 | tale "שלי, שלך, שלנו" (picked) | 11: my she he your her his they their them we our | 6 |
| 2 | פעלים | 37 / 5 | book "האוצר שאף אחד לא רצה" [havtzr-shaf-achd-la-rtzh] | 15: was said there like were asked see want know sat thought saw eat answered felt | 6 |
| 3 | שאלות | 5 / 1 | book "חכמי חלם והתנור והמכתב" [chachmei-chelm-hatanur-vehamichtav] | 4: what who how why | 6 |
| 4 | נימוסים | 7 / 1 | tale "גילי וסאם מלונדון" | 7: hello yes please thank oh sorry bye | 6 |
| 5 | משפחה | 34 / 5 | book "מה אמרה אחותו של ווסי" [asp-0291-what-vusis-sister-said] | 7: men brother boy sister parents boys granny | 6 |
| 6 | אוכל | 38 / 5 | book "רק מתוק! רק מתוק!" [rak-matok-rak-matok] | 8: cake carrot bread sugar soup cheese chocolate carrots | 6 |
| 7 | הגוף | 34 / 5 | book "הרשל'ה רבי ליום אחד" [hershele-rabi-leyom-echad] | 9: back eyes head hand hands face heart feet tail | 6 |
| 8 | בית | 31 / 4 | book "הרשל'ה והפנים האבודות" [hershele-vehapanim-haavudot] | 10: window door room table spoon chair yard floor pot lamp | 6 |
| 9 | איפה | 8 / 1 | book "אוי, נגמרו הנרות!" [oy-nigmeru-hanerot] | 7: on here after next outside under behind | 6 |
| 10 | תיאור | 21 / 3 | book "שפן לא רוצה לישון" [shpn-la-rvtzh-lyshvn] | 9: big new light sweet tired quiet soft deep funny | 6 |
| 11 | חיות | 49 / 7 | book "נח והתיבה הגדולה" [nch-vhtybh-hgdvlh] | 9: cat mouse lion birds animals cows animal dove ants | 6 |
| 12 | צבעים | 17 / 3 | book "צבעים ברחוב" [storyweaver-8040-colours-on-the-street] | 11: red green white yellow blue colour purple brown pink colours colourful | 6 |
| 13 | מספרים | 12 / 2 | book "השמש לא נח רגע" [hashamash-lo-nach] | 8: one two first three second seven eight third | 6 |
| 14 | זמן | 16 / 2 | book "טין טרונג, האוטובוס הקטן" [letsread-tin-trong-the-little-bus] | 7: day now tomorrow sometimes early late yesterday | 6 |
| 15 | טבע | 44 / 6 | book "יואב מחכה לגשם" [yvab-mchkh-lgshm] | 9: tree sky sun rain leaves trees seed drop clouds | 6 |
| 16 | רגשות | 5 / 1 | book "ספרו לי עכשיו! שמחים ועצובים" [asp-0265-tell-me-now-happy-and-sad] | 3: happy hungry sad | 6 |
| 17 | בגדים | 16 / 2 | tale "גילי וסאם נוסעים לשלג" | 14: clothes socks pants shirt coat button pocket hat cap scarf shoes shoe umbrella dress | 6 |
| 18 | דברים | 31 / 4 | book "אוי, נגמרו הנרות!" [oy-nigmeru-hanerot] | 6: basket candle box toy scissors clock | 6 |
| 19 | מילים נפוצות | 66 / 9 | book "הלל על הגג" [hll-al-hgg] | 16: called smiled shabbat things climbed slowly rest climb brought loved friday bought middle torah study carefully | 6 |

## Left for later

- The five written stories have drawn pictures since 2026-12-15 (ChatGPT 3x3
  grids, then Gemini 2x2 sheets with a ChatGPT grid as style reference; specs and
  originals in `scripts/sources/ai-specs/learn-tales/`, served from
  `public/learn/tales/<tale-id>/`). Narration (AI Studio TTS, voice Fola,
  `learn/scripts/narrate-tales.ts`): all five stories are narrated (the snow
  story's pages 2-6 on 2026-12-16). The two short lesson-1 stories
  (ar-pronouns-ana-wenahnu, en-pronouns-gili-sam-my-your) were added on
  2026-12-16: drawn in two ChatGPT grids (`grids-pronouns.json`) and narrated the
  same way, so seven written stories in all. Left: publishing them as library books if they should
  appear in the library.
- Written stories exist for the Hebrew interface only.
- Split "מילים נפוצות" into several lessons; grow the 4-5-word Arabic lessons
  when the meaning tables cover more words.
- The step record ("story read", "reading done") lives in server memory like
  the stage record beside it, so a restart forgets it; the books themselves
  stay marked in `learner_books`.
