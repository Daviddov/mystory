/**
 * /learn/review — the due words, each inside a sentence from a book this
 * learner has read.
 *
 * CACHING. Reads the session cookie, so it renders per request by its nature.
 * Not `force-dynamic`: that would say the same thing less honestly.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import Review from "@learn/components/learn/Review";
import styles from "@learn/components/learn/learn.module.css";
import { shelfLabelsFor } from "@learn/components/learn/labels";
import { DEFAULT_UI_LANGUAGE } from "@learn/components/lesson/labels";
import { due } from "@learn/lib/knowledge";
import { isLanguageCode, rulesFor } from "@learn/lib/lang";
import type { ReviewExample } from "@learn/components/learn/types";
import type { Lemma } from "@learn/lib/types";
import { loadLearner } from "../learner";
import { saveReview } from "./actions";
import { examplesFor } from "./examples";

/** A review is minutes, not a shift. Matches Review's own default. */
const MAX_ITEMS = 12;

export default async function ReviewPage() {
  const context = await loadLearner();
  if (!context) return redirect("/learn/learn/language");

  const ui = isLanguageCode(context.learner.uiLanguage)
    ? context.learner.uiLanguage
    : DEFAULT_UI_LANGUAGE;
  const labels = shelfLabelsFor(ui);
  const rules = rulesFor(ui);

  const now = new Date();
  const nowIso = now.toISOString();
  const dueStates = due(context.states, now).slice(0, MAX_ITEMS);

  if (dueStates.length === 0) {
    return (
      <section className={styles.empty} dir={rules.dir} lang={rules.code}>
        <h1 className={styles.h1}>{labels.reviewNoneTitle}</h1>
        <p>{labels.reviewNoneBody}</p>
        <p>
          <Link className={styles.link} href="/learn/learn">
            {labels.toShelf}
          </Link>
        </p>
      </section>
    );
  }

  // The examples come out of the library, so this is the one call on this
  // screen that can fail when the library cannot be read. It is said in a
  // sentence rather than thrown: the words are due either way, and a learner
  // who sees a stack trace learns nothing from it.
  let examples: Record<Lemma, ReviewExample[]>;
  try {
    examples = await examplesFor(
      context.learner.id,
      dueStates.map((state) => state.lemma),
    );
  } catch (error) {
    console.error("[review] could not read the books behind the examples", error);
    return (
      <section className={styles.empty} dir={rules.dir} lang={rules.code}>
        <h1 className={styles.h1}>{labels.libraryTitle}</h1>
        <p>{labels.libraryBody}</p>
        <p>
          <Link className={styles.link} href="/learn/lesson">
            {labels.toShelf}
          </Link>
        </p>
      </section>
    );
  }

  // A word with no sentence from a book this learner has read is not shown as
  // a bare flashcard — Review drops it and counts it. Nothing is invented here.
  const usable = dueStates.filter((state) => (examples[state.lemma]?.length ?? 0) > 0);

  if (usable.length === 0) {
    return (
      <section className={styles.empty} dir={rules.dir} lang={rules.code}>
        <h1 className={styles.h1}>{labels.reviewWaitingTitle}</h1>
        <p>{labels.reviewWaitingBody(dueStates.length)}</p>
        <p>
          <Link className={styles.link} href="/learn/learn">
            {labels.toShelf}
          </Link>
        </p>
      </section>
    );
  }

  return (
    <Review
      states={usable}
      now={nowIso}
      examples={examples}
      nikudLevel={context.learner.nikudLevel}
      uiLanguage={ui}
      onGraded={saveReview}
      maxItems={MAX_ITEMS}
    />
  );
}
