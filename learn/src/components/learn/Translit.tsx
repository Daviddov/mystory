/**
 * The Hebrew-letter reading of a word or a line, shown under it wherever the
 * screens show the language being learned. Renders nothing when there is no
 * transliteration to trust (see src/lib/translit/of). Works on the server and
 * the client.
 */
import type { LanguageCode } from "@learn/lib/lang";
import { translitLine, translitOf } from "@learn/lib/translit/of";
import styles from "./translit.module.css";

export function translitFor(text: string, language: LanguageCode, known?: string): string | undefined {
  if (known) return known;
  return /\s/.test(text.trim()) ? translitLine(text, language) : translitOf(text, language);
}

export default function Translit({
  text,
  language,
  known,
  block = false,
  className,
}: {
  /** The word or line in the language being learned. */
  text: string;
  language: LanguageCode;
  /** A transliteration already on hand (LessonWord.translit), used as is. */
  known?: string;
  /** On its own line rather than inline. */
  block?: boolean;
  className?: string;
}) {
  const hebrew = translitFor(text, language, known);
  if (!hebrew) return null;
  return (
    <span
      className={`${block ? styles.block : styles.inline} ${className ?? ""}`}
      dir="rtl"
      lang="he"
    >
      {hebrew}
    </span>
  );
}
