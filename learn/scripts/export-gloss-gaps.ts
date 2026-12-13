/**
 * Lists every sentence the Arabic study reader shows, with the Hebrew under it
 * and the words the automatic aligner could not pair, so a word gloss can be
 * written for them (learn/data/word-glosses.json, see study.ts).
 *
 * Reads the published books from Supabase exactly as /learn/read does
 * (spoken overlay included), runs studyPages(), and writes
 * learn/data/gloss-gaps/batch-NN.json: [{ key, arabic, hebrew, words }] where
 * `words` holds every word of the sentence, in order, with `have` set to the
 * aligner's exact (non-guess) Hebrew where it found one. Sentences whose key
 * already has an entry in word-glosses.json are skipped.
 *
 *   npx tsx --conditions=react-server --env-file=.env.supabase learn/scripts/export-gloss-gaps.ts [--batch 40]
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { BOOK_COLUMNS, PAGE_COLUMNS, toBook, type BookRow } from "@learn/lib/data/map";
import { withSpokenOverlay } from "@learn/lib/data/spoken-overlay";
import { isWord } from "@learn/components/reader/study-types";
import { studyPages } from "@/app/learn/read/[slug]/study";
import { glossKey, loadWordGlosses } from "@learn/lib/word-gloss";

const batchArg = process.argv.indexOf("--batch");
const BATCH = batchArg > 0 ? Number(process.argv[batchArg + 1]) : 40;
const OUT = join(process.cwd(), "learn", "data", "gloss-gaps");

interface Gap {
  key: string;
  book: string;
  arabic: string;
  hebrew: string;
  words: { ar: string; have?: string }[];
}

async function main() {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  const rows: BookRow[] = [];
  for (let from = 0; ; from += 50) {
    const { data, error } = await db
      .from("books")
      .select(`${BOOK_COLUMNS},pages(${PAGE_COLUMNS})`)
      .eq("status", "published")
      .order("slug")
      .range(from, from + 49);
    if (error) throw error;
    rows.push(...((data ?? []) as unknown as BookRow[]));
    if (!data || data.length < 50) break;
  }

  const known = loadWordGlosses();
  const seen = new Set<string>();
  const gaps: Gap[] = [];
  let sentences = 0;
  let words = 0;
  let missing = 0;
  for (const row of rows) {
    const book = toBook(withSpokenOverlay(row));
    for (const page of studyPages(book, "ar", "he")) {
      for (const segment of page?.segments ?? []) {
        const list = segment.tokens.filter(isWord);
        if (list.length === 0) continue;
        sentences += 1;
        words += list.length;
        missing += list.filter((w) => !w.gloss || w.glossGuess).length;
        const arabic = list.map((w) => w.word).join(" ");
        const key = glossKey(list.map((w) => w.plain));
        if (seen.has(key) || known.has(key)) continue;
        seen.add(key);
        gaps.push({
          key,
          book: book.slug,
          arabic,
          hebrew: segment.hebrew ?? "",
          words: list.map((w) => (w.gloss && !w.glossGuess ? { ar: w.word, have: w.gloss } : { ar: w.word })),
        });
      }
    }
  }

  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  for (let i = 0; i * BATCH < gaps.length; i += 1) {
    const name = `batch-${String(i + 1).padStart(3, "0")}.json`;
    writeFileSync(join(OUT, name), JSON.stringify(gaps.slice(i * BATCH, (i + 1) * BATCH), null, 1));
  }
  console.log(
    JSON.stringify({ books: rows.length, sentences, words, withoutExactGloss: missing, toWrite: gaps.length, batches: Math.ceil(gaps.length / BATCH) }),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
