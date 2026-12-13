/**
 * Pre-teach: the short lesson that opens a book.
 *
 * The architecture doc is blunt about this — "that pre-teach step is the
 * product, not a nicety". The words come straight from `Coverage.unknown`, in
 * corpus-frequency order, and only as many as `preTeachCount` says are needed
 * to clear the coverage target.
 *
 * If that number is above `PRETEACH_MAX` the lesson is NOT truncated into
 * something that looks learnable. The page says the book is not ready and sends
 * the learner back to the shelf, because ten cards that hide thirty unknown
 * words produce a failed reading, not a read book.
 *
 * AND IT SAYS ALL OF THAT IN THE LEARNER'S OWN LANGUAGE. Every string here was
 * a Hebrew literal, the three refusals included, so a learner who chose English
 * on the chooser was told in Hebrew why a book would not open — which is the
 * same as not being told. The chrome comes from
 * `src/components/learn/labels.ts` now; the book's title, its words and its
 * sentences are content and stay in the language the book is written in.
 *
 * Per-request because it reads the learner's cookie; no `force-dynamic`.
 */
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getBook } from "@learn/lib/data";
import { coverageOf } from "@learn/lib/knowledge";
import { bookVocab } from "@learn/lib/vocab";
import { COVERAGE_MIN } from "@learn/lib/types";
import { isLanguageCode, rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import styles from "@learn/components/learn/learn.module.css";
import { preTeachLabelsFor } from "@learn/components/learn/labels";
import type { PreTeachLabels } from "@learn/components/learn/labels";
import { PRETEACH_MAX } from "@learn/components/learn/types";
import type { WordGloss } from "@learn/components/learn/types";
import { DEFAULT_UI_LANGUAGE } from "@learn/components/lesson/labels";
import { uiLanguage } from "@learn/lib/ui-language";
import { loadLearner } from "../../learner";
import { findOccurrences } from "./extract";
import PreTeachLesson from "./PreTeachLesson";

/**
 * The tab title names the book in the learner's own language. `getBook` is
 * wrapped in React `cache()`, so asking for it here costs the page nothing.
 */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const book = await getBook(slug);
  if (!book) return {};
  return { title: preTeachLabelsFor(await uiLanguage()).beforeBook(book.title) };
}

export default async function PreTeachPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const context = await loadLearner();
  if (!context) return redirect("/learn/learn/language");

  const ui: LanguageCode = isLanguageCode(context.learner.uiLanguage)
    ? context.learner.uiLanguage
    : DEFAULT_UI_LANGUAGE;
  const labels = preTeachLabelsFor(ui);
  const rules = rulesFor(ui);

  const book = await getBook(slug);
  if (!book) return notFound();

  const vocab = bookVocab(book.id);
  if (!vocab) {
    return (
      <div dir={rules.dir} lang={rules.code}>
        <Header title={book.title} labels={labels} />
        <p className={styles.warning}>{labels.notAnalysed}</p>
        <ShelfLink labels={labels} />
      </div>
    );
  }

  const coverage = coverageOf(vocab, context.known);
  const needed = coverage.unknown.slice(0, coverage.preTeachCount);

  if (coverage.preTeachCount > PRETEACH_MAX) {
    return (
      <div dir={rules.dir} lang={rules.code}>
        <Header title={book.title} labels={labels} />
        <p className={styles.warning}>
          {labels.tooMany(coverage.preTeachCount, PRETEACH_MAX)}
        </p>
        <p className={styles.cardBody}>
          {labels.coverageNow(
            Math.round(coverage.ratio * 100),
            Math.round(COVERAGE_MIN * 100),
          )}
        </p>
        <ShelfLink labels={labels} />
      </div>
    );
  }

  if (needed.length === 0) {
    return (
      <div dir={rules.dir} lang={rules.code}>
        <Header title={book.title} labels={labels} />
        <p className={styles.note}>{labels.nothingNew}</p>
        <div className={styles.buttonRow}>
          <Link className={styles.buttonPrimary} href={`/learn/read/${book.slug}`}>
            {labels.startReading}
          </Link>
          <Link className={styles.buttonQuiet} href="/learn/learn">
            {labels.toShelf}
          </Link>
        </div>
      </div>
    );
  }

  const occurrences = findOccurrences(book.pages, needed);

  const words: WordGloss[] = needed.map((lemma) => {
    const found = occurrences.get(lemma);
    return {
      lemma,
      surface: found?.surface ?? lemma,
      nikud: found?.nikud,
      sentence: found?.sentence,
      sentenceNikud: found?.sentenceNikud,
      pageIndex: found?.pageIndex,
    };
  });

  return (
    <div dir={rules.dir} lang={rules.code}>
      <Header title={book.title} labels={labels} />
      <PreTeachLesson
        words={words}
        bookTitle={book.title}
        bookSlug={book.slug}
        nikudLevel={context.learner.nikudLevel}
        uiLanguage={ui}
        // `Book.language` is `BookLanguage` and the card speaks `LanguageCode`:
        // the same three values declared in two files, as src/lib/types.ts
        // explains. A fourth added to one and not the other stops this line
        // compiling, which is the failure we want.
        targetLanguage={book.language}
      />
    </div>
  );
}

/**
 * The heading. `dir` and `lang` are the wrapper's, as in `GameFrame`: one
 * element per branch states the interface's direction, and nothing inside it
 * repeats the claim.
 */
function Header({ title, labels }: { title: string; labels: PreTeachLabels }) {
  return (
    <header className={styles.header}>
      <h1 className={styles.h1}>{labels.beforeBook(title)}</h1>
      <p className={styles.lede}>{labels.lede}</p>
    </header>
  );
}

function ShelfLink({ labels }: { labels: PreTeachLabels }) {
  return (
    <div className={styles.buttonRow}>
      <Link className={styles.buttonPrimary} href="/learn/learn">
        {labels.toShelf}
      </Link>
    </div>
  );
}
