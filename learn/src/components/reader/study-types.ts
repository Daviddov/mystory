/**
 * The reading view for a learner whose TARGET language is not Hebrew.
 *
 * The library is Hebrew books with Arabic and English translations hanging off
 * every page. A Hebrew speaker learning Arabic wants the opposite of what the
 * Hebrew reader shows: the ARABIC as the text to read, with help under it
 * (transliteration in Hebrew letters, the meaning of a word, the sound), and
 * the Hebrew original only as the translation a tap away.
 *
 * Built on the server (src/app/read/[slug]/study.ts), because the
 * transliteration engine and the meaning tables are server-only; the client
 * gets plain data and renders it.
 */

/** A run of punctuation or spaces between words. */
export interface StudyGap {
  gap: string;
}

/** One word of the target text, with whatever help exists for it. */
export interface StudyWord {
  /** As written on the page, marks included. */
  word: string;
  /** Without marks: what is sent to the pronunciation endpoint. */
  plain: string;
  /** Hebrew-letter transliteration. Arabic only, and only where it is sure. */
  translit?: string;
  /** The transliteration is letters only, without vowels: a guide, not exact. */
  approximate?: true;
  /** The meaning in the learner's interface language, where it is known. */
  meaning?: string;
  /** The Hebrew word of the original sentence this word translates. */
  gloss?: string;
  /** The pairing is by position only: probably right, not certain. */
  glossGuess?: true;
}

export type StudyToken = StudyGap | StudyWord;

/** A sentence or line of the target text, with the Hebrew it translates. */
export interface StudySegment {
  tokens: StudyToken[];
  /** The matching piece of the Hebrew original, when the two could be paired. */
  hebrew?: string;
}

export interface StudyPage {
  /** The target text, sentence by sentence (or line by line). */
  segments: StudySegment[];
  /** The whole page as plain text, for reading it aloud with the device voice. */
  plainText: string;
  /** Narration of this variety, when the corpus has it. */
  audio?: string;
}

export function isWord(token: StudyToken): token is StudyWord {
  return "word" in token;
}
