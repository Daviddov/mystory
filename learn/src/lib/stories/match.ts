/**
 * Finding a lesson's words in a page of running text. PURE.
 *
 * No `node:fs`, no `server-only`, no corpus: a text, a language and a word
 * list go in, word hits come out. That is the whole reason it is its own file
 * — scripts/build-stories.ts imports it under tsx, where a `server-only`
 * module crashes on import, and match.test.ts imports it with no artifact on
 * disk at all.
 *
 * WHAT IT MATCHES ON, and what it refuses to do. It matches on
 * `GroupWord.forms`: the surface spellings scripts/build-groups.ts already
 * found in this corpus for each word, the bare word plus every
 * attachable-prefix variant the text actually contains. Those arrays exist
 * because prefixed spellings are how the words appear — Arabic كلب turns up as
 * الكلب, بالكلب, وللكلب, and Hebrew כלב as הכלב, וכלב — and re-deriving them
 * here would mean a second normalizer disagreeing with the first. So there is
 * no normalization in this file. There is no stemming, no prefix stripping and
 * no fuzzy match either: a form is on the page or it is not.
 *
 * THE ONE TRANSFORMATION APPLIED to a token is dropping the language's
 * optional reading marks (`LanguageRules.marks`) and lowercasing. Both are
 * forced by the data rather than chosen: this corpus's Arabic is fully
 * vocalized, so وَالْكَلْبُ has to lose its tashkīl before it can equal the
 * bare الكلب the groups artifact stores, and the English group words are
 * lowercase while the text is not. `toLowerCase()` runs unconditionally — it
 * is a no-op on both scripts that have no case — so no branch on a language
 * code is needed, and none is written.
 *
 * LANGUAGE-NEUTRAL BY CONSTRUCTION. Every letter range, every mark range and
 * every reading direction this file could possibly need lives in
 * src/lib/lang's rows, and is asked for rather than restated. Adding a
 * language means adding a row there; nothing here changes.
 */
import { isFunctionWord } from "@learn/lib/groups/function-words";
import type { GroupWord } from "@learn/lib/groups/types";
import { type LanguageCode, rulesFor } from "@learn/lib/lang";

import type { StoryWordHit } from "./types";

/** One word of running text: as written, and as the groups artifact keys it. */
export interface TextWord {
  /** The substring the page actually contains, marks included. */
  raw: string;
  /** The same word with marks dropped and lowercased: the lookup key. */
  key: string;
}

/**
 * The words of a text, in order, using ONLY the patterns in src/lib/lang.
 *
 * The /g pattern on a registry row carries `lastIndex`, and the rows are
 * shared and frozen-by-convention, so it is copied before use rather than
 * reasoned about. `matchAll` would copy it too; a fresh RegExp keeps the same
 * guarantee for the marks pattern, which is used with `.replace`.
 */
export function textWords(text: string, language: LanguageCode): TextWord[] {
  if (!text) return [];
  const rules = rulesFor(language);
  const pattern = new RegExp(rules.word.source, rules.word.flags);
  const marks = rules.marks ? new RegExp(rules.marks.source, rules.marks.flags) : undefined;
  const out: TextWord[] = [];
  for (const raw of text.match(pattern) ?? []) {
    const key = (marks ? raw.replace(marks, "") : raw).toLowerCase();
    if (key.length > 0) out.push({ raw, key });
  }
  return out;
}

/** A lesson word, reduced to what matching needs. */
export interface LessonWord {
  word: string;
  lemma: string;
  forms: readonly string[];
}

/** `GroupWord` is already a `LessonWord`; this names the narrowing once. */
export function lessonWord(word: GroupWord): LessonWord {
  return { word: word.word, lemma: word.lemma, forms: word.forms };
}

/** A form that two lesson words of the same lesson both claim. */
export interface FormCollision {
  form: string;
  /** The word that keeps it: the one earlier in teaching order. */
  kept: string;
  /** The word that loses it. */
  lost: string;
}

