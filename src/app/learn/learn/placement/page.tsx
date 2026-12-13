/**
 * Placement: a 40-item self-report that estimates where in the corpus the
 * learner's vocabulary runs out.
 *
 * The items are the same for everyone and come from the precomputed corpus
 * list. What is NOT the same for everyone is the language they are introduced
 * in: this is the first screen after the chooser, so a learner who picked
 * English or Arabic arrived here, one click after saying so, at a screen
 * written entirely in Hebrew. Every word of the chrome now comes from
 * `src/components/learn/labels.ts`, in the language the learner chose; the
 * forty words themselves are corpus content and stay Hebrew, marked as such so
 * a screen reader does not read them with English phonics.
 *
 * NO `revalidate` ANY MORE. It had `revalidate = 3600` from when nothing on it
 * was learner-specific. That had already stopped meaning anything: the root
 * layout reads the learner's cookie to set `lang` and `dir`, which makes every
 * route in this app per-request (`src/app/layout.tsx` says so itself). Reading
 * the learner's language here is the same read, one component down, and rule 5
 * is satisfied by its first clause rather than its second — learner pages are
 * per-request by nature. Still no `force-dynamic`: the cookie is the reason,
 * and declaring it twice hides it.
 */
import { starterList } from "@learn/lib/vocab";
import { rulesFor } from "@learn/lib/lang";
import styles from "@learn/components/learn/learn.module.css";
import { placementLabelsFor } from "@learn/components/learn/labels";
import { PLACEMENT_MAX_ITEMS } from "@learn/components/learn/types";
import { uiLanguage } from "@learn/lib/ui-language";
import { BANDS, ITEMS_PER_BAND, pickEvenly } from "./estimate";
import PlacementTest from "./PlacementTest";
import type { PlacementBand } from "./PlacementTest";

/**
 * The tab title follows the learner too: a Hebrew tab on an English screen is
 * the same small lie as a Hebrew heading on one.
 */
export async function generateMetadata() {
  const labels = placementLabelsFor(await uiLanguage());
  return { title: labels.metaTitle, description: labels.metaDescription };
}

export default async function PlacementPage() {
  const ui = await uiLanguage();
  const labels = placementLabelsFor(ui);
  const rules = rulesFor(ui);
  const corpus = starterList();

  const bands: PlacementBand[] = BANDS.map((band) => ({
    id: band.id,
    from: band.from,
    to: band.to,
    items: pickEvenly(
      corpus.filter((entry) => entry.rank >= band.from && entry.rank <= band.to),
      ITEMS_PER_BAND,
    ).map((entry) => entry.lemma),
  })).filter((band) => band.items.length > 0);

  const total = bands.reduce((sum, band) => sum + band.items.length, 0);

  return (
    <>
      <header className={styles.header} dir={rules.dir} lang={rules.code}>
        <h1 className={styles.h1}>{labels.title}</h1>
        <p className={styles.lede}>{labels.lede(total)}</p>
        <p className={styles.note}>
          <strong>{labels.noteLead}</strong> {labels.noteBody}
        </p>
      </header>
      <PlacementTest bands={bands} maxItems={PLACEMENT_MAX_ITEMS} uiLanguage={ui} />
    </>
  );
}
