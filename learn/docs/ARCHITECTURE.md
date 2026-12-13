# mystory-learn — architecture and working agreement

A learning layer over the mystory library. It reads books, pages, nikud and
audio from the **same Supabase project** as mystory and writes only to its own
three tables (`learners`, `learner_words`, `learner_books`).

mystory is not modified. Treat its schema as read-only.

## The one idea

Lexical coverage drives everything. For a given learner and a given book,
coverage is the share of the book's running words whose lemma the learner
knows. A book is offered when coverage is at or above 0.95; below that the
learner is first taught the handful of words that would lift it there.

Measured on the real corpus (505 Hebrew books, 139,388 running words):

| coverage of the corpus | raw forms | after prefix normalization |
| --- | --- | --- |
| 50% | 477 | 216 |
| 80% | 3,431 | 1,396 |
| 95% | 12,074 | 5,727 |
| 98% | 16,256 | 9,622 |

**No book in the library reaches 95% coverage from a 500-, 800- or even
1,200-word starter list.** Children's picture books are not graded readers.
What works is pre-teaching: with a 500-word base, 15 books open with 8 or
fewer new words and 52 books with 15 or fewer. That pre-teach step is the
product, not a nicety.

## Boundaries — who owns what

Each module owns its folder. Do not write outside it. If you need a change in
a folder you do not own, say so in your report instead of making it.

| folder | module |
| --- | --- |
| `src/lib/types.ts` | shared contract — **nobody edits without flagging it** |
| `src/lib/vocab/` | tokenizing, prefix normalization, corpus index |
| `src/lib/knowledge/` | word state, coverage, spaced review scheduling |
| `src/lib/data/` | Supabase clients and the book/page repository |
| `src/app/read/` + `src/components/reader/` | the reading view |
| `src/app/learn/` + `src/components/learn/` | placement, pre-teach, review |

## Rules that are not negotiable

1. **`src/lib/types.ts` is the contract.** Import from it. Never redefine a
   type locally, never widen one with `any`.
2. **Normalization is heuristic.** `normalize()` strips prefixes; it is not a
   morphological analyser and it is wrong on some words (`ה`, `שה`, `ג` appear
   as separate entries). Never present its output to a learner as grammar.
3. **Nikud fades, it does not toggle.** Three levels (`full`, `partial`,
   `none`). Full nikud shown to an advanced reader measurably slows reading, so
   the level follows the learner, never the book.
4. **Per-word audio prefers existing timings.** ~18% of pages carry
   `wordTimings`: a tap seeks into the page audio, which costs nothing. Only
   fall back to TTS where timings are missing, and cache every result.
5. **No uncached dynamic rendering of public pages.** The sibling project was
   paused by Vercel for exactly that. Learner pages are per-request by nature;
   anything public gets `revalidate`.
6. **Do not read or copy `.env.local`.** Use `.env.example` and let the owner
   paste the values.

## Status

Scaffold, contract, migration and this document exist. The modules do not.

## Known gaps

Found by building the modules, not by guessing. None is fixed. Worst first.

### Blocking a shipped feature

1. ~~`POST /api/say` does not exist.~~ **Built, and it barely needs TTS.**
   Only ~18% of pages carry `wordTimings`, but the words those pages time are
   not confined to them: 7,805 distinct words have a usable clip, covering
   **81.7% of all running words and 489 of the 500 commonest**. So the endpoint
   answers most taps with a human reading of that exact word from elsewhere in
   the library, at no cost. `src/lib/pronounce` holds the dictionary,
   `scripts/build-pronunciations.ts` builds it.
   **Still open:** synthesis for the remaining tail. A word outside the
   dictionary returns 501 and the reader shows "could not be played". Whatever
   builds it must cache what it generates — the tail is small and permanent, so
   a word is synthesized once ever, not once per tap.

2. ~~Media paths are not URLs.~~ **Fixed.** `src/lib/data/map.ts` now resolves
   every stored path through `mediaUrl()`, and `src/app/media/[...path]`
   serves it: validate the path, read the owning book out of it, refuse
   anything that is not published, then sign a Supabase storage URL and
   redirect. The redirect carries `s-maxage`, so the CDN answers it and the
   function runs about once per file per cache period rather than once per
   view. Deliberately a fraction of mystory's equivalent: a learner only sees
   published books, so there are no share tokens and no private media.

