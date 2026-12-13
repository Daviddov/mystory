/**
 * How many words of the Arabic study reader have a Hebrew gloss, over every
 * published book, read exactly as /learn/read does.
 *
 *   npx tsx --conditions=react-server --env-file=.env.supabase learn/scripts/check-gloss-coverage.ts [slug]
 */
import { createClient } from "@supabase/supabase-js";
import { BOOK_COLUMNS, PAGE_COLUMNS, toBook, type BookRow } from "@learn/lib/data/map";
import { withSpokenOverlay } from "@learn/lib/data/spoken-overlay";
import { isWord } from "@learn/components/reader/study-types";
import { studyPages } from "@/app/learn/read/[slug]/study";

async function main() {
  const show = process.argv[2];
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  let words = 0;
  let glossed = 0;
  const missing = new Map<string, number>();
  for (let from = 0; ; from += 50) {
    let query = db.from("books").select(`${BOOK_COLUMNS},pages(${PAGE_COLUMNS})`).eq("status", "published");
    if (show) query = query.eq("slug", show);
    const { data, error } = await query.order("slug").range(from, from + 49);
    if (error) throw error;
    for (const row of (data ?? []) as unknown as BookRow[]) {
      for (const page of studyPages(toBook(withSpokenOverlay(row)), "ar", "he")) {
        for (const segment of page?.segments ?? []) {
          const list = segment.tokens.filter(isWord);
          if (show) console.log(list.map((w) => `${w.word}=${w.gloss ?? "∅"}`).join("  "));
          for (const w of list) {
            words += 1;
            if (w.gloss) glossed += 1;
            else missing.set(row.slug, (missing.get(row.slug) ?? 0) + 1);
          }
        }
      }
    }
    if (!data || data.length < 50) break;
  }
  console.log(JSON.stringify({ words, glossed, missing: words - glossed, booksWithMissing: Object.fromEntries(missing) }));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
