/**
 * Type for the reader stylesheet.
 *
 * Next generates `next-env.d.ts` with a wildcard `*.module.css` declaration,
 * but that file only exists after `next dev`/`next build` has run. A sibling
 * `.d.ts` resolves ahead of the wildcard, so `tsc --noEmit` type-checks this
 * module with or without the generated file and the two never conflict.
 * (Same convention as src/components/learn/learn.module.css.d.ts.)
 */
declare const styles: {
  readonly close: string;
  readonly empty: string;
  readonly header: string;
  readonly hint: string;
  readonly illustration: string;
  readonly image: string;
  readonly line: string;
  readonly nav: string;
  readonly navButton: string;
  readonly progress: string;
  readonly reader: string;
  readonly status: string;
  readonly text: string;
  readonly title: string;
  readonly translation: string;
  readonly translationText: string;
  readonly translationWord: string;
  readonly word: string;
};
export default styles;
