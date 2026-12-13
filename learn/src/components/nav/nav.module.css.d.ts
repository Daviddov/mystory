/**
 * Type for the navigation stylesheet.
 *
 * Next generates `next-env.d.ts` with a wildcard `*.module.css` declaration,
 * but that file only exists after `next dev`/`next build` has run. A sibling
 * `.d.ts` resolves ahead of the wildcard, so `tsc --noEmit` type-checks this
 * module with or without the generated file and the two never conflict. Same
 * arrangement as ../learn/learn.module.css.d.ts.
 */
declare const styles: {
  readonly bar: string;
  readonly item: string;
  readonly itemCurrent: string;
  readonly list: string;
  readonly theme: string;
  readonly themeIcon: string;
  readonly themeText: string;
};
export default styles;
