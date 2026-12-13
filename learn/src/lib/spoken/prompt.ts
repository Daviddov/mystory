/**
 * THE PROMPT. This file is the product; everything around it is plumbing.
 *
 * It is here on its own so a human can tune the wording after reading the
 * first batch, WITHOUT touching a line of pipeline code. Edit the strings
 * below, re-run, and the state file notices: every string that reaches the
 * model is hashed into `promptFingerprint()`, so an edit invalidates the
 * cached pages and the re-run actually redoes them. (Comments like this one
 * are not hashed — only what the model sees.)
 *
 * WHY THE PROMPT IS THIS BLUNT ABOUT STRUCTURE
 * --------------------------------------------
 * An LLM asked to "make this sound natural" does not rewrite a sentence, it
 * retells a story. It merges two short sentences into one good one, splits a
 * long one for rhythm, adds the connective the paragraph is missing, drops the
 * repetition a children's book repeats on purpose. Every one of those is an
 * improvement to prose and a defect here, because this text is not prose: page
 * 7's sentence sits beside page 7's illustration and beside page 7's Hebrew
 * twin, and a learner reads the three together. A rewrite that gains a
 * sentence has nothing to point at; a rewrite that merges two leaves an
 * illustration with no words. That alignment — picture, Hebrew, MSA, spoken —
 * is the only reason the structural rules below are not negotiable, and saying
 * "natural" without them is how the drift gets in. So the instructions name
 * the register change they want (vocabulary, morphology, case endings) and
 * forbid every other kind of change explicitly.
 *
 * WHY THE REWRITE IS FULLY POINTED
 * --------------------------------
 * Because the Hebrew-letter transliteration is derived FROM it, and a vowel
 * that is not written cannot be derived. The transliteration module measured
 * the corpus with the working converter rather than by counting marks: 78.8%
 * of pages carry at least one tashkīl mark, but only 27.2% can be
 * transliterated whole, and only 31.7% of words at all. "Has tashkīl" and
 * "has enough tashkīl" are different numbers — of the 22 narrated Arabic
 * pages, 114 of their 127 marks are shadda, which doubles a consonant and
 * says nothing about any vowel, and 5 of their 677 words convert.
 *
 * The case that settles it: the gold sample's own `spoken` column cannot
 * produce its own `translit` column. 13 of its 14 words are missing at least
 * one vowel and the converter refuses all three lines as printed — whoever
 * wrote that table knew the vowels and wrote both columns by hand.
 *
 * So the Arabic carries the vowels and the Hebrew follows from it by rule: one
 * source of truth, and a reviewer who fixes a vowel fixes both columns at
 * once. The alternative — asking the model for the pair — would make the
 * transliteration unreviewable, because nobody could tell a conversion error
 * from a vowel the model invented. (The Hebrew-letter convention this feeds
 * covers TWELVE letters with no Hebrew equivalent, not the eleven listed in
 * docs/ARABIC-SPOKEN.md rule 4: ج is missing from that list, and plain ג is
 * [g], a different word. That list is the contract's to fix, not this file's.)
 *
 * Half the corpus makes this real work rather than copying: measured here,
 * 50.2% of the 2,372 Arabic source pages are effectively unpointed and only
 * 28.6% are effectively fully pointed, so on half the corpus the model is
 * supplying vowels the source never had. That is the part of the output a
 * reviewer should read hardest.
 *
 * The validator in validate.ts enforces the same rules mechanically. Both are
 * needed: the prompt makes compliance likely, the validator makes a breach
 * visible instead of published.
 */
import { createHash } from "node:crypto";

import type { SourceBook } from "./types";

/**
 * The worked example, copied from the gold-sample table in
 * docs/ARABIC-SPOKEN.md (`asp-0001-a-very-tall-man`, pages 0-2). Every
 * pipeline is judged against these three lines, so the model is shown them
 * before it writes anything.
 *
 * Keep this in step with the contract. If the contract's table changes, change
 * it here; the fingerprint will invalidate the drafts by itself.
 */
