"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Book, NikudLevel } from "@learn/lib/types";
import { HELP_DIR, READER_LABELS, type HelpLanguage } from "./labels";
import { resolveNikud, wordKey, type ReaderWord } from "./nikud";
import { PageText } from "./PageText";
import styles from "./Reader.module.css";
import { usableWordTimings } from "./timings";
import { useWordAudio } from "./useWordAudio";

export interface ReaderProps {
  book: Book;
  /**
   * The learner's nikud level — never the book's. It fades as the learner
   * progresses; see ./nikud.ts for why this is not a reader-facing toggle.
   */
  nikudLevel: NikudLevel;
  /** The language the learner reads the parallel version in. */
  helpLanguage: HelpLanguage;
  /**
   * The words OF THIS BOOK whose lemma the learner already knows, each as
   * `wordKey()` of the spelling it appears in. Handed down from the server;
   * the reading view never fetches or computes it.
   *
   * It is surface forms rather than lemmas because the lemma heuristic lives
   * in src/lib/vocab, which is server-only (it reads a multi-megabyte index
   * from disk and says so in src/lib/vocab/load.ts). Projecting the learner's
   * known lemmas onto this book's spellings is therefore done on the server —
   * see src/app/read/[slug]/knownWords.ts — and the browser is left with a Set
   * lookup. Nothing about the heuristic is duplicated here.
   */
  knownWords: readonly string[];
  /** Zero-based position in `book.pages` to open. */
  initialPage?: number;
  /**
   * The page text in the learner's help language, keyed by `Page.index`: the
   * parallel version a second tap opens.
   *
   * CONTRACT GAP: `Page` in src/lib/types.ts carries no translation, although
   * mystory's `pages` table has `translation` and `extra_translations`. Until
   * the contract exposes it nothing can fill this prop, and the panel says the
   * translation is missing instead of inventing one.
   */
  translations?: Readonly<Record<number, string>>;
}

function clampPage(page: number, total: number): number {
  if (total <= 0) return 0;
  if (!Number.isFinite(page)) return 0;
  return Math.min(Math.max(Math.trunc(page), 0), total - 1);
}

/**
 * One page of a book at a time: the illustration, the text, page navigation.
 *
 * Right-to-left throughout, so the next page is to the LEFT — both for the
 * arrow keys and for where the navigation buttons sit.
 */
export function Reader({
  book,
  nikudLevel,
  helpLanguage,
  knownWords,
  initialPage = 0,
  translations,
}: ReaderProps) {
  const labels = READER_LABELS[helpLanguage];
  const helpDir = HELP_DIR[helpLanguage];
  const pages = book.pages;
  const total = pages.length;

  const [position, setPosition] = useState(() => clampPage(initialPage, total));
  const [selected, setSelected] = useState<number | null>(null);
  const [translationOpen, setTranslationOpen] = useState(false);

  const page = pages[position];

  // The learner's vocabulary, as the nikud merge needs it: one predicate over
  // a word exactly as it appears on the page.
  const known = useMemo(() => new Set<string>(knownWords), [knownWords]);
  const isKnown = useCallback((plainWord: string) => known.has(wordKey(plainWord)), [known]);

  const resolved = useMemo(
    () =>
      resolveNikud({
        level: nikudLevel,
        text: page?.text ?? "",
        textNikud: page?.textNikud,
        isKnown,
      }),
    [page, nikudLevel, isKnown],
  );

  // Timings are checked against the words actually rendered, so the `partial`
  // merge is covered by the same check as the plain and pointed texts.
  const timings = useMemo(
    () => (page ? usableWordTimings(page, resolved.words) : null),
    [page, resolved],
  );

  const audio = useWordAudio({ audioSrc: page?.audio, timings });

  const turn = useCallback(
    (delta: number) => {
      setPosition((current) => clampPage(current + delta, total));
      // A page turn closes the previous page's word and translation. This is
      // done HERE, in the one function that moves the page, and not in an
      // effect watching `position`: an effect would reset the selection a
      // render AFTER the new page had already been painted with the old
      // page's word still open, and React's own guidance is that state which
      // changes in response to an event belongs in the event.
      setSelected(null);
      setTranslationOpen(false);
    },
    [total],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      // Right-to-left: forward is to the left.
      if (event.key === "ArrowLeft") turn(1);
      else if (event.key === "ArrowRight") turn(-1);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [turn]);

  // Pronunciation first, meaning second: every tap says the word, and the
  // second tap on the same word also opens the parallel translation.
  // Not memoized: `audio` is a fresh object each render, so a useCallback here
  // would buy nothing and only hide the dependency on `selected`.
  const onWordTap = (word: ReaderWord) => {
    audio.play(word);
    setTranslationOpen(selected === word.index);
    setSelected(word.index);
  };

  if (!page) {
    return (
      <article className={styles.reader} dir={helpDir} lang={helpLanguage}>
        <p className={styles.empty}>{labels.emptyBook}</p>
      </article>
    );
  }

  const selectedWord = selected === null ? null : (resolved.words[selected] ?? null);
  const translation = translations?.[page.index];
  const status = audio.loading !== null ? labels.loading : audio.failed ? labels.playFailed : "";

  return (
    <article
      className={styles.reader}
      dir="rtl"
      lang="he"
      data-nikud-level={resolved.level}
      data-nikud-fallback={resolved.reason}
    >
      <header className={styles.header}>
        <h1 className={styles.title}>{book.title}</h1>
        <p className={styles.progress} lang={helpLanguage} dir={helpDir}>
          {labels.pageOf(position + 1, total)}
        </p>
      </header>

      {page.image ? (
        <figure className={styles.illustration}>
          {/* A plain <img>: next/image would need remotePatterns in
              next.config.ts, which belongs to another module. The contract
              carries no description for the illustration (see the report), so
              it is marked decorative rather than given an invented alt text. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={page.image} alt="" className={styles.image} />
        </figure>
      ) : null}

      <PageText
        lines={resolved.lines}
        playingIndex={audio.playing}
        loadingIndex={audio.loading}
        selectedIndex={selected}
        onWordTap={onWordTap}
      />

      <p className={styles.hint} lang={helpLanguage} dir={helpDir}>
        {labels.tapHint}
      </p>

      <p className={styles.status} role="status" aria-live="polite" lang={helpLanguage} dir={helpDir}>
        {status}
      </p>

      {translationOpen && selectedWord ? (
        <aside className={styles.translation} lang={helpLanguage} dir={helpDir} aria-label={labels.translation}>
          <p className={styles.translationWord} lang="he" dir="rtl">
            {selectedWord.display}
          </p>
          <p className={styles.translationText}>{translation ?? labels.noTranslation}</p>
          <button type="button" className={styles.close} onClick={() => setTranslationOpen(false)}>
            {labels.close}
          </button>
        </aside>
      ) : null}

      <nav className={styles.nav} aria-label={labels.pageNav}>
        <button
          type="button"
          className={styles.navButton}
          onClick={() => turn(-1)}
          disabled={position === 0}
          lang={helpLanguage}
          dir={helpDir}
        >
          {labels.previousPage}
        </button>
        <button
          type="button"
          className={styles.navButton}
          onClick={() => turn(1)}
          disabled={position >= total - 1}
          lang={helpLanguage}
          dir={helpDir}
        >
          {labels.nextPage}
        </button>
      </nav>
    </article>
  );
}