3. **`Page` carries no translation.** `Page.translations` now exists in the
   contract, but nothing fills it: `src/lib/data` does not yet select
   mystory's `pages.translation` / `pages.extra_translations`. The reader's
   second tap still says there is no translation. The reader's second tap has nothing to
   show. mystory's `pages` table has `translation` and `extra_translations`
   (jsonb); the contract does not model them.

4. ~~Nothing reads `learner_books`.~~ **Fixed.** `listLearnerBooks` is in the
   data layer and `/learn/review` is mounted: it takes the due words, finds a
   sentence for each in a book the learner has read (newest first, bounded to
   8 books so a long history cannot turn a review into 200 queries) and drops
   any word it cannot place, saying so rather than falling back to a bare
   flashcard.

### Contract and correctness

5. ~~No session helper.~~ **Fixed.** `src/lib/data/session.ts` owns the cookie,
   the id validation and `getCurrentLearner()`. Both duplicated stop-gaps are
   gone; `src/app/learn/learner.ts` now holds only the extra loading the learn
   screens want and the reader does not.

6. **`Book.pages` is required**, so `listBooks()` returns `pages: []` for every
   book — a lie the type permits. Needs `BookSummary = Omit<Book, "pages">`.
   Related: the shelf keys books by `bookId`, every route by `slug`.

7. **`WordState.strength` is `number` here and `between 0 and 9` in the
   database.** Two modules clamp defensively. Put the bound in the type.

8. **`Lemma` is unconstrained; the column is `between 1 and 40`.** The data
   layer silently drops over-long lemmas rather than failing the batch. Silent
   data loss by design — decide whether that is right.

9. **`Book.language` is `string`** where the database allows only
   `'he' | 'en' | 'ar'`, and 15 corpus books carry no language at all.

10. **`Coverage` records neither the token count nor the target it was computed
    against**, so a cached `Coverage` at 0.95 and at 0.98 are
    indistinguishable.

11. **`putWordStates` is ambiguous** — upsert the given rows, or replace the
    learner's whole set? Placement passes everything, pre-teach passes a few.

12. **No glossary.** Nothing maps a lemma to a meaning. Pre-teach works around
    it by lifting the pointed form and a sentence out of the book being taught.

13. **`starterList()` returns all 12,409 entries**, while the name and every
    caller imply a starter subset. Rename it or give it a count.

### Performance

14. ~~**`/learn` queries all 505 books on every render.**~~ **CLOSED**, and the
    gap's own wording was wrong twice. The shelf never read page text —
    `listBooks()` selects `BOOK_COLUMNS`, which excludes `pages`, and the shelf
    never calls `getBook`. And 505 is the size of the vocab INDEX, not of the
    query: `listBooks()` filters `status = 'published'`, which is **206** rows
    on this corpus, 204 of them with a vocab row to rank.

    Measured before: ≈518 KB and 5 round trips per visit — 339 KB of
    `learner_words` (every row, four columns), 178.6 KB of book metadata
    (uncached, once per render, byte-identical for every learner), and 204
    `coverageOf` calls building 30,641 unknown-lemma entries to render 12
    cards. The dominant cost was NOT the book listing; it was the learner's
    word states, then a ranking that discarded 94% of its own output.

    After: ≈181 KB on a cache miss and ≈69 KB on a hit. The threshold is a
    `.gte` in Postgres instead of a filter in Node, the listing selects the
    seven columns a card renders and is shared between learners for 600 s, and
    coverage is computed only for the cards actually shown — 30,641
    unknown-lemma entries down to 288, 12.3 ms to 3.3 ms. Verified
    bit-for-bit: old and new ranking agree on order, on the ready/soon/later
    sizes and on every card's numbers, at five different known-set sizes.

## Product decisions already made, so they are not re-litigated by accident

