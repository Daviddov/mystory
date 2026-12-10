// One-off: replace one author credit with another on every book, locally and on Supabase.
//   npx tsx --env-file=.env.supabase scripts/_set-author.ts [--apply]
import { dataDir } from "../src/lib/config";
import { LocalRepository } from "../src/lib/repo/local";
import { createSupabaseRepository } from "../src/lib/repo/supabase";

const FROM = "נכתב בעזרת בינה מלאכותית";
const TO = "דב בר";
// Only the site owner's own books; wizard books of other users keep their credit.
const OWNER = "u_m3ipvar7h1mb";
const apply = process.argv.includes("--apply");

(async () => {
  const repos = [
    ["local", new LocalRepository(dataDir())],
    ["supabase", await createSupabaseRepository()],
  ] as const;
  for (const [name, repo] of repos) {
    const { books } = await repo.listBooks({ status: "any", author: FROM });
    const hits = books.filter((b) => b.author === FROM && b.ownerId === OWNER);
    console.log(`${name}: ${hits.length} books`);
    for (const b of hits) {
      console.log(`  ${b.status.padEnd(9)} ${b.slug}  ${b.title}`);
      if (apply) await repo.updateBook(b.id, { author: TO });
    }
  }
  console.log(apply ? "updated" : "dry run (pass --apply)");
})();
