/**
 * A bar drawn from a `done/total`.
 *
 * It is `aria-hidden`: every place it appears, the same numbers are already on
 * screen as text next to it, so announcing the bar as well would read the
 * figure twice. The bar is the glance, the text is the answer.
 *
 * `total === 0` draws nothing rather than an empty trough, because a mode with
 * no items is not a mode at 0%.
 */
import styles from "./lesson.module.css";
import type { ModeProgress } from "./types";

export default function Meter({ progress }: { progress: ModeProgress }) {
  if (progress.total <= 0) return null;
  const share = Math.min(1, Math.max(0, progress.done / progress.total));
  const complete = progress.done >= progress.total;
  return (
    <div className={styles.meter} aria-hidden="true">
      <span
        className={`${styles.meterFill} ${complete ? styles.meterFillDone : ""}`}
        style={{ inlineSize: `${(share * 100).toFixed(1)}%` }}
      />
    </div>
  );
}
