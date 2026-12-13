/**
 * The shelf. This is the screen that turns 505 books into a sequence.
 *
 * `rankBooks` orders every book in the library by how little stands between the
 * learner and it, and the three groups below are the whole story: read it now,
 * learn a handful of words first, or come back later. The number on each card
 * is the one the architecture doc cares about — how many unknown words the book
 * needs — not a score and not a level.
 *
 * TWO THINGS THAT WERE WRONG HERE.
 *
 * 1. EVERY WORD WAS HEBREW. The chooser offers an English and an Arabic
 *    interface and the navigation sends every learner here, so a learner who
 *    chose English landed on a screen they could not read. The chrome comes
 *    from `src/components/learn/labels.ts` now; the books' own titles and
 *    summaries stay in whatever language they are written in.
 *
 * 2. A LIBRARY THAT COULD NOT BE READ WAS A STACK TRACE. `listBooks()` throws
 *    when Supabase is not configured or not reachable, and the throw reached
 *    the error boundary: the learner got "משהו השתבש" and a retry button that
 *    could not help. It is caught here and said in a sentence, in their own
 *    language, with the navigation still around it.
 *
 * Per-request because it reads the learner's cookie; no `force-dynamic`.
 *
 * 3. WHAT IT COST TO RENDER — ARCHITECTURE GAP 14, "the same shape of load
 *    that got mystory paused". Three reads, each of the whole of something,
 *    on every single visit to the screen the navigation sends everyone to:
 *
 *      - every `learner_words` row with all four columns, to build a set of
 *        lemmas. Measured on the real lemma list: 339.0 KB and four round
 *        trips for a learner placed at the top band. Now `loadShelfLearner`,
 *        one column filtered by the database: 69.4 KB.
 *      - every published book with ten columns, uncached, once per render.
 *        Measured over the 206 published books of the on-disk corpus:
 *        178.6 KB. Now `listShelfBooks`, the seven columns a card shows and
 *        one query shared between learners for ten minutes: 112.0 KB, and
 *        roughly one query per ten minutes instead of one per visit.
 *      - `rankBooks` over every book, which built the full pre-teach WORD
 *        LIST for each. 30,641 lemma entries for a learner at placement, to
 *        render twelve cards. Now `rankReadiness` ranks on the figures alone
 *        and `coverageOf` is called for the cards that are actually RENDERED,
 *        which is the bound src/app/games/material.ts puts on the same
 *        problem: one cheap pass over the library, then at most N full reads.
 *
 *    Nothing the learner sees moved. The three groups are the same groups, in
 *    the same order, with the same counts and the same "and N more".
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { listShelfBooks, type ShelfBook } from "@learn/lib/data";
import { isLanguageCode, rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import { rankReadiness, type Readiness } from "@learn/lib/knowledge";
import { bookVocab } from "@learn/lib/vocab";
import { COVERAGE_MIN } from "@learn/lib/types";
import type { BookVocab } from "@learn/lib/types";
import styles from "@learn/components/learn/learn.module.css";
import { shelfLabelsFor, type ShelfLabels } from "@learn/components/learn/labels";
import { PRETEACH_MAX, SOON_MAX_PRETEACH } from "@learn/components/learn/types";
import type { ShelfEntry } from "@learn/components/learn/types";
import { DEFAULT_UI_LANGUAGE, labelsFor } from "@learn/components/lesson/labels";
import { uiLanguage } from "@learn/lib/ui-language";
import { loadShelfLearner } from "./learner";
import { StudyShelf } from "./StudyShelf";

/** The "later" shelf is the rest of the library; only its near edge is useful. */
const LATER_SHOWN = 12;

export async function generateMetadata() {
  return { title: shelfLabelsFor(await uiLanguage()).title };
}

/** The three groups, by the one number the shelf sorts on. */
interface RankedGroups {
  ready: Readiness[];
  soon: Readiness[];
  later: Readiness[];
}

