/**
 * Type for the alphabet stylesheet.
 *
 * Next generates `next-env.d.ts` with a wildcard `*.module.css` declaration,
 * but that file only exists after `next dev`/`next build` has run. A sibling
 * `.d.ts` resolves ahead of the wildcard, so `tsc --noEmit` type-checks this
 * module with or without the generated file and the two never conflict. Same
 * arrangement as src/components/lesson/lesson.module.css.d.ts.
 *
 * Shared primitives are NOT listed here: they come from
 * src/components/learn/learn.module.css and src/components/lesson/lesson.module.css
 * and keep their own declaration files.
 */
declare const styles: {
  readonly checkGlyph: string;
  readonly extrasHebrew: string;
  readonly extrasItem: string;
  readonly extrasList: string;
  readonly formCaption: string;
  readonly formCell: string;
  readonly formCellRepeat: string;
  readonly formGlyph: string;
  readonly formsStrip: string;
  readonly howList: string;
  readonly letterCard: string;
  readonly letterGlyph: string;
  readonly letterHebrew: string;
  readonly letterList: string;
  readonly letterMeta: string;
  readonly letterName: string;
  readonly letterStrip: string;
  readonly letterTop: string;
  readonly metaLabel: string;
  readonly metaRow: string;
  readonly metaValue: string;
  readonly optionGlyph: string;
  readonly progressLine: string;
  readonly resetLink: string;
  readonly resumeStage: string;
  readonly stageDone: string;
  readonly stageHere: string;
  readonly stageNav: string;
  readonly stageNavDone: string;
  readonly stageNavHere: string;
  readonly stageNavItem: string;
};
export default styles;
