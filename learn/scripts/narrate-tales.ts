/**
 * Narrates the written lesson stories (src/lib/lessons/tales.ts): one MP3 per
 * page, public/learn/tales/<tale-id>/page-NN.mp3, next to the pictures.
 *
 *   npx tsx --conditions=react-server learn/scripts/narrate-tales.ts --texts      # write the texts only, for review
 *   npx tsx --conditions=react-server learn/scripts/narrate-tales.ts [tale-id ...] [--force] [--pages 2,5]
 *   npx tsx --conditions=react-server learn/scripts/narrate-tales.ts --audio <dir>     # attach <tale-id>-pNN.wav recordings
 *
 * The spoken text is the page as the learner sees it: the Hebrew with nikud
 * (Dicta, so the voice says it right), each lesson word in its lesson spelling
 * (the vowelled form the word buttons say), and the refrain. Page 1 starts with
 * the title. The texts are kept in scripts/sources/ai-specs/learn-tales/narration.json
 * so a fixed vowelling can be edited there and re-recorded with --pages.
 *
 * Voice: the site's TTS provider (TTS_PROVIDER / TTS_API_KEY from .env.local).
 * Without a key, record the texts in AI Studio's free speech page instead
 * (ai-picture-book skill, aistudio-tts-driver.js: it saves <tale-id>-pNN.wav)
 * and attach them with --audio. The 2026-12-15 recordings: voice Fola.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { TALES, type Tale } from "../src/lib/lessons/tales";
import { LESSON_SOURCE } from "../src/lib/lessons";

const ROOT = process.cwd();
const TEXTS = path.join(ROOT, "scripts/sources/ai-specs/learn-tales/narration.json");
const OUT = path.join(ROOT, "public/learn/tales");

/** The delivery note sent with every page (never spoken). */
const NOTES: Record<string, string> = {
  ar:
    "Warm, lively Israeli Hebrew storyteller for young children, unhurried. The words in Arabic script are spoken " +
    "Palestinian Arabic: say each one clearly with a native Arabic accent and a tiny pause around it.",
  en:
    "Warm, lively Israeli Hebrew storyteller for young children, unhurried. The English words: say each one " +
    "clearly with a native English accent and a tiny pause around it.",
};

type Texts = Record<string, string[]>;

function loadEnv(): void {
  for (const file of [".env.local", ".env"]) {
    try {
      process.loadEnvFile(path.join(ROOT, file));
    } catch {
      // missing file
    }
  }
}

async function spellings(tale: Tale): Promise<Map<string, string>> {
  const lesson = await LESSON_SOURCE.getLesson(tale.theme, {
    learnerId: "narrate-tales",
    targetLanguage: tale.language,
    uiLanguage: tale.ui,
    nikudLevel: "full",
  });
  const out = new Map<string, string>();
  for (const word of (lesson?.stages ?? []).flatMap((stage) => stage.words)) out.set(word.target, word.targetMarked ?? word.target);
  return out;
}

/** A one-letter Hebrew prefix glued to a lesson word ("ה[[قبعة]]"), vowelled by hand: Dicta would read it alone. */
const PREFIXES: Record<string, string> = { "ה": "הַ", "וה": "וְהַ", "ב": "בְּ", "וב": "וּבְ", "ל": "לְ", "ו": "וְ" };

/**
 * Dicta's usual slips (see the ai-picture-book skill): a holam or qubuts put on
 * the letter BEFORE a vav that should carry it (בֹּוקֶר, קֻופְסָה), and שׂ for
 * the "row" שׁוּרָה.
 */
export function fixDicta(text: string): string {
  return text
    .replace(/\u05B9ו(?![\u05B9\u05BC])/g, "וֹ")
    .replace(/\u05BBו(?![\u05B9\u05BC])/g, "וּ")
    .replace(/ב[\u05B0-\u05C7]*ש\u05C2ו[\u05B0-\u05C7]*ר[\u05B0-\u05C7]*ה/g, "בְּשׁוּרָה")
    .replace(/מִגַּרְגֶּרֶת/g, "מְגַרְגֶּרֶת")
    .replace(/אַתְּ גִּילִי/g, "אֶת גִּילִי");
}

