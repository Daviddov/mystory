// One-off: publish a local book (status "published", publishedAt now).
//   npx tsx scripts/_publish-local.ts <slug>
import { dataDir } from "../src/lib/config";
import { LocalRepository } from "../src/lib/repo/local";
(async () => {
  const repo = new LocalRepository(dataDir());
  const b = await repo.getBookBySlug(process.argv[2]);
  if (!b) throw new Error("no book");
  const u = await repo.updateBook(b.id, { status: "published", publishedAt: b.publishedAt ?? new Date().toISOString() });
  console.log(u.id, u.status, u.publishedAt);
})();