- **No gamification.** No streak, points, leagues or daily goal. Those optimise
  daily logins; the measured outcome here is words moved from unknown to known.
- **A word counts as known at `KNOWN_THRESHOLD = 2`, which is "pre-taught"** —
  so coverage rises on exposure, before any recall evidence. A failed review
  drops the word straight back below the threshold, which is what keeps that
  honest.
- **Placement generalizes below the inferred boundary**, seeding every corpus
  lemma above that rank at exactly the known threshold. Without it, 40 answers
  produce a 40-word vocabulary and an empty shelf.
- **Review refuses a bare flashcard.** A due word with no sentence from a book
  the learner has read is dropped from the session and counted, not shown.


## Closed since the first pass

- The seven contract gaps in `types.ts`: `BookSummary` (so a listing no longer
  fabricates `pages: []`), `Page.translations`, `Page.imageAlt`, `MAX_STRENGTH`,
  `MAX_LEMMA_LENGTH`, `BookLanguage`, and `Coverage.tokens` / `Coverage.target`.
- Media now loads (gap 2), and per-word audio works for ~82% of running words
  with no vendor at all (gap 1).
- `src/app/layout.tsx`, `globals.css`, `not-found`, `error`, `vitest.config.mts`
  and `next-env.d.ts`, none of which any module owned.
- The migration's privileges: explicit `grant`/`revoke` rather than whatever
  Supabase's defaults happen to be, and `(select auth.uid())` in the policies.
- One session helper for both modules, the read side of `learner_books`, and
  the review screen mounted on top of them.

## What is left

Gap 12 (no glossary) and gap 13 (`starterList()` is misnamed). Gap 14 is
closed — see above. Gap 3 is no longer empty either: `Page.translations` is
filled from both corpus channels, and `ar-spoken` now has a pipeline behind it
(rewrite → validate → review → promote) with 249 pages waiting on the one step
no machine performs.

Still open, and the largest of them by far: **narration of Arabic PAGES.** Word
audio exists for 215 Arabic words, but the reading view, the listening game and
reading-while-listening all run on page audio, and the Arabic side of the
corpus is narrated at 3.5%. Plus synthesis for the ~18% of Hebrew words the
pronunciation dictionary does not cover.

## Measured facts about the corpus

Every number here came from counting the corpus, not from reading a summary.
Two of them replace claims that were wrong earlier in this project; both wrong
claims had already been repeated into briefs, which is why they are recorded
here rather than quietly fixed.

### Illustrations — the asset that changes the product

| | |
| --- | --- |
| pages with an illustration | 6,373 of 6,426 (99%), in 521 of 522 books |
| of those, carrying `imageAlt` | 2,430 |
| Hebrew text + illustration | 6,183 pages |
| Arabic↔Hebrew aligned pair | 2,281 pages |
| **aligned pair + illustration** | **2,246 pages** |

A picture conveys meaning without a translation. This is why the matching and
timed games do not wait on the glossary: an illustration is a better right-hand
side than a Hebrew word, because it maps the Arabic form onto the thing with no
detour through the learner's first language.

**Distractor pictures must come from different books.** Within one book the art
style, palette and characters are identical, so four pictures from the same book
are a visual-memory puzzle with an unfair answer, not a comprehension test.

### The two Arabic channels have different shapes on disk

An earlier version of this document showed one shape for both. Neither the
array nor the keyed map was the whole answer:

| on disk | shape | count |
| --- | --- | --- |
| `book.extraTranslations` | **array** of `{language, …}` | 6 books |
| `page.extraTranslations` | **object keyed by language code** | 70 pages |
| `book.translation` / `page.translation` | single object | the main channel |

Only the mapping layer touches these. Everything else reads `Page.translations`,
which normalizes all three into `Partial<Record<TextVariety, PageText>>`.

### Only 6 pages are already spoken Levantine, not 70

A brief stated that the 70 pages in the page-level channel are already
colloquial. They are not: 70 pages carry Arabic there, but only **6** contain
Levantine markers (شو هلق متل بدي كتير هاد هاي), all in
`hershele-vehashabbat-hareeva`. The rest are Modern Standard Arabic and are in
scope for rewriting.