/** Surface form -> the lesson word it counts towards, plus what collided. */
export interface FormIndex {
  byForm: ReadonlyMap<string, LessonWord>;
  collisions: readonly FormCollision[];
}

/**
 * The lookup table for one lesson, built once per lesson rather than per page.
 *
 * COLLISIONS ARE RESOLVED BY TEACHING ORDER, which is the order `words`
 * arrives in: the earlier word keeps the form. They are real — two words of
 * one theme can share a prefixed spelling — and they are returned rather than
 * swallowed so the build can print them. Resolving them silently would make
 * the artifact depend on the iteration order of a map.
 *
 * Forms are lowercased on the way in for the same reason tokens are, so the
 * table is keyed exactly as `textWords` keys a page. Marks are NOT stripped
 * from a form: the groups artifact already stores them bare, and stripping
 * again would hide a corpus change rather than surface it.
 */
export function formIndex(words: readonly LessonWord[]): FormIndex {
  const byForm = new Map<string, LessonWord>();
  const collisions: FormCollision[] = [];
  for (const word of words) {
    for (const form of word.forms) {
      const key = form.toLowerCase();
      if (key.length === 0) continue;
      const held = byForm.get(key);
      if (held) {
        if (held.word !== word.word) collisions.push({ form, kept: held.word, lost: word.word });
        continue;
      }
      byForm.set(key, word);
    }
  }
  return { byForm, collisions };
}

/**
 * The lesson words one page uses, with the spellings that proved it.
 *
 * Returned in the page's own word order — first appearance first — so a
 * caller reading the sentence left to right (or right to left) meets the hits
 * in the order the reader will. ./rank does not reorder them.
 *
 * `weightBearing` asks src/lib/groups/function-words about both the lesson
 * word and the form that matched. Both, because a prefixed form can be a
 * listed function word even where the bare word is not, and a page whose only
 * evidence is glue is close to worthless — see ./rank.
 */
export function matchPage(
  text: string,
  language: LanguageCode,
  index: FormIndex,
): StoryWordHit[] {
  const found = new Map<string, { word: LessonWord; forms: Map<string, number>; hits: number }>();
  for (const { raw, key } of textWords(text, language)) {
    const word = index.byForm.get(key);
    if (!word) continue;
    let entry = found.get(word.word);
    if (!entry) {
      entry = { word, forms: new Map<string, number>(), hits: 0 };
      found.set(word.word, entry);
    }
    entry.hits += 1;
    entry.forms.set(raw, (entry.forms.get(raw) ?? 0) + 1);
  }

  const out: StoryWordHit[] = [];
  for (const entry of found.values()) {
    const forms = [...entry.forms.keys()].sort();
    const glue =
      isFunctionWord(language, entry.word.word) ||
      forms.some((form) => isFunctionWord(language, stripMarks(form, language)));
    out.push({
      word: entry.word.word,
      lemma: entry.word.lemma,
      forms,
      hits: entry.hits,
      weightBearing: !glue,
    });
  }
  return out;
}

/**
 * Marks dropped, nothing else. `isFunctionWord` compares bare spellings —
 * its own header says so — and a form taken off a vocalized page is not bare.
 */
export function stripMarks(word: string, language: LanguageCode): string {
  const { marks } = rulesFor(language);
  if (!marks) return word;
  return word.replace(new RegExp(marks.source, marks.flags), "");
}

/**
 * The same hits, narrowed to a subset of the lesson's words.
 *
 * This is how a STAGE reuses the lesson's matches instead of re-reading the
 * corpus: a stage is eight of a theme's words (src/lib/groups/themes), so its
 * pages are the lesson's pages with every hit outside the stage removed. A
 * page left with nothing is dropped by the caller, not here.
 */
export function restrictHits(
  words: readonly StoryWordHit[],
  allowed: ReadonlySet<string>,
): StoryWordHit[] {
  return words.filter((hit) => allowed.has(hit.word));
}
