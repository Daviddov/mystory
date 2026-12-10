// One-off: turn Arabic books that now have a full Hebrew version into Hebrew books whose Arabic
// is the second language, the way the library stores the Hebrew imports that have an Arabic version.
// Hebrew title, summary and page text (with its nikud) become the book's own; the Arabic text,
// narration and credits move into Book.translation / Page.translation.
//   npx tsx scripts/_swap-to-hebrew.ts <slugs.json> [--apply]
import fs from "node:fs";
import path from "node:path";

const [listFile] = process.argv.slice(2);
const apply = process.argv.includes("--apply");
type Rec = Record<string, any>;

const slugs: string[] = JSON.parse(fs.readFileSync(listFile, "utf8"));
let swapped = 0;
for (const slug of slugs) {
  const file = path.join("data", "books", slug, "book.json");
  if (!fs.existsSync(file)) { console.log("missing", slug); continue; }
  const book: Rec = JSON.parse(fs.readFileSync(file, "utf8"));
  if (book.language !== "ar") { console.log("skip, not Arabic:", slug, book.language); continue; }
  if (book.status !== "draft") { console.log("skip, not a draft:", slug, book.status); continue; }
  const heInFirst = book.translation?.language === "he";
  const heVersion: Rec | undefined = heInFirst ? book.translation : (book.extraTranslations ?? []).find((v: Rec) => v.language === "he");
  if (!heVersion) { console.log("skip, no Hebrew version:", slug); continue; }
  const hePage = (p: Rec): Rec | undefined => (heInFirst ? p.translation : p.extraTranslations?.he);
  const missing = book.pages.filter((p: Rec) => p.text.trim() && !hePage(p)?.text?.trim()).length;
  const noNikud = book.pages.filter((p: Rec) => hePage(p)?.text?.trim() && !hePage(p)?.textNikud).length;
  if (noNikud) { console.log(`skip ${slug}: ${noNikud} page(s) without nikud`); continue; }
  if (missing) console.log(`note ${slug}: ${missing} page(s) left without Hebrew text (credits pages)`);

  const credits: Rec = { ...(book.credits ?? {}) };
  const arVersion: Rec = { language: "ar", title: book.title };
  if (book.summary) arVersion.summary = book.summary;
  if (credits.translator) arVersion.translator = credits.translator;
  credits.translator = "דב בר";
  credits.adaptation = "Translation into Hebrew by דב בר";

  const others = (book.extraTranslations ?? []).filter((v: Rec) => v.language !== "he");
  const firstOther = heInFirst ? others.shift() : book.translation;
  // Arabic goes first (Book.translation); any other language stays in extraTranslations.
  const extra = [...(firstOther ? [firstOther] : []), ...others];

  book.pages = book.pages.map((p: Rec) => {
    const he = hePage(p) ?? { text: "" };
    const { translation, extraTranslations, text, textNikud, audio, wordTimings, audioSource, ...rest } = p;
    const ar: Rec = { text };
    if (audio) ar.audio = audio;
    if (wordTimings) ar.wordTimings = wordTimings;
    if (audioSource) ar.audioSource = audioSource;
    const extraPage: Rec = { ...(extraTranslations ?? {}) };
    delete extraPage.he;
    if (!heInFirst && translation && firstOther) extraPage[firstOther.language] = translation;
    const next: Rec = { ...rest, text: he.text, translation: ar };
    if (he.textNikud) next.textNikud = he.textNikud;
    if (he.audio) { next.audio = he.audio; if (he.wordTimings) next.wordTimings = he.wordTimings; if (he.audioSource) next.audioSource = he.audioSource; }
    if (Object.keys(extraPage).length) next.extraTranslations = extraPage;
    return next;
  });
  book.language = "he";
  book.originalLanguage = book.originalLanguage ?? "ar";
  book.title = heVersion.title;
  if (heVersion.summary) book.summary = heVersion.summary;
  book.translation = arVersion;
  if (extra.length) book.extraTranslations = extra; else delete book.extraTranslations;
  book.credits = credits;
  book.updatedAt = new Date().toISOString();
  swapped++;
  if (apply) fs.writeFileSync(file, JSON.stringify(book, null, 2) + "\n");
  else if (swapped === 1) console.log(JSON.stringify({ ...book, pages: book.pages.slice(0, 2) }, null, 1).slice(0, 3000));
}
console.log(apply ? "swapped" : "would swap", swapped);