/** Hebrew runs get nikud; lesson words and other scripts stay as they are. */
async function pageTexts(tale: Tale): Promise<string[]> {
  const { createDictaNikudProvider } = await import("../../src/lib/ai/providers/dicta-nikud");
  const dicta = await createDictaNikudProvider();
  const spelled = await spellings(tale);
  const out: string[] = [];
  for (const [index, page] of tale.pages.entries()) {
    const title = /[.!?]$/.test(tale.title) ? tale.title : `${tale.title}.`;
    const plain = (index === 0 ? `${title}\n` : "") + page.text + (page.refrain ? `\n${tale.refrain}` : "");
    const parts = plain.split(/(\[\[[^\]]+\]\])/);
    let text = "";
    for (const [at, part] of parts.entries()) {
      const word = /^\[\[([^\]]+)\]\]$/.exec(part)?.[1];
      if (word) {
        text += spelled.get(word) ?? word;
        continue;
      }
      let run = part;
      let prefix = "";
      const glued = at + 1 < parts.length ? /(^|[^\u05d0-\u05ea])(וה|וב|ה|ב|ל|ו)$/.exec(run) : null;
      if (glued?.[2]) {
        prefix = PREFIXES[glued[2]] ?? glued[2];
        run = run.slice(0, run.length - glued[2].length);
      }
      text += (/[\u05d0-\u05ea]/.test(run) ? fixDicta((await dicta.addNikud(run)).text) : run) + prefix;
    }
    out.push(text.replace(/\n+/g, " ").replace(/ {2,}/g, " ").trim());
  }
  return out;
}

function toMp3(input: string, file: string): void {
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", input, "-ac", "1", "-b:a", "64k", file]);
}

/** <dir>/<tale-id>-pNN.wav → public/learn/tales/<tale-id>/page-NN.mp3. */
function attachRecordings(dir: string): void {
  for (const tale of TALES) {
    for (let number = 1; number <= tale.pages.length; number++) {
      const nn = String(number).padStart(2, "0");
      const wav = path.join(dir, `${tale.id}-p${nn}.wav`);
      if (!existsSync(wav)) continue;
      mkdirSync(path.join(OUT, tale.id), { recursive: true });
      toMp3(wav, path.join(OUT, tale.id, `page-${nn}.mp3`));
      console.log(`${tale.id} p${number}`);
    }
  }
}

async function main(): Promise<void> {
  loadEnv();
  const args = process.argv.slice(2);
  const force = args.includes("--force");
  const textsOnly = args.includes("--texts");
  const audioAt = args.indexOf("--audio");
  if (audioAt >= 0) {
    attachRecordings(args[audioAt + 1] ?? ".");
    return;
  }
  const pagesAt = args.indexOf("--pages");
  const pages = pagesAt >= 0 ? new Set((args[pagesAt + 1] ?? "").split(",").map(Number)) : null;
  const ids = args.filter((a, i) => !a.startsWith("--") && (pagesAt < 0 || i !== pagesAt + 1));
  const tales = TALES.filter((tale) => ids.length === 0 || ids.includes(tale.id));

  const texts: Texts = existsSync(TEXTS) ? (JSON.parse(readFileSync(TEXTS, "utf8")) as Texts) : {};
  for (const tale of tales) {
    if (!texts[tale.id] || (textsOnly && force)) texts[tale.id] = await pageTexts(tale);
  }
  writeFileSync(TEXTS, JSON.stringify(texts, null, 1) + "\n");
  if (textsOnly) {
    console.log(`texts in ${TEXTS}`);
    return;
  }

  const { createTtsProvider } = await import("../../src/lib/ai/providers/tts");
  const tts = await createTtsProvider();
  if (tts.isMock) throw new Error("TTS_PROVIDER is not set: the mock would store silence");
  for (const tale of tales) {
    const dir = path.join(OUT, tale.id);
    mkdirSync(dir, { recursive: true });
    for (const [index, text] of (texts[tale.id] ?? []).entries()) {
      const number = index + 1;
      if (pages && !pages.has(number)) continue;
      const file = path.join(dir, `page-${String(number).padStart(2, "0")}.mp3`);
      if (existsSync(file) && !force && !pages) continue;
      const result = await tts.synthesize(text, { notes: NOTES[tale.language] });
      const raw = `${file}.raw`;
      writeFileSync(raw, result.audio);
      toMp3(raw, file);
      rmSync(raw);
      console.log(`${tale.id} p${number}: ${result.durationSeconds.toFixed(1)} s`);
    }
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
