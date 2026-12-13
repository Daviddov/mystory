/**
 * Type for the learn stylesheet.
 *
 * Next generates `next-env.d.ts` with a wildcard `*.module.css` declaration,
 * but that file only exists after `next dev`/`next build` has run. A sibling
 * `.d.ts` resolves ahead of the wildcard, so `tsc --noEmit` type-checks this
 * module with or without the generated file and the two never conflict.
 */
declare const styles: {
  readonly stickyActions: string;
  readonly answer: string;
  readonly badge: string;
  readonly badgeLater: string;
  readonly badgeReady: string;
  readonly badgeSoon: string;
  readonly button: string;
  readonly buttonPrimary: string;
  readonly buttonQuiet: string;
  readonly buttonRow: string;
  readonly card: string;
  readonly cardActions: string;
  readonly cardBody: string;
  readonly cardMeta: string;
  readonly cardTitle: string;
  readonly checkbox: string;
  readonly choice: string;
  readonly choiceGrid: string;
  readonly choiceSelected: string;
  readonly cloze: string;
  readonly counter: string;
  readonly dot: string;
  readonly dotActive: string;
  readonly empty: string;
  readonly fieldset: string;
  readonly footerNav: string;
  readonly gradeRow: string;
  readonly grid: string;
  readonly h1: string;
  readonly header: string;
  readonly highlight: string;
  readonly lede: string;
  readonly legend: string;
  readonly link: string;
  readonly note: string;
  readonly page: string;
  readonly progress: string;
  readonly result: string;
  readonly resultNumber: string;
  readonly reviewCard: string;
  readonly section: string;
  readonly sectionCount: string;
  readonly sectionHead: string;
  readonly sectionLede: string;
  readonly sentence: string;
  readonly skipLink: string;
  readonly source: string;
  readonly srOnly: string;
  readonly stepDots: string;
  readonly warning: string;
  readonly wordItem: string;
  readonly wordLemma: string;
  readonly wordList: string;
  readonly wordMeaning: string;
  readonly wordNikud: string;
  readonly wordSentence: string;
  readonly wordTranslit: string;
};
export default styles;