function group(ranked: readonly Readiness[]): RankedGroups {
  const groups: RankedGroups = { ready: [], soon: [], later: [] };
  for (const readiness of ranked) {
    const n = readiness.preTeachCount;
    if (n === 0) groups.ready.push(readiness);
    else if (n <= SOON_MAX_PRETEACH) groups.soon.push(readiness);
    else groups.later.push(readiness);
  }
  return groups;
}

export default async function ShelfPage() {
  const context = await loadShelfLearner();
  if (!context) return redirect("/learn/learn/language");

  const ui: LanguageCode = isLanguageCode(context.learner.uiLanguage)
    ? context.learner.uiLanguage
    : DEFAULT_UI_LANGUAGE;
  // A learner of Arabic or English gets the books that exist in that
  // language; the ranking below measures HEBREW vocabulary.
  const learning = context.learner.learning;
  if (learning === "ar" || learning === "en") return <StudyShelf ui={ui} learning={learning} />;

  const labels = shelfLabelsFor(ui);
  const rules = rulesFor(ui);

  let books: ShelfBook[];
  try {
    books = await listShelfBooks();
  } catch (error) {
    // Said, not thrown: a learner can read a sentence and cannot read a stack.
    console.error("[shelf] could not read the library", error);
    return (
      <section className={styles.empty} dir={rules.dir} lang={rules.code}>
        <h1 className={styles.h1}>{labels.libraryTitle}</h1>
        <p>{labels.libraryBody}</p>
        <p>
          {/* The lessons need no library: they are built from the shipped
              word lists, so this is a real way on rather than a dead end. */}
          <Link className={styles.link} href="/learn/lesson">
            {labelsFor(ui).lessons}
          </Link>
        </p>
      </section>
    );
  }

  const byId = new Map<string, ShelfBook>(books.map((book): [string, ShelfBook] => [book.id, book]));

  // A book with no row in the prebuilt vocab index has no coverage figure, so
  // the shelf cannot place it and does not offer it. That is unchanged, and it
  // is why `ranked.length` and not `books.length` is the library total the
  // lede quotes.
  const vocabs: BookVocab[] = [];
  const vocabById = new Map<string, BookVocab>();
  for (const book of books) {
    const vocab = bookVocab(book.id);
    if (!vocab) continue;
    vocabs.push(vocab);
    vocabById.set(vocab.bookId, vocab);
  }

  const ranked = rankReadiness(vocabs, context.known);
  const groups = group(ranked);
  const known = context.known.size;

  /**
   * The cards of one shelf, built from the ranking that already ran.
   *
   * Nothing is recomputed here. The ranking produced a `Readiness` per book —
   * the same arithmetic as `coverageOf` minus the unknown-word LIST — and a
   * card prints nothing but those figures, so the card IS the readiness. The
   * second walk this function used to do existed only because `ShelfEntry`
   * asked for a `Coverage`; the word list it built was never rendered.
   * /learn/preteach still calls `coverageOf`, for the one book it teaches.
   */
  const entriesFor = (rows: readonly Readiness[]): ShelfEntry[] => {
    const entries: ShelfEntry[] = [];
    for (const readiness of rows) {
      const book = byId.get(readiness.bookId);
      if (!book) continue;
      entries.push({ book, coverage: readiness });
    }
    return entries;
  };

  return (
    <div dir={rules.dir} lang={rules.code}>
      <header className={styles.header}>
        <h1 className={styles.h1}>{labels.title}</h1>
        <p className={styles.lede}>
          {groups.ready.length > 0
            ? labels.ledeReady(groups.ready.length, ranked.length)
            : labels.ledeNone(ranked.length)}{" "}
          {labels.vocabEstimate(known)}
        </p>
        <p className={styles.note}>{labels.note(Math.round(COVERAGE_MIN * 100))}</p>
      </header>

      <Shelf
        id="ready"
        title={labels.readyTitle}
        lede={labels.readyLede}
        entries={entriesFor(groups.ready)}
        badge={styles.badgeReady}
        labels={labels}
      />

      <Shelf
        id="soon"
        title={labels.soonTitle}
        lede={labels.soonLede(SOON_MAX_PRETEACH)}
        entries={entriesFor(groups.soon)}
        badge={styles.badgeSoon}
        labels={labels}
      />

      <Shelf
        id="later"
        title={labels.laterTitle}
        lede={labels.laterLede}
        entries={entriesFor(groups.later.slice(0, LATER_SHOWN))}
        badge={styles.badgeLater}
        labels={labels}
        hidden={Math.max(0, groups.later.length - LATER_SHOWN)}
      />

      <nav className={styles.footerNav} aria-label={labels.moreActions}>
        <Link className={styles.link} href="/learn/learn/review">
          {labels.toReview}
        </Link>{" "}
        ·{" "}
        <Link className={styles.link} href="/learn/learn/placement">
          {labels.redoPlacement}
        </Link>
      </nav>
    </div>
  );
}

