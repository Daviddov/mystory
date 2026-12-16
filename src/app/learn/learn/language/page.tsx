/**
 * /learn/language — which language we speak to you in, and which one you are
 * learning.
 *
 * THE FIRST SCREEN. Every other screen under /learn and /lesson sends a visitor
 * with no learner here, and `/` sends them here too. Before this existed the
 * only way to become a learner was to finish a 40-item placement test, and
 * placement cannot answer the two questions this screen asks: it measures which
 * BOOKS are readable, and `Learner.uiLanguage` and `Learner.learning` were
 * being filled in with a guess ("he" and "ar") that nothing on screen could
 * contradict.
 *
 * It is also the settings page — there is no separate one — so a learner who
 * already chose arrives with their choice selected and a way back out.
 *
 * Per-request because it reads the learner's cookie, and because the pairings
 * it offers are measured off the shipped artifacts. No `force-dynamic`: reading
 * the cookie is already the reason, and saying it twice hides it.
 *
 * THE TAB TITLE NAMES ALL THREE LANGUAGES, and that is a decision rather than
 * an oversight. Every other screen can put its title in the learner's own
 * language, because by the time a learner reaches it the app has been told
 * which language that is. This screen is where they tell it. Before they do,
 * `uiLanguage()` has nothing to read and falls back to Hebrew — a fallback its
 * own header defends on the grounds that it decides a direction and four
 * navigation words and never content. A tab title IS content, and it is the
 * first thing a learner sees of this product, so this is the one screen where
 * leaning on that fallback would put a language the visitor may not read in
 * the most conspicuous place in the app, with no way on screen to contradict
 * it. The title therefore never relies on it alone: `chooserTitle` writes the
 * screen's name in Hebrew, Arabic and English, so whoever opens the tab finds
 * a word they can read in it.
 *
 * `uiLanguage()` is still the mechanism, exactly as /learn/placement uses it,
 * and it still earns its keep: it decides which of the three names comes
 * FIRST. For a learner the app already knows — this is also the settings page,
 * so most visits after the first are theirs — their own language leads, and a
 * tab that truncates loses the two guesses rather than the answer. The
 * description stays in one language: it is not on screen, so a learner who
 * cannot read it is not stopped by it.
 */
import Link from "next/link";
import { getCurrentLearner } from "@learn/lib/data";
import { isLanguageCode, rulesFor } from "@learn/lib/lang";
import type { LanguageCode } from "@learn/lib/lang";
import { teachablePairs } from "@learn/lib/meaning";
import styles from "@learn/components/learn/learn.module.css";
import { chooserLabelsFor, chooserTitle } from "@learn/components/learn/labels";
import { DEFAULT_UI_LANGUAGE, labelsFor } from "@learn/components/lesson/labels";
import { LESSON_ROOT } from "@learn/components/lesson/routes";
import { uiLanguage } from "@learn/lib/ui-language";
import { saveLanguages } from "./actions";
import LanguagePicker from "./LanguagePicker";
import { readsYet } from "@learn/lib/reading-mode.server";
import type { PairOption } from "./LanguagePicker";

export async function generateMetadata() {
  const ui = await uiLanguage();
  return { title: chooserTitle(ui), description: chooserLabelsFor(ui).metaDescription };
}

export default async function LanguagePage() {
  const learner = await getCurrentLearner();

  // `Learner.uiLanguage` is `BookLanguage` and the picker speaks `LanguageCode`.
  // The two are the same three values declared in two files (src/lib/types.ts
  // explains why), so the narrowing is checked rather than asserted.
  const currentUi: LanguageCode | undefined =
    learner && isLanguageCode(learner.uiLanguage) ? learner.uiLanguage : undefined;
  const currentLearning: LanguageCode | undefined =
    learner && isLanguageCode(learner.learning) ? learner.learning : undefined;

  const pairs: PairOption[] = teachablePairs()
    .map((pair) => ({ learning: pair.learning, help: pair.help, teachable: pair.teachable }))
    .sort(
      (a, b) =>
        b.teachable - a.teachable ||
        (a.help < b.help ? -1 : a.help > b.help ? 1 : 0) ||
        (a.learning < b.learning ? -1 : 1),
    );

  const ui = currentUi ?? DEFAULT_UI_LANGUAGE;
  const labels = labelsFor(ui);
  // `src/app/learn/layout.tsx` carries the document's Hebrew default. This
  // block states its own direction from the registry, so an English or Arabic
  // interface reads correctly inside it without the layout having to guess.
  const rules = rulesFor(ui);

  return (
    <>
      <header className={styles.header} dir={rules.dir} lang={rules.code}>
        <h1 className={styles.h1}>{labels.chooseTitle}</h1>
        <p className={styles.lede}>{labels.chooseLede}</p>
      </header>

      <LanguagePicker
        pairs={pairs}
        currentUi={currentUi}
        currentLearning={currentLearning}
        fallbackUi={ui}
        currentReads={await readsYet()}
        onSave={saveLanguages}
      />

      {learner && (
        <nav
          className={styles.footerNav}
          aria-label={labels.lessons}
          dir={rules.dir}
          lang={rules.code}
        >
          <Link className={styles.link} href={LESSON_ROOT}>
            {labels.lessons}
          </Link>
        </nav>
      )}
    </>
  );
}