**22 of those 70 pages carry Arabic narration** — 12 in
`saba-eliezer-and-the-stubborn-carrot`, 10 in `hershele-vehashabbat-hareeva`.
That is the only recorded Arabic in the corpus, and the Hershele ten are the
only recorded *spoken* Arabic. Small, but it is the sample any transliteration
scheme should be checked against, and the only data a listening game can run on
today.

### `جداً → كتير` does not prove Levantine

An earlier brief called it the single most characteristic Levantine marker. It
is not — كتير is used in Egyptian too, so judging dialect compliance on it alone
would pass Egyptian text. The markers that actually discriminate are شو، هلق،
متل، بدي، ما/مش and the ب- present prefix.

### Narration, vowels and transliteration — measured 2026-12-09

A correction first, because the wrong number had already been repeated into a
brief: the Arabic side of this corpus carries **80 narrated pages in 6 books**,
not 22. Against 2,284 Arabic pages in 184 books that is 3.5%. The Hebrew side
is narrated at 97% — 6,235 of 6,426 pages — and that asymmetry, not the total,
is the fact that shapes what can be built.

Word audio for the vocabulary the lessons teach:

| | lesson words | with audio | where it comes from |
| --- | --- | --- | --- |
| Hebrew | 561 | 512 (91%) | spans of real narration, mined from `wordTimings` |
| Arabic | 313 | 215 (69%) | generated in batches, cut apart per word |
| English | 482 | 0 | — |

**Vocalization.** The corpus vocalized 77 of the Arabic lesson words well
enough to keep, and `src/lib/translit` could convert 58 of them. Supplying a
PAUSAL vocalization by hand for the rest — final consonant with a sukun, no
case ending, which is how anyone says a word on its own in any register — took
both figures to 313. That is the fix `scripts/build-meanings.ts` already asked
for in its `CASE_ENDING` note: the corpus's vowels are MSA inflections and were
rightly refused, while a pausal form belongs to no register in particular.
It matters twice: the transliteration under every Arabic word is derived from
those vowels, and a synthesizer handed bare `كتب` may read *kutub* where the
lesson means *katab*.

**Corrupted tashkīl, and a negative result.** 893 of 2,372 Arabic pages (37.6%)
and 3,107 of 52,492 tokens (5.92%), spread over 118 books, carry marks that are
not Arabic: a shadda sitting on a long vowel (`الفيّل`, `كَبيّرة`) or two vowel
marks stacked on one letter (`أٌميّ`). It is typing noise, not dialect.

It is NOT, however, what blocks transliteration, which was the reason for
measuring it. Of the 618 tokens carrying a shadda on a long vowel, removing it
makes **three** convertible that were not; 376 already converted either way and
239 are missing vowels for unrelated reasons. So cleaning the corruption is a
correctness job for whoever reads the Arabic, not a lever on coverage.

### Described illustrations are concentrated, and a picture game must ask

Published books carrying at least one DESCRIBED illustration: **139 for Hebrew,
103 for English, 12 for Arabic.** A caller that samples six books evenly across
522 therefore finds about two, which is why the picture games reported "no
material" about a corpus that has plenty. `describedBookIds()` in
`src/lib/stories` turns the index's own knowledge into a book order so they can
ask instead of guess.

### Every lesson has something to read — in the corpus, if not yet on a screen

All 19 lessons have matched, published, illustrated pages in all three
languages; none is empty and none is thin. The fewest BOOKS behind any one
lesson is 91 for Hebrew, 47 for English and **10 for Arabic** (clothes), of
which 5 carry a described picture. Arabic is the thin edge everywhere, and it
is the register the product is actually for.

### The flow gap this exposed

`src/lib/stories` exists to join a lesson to the books that use its words, and
as of this date **nothing in `src/app` or `src/components` called it** — the
single import anywhere was `describedBookIds` in `src/app/games/material.ts`.
The lesson tree linked only to itself: lesson → mode → stage → back, and
nothing at all once the five modes were done. Lessons, games and the shelf were
three islands. The data to connect them was built and unused.
