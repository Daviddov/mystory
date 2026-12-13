# Spoken Arabic + transliteration — the contract

The 192 Arabic books in the corpus are **فصحى**: literary Modern Standard
Arabic translated from Hebrew children's books. Their commonest words are
قالت, لم, هل, كان. Nobody speaks that way. A learner who finishes every book
still cannot hold a conversation.

So each Arabic page gains two new things:

1. **a spoken Levantine rewrite** — the same sentence as a person would say it
2. **a Hebrew-letter transliteration with nikud** — so a Hebrew speaker can
   read it aloud before learning the Arabic script

Audio comes later and is not in scope here. Nothing replaces the MSA text: it
stays, because reading it is a later level.

## The gold sample

Every pipeline is judged against this. From `asp-0001-a-very-tall-man`:

| field | page 0 | page 1 | page 2 |
| --- | --- | --- | --- |
| `he` | המעדר שלו היה קצר מדי | הפתח של הדלת שלו היה נמוך מדי | המיטה שלו הייתה קצרה מדי |
| `ar` (MSA, existing) | كَانَتْ مِعْزَقَتُهُ قَصِيرَةً جِدًّا | وَكَانَ بَابُ بَيْتِهِ مُنْخَفِضًا جِدًّا | وَكَانَ سَرِيرُهُ قَصِيرًا جِدًّا |
| `spoken` | مِعْزَقْتُه كانِت قْصيرة كْتير | وْبابْ بيتُه كان واطي كْتير | وْسْريرُه كان قْصير كْتير |
| `translit` | מִעְזַקְתֹה כַּאנֶת קְצִירַה כְּתִיר | וּבַּאבּ בֵּיתֹה כַּאן וַאטִי כְּתִיר | וּסְרִירֹה כַּאן קְצִיר כְּתִיר |

What the rewrite must do, visible above:

- `جداً` → `كتير`. The single most characteristic Levantine marker.
- `منخفض` (literary) → `واطي` (what people say).
- Case endings and tanwīn disappear: `قَصِيرَةً` → `قْصيرة`.
- Word order and length stay close to the original. This is the same story on
  the same page beside the same picture — not a looser retelling.
- One sentence in, one sentence out. A page that gains a sentence breaks the
  alignment with its illustration and its Hebrew twin.

## Where it lives

A variety of a page, keyed in `Page.translations` (`src/lib/types.ts`):

```ts
translations?: Partial<Record<TextVariety, PageText>>;
// TextVariety = "en" | "ar" | "ar-spoken"
// PageText    = { text; translit?; audio?; wordTimings? }
```

`ar-spoken` is a sibling of `ar`, never a replacement: they are two different
sentences, and a reader that swapped one for the other would teach a register
nobody asked for. It shares the Arabic script, the direction and the mark fade.

On disk the two storage channels have different shapes — `pages.translation` is
a bare object whose language lives on `books.translation.language`, while
`pages.extra_translations` is keyed by language code. Only `src/lib/data/map.ts`
knows that; everything else reads `Page.translations`.

### The rewrite carries full tashkīl

Every word in an `ar-spoken` text carries the vowels needed to read it aloud.
This is not a stylistic preference, it is what makes `translit` exist:

| | |
| --- | --- |
| corpus pages with at least one tashkīl mark | 78.8% |
| corpus pages transliterable **whole** | **27.2%** |
| corpus words transliterable | **31.7%** |

"Has tashkīl" and "has enough tashkīl" are different numbers, and an early
version of this document quoted the first as though it were the second. The 22
narrated Arabic pages make it concrete: all 22 carry marks, and 5 of their 677
words can be transliterated, because 114 of their 127 marks are shadda — which
says nothing about any vowel.

So the transliteration is **derived** from a fully vocalized rewrite, never
generated beside it. One source of truth, the Hebrew follows by rule, and a
reviewer who corrects a vowel corrects both columns at once. Generating the
pair together would make the Hebrew unreviewable: nobody could tell a
conversion error from a vowel the model invented.

Case endings and tanwīn still disappear — those are MSA grammar, not
pronunciation.

Two shapes the rewrite must therefore avoid producing, both found by the
converter against the one recorded colloquial book:

- **Fused proclitics** (`عالبيت`, `بالزاوية`) used to escape the article rule,
  which fired word-initially only. That produced `عَالْرَّاس` → עַאלְרְרַאס:
  a lām nobody pronounces, and the ر doubled as well. The rule now also fires
  behind a one-letter proclitic, where it drops the lām before a sun letter
  exactly as it does word-initially — عَالْرَّاس → עַארְרַאס, لَلْشَّجَرَة →
  לַשְשַגַ׳רַה — and leaves everything else alone. The alif is NOT touched:
  whether the vowel before the article is long is a question about this dialect
  that the recorded sample already answered (`عَالْبَيْت` → עַאלְבֵּית), and the
  converter is not entitled to re-answer it. All 130 of the module's tests pass
  unchanged, both recorded rows included, and `بِالصَّفّ` now converts where it
  was refused before — so the sukun that had to be written on every article's
  lām to get past the checks is no longer needed.
- **A final silent ه after a vowelless consonant** (`تِمّه` with a bare م) is
  refused: the suffix vowel is the word.

## Rules that are not negotiable

1. **Levantine, consistently.** Not Egyptian, not Gulf, not a mixture. The
   learner is a Hebrew speaker in Israel; the Arabic they will hear is
   Palestinian/Levantine.
2. **The MSA stays.** Never overwrite `ar`. Reading فصحى is a later level, and
   deleting it would throw away the only text the corpus came with.
3. **The transliteration is for reading aloud, not for linguistics.** It uses
   ordinary Hebrew letters and nikud that a Hebrew reader can sound out. It is
   not a scholarly romanization and does not need to be reversible.
4. **Sounds Hebrew has no letter for get a consistent convention**, decided
   once and documented: ح, ع, ق, ط, ص, ض, ظ, خ, غ, ث, ذ. Pick the convention
   before processing a single book, write it down, and never vary it.
5. **Nothing is published unreviewed.** A generated rewrite is a draft until a
   person has read it. 192 books is far past what anyone will check line by
   line, so the pipeline must make review cheap: show the Hebrew, the MSA, the
   rewrite and the transliteration together.
6. **Resumable and idempotent.** 2,372 pages is a long run that will be
   interrupted. Re-running must not re-pay for pages already done.