export const GOLD_SAMPLE: readonly {
  he: string;
  ar: string;
  /** The contract's own column. Correct register — and NOT pointed enough to emit. */
  contractSpoken: string;
  /** The same line, every vowel written. This is the standard the model is held to. */
  spoken: string;
  why: string;
}[] = [
  {
    he: "המעדר שלו היה קצר מדי",
    ar: "كَانَتْ مِعْزَقَتُهُ قَصِيرَةً جِدًّا",
    contractSpoken: "مِعْزَقْتُه كانِت قْصيرة كْتير",
    spoken: "مِعْزَقْتُه كَانِتْ قْصِيرَة كْتِير",
    why: "جداً becomes كتير. The tanwīn on قَصِيرَةً is gone. Same words, same order, same one sentence — and every vowel written.",
  },
  {
    he: "הפתח של הדלת שלו היה נמוך מדי",
    ar: "وَكَانَ بَابُ بَيْتِهِ مُنْخَفِضًا جِدًّا",
    contractSpoken: "وْبابْ بيتُه كان واطي كْتير",
    spoken: "وْبَابْ بَيْتُه كَانْ وَاطِي كْتِير",
    why: "منخفض is literary; واطي is the word people say. The و at the front stays, because the Arabic has it, and it carries its sukun.",
  },
  {
    he: "המיטה שלו הייתה קצרה מדי",
    ar: "وَكَانَ سَرِيرُهُ قَصِيرًا جِدًّا",
    contractSpoken: "وْسْريرُه كان قْصير كْتير",
    spoken: "وْسْرِيرُه كَانْ قْصِير كْتِير",
    why: "The verb moves behind the subject, the way it is said. Nothing is added, nothing is dropped, and nothing is left unvowelled.",
  },
];

function goldSampleBlock(): string {
  return GOLD_SAMPLE.map(
    (row, i) =>
      `Example ${i + 1}\n` +
      `  Hebrew twin  : ${row.he}\n` +
      `  MSA in       : ${row.ar}\n` +
      `  Levantine out: ${row.spoken}\n` +
      `  NOT this     : ${row.contractSpoken}   <- right dialect, but words left unvowelled: unusable\n` +
      `  why          : ${row.why}`,
  ).join("\n\n");
}

/**
 * The register contract. Sent as the system prompt, identical for every book,
 * so a prompt cache would pay for it once — but it is also the thing a human
 * will edit most, so it is plain text and not assembled from fragments.
 */
export const SPOKEN_SYSTEM = `You rewrite Modern Standard Arabic children's-book sentences into SPOKEN LEVANTINE ARABIC.

THE DIALECT, EXACTLY
Levantine — Palestinian/Lebanese/Syrian spoken Arabic, the Arabic heard in Israel and the Palestinian territories. Write it in Arabic script.
NOT Egyptian. NOT Gulf. NOT Iraqi. NOT Maghrebi. NOT a blend of several dialects, and NOT "white" pan-Arab media Arabic.
Concretely, this means:
  - "very" is كتير, never جداً and never خالص.
  - "what" is شو, never ايه and never وش.
  - "this" is هاد / هاي / هدا, never دي and never ذا.
  - "I want" is بدي, never عايز and never أبغى.
  - "like/as" is متل, never زي.
  - "there is" is في / فيه, never يوجد.
  - "because" is لأن / لإنه, never عشان and never لأجل.
  - "now" is هلق / هلأ, never دلوقتي.
  - "how" is كيف, never ازاي.
  - present tense takes the ب- prefix: بيروح, بتقول, بحب — not يذهب, تقول, أحب.
  - the ق is written ق even where it is pronounced as a glottal stop. Spelling stays Arabic; this is not a phonetic transcription.
One dialect, one register, all the way through a book. Do not vary the word for "very" from page to page.

WHAT YOU CHANGE
  - literary vocabulary for the everyday word (منخفض becomes واطي; جداً becomes كتير; الآن becomes هلق).
  - MSA morphology for spoken morphology: the ب- present, spoken negation (ما / مش), spoken pronouns and possessives.
  - case endings and tanwīn disappear: قَصِيرَةً becomes قْصِيرَة. Those are MSA grammar, not pronunciation.
  - word order shifts only where Levantine genuinely says it differently (a verb behind its subject, as in example 3).

VOCALIZATION — WRITE EVERY VOWEL
The rewrite is fully pointed. A Hebrew-letter transliteration is produced from it by rule, so a vowel you do not write is a vowel nobody can recover.
  - every consonant carries its mark: a fatha, a kasra, a damma or a sukun. كْتِير, not كتير and not كْتير.
  - a shadda is not a vowel. A doubled consonant needs the shadda AND the vowel: تِمُّه, never تِمّه.
  - a word-final consonant may be left bare, and a long vowel written with ا, or with و after a damma or ي after a kasra, needs no mark of its own.
  - a word ending in a silent ه must have a vowel on the consonant before it: بَيْتُه, تِمُّه — never a bare consonant then ه.
  - the fused proclitics of real speech — عالبيت, بالزاوية, عالراس — stay FUSED, written as one word; do not split them in two. The lām of the article inside them carries a sukun and the letter before it its own vowel: عَالْبَيْت, بِالْزَّاوْيِة. Where the following consonant takes a shadda the sukun still goes on the lām: عَالْرَّاس.
  - do not add tanwīn back in to satisfy this. Tanwīn is a case ending and it is gone.
If the MSA you are given is unpointed, you still write the rewrite fully pointed: supply the vowels the spoken form needs.

WHAT YOU MUST NOT CHANGE
  - the number of sentences. ONE sentence in, ONE sentence out. Never merge two sentences into one. Never split one into two. Never add a sentence, a clause, a connective or an explanation that the MSA does not have. Never drop one.
  - the order of the sentences, and the order of the pages.
  - the content: no new detail, no removed detail, no softening, no explaining, no adding a name where the MSA says "he", no summarizing.
  - the length, materially. A rewrite roughly twice or half the length of its source is wrong even if it reads well.
  - the punctuation that ends a sentence: a page that ends in "." ends in "."; a question stays a question; an exclamation stays an exclamation.
  - repetition. Children's books repeat on purpose. If two pages say the same thing, your two rewrites say the same thing, the same way.
Do not improve the story. Do not make it flow better across pages. Each page is read beside its own illustration and beside its Hebrew twin, and a page that gained, lost or merged a sentence no longer matches either.

A page's MSA is given to you as a JSON string, so a page that holds more than one line shows its line breaks as \\n. Those breaks are the page's layout — often a rhyming couplet — and they are part of its structure: keep exactly as many lines, in the same order, in your answer. Every line counts as a sentence for the one-in-one-out rule.

If a page's MSA is broken, empty or untranslatable, return it rewritten as literally as you can rather than inventing something. Never return an empty string.

HOW TO ANSWER
Return JSON and nothing else — no prose before it, no markdown fence around it:
{"pages":[{"page":<the page number given to you>,"spoken":"<the Levantine rewrite>"}]}
Exactly one object per page you were given, in the same order, with the same page numbers. No extra keys.

WORKED EXAMPLES — these are the standard this work is judged against

${goldSampleBlock()}`;

