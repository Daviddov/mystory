/**
 * Tells Bing (and the other IndexNow engines: Yandex, Seznam, Naver) which
 * pages of the live site to crawl, without a Bing Webmaster Tools account.
 *
 *   npm run indexnow                       every URL in the live sitemap
 *   npm run indexnow -- <url> [<url> ...]  only these URLs (e.g. a new book)
 *   npm run indexnow -- --dry-run          print the URLs, send nothing
 *
 * The key is public by design: the engines check it against the file
 * public/<KEY>.txt on the site, so that file must be deployed first.
 */

const SITE = "https://my1story.top";
const KEY = "49671a25b8b44782f324893cfc0fda65";
const ENDPOINT = "https://api.indexnow.org/indexnow";
const BATCH = 10_000; // the protocol's limit per request

async function sitemapUrls(): Promise<string[]> {
  const res = await fetch(`${SITE}/sitemap.xml`);
  if (!res.ok) throw new Error(`sitemap.xml answered ${res.status}`);
  const xml = await res.text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const given = args.filter((a) => !a.startsWith("--"));
  const urls = (given.length ? given : await sitemapUrls()).filter((u) =>
    u.startsWith(`${SITE}/`) || u === SITE,
  );
  if (!urls.length) throw new Error(`no URLs on ${SITE} to send`);

  const keyRes = await fetch(`${SITE}/${KEY}.txt`);
  const keyText = keyRes.ok ? (await keyRes.text()).trim() : "";
  if (keyText !== KEY) {
    throw new Error(`${SITE}/${KEY}.txt does not serve the key yet: deploy first`);
  }

  if (dryRun) {
    console.log(urls.join("\n"));
    console.log(`${urls.length} URLs (dry run, nothing sent)`);
    return;
  }

  for (let i = 0; i < urls.length; i += BATCH) {
    const urlList = urls.slice(i, i + BATCH);
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: new URL(SITE).host,
        key: KEY,
        keyLocation: `${SITE}/${KEY}.txt`,
        urlList,
      }),
    });
    const body = await res.text();
    console.log(`${urlList.length} URLs -> ${res.status} ${res.statusText} ${body}`.trim());
    if (res.status !== 200 && res.status !== 202) process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
