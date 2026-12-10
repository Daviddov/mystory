/**
 * Adds textNikud (Dicta Nakdan) to the Hebrew version (Page.translation / Page.extraTranslations.he)
 * of the given books, in the local data directory. Pages whose nikud already matches are skipped.
 *   npx tsx scripts/nikud-translations.ts <slugs-json-file>
 */
import fs from "node:fs";
import path from "node:path";
import { createDictaNikudProvider } from "../src/lib/ai/providers/dicta-nikud";
import { usableNikud } from "../src/lib/reader/logic";

async function main(): Promise<void> {
  const slugs: string[] = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const nikud = await createDictaNikudProvider();
  for (const slug of slugs) {
    const file = path.join(process.cwd(), "data", "books", slug, "book.json");
    if (!fs.existsSync(file)) {
      console.log(slug, "missing");
      continue;
    }
    const book = JSON.parse(fs.readFileSync(file, "utf8"));
    const inTranslation = book.translation?.language === "he";
    let done = 0;
    for (const page of book.pages) {
      const version = inTranslation ? page.translation : page.extraTranslations?.he;
      if (!version?.text?.trim() || usableNikud(version)) continue;
      version.textNikud = (await nikud.addNikud(version.text)).text;
      done++;
    }
    if (done > 0) fs.writeFileSync(file, JSON.stringify(book, null, 2) + "\n");
    console.log(slug, done > 0 ? `${done} page(s)` : "nothing to do");
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
