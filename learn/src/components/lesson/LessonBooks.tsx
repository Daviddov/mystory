/**
 * "ספרים לשיעור הזה" — the books a lesson's words actually appear in.
 *
 * WHAT WAS WRONG. src/lib/stories has known since it was built which corpus
 * pages use a lesson's words, ranked, with the evidence attached — and NOTHING
 * in the app asked it. A learner finished a stage and the picture books the
 * whole product exists for were one folder away and unreachable. This section
 * is the link.
 *
 * WHAT IT CLAIMS, and what it is not allowed to claim. One true sentence per
 * row: this page uses N of the lesson's words. No level, no coverage, no "you
 * can read this now" — no book in this corpus reaches the coverage independent
 * reading needs, and src/lib/stories deliberately hands over no field that
 * could be rendered as that claim. See ./stories for the query, the dedupe and
 * why the link goes to /read rather than through pre-teach.
 *
 * A LESSON WITH NO MATCH SAYS SO, AND SAYS WHICH KIND OF NOTHING IT IS. Never
 * an empty box, a placeholder row or a book picked because it was something to
 * show — and never one sentence for three different facts either: no page of
 * the corpus uses these words, pages do but none can be shown here, or the
 * index could not be read. `LessonBookOffer` in ./stories sets out the four
 * states and `src/app/lesson/books.ts` decides which one holds.
 *
 * Server component, and no state: it takes language CODES and plain data, so a
 * client parent could render it too.
 */
import Link from "next/link";
import { rulesFor, scriptOf } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import type { StoryPage } from "@learn/lib/stories/types";
import learnStyles from "@learn/components/learn/learn.module.css";
import { labelsFor } from "./labels";
import { pageNumber, pictureUrl, readHref, sentenceOf } from "./stories";
import type { LessonBookOffer } from "./stories";
import styles from "./lesson.module.css";

export interface LessonBooksProps {
  /** Already ranked, filtered and deduped by book: see ./stories. */
  offer: LessonBookOffer;
  /** The language the sentences are in — the one the lesson teaches. */
  targetLanguage: LanguageCode;
  uiLanguage: LanguageCode;
  /** The heading's id, so the page can point `aria-labelledby` at it. */
  headingId?: string;
}

export default function LessonBooks({
  offer,
  targetLanguage,
  uiLanguage,
  headingId = "lesson-books",
}: LessonBooksProps) {
  const ui = rulesFor(uiLanguage);
  const labels = labelsFor(uiLanguage);

  return (
    <section
      className={learnStyles.section}
      dir={ui.dir}
      lang={ui.code}
      aria-labelledby={headingId}
    >
      <h2 className={learnStyles.sectionHead} id={headingId}>
        {labels.booksTitle}
      </h2>
      <p className={learnStyles.sectionLede}>{labels.booksLede}</p>

      {offer.kind === "books" ? (
        <ul className={styles.bookList}>
          {offer.pages.map((page) => (
            <li key={`${page.bookId}#${page.pageIndex}`}>
              <BookRow page={page} targetLanguage={targetLanguage} uiLanguage={uiLanguage} />
            </li>
          ))}
        </ul>
      ) : (
        <p className={learnStyles.empty}>{emptyText(offer, uiLanguage)}</p>
      )}
    </section>
  );
}

/**
 * A book's title, tagged with the script it is written in.
 *
 * The title is CONTENT in the language the library is written in — Hebrew
 * titles sit in this corpus beside Arabic lesson text — and the chrome around
 * it may run the other way, so it carries its own `dir`/`lang` from the
 * registry rather than inheriting the interface's. A title in a script the
 * registry does not know is left untagged rather than guessed at, exactly as
 * `MeaningSide` leaves a description untagged. Exported because the end of a
 * mode names the same book.
 */
export function BookTitle({ title }: { title: string }) {
  const script = scriptOf(title);
  const rules = script ? rulesFor(script) : undefined;
  return (
    <span dir={rules?.dir} lang={rules?.code}>
      {title}
    </span>
  );
}

/** Which of the three nothings this is. One fact, one sentence. */
function emptyText(offer: LessonBookOffer, uiLanguage: LanguageCode): string {
  const labels = labelsFor(uiLanguage);
  switch (offer.kind) {
    case "unservable":
      return labels.booksUnservable;
    case "unknown":
      return labels.booksUnknown;
    default:
      return labels.booksEmpty;
  }
}

/**
 * One book, as the one page of it that best uses the lesson's words.
 *
 * The whole row is the link, as the stage rows and the lesson cards are, so the
 * picture and the sentence are part of the target and not decoration beside it.
 */
function BookRow({
  page,
  targetLanguage,
  uiLanguage,
}: {
  page: StoryPage;
  targetLanguage: LanguageCode;
  uiLanguage: LanguageCode;
}) {
  const target = rulesFor(targetLanguage);
  const labels = labelsFor(uiLanguage);
  const picture = pictureUrl(page);

  return (
    <Link className={styles.bookRow} href={readHref(page)}>
      {picture && (
        // /media/* is a
        // same-origin redirect to a signed storage URL; next/image would sign
        // a variant per size for no benefit. Same reasoning as MeaningSide.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className={styles.bookPicture}
          src={picture}
          // The corpus's own description where it wrote one, decorative where
          // it did not: a description nobody wrote is not invented here. Many
          // of this corpus's descriptions are English prose on a Hebrew book,
          // so the script is asked of the registry rather than assumed.
          alt={page.imageAlt ?? ""}
          lang={page.imageAlt ? scriptOf(page.imageAlt) : undefined}
          loading="lazy"
          decoding="async"
        />
      )}
      <span className={styles.bookBody}>
        <span className={styles.bookTitle}>
          <BookTitle title={page.bookTitle} />
        </span>
        {/* The sentence itself, in the language being learned, cut to whole
            sentences: see `sentenceOf`. */}
        <span className={styles.bookSentence} dir={target.dir} lang={target.code}>
          {sentenceOf(page)}
        </span>
        <span className={styles.bookMeta}>
          {labels.usesWords(page.matchCount)} · {labels.bookPage(pageNumber(page))}
        </span>
        <span className={learnStyles.srOnly}>{labels.openBook}</span>
      </span>
    </Link>
  );
}