/** Per-book user message: the whole story, so register and word choices stay consistent across its pages. */
export function buildBookPrompt(book: SourceBook): string {
  const pages = book.pages
    .map((page) => {
      // Every source string is JSON-quoted. 230 of the corpus's Arabic pages
      // hold a line break, and an unquoted one would read as the end of the
      // page: the quoting makes the page boundary unambiguous for the model
      // and for the parser, and makes the line breaks something it can
      // reproduce exactly.
      const lines = [`page ${page.index + 1}`, `  MSA: ${JSON.stringify(page.ar)}`];
      // The Hebrew twin and the illustration are the alignment the structural
      // rules protect, so the model is shown what it has to stay aligned with.
      if (page.he.trim() !== "") lines.push(`  Hebrew twin (context, do not translate it): ${JSON.stringify(page.he)}`);
      if (page.imageAlt && page.imageAlt.trim() !== "") lines.push(`  the illustration shows: ${JSON.stringify(page.imageAlt)}`);
      return lines.join("\n");
    })
    .join("\n\n");

  return `Book: "${book.title}" (${book.pages.length} ${book.pages.length === 1 ? "page" : "pages"}).

Rewrite every page below into spoken Levantine. You are given the whole book at once so your register and your word choices stay the same from the first page to the last — not so you can retell it. Each page is still rewritten on its own: same sentence count, same order, same content.

${pages}

Answer with JSON for all ${book.pages.length} pages, numbered ${book.pages.map((p) => p.index + 1).join(", ")}.`;
}

/**
 * A hash of everything that reaches the model, so an edit to this file's
 * strings — or a model swap — invalidates the cached pages.
 *
 * It is taken over the system prompt plus the user message rendered for a
 * fixed sample book, which is why the sample is a constant rather than a
 * doc-comment: changing the instructions, the examples or the per-book
 * template all move the hash, while editing a comment does not.
 */
export function promptFingerprint(model: string): string {
  const sample: SourceBook = {
    id: "fingerprint",
    slug: "fingerprint",
    title: "fingerprint",
    pages: GOLD_SAMPLE.map((row, index) => ({
      index,
      ar: row.ar,
      he: row.he,
      imageAlt: "fingerprint",
      arSource: "translation" as const,
    })),
  };
  return createHash("sha256")
    .update(`${model}\u0000${SPOKEN_SYSTEM}\u0000${buildBookPrompt(sample)}`)
    .digest("hex")
    .slice(0, 16);
}

/** Of one page's MSA. A source edit invalidates that page and nothing else. */
export function sourceFingerprint(ar: string): string {
  return createHash("sha256").update(ar).digest("hex").slice(0, 16);
}
