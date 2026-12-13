/**
 * Reading marks, asked of the language and never assumed.
 *
 * Hebrew has nikud, Arabic has tashkīl, English has nothing — and which of the
 * three a lesson is teaching is data. `rulesFor(code).marks` is the only source
 * of truth for what a mark is; nothing in this folder carries a letter range.
 *
 * `LanguageRules.marks` is a GLOBAL regex, which is stateful: `.test()` on it
 * advances `lastIndex` and the next call lies. Everything here goes through
 * `String.replace`, which resets `lastIndex` when it finishes, so these
 * functions are safe to call in any order and any number of times. That is the
 * reason this file exists rather than two inline expressions.
 */
import type { LanguageRules } from "@learn/lib/lang";

/** The same text with its reading marks removed. Unchanged where there are none. */
export function stripMarks(text: string, rules: LanguageRules): string {
  return rules.marks ? text.replace(rules.marks, "") : text;
}

/** True when the text actually carries marks, not merely letters of the script. */
export function hasMarks(text: string, rules: LanguageRules): boolean {
  if (!rules.marks) return false;
  return stripMarks(text, rules) !== text;
}

/**
 * What to show for one word.
 *
 * `marked` asks for the pointed/vocalized form. It is honoured only when the
 * language HAS marks and the word actually carries some: a `targetMarked` that
 * is just the plain spelling again adds nothing, and a language with no marks
 * has nothing to show, so both fall back to `target` rather than rendering a
 * second identical line.
 */
export function wordDisplay(
  word: { target: string; targetMarked?: string },
  rules: LanguageRules,
  marked: boolean,
): string {
  if (!marked || !word.targetMarked) return word.target;
  return hasMarks(word.targetMarked, rules) ? word.targetMarked : word.target;
}

/**
 * True when the marked form says something the plain form does not, so the
 * screen has a reason to show both.
 */
export function marksAddSomething(
  word: { target: string; targetMarked?: string },
  rules: LanguageRules,
): boolean {
  if (!word.targetMarked) return false;
  if (!hasMarks(word.targetMarked, rules)) return false;
  return stripMarks(word.targetMarked, rules) !== word.targetMarked;
}

/**
 * The form to send to `POST /api/say`: unmarked, with no surrounding
 * punctuation.
 *
 * The reading view's `speakableWord` strips HEBREW marks only — its regex is a
 * Hebrew range — so an Arabic word would reach the endpoint still carrying its
 * tashkīl. This strips through the language registry first and then hands over
 * a form the endpoint can match whatever the language.
 */
export function speakableForm(word: string, rules: LanguageRules): string {
  return stripMarks(word, rules)
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .replace(/[^\p{L}\p{N}]+$/u, "")
    .trim();
}
