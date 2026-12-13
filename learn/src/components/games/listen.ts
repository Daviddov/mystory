/**
 * Building "listen to a sentence and choose what it says".
 *
 * THE TWO LANGUAGES, which this module used to get wrong. The sentence HEARD
 * is in the language being LEARNED; the options are in the language the
 * learner reads the app in. The builder used to be handed one `HelpLanguage`
 * ("en" | "ar") for the options and to take the prompt from whatever language
 * the book happened to be written in — so a Hebrew speaker learning Arabic
 * heard Hebrew and chose between Arabic answers, which is the exercise
 * backwards. Both languages now travel on the source, decided once in
 * src/app/games/material.ts.
 *
 * The exercise needs a sentence, its counterpart, three other counterparts,
 * and a recording. The corpus has sentence pairs on the pages that carry a
 * translation; what is thin is narration, which exists on a small minority of
 * pages.
 *
 * So this builder is written to come alive the moment either arrives, and the
 * game is honest in the meantime: an item with no `audio` is still a real
 * exercise (read the sentence, choose the translation) and the screen says the
 * narration has not been recorded, instead of showing a play button that does
 * nothing.
 *
 * The wrong answers are other pages' real translations — sentences a human
 * wrote, in the same language, never machine output and never this module's
 * invention. An item that cannot find enough of them is dropped.
 */
import type { LanguageCode } from "@learn/lib/lang";
import { CHOICES } from "./types";
import type { Choice, GameSource, ListenItem, SentenceClip } from "./types";
import { shuffled } from "./shuffle";

/** What one page contributes. Assembled by the server from `Page`. */
export interface ListenSource {
  id: string;
  /** The language being learned: the sentence that is heard. */
  lang: LanguageCode;
  /** The language the learner reads the app in: the options. */
  help: LanguageCode;
  /** The sentence in `lang`, display variant already chosen. */
  sentence: string;
  /** The same page in `help`: `PageText.text`, or the page's own text. */
  translation: string;
  /** `PageText.translit` of THIS translation, when the corpus has one. */
  translationTranslit?: string;
  audio?: string;
  clip?: SentenceClip;
  source: GameSource;
}

export interface ListenOptions {
  choices?: number;
  maxItems?: number;
}

export function buildListenItems(
  sources: readonly ListenSource[],
  { choices = CHOICES, maxItems = 10 }: ListenOptions = {},
): ListenItem[] {
  const usable = sources.filter(
    (source) =>
      source.sentence.trim().length > 0 &&
      source.translation.trim().length > 0 &&
      // An item whose prompt and whose answers are in the same language is not
      // an item: it would ask the learner to match a sentence to itself.
      source.help !== source.lang,
  );

  const items: ListenItem[] = [];
  for (const source of usable) {
    if (items.length >= maxItems) break;

    const wrong: Choice[] = [];
    const seen = new Set<string>([source.translation]);
    for (const other of usable) {
      if (wrong.length >= choices - 1) break;
      if (other.id === source.id || seen.has(other.translation)) continue;
      // Every option has to be in the same language, or the right answer is
      // the one that looks different rather than the one that means it.
      if (other.help !== source.help) continue;
      seen.add(other.translation);
      // Each option carries ITS OWN transliteration or none. Borrowing one
      // text's translit for another text would spell out the wrong sentence.
      wrong.push(toChoice(other, false));
    }
    if (wrong.length < choices - 1) continue;

    const item: ListenItem = {
      id: source.id,
      lang: source.lang,
      sentence: source.sentence,
      help: source.help,
      choices: shuffled([toChoice(source, true), ...wrong], source.id),
      source: source.source,
    };
    if (source.audio) item.audio = source.audio;
    if (source.clip) item.clip = source.clip;
    items.push(item);
  }

  return items;
}

function toChoice(source: ListenSource, correct: boolean): Choice {
  const choice: Choice = { text: source.translation, correct };
  if (source.translationTranslit) choice.hint = source.translationTranslit;
  return choice;
}

/** How many of these items can actually be heard. The screen says so. */
export function narratedCount(items: readonly ListenItem[]): number {
  return items.filter((item) => item.audio !== undefined).length;
}
