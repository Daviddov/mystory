/**
 * The shelf for a learner of Arabic or English: the books that exist in that
 * language, shortest first, each opening straight into the reading view where
 * the story is in the language being learned.
 */
import Link from "next/link";
import type { LanguageCode } from "@learn/lib/lang";
import { rulesFor } from "@learn/lib/lang";
import { listStudyBooks, type StudyLanguage } from "@learn/lib/data/study-books";
import { shelfLabelsFor } from "@learn/components/learn/labels";
import styles from "@learn/components/learn/learn.module.css";

const COPY: Record<
  LanguageCode,
  {
    title: (l: string) => string;
    lede: (n: number, l: string) => string;
    read: string;
    readOn: (title: string) => string;
    empty: string;
    lessons: string;
    language: Record<StudyLanguage, string>;
  }
> = {
  he: {
    title: (l) => `סיפורים ב${l}`,
    lede: (n, l) =>
      `${n} ספרים שיש להם גרסה ב${l}. קוראים את הסיפור ב${l}, עם תעתיק בעברית מתחת לכל מילה; לחיצה על מילה משמיעה אותה ומראה פירוש, והעברית במרחק כפתור אחד. מתחילים מהקצרים.`,
    read: "לקרוא",
    readOn: (t) => ` את ${t}`,
    empty: "אין עדיין ספרים בשפה הזאת.",
    lessons: "לשיעורים",
    language: { ar: "ערבית", en: "אנגלית" },
  },
  ar: {
    title: (l) => `قصص بال${l}`,
    lede: (n, l) => `${n} كتابًا لها نسخة بال${l}. اضغط على كلمة لتسمعها وترى معناها. ابدأ بالقصيرة.`,
    read: "اقرأ",
    readOn: (t) => ` ${t}`,
    empty: "لا توجد كتب بهذه اللغة بعد.",
    lessons: "الدروس",
    language: { ar: "عربية", en: "إنجليزية" },
  },
  en: {
    title: (l) => `Stories in ${l}`,
    lede: (n, l) => `${n} books with an ${l} version. Tap a word to hear it and see what it means. Start with the short ones.`,
    read: "Read",
    readOn: (t) => ` ${t}`,
    empty: "No books in this language yet.",
    lessons: "Lessons",
    language: { ar: "Arabic", en: "English" },
  },
};

export async function StudyShelf({ ui, learning }: { ui: LanguageCode; learning: StudyLanguage }) {
  const copy = COPY[ui];
  const shelf = shelfLabelsFor(ui);
  const rules = rulesFor(ui);
  const targetDir = rulesFor(learning).dir;
  const language = copy.language[learning];

  let books;
  try {
    books = await listStudyBooks(learning);
  } catch (error) {
    console.error("[study-shelf] could not read the library", error);
    return (
      <section className={styles.empty} dir={rules.dir} lang={rules.code}>
        <h1 className={styles.h1}>{shelf.libraryTitle}</h1>
        <p>{shelf.libraryBody}</p>
      </section>
    );
  }

  return (
    <div dir={rules.dir} lang={rules.code}>
      <header className={styles.header}>
        <h1 className={styles.h1}>{copy.title(language)}</h1>
        <p className={styles.lede}>{copy.lede(books.length, language)}</p>
      </header>

      {books.length === 0 ? (
        <p className={styles.empty}>
          {copy.empty}{" "}
          <Link className={styles.link} href="/learn/lesson">
            {copy.lessons}
          </Link>
        </p>
      ) : (
        <ul className={styles.grid}>
          {books.map((book) => (
            <li key={book.id} className={styles.card}>
              <h2 className={styles.cardTitle} lang={learning} dir={targetDir}>
                {book.targetTitle}
              </h2>
              <p className={styles.cardBody} lang="he" dir="rtl">
                {book.title}
              </p>
              {book.targetSummary ? (
                <p className={styles.cardBody} lang={learning} dir={targetDir}>
                  {book.targetSummary}
                </p>
              ) : null}
              <ul className={styles.cardMeta}>
                <li>{shelf.ages(book.ageGroup)}</li>
                <li>{shelf.minutes(book.readingMinutes)}</li>
              </ul>
              <div className={styles.cardActions}>
                <Link className={styles.buttonPrimary} href={`/learn/read/${book.slug}`}>
                  {copy.read}
                  <span className={styles.srOnly}>{copy.readOn(book.targetTitle)}</span>
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
