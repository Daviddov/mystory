/**
 * THE FOUR POSITIONAL FORMS, built rather than typed.
 *
 * Every Arabic letter is drawn differently according to what it is joined to,
 * and that is the single hardest thing about the script for someone whose own
 * alphabet does not do it: a Hebrew reader meets ب, بـ, ـبـ and ـب and has no
 * reason to think they are one letter.
 *
 * HOW THE FORMS ARE PRODUCED, and why not by hand. Unicode has a code point
 * for each shape (the Arabic Presentation Forms blocks), and this module uses
 * none of them. They are compatibility characters meant for round-tripping
 * legacy data, they are not what a keyboard or a corpus ever produces, and
 * choosing 112 of them by hand is 112 chances to paste the wrong one into a
 * table a learner will trust.
 *
 * Instead each form is THE LETTER ITSELF with a ZERO WIDTH JOINER (U+200D) on
 * the side that is being joined. The joiner tells the font's shaper "something
 * connects here", the shaper picks the shape, and the text still contains the
 * ordinary letter — so the data cannot be wrong about a shape, and copying a
 * form out of the page yields the real letter rather than a presentation
 * form. This is what Unicode's own guidance (TUS, "Joining Controls")
 * describes the joiner for.
 *
 * WHAT A NON-JOINING LETTER DOES HERE. ا د ذ ر ز و never join the letter after
 * them, so a joiner on their left has nothing to do and the shaper ignores it:
 * `initial` renders the same shape as `isolated`, and `medial` the same as
 * `final`. That is not a defect of this representation, it is the fact itself
 * — those letters have two shapes and not four — and `AlphabetLetter.shapes`
 * states it in a number so a screen does not have to infer it from two strings
 * looking alike.
 *
 * No letter range and no script direction is written in this file: a joiner is
 * a joiner in any script, and the direction comes from the language registry
 * wherever these strings are rendered.
 */

/**
 * U+200D ZERO WIDTH JOINER. Written as an escape, not as the character, so it
 * survives an editor, a diff and a copy-paste — an invisible character pasted
 * into source is exactly the bug this module is trying not to have.
 */
export const ZWJ = "‍";

/** The letter as it stands alone, joined to nothing. */
export function isolatedForm(letter: string): string {
  return letter;
}

/** At the start of a word: joined to what follows it. */
export function initialForm(letter: string): string {
  return letter + ZWJ;
}

/** Inside a word: joined on both sides. */
export function medialForm(letter: string): string {
  return ZWJ + letter + ZWJ;
}

/** At the end of a word: joined to what precedes it. */
export function finalForm(letter: string): string {
  return ZWJ + letter;
}

/** Strips the joiners back off, for a test or a copy of the plain letter. */
export function withoutJoiners(form: string): string {
  return form.split(ZWJ).join("");
}

/** The four, for one letter. */
export function formsOf(letter: string): {
  isolated: string;
  initial: string;
  medial: string;
  final: string;
} {
  return {
    isolated: isolatedForm(letter),
    initial: initialForm(letter),
    medial: medialForm(letter),
    final: finalForm(letter),
  };
}

/**
 * The four positions, in teaching order, as ids a screen can label.
 *
 * Isolated first because it is the form a learner has already seen in this app
 * (a letter quoted on its own), then the three joined ones in the order they
 * occur in a word.
 */
export const POSITIONS = ["isolated", "initial", "medial", "final"] as const;

export type PositionId = (typeof POSITIONS)[number];
