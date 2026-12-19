/**
 * Type for the games stylesheet.
 *
 * Next generates `next-env.d.ts` with a wildcard `*.module.css` declaration,
 * but that file only exists after `next dev`/`next build` has run. A sibling
 * `.d.ts` resolves ahead of the wildcard, so `tsc --noEmit` type-checks this
 * module with or without the generated file and the two never conflict. Same
 * arrangement as src/components/learn/learn.module.css.d.ts.
 */
declare const styles: {
  readonly hearCard: string;
  readonly sentenceRow: string;
  readonly translitToggle: string;
  readonly hearDone: string;
  readonly hearMeaning: string;
  readonly hearSpeaker: string;
  readonly hearWord: string;
  readonly cardIcon: string;
  readonly cardWaiting: string;
  readonly clock: string;
  readonly clockFill: string;
  readonly clockTrack: string;
  readonly feedback: string;
  readonly feedbackRight: string;
  readonly feedbackWrong: string;
  readonly games: string;
  readonly hint: string;
  readonly matchBoard: string;
  readonly matchColumn: string;
  readonly matchDone: string;
  readonly matchHead: string;
  readonly matchItem: string;
  readonly matchSelected: string;
  readonly missing: string;
  readonly option: string;
  readonly optionList: string;
  readonly optionMark: string;
  readonly optionRight: string;
  readonly optionWrong: string;
  readonly pictureGrid: string;
  readonly pictureImage: string;
  readonly pictureLabel: string;
  readonly pictureOption: string;
  readonly pictureRight: string;
  readonly pictureWrong: string;
  readonly prompt: string;
  readonly promptImage: string;
  readonly waitingReason: string;
};
export default styles;
