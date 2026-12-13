/**
 * What a route shows while its server work runs (Next's `loading.tsx`).
 *
 * Every learner screen reads the session and Supabase per request, and on
 * Cloud Run the first request after a quiet spell also pays a cold start, so a
 * tap could leave the old screen frozen for seconds. This answers the tap at
 * once: a few soft blocks in the shape of a heading and cards.
 *
 * NO WORDS, on purpose. The text would have to be in the learner's language,
 * and finding that out means reading the cookie, which is the wait this screen
 * exists to cover. The status is announced through `aria-busy` and a label in
 * all three languages instead.
 */
import styles from "./loading.module.css";

export default function PageLoading({ cards = 3 }: { cards?: number }) {
  return (
    <div className={styles.wrap} aria-busy="true" role="status" aria-label="טוען · جارٍ التحميل · Loading">
      <div className={styles.line} style={{ inlineSize: "35%" }} />
      <div className={styles.title} />
      {Array.from({ length: cards }, (_, index) => (
        <div key={index} className={styles.card} />
      ))}
    </div>
  );
}
