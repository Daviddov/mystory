/**
 * Turns the spoken-rewrite draft into something a person can actually read.
 *
 *   node --experimental-strip-types --import ./_to_delete/ts-run/_register.mjs \
 *        scripts/review-spoken.ts
 *
 * WHY THIS EXISTS. Contract rule 5 says nothing is published until a human has
 * read it, and that rule is the only check in the pipeline that a machine does
 * not perform. It is also, right now, the step that blocks every other one: 249
 * rows sit in `data/spoken-draft.json` and the only way to read them is a JSON
 * file, three columns wide, with the Arabic unformatted. A review that is
 * miserable to do is a review that does not happen, and then the rule protects
 * nothing.
 *
 * So this writes ONE self-contained page — no server, no build, no network —
 * that puts the Hebrew twin, the MSA and the rewrite side by side in the right
 * direction and the right script, flags the rows the validator warned about,
 * and lets the reviewer tick what they approve. Ticks are kept in the browser,
 * so closing the page does not lose an hour's work, and the page hands back a
 * list of approved rows to paste into the draft.
 *
 * It never writes to the draft itself. A review tool that can approve its own
 * input is not a review tool.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { pageKey, type SpokenDraftFile } from "@learn/lib/spoken/types";

const ROOT = resolve(fileURLToPath(import.meta.url), "..", "..");
const DRAFT = join(ROOT, "data", "spoken-draft.json");
const OUT = join(ROOT, "data", "spoken-review.html");

const escape = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

function main(): void {
  const draft = JSON.parse(readFileSync(DRAFT, "utf8")) as SpokenDraftFile;
  const byBook = new Map<string, typeof draft.rows>();
  for (const row of draft.rows) {
    const list = byBook.get(row.bookSlug) ?? [];
    list.push(row);
    byBook.set(row.bookSlug, list);
  }

  const sections: string[] = [];
  for (const [slug, rows] of byBook) {
    rows.sort((a, b) => a.pageIndex - b.pageIndex);
    const cards = rows
      .map((row) => {
        const key = pageKey(row.bookSlug, row.pageIndex);
        const warn = row.warnings.length
          ? `<p class="warn">${row.warnings.map(escape).join("<br>")}</p>`
          : "";
        return `<article class="row" data-key="${escape(key)}">
  <header><label><input type="checkbox" data-key="${escape(key)}"> עמוד ${row.pageIndex}</label></header>
  <div class="cols">
    <div class="col"><span class="tag">עברית</span><p lang="he" dir="rtl">${escape(row.he)}</p></div>
    <div class="col"><span class="tag">ערבית ספרותית</span><p lang="ar" dir="rtl" class="ar">${escape(row.ar)}</p></div>
    <div class="col spoken"><span class="tag">מדוברת</span><p lang="ar" dir="rtl" class="ar">${escape(row.spoken)}</p></div>
  </div>${warn}
</article>`;
      })
      .join("\n");
    sections.push(`<section><h2>${escape(slug)} <small>${rows.length} עמודים</small></h2>${cards}</section>`);
  }

  const html = `<!DOCTYPE html>
<html lang="he" dir="rtl"><head><meta charset="utf-8">
<title>סקירת השכתוב למדוברת — ${draft.rows.length} עמודים</title>
<style>
 :root{--bg:#fff8ec;--ink:#2b2118;--line:#e7d9c4;--accent:#c75b2a;--ok:#2f7d4f}
 *{box-sizing:border-box} body{margin:0;background:var(--bg);color:var(--ink);
   font:16px/1.6 system-ui,"Segoe UI",sans-serif}
 header.top{position:sticky;top:0;background:var(--bg);border-bottom:1px solid var(--line);
   padding:.75rem 1rem;display:flex;gap:1rem;align-items:center;flex-wrap:wrap;z-index:2}
 main{padding:1rem;max-width:1100px;margin:0 auto}
 h2{font-size:1rem;border-bottom:1px solid var(--line);padding-bottom:.25rem;margin:2rem 0 .5rem}
 small{font-weight:400;opacity:.6}
 .row{border:1px solid var(--line);border-radius:10px;padding:.6rem .8rem;margin:.5rem 0;background:#fff}
 .row.done{border-color:var(--ok);background:#f4fbf6}
 .cols{display:grid;grid-template-columns:1fr 1fr 1fr;gap:.75rem}
 @media(max-width:900px){.cols{grid-template-columns:1fr}}
 .col p{margin:.2rem 0}
 .ar{font-size:1.35rem;line-height:2.1}
 .spoken p{font-weight:600}
 .tag{font-size:.7rem;letter-spacing:.04em;opacity:.55}
 .warn{margin:.4rem 0 0;font-size:.8rem;color:#8a5a00;background:#fff6e0;border-radius:6px;padding:.3rem .5rem}
 button{font:inherit;padding:.35rem .8rem;border-radius:8px;border:1px solid var(--line);background:#fff;cursor:pointer}
 textarea{width:100%;height:7rem;font:12px/1.4 ui-monospace,monospace}
</style></head><body>
<header class="top">
  <strong>סקירת השכתוב למדוברת</strong>
  <span id="count"></span>
  <button id="export">להעתיק את המאושרים</button>
  <button id="clear">לנקות סימונים</button>
  <label><input type="checkbox" id="only"> להראות רק מה שלא נסקר</label>
</header>
<main>
<p>סמנו עמוד שאתם מאשרים. הסימונים נשמרים בדפדפן. הדף הזה לא כותב לטיוטה —
בסוף לוחצים "להעתיק את המאושרים" ומדביקים את הרשימה.</p>
${sections.join("\n")}
<textarea id="out" hidden></textarea>
</main>
<script>
const KEY="spoken-review-v1";
const state=new Set(JSON.parse(localStorage.getItem(KEY)||"[]"));
const boxes=[...document.querySelectorAll('input[type=checkbox][data-key]')];
function paint(){
  for(const b of boxes){ b.checked=state.has(b.dataset.key);
    b.closest('.row').classList.toggle('done',b.checked);
    if(document.getElementById('only').checked) b.closest('.row').style.display=b.checked?'none':'';
    else b.closest('.row').style.display=''; }
  document.getElementById('count').textContent=state.size+" מתוך "+boxes.length+" אושרו";
}
for(const b of boxes) b.addEventListener('change',()=>{
  b.checked?state.add(b.dataset.key):state.delete(b.dataset.key);
  localStorage.setItem(KEY,JSON.stringify([...state])); paint(); });
document.getElementById('only').addEventListener('change',paint);
document.getElementById('clear').addEventListener('click',()=>{ state.clear();
  localStorage.setItem(KEY,"[]"); paint(); });
document.getElementById('export').addEventListener('click',async()=>{
  const t=document.getElementById('out'); t.hidden=false;
  t.value=JSON.stringify([...state],null,0);
  t.select(); try{ await navigator.clipboard.writeText(t.value); }catch(e){}
});
paint();
</script></body></html>`;

  writeFileSync(OUT, html, "utf8");
  console.log(`${draft.rows.length} rows, ${byBook.size} books -> ${OUT}`);
  console.log(`${draft.rows.filter((r) => r.warnings.length > 0).length} rows carry a warning.`);
}

main();
