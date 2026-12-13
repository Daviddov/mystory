/**
 * Type for the lesson stylesheet.
 *
 * Next generates `next-env.d.ts` with a wildcard `*.module.css` declaration,
 * but that file only exists after `next dev`/`next build` has run. A sibling
 * `.d.ts` resolves ahead of the wildcard, so `tsc --noEmit` type-checks this
 * module with or without the generated file and the two never conflict. Same
 * arrangement as ../learn/learn.module.css.d.ts.
 *
 * Shared primitives are NOT listed here: they come from ../learn/learn.module.css
 * and keep their own declaration file.
 */
declare const styles: {
  readonly lessonHeadCompact: string;
  readonly compactTitle: string;
  readonly stageSection: string;
  readonly run: string;
  readonly runBar: string;
  readonly runFill: string;
  readonly runText: string;
  readonly actions: string;
  readonly audioButton: string;
  readonly audioButtonPlaying: string;
  readonly audioGlyph: string;
  readonly bookBody: string;
  readonly bookList: string;
  readonly bookMeta: string;
  readonly bookPicture: string;
  readonly bookRow: string;
  readonly bookSentence: string;
  readonly bookTitle: string;
  readonly clip: string;
  readonly clipLabel: string;
  readonly clipPair: string;
  readonly crumbs: string;
  readonly groupBlock: string;
  readonly groupHead: string;
  readonly groupMeta: string;
  readonly lessonCard: string;
  readonly lessonCardCurrent: string;
  readonly lessonCardTitle: string;
  readonly lessonProgressText: string;
  readonly lessonHead: string;
  readonly lessonList: string;
  readonly lessonNumber: string;
  readonly meaningCard: string;
  readonly meaningPicture: string;
  readonly meaningPictureCard: string;
  readonly meaningRow: string;
  readonly meter: string;
  readonly meterFill: string;
  readonly meterFillDone: string;
  readonly modeCount: string;
  readonly modeCountDone: string;
  readonly modeGrid: string;
  readonly modeLede: string;
  readonly modeName: string;
  readonly modeTile: string;
  readonly modeTileCurrent: string;
  readonly modeTop: string;
  readonly nextActions: string;
  readonly nextBlock: string;
  readonly nextLead: string;
  readonly nextWhere: string;
  readonly quizAsk: string;
  readonly quizCard: string;
  readonly quizMeaning: string;
  readonly quizOption: string;
  readonly quizOptionBody: string;
  readonly quizOptionPicture: string;
  readonly quizOptionText: string;
  readonly quizOptionRight: string;
  readonly quizOptionWrong: string;
  readonly quizOptions: string;
  readonly quizSupportPicture: string;
  readonly quizPrompt: string;
  readonly recordActions: string;
  readonly recordButton: string;
  readonly recordButtonLive: string;
  readonly recordDot: string;
  readonly recordHint: string;
  readonly recordLive: string;
  readonly recordRow: string;
  readonly resume: string;
  readonly resumeAction: string;
  readonly resumeLead: string;
  readonly resumeWhere: string;
  readonly spacer: string;
  readonly speakRow: string;
  readonly stageCount: string;
  readonly stageList: string;
  readonly stagePosition: string;
  readonly stagePreview: string;
  readonly stageRow: string;
  readonly stageTitle: string;
  readonly tally: string;
  readonly tallyItem: string;
  readonly tallyLabel: string;
  readonly tallyNumber: string;
  readonly teachAudio: string;
  readonly teachCard: string;
  readonly teachMeaning: string;
  readonly teachNote: string;
  readonly teachTranslit: string;
  readonly teachWord: string;
  readonly verdict: string;
  readonly wordFlag: string;
  readonly wordNote: string;
  readonly wordRow: string;
  readonly wordRowKnown: string;
  readonly wordRowMain: string;
  readonly wordRowMeaning: string;
  readonly wordRowSide: string;
  readonly wordRowTarget: string;
  readonly wordRowTranslit: string;
  readonly wordRows: string;
};
export default styles;
