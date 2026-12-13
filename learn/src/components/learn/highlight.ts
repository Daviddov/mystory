/**
 * Splitting a sentence around one word, for the pre-teach card and for review.
 * Presentation only — it never changes the sentence, and it never guesses:
 * when the word is not found verbatim the caller renders the sentence plain.
 */
export interface Split {
  before: string;
  match: string;
  after: string;
}

export function splitAround(text: string, needle: string, offset?: number): Split | null {
  if (!needle) return null;

  const at =
    offset !== undefined && text.slice(offset, offset + needle.length) === needle
      ? offset
      : text.indexOf(needle);

  if (at < 0) return null;

  return {
    before: text.slice(0, at),
    match: text.slice(at, at + needle.length),
    after: text.slice(at + needle.length),
  };
}