function Shelf({
  id,
  title,
  lede,
  entries,
  badge,
  labels,
  hidden = 0,
}: {
  id: string;
  title: string;
  lede: string;
  entries: ShelfEntry[];
  badge: string;
  labels: ShelfLabels;
  hidden?: number;
}) {
  return (
    <section className={styles.section} aria-labelledby={`shelf-${id}`}>
      <h2 className={styles.sectionHead} id={`shelf-${id}`}>
        {title} <span className={styles.sectionCount}>({entries.length + hidden})</span>
      </h2>
      <p className={styles.sectionLede}>{lede}</p>

      {entries.length === 0 ? (
        <p className={styles.empty}>{labels.emptyShelf}</p>
      ) : (
        <ul className={styles.grid}>
          {entries.map((entry) => (
            <BookCard key={entry.book.id} entry={entry} badge={badge} labels={labels} />
          ))}
        </ul>
      )}

      {hidden > 0 && <p className={styles.sectionLede}>{labels.andMore(hidden)}</p>}
    </section>
  );
}

// Takes a Readiness, not a Coverage: it reads one number, and asking for the
// word list was what obliged the shelf to build one.
function newWordsLabel(coverage: Readiness, labels: ShelfLabels): string {
  return labels.newWords(coverage.preTeachCount);
}

function BookCard({
  entry,
  badge,
  labels,
}: {
  entry: ShelfEntry;
  badge: string;
  labels: ShelfLabels;
}) {
  const { book, coverage } = entry;
  const n = coverage.preTeachCount;
  const percent = Math.round(coverage.ratio * 100);

  return (
    <li className={styles.card}>
      <span className={`${styles.badge} ${badge}`}>{newWordsLabel(coverage, labels)}</span>
      <h3 className={styles.cardTitle}>{book.title}</h3>
      <p className={styles.cardBody}>{book.summary}</p>
      <ul className={styles.cardMeta}>
        <li>{labels.ages(book.ageGroup)}</li>
        <li>{labels.minutes(book.readingMinutes)}</li>
        <li>
          <span aria-hidden="true">{labels.knownPercent(percent)}</span>
          <span className={styles.srOnly}>{labels.knownPercentSpoken(percent)}</span>
        </li>
      </ul>
      <div className={styles.cardActions}>
        {n === 0 ? (
          <Link className={styles.buttonPrimary} href={`/learn/read/${book.slug}`}>
            {labels.startReading}
            <span className={styles.srOnly}>{labels.startReadingOn(book.title)}</span>
          </Link>
        ) : n <= PRETEACH_MAX ? (
          <Link className={styles.button} href={`/learn/learn/preteach/${book.slug}`}>
            {labels.learnWords(n)}
            <span className={styles.srOnly}>{labels.learnWordsBefore(book.title)}</span>
          </Link>
        ) : (
          // Not a dead end: a learner can still open the book and read it with
          // the reader's help (sound, transliteration, meaning, translation).
          // Before, a new learner saw 201 cards and none of them opened.
          <>
            <span className={styles.cardBody}>{labels.notReadyYet}</span>
            <Link className={styles.button} href={`/learn/read/${book.slug}`}>
              {labels.readWithHelp}
              <span className={styles.srOnly}>{labels.startReadingOn(book.title)}</span>
            </Link>
          </>
        )}
      </div>
    </li>
  );
}
