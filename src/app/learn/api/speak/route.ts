/**
 * GET /api/speak?lang=ar|en|he&text=...  ->  audio/mpeg
 *
 * Speech for the Arabic and English the pronunciation dictionary has not
 * recorded yet: most words of the translated stories, and every whole
 * sentence. Google Cloud Text-to-Speech, authenticated as the Cloud Run
 * service itself through the metadata server, so there is no API key to keep.
 * Locally (no metadata server) it answers 503 and the reader falls back to the
 * device's own voice; GOOGLE_TTS_ACCESS_TOKEN (from `gcloud auth
 * print-access-token`) lets it run in development.
 *
 * The answer for a given text never changes, so it is cached in memory and the
 * browser is told to keep it for a year: a word costs one synthesis, ever, per
 * instance.
 */
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A sentence, not a book: keeps a single request's cost bounded. */
const MAX_TEXT = 600;
const MAX_CACHE = 3000;

const VOICES = {
  ar: { languageCode: "ar-XA", name: "ar-XA-Wavenet-B" },
  en: { languageCode: "en-US", name: "en-US-Wavenet-F" },
  // The instructions, read aloud to a learner who cannot read yet.
  he: { languageCode: "he-IL", name: "he-IL-Wavenet-A" },
} as const;

type Lang = keyof typeof VOICES;

const cache = new Map<string, Buffer>();
let token: { value: string; expires: number } | null = null;

async function accessToken(): Promise<string | null> {
  const fromEnv = process.env.GOOGLE_TTS_ACCESS_TOKEN;
  if (fromEnv) return fromEnv;
  if (token && token.expires > Date.now() + 60_000) return token.value;
  try {
    const response = await fetch(
      "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
      { headers: { "Metadata-Flavor": "Google" }, signal: AbortSignal.timeout(1500) },
    );
    if (!response.ok) return null;
    const body = (await response.json()) as { access_token?: string; expires_in?: number };
    if (!body.access_token) return null;
    token = { value: body.access_token, expires: Date.now() + (body.expires_in ?? 300) * 1000 };
    return token.value;
  } catch {
    return null;
  }
}

async function synthesize(text: string, lang: Lang): Promise<Buffer | null> {
  const bearer = await accessToken();
  if (!bearer) return null;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${bearer}`,
    "content-type": "application/json; charset=utf-8",
  };
  const project = process.env.GOOGLE_CLOUD_PROJECT;
  if (project) headers["x-goog-user-project"] = project;

  // One word is read more slowly than a sentence: the learner is listening
  // for the sounds, not the meaning.
  const single = !/\s/.test(text);
  const response = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
    method: "POST",
    headers,
    body: JSON.stringify({
      input: { text },
      voice: VOICES[lang],
      audioConfig: { audioEncoding: "MP3", speakingRate: single ? 0.8 : 0.9 },
    }),
  });
  if (!response.ok) {
    console.error("[speak] text-to-speech answered", response.status, (await response.text()).slice(0, 300));
    return null;
  }
  const body = (await response.json()) as { audioContent?: string };
  return body.audioContent ? Buffer.from(body.audioContent, "base64") : null;
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const lang = url.searchParams.get("lang");
  const text = (url.searchParams.get("text") ?? "").trim();
  if (lang !== "ar" && lang !== "en" && lang !== "he") {
    return NextResponse.json({ error: "lang must be ar, en or he" }, { status: 400 });
  }
  if (!text || text.length > MAX_TEXT) {
    return NextResponse.json({ error: "text must be 1-600 characters" }, { status: 400 });
  }

  const key = `${lang}:${text}`;
  let audio = cache.get(key) ?? null;
  if (!audio) {
    audio = await synthesize(text, lang);
    if (!audio) {
      return NextResponse.json({ error: "speech is not available" }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value as string);
    cache.set(key, audio);
  }

  return new Response(new Uint8Array(audio), {
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
