"use client";

/**
 * Sound for StudyReader: a recorded clip from the pronunciation dictionary
 * first, then the server's text-to-speech, and the device's own voice last. Most Arabic words in the stories have no recording, and a
 * learner who taps a word and hears nothing learns that tapping is useless;
 * the browser's speech synthesis speaks Arabic and English on every phone and
 * computer this product targets.
 */
import { withBasePath } from "@learn/lib/base-path";
import { SAY_ENDPOINT } from "./useWordAudio";

interface Clip {
  url: string;
  start?: number;
  end?: number;
}

const clips = new Map<string, Clip | null>();
let current: HTMLAudioElement | null = null;
let stopTimer: ReturnType<typeof setTimeout> | null = null;

export type SpeechLanguage = "ar" | "en" | "he";

const VOICE_LANG: Record<SpeechLanguage, string> = { ar: "ar", en: "en-US", he: "he-IL" };

export function stopSpeaking(): void {
  if (stopTimer) clearTimeout(stopTimer);
  stopTimer = null;
  if (current) {
    current.pause();
    current = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}

async function clipFor(word: string): Promise<Clip | null> {
  if (clips.has(word)) return clips.get(word) ?? null;
  let clip: Clip | null = null;
  try {
    const response = await fetch(SAY_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ word }),
    });
    if (response.ok) {
      const body = (await response.json()) as Clip;
      if (typeof body.url === "string" && body.url) clip = body;
    }
  } catch {
    clip = null;
  }
  clips.set(word, clip);
  return clip;
}

function playUrl(url: string, start?: number, end?: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const audio = new Audio(url);
    current = audio;
    audio.onended = () => resolve();
    audio.onerror = () => reject(new Error("audio failed"));
    const begin = () => {
      if (typeof start === "number") audio.currentTime = start;
      audio.play().catch(reject);
      if (typeof start === "number" && typeof end === "number" && end > start) {
        stopTimer = setTimeout(() => {
          audio.pause();
          resolve();
        }, (end - start) * 1000 + 120);
      }
    };
    if (typeof start === "number") audio.addEventListener("loadedmetadata", begin, { once: true });
    else begin();
  });
}

export function canUseDeviceVoice(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** Thrown when the device has no voice for the language at all. */
export class NoVoiceError extends Error {
  constructor() {
    super("no device voice for this language");
  }
}

/** The voice list loads asynchronously in Chrome; wait for it briefly. */
async function voiceFor(language: SpeechLanguage): Promise<SpeechSynthesisVoice | undefined> {
  const find = () => window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(language));
  if (window.speechSynthesis.getVoices().length === 0) {
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      window.speechSynthesis.addEventListener("voiceschanged", done, { once: true });
      setTimeout(done, 1000);
    });
  }
  return find();
}

async function speakWithDevice(text: string, language: SpeechLanguage, rate: number): Promise<void> {
  if (!canUseDeviceVoice()) throw new NoVoiceError();
  // Without a voice for the language the browser reads Arabic letters with an
  // English voice, or says nothing at all; better to say so.
  const voice = await voiceFor(language);
  if (!voice) throw new NoVoiceError();
  return new Promise((resolve, reject) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = VOICE_LANG[language];
    utterance.voice = voice;
    utterance.rate = rate;
    utterance.onend = () => resolve();
    utterance.onerror = () => reject(new Error("speech failed"));
    window.speechSynthesis.speak(utterance);
  });
}

/** The server's text-to-speech. See src/app/api/speak/route.ts. */
const SPEAK_ENDPOINT = withBasePath("/api/speak");
const MAX_CHUNK = 600;
/** Set after the server says it has no speech, so later taps skip it. */
let serverSpeechDown = false;

function speakUrl(text: string, language: SpeechLanguage): string {
  return `${SPEAK_ENDPOINT}?lang=${language}&text=${encodeURIComponent(text)}`;
}

/** Text in pieces the endpoint accepts, split at sentence ends where it can. */
function chunks(text: string): string[] {
  const sentences = text.replace(/\s+/g, " ").match(/[^.!?؟…]+[.!?؟…]*/g) ?? [text];
  const out: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    const piece = sentence.trim();
    if (!piece) continue;
    if ((current + " " + piece).trim().length > MAX_CHUNK && current) {
      out.push(current);
      current = "";
    }
    current = (current + " " + piece).trim().slice(0, MAX_CHUNK);
  }
  if (current) out.push(current);
  return out;
}

async function speakWithServer(text: string, language: SpeechLanguage): Promise<void> {
  if (serverSpeechDown) throw new Error("server speech unavailable");
  const parts = chunks(text);
  for (let i = 0; i < parts.length; i += 1) {
    const url = speakUrl(parts[i], language);
    if (i === 0) {
      // Ask once whether the server can speak at all before playing.
      const probe = await fetch(url);
      if (!probe.ok) {
        if (probe.status === 503) serverSpeechDown = true;
        throw new Error(`speak answered ${probe.status}`);
      }
      const blob = await probe.blob();
      await playUrl(URL.createObjectURL(blob));
    } else {
      await playUrl(url);
    }
  }
}

/** One word: a recorded clip, else the server's voice, else the device voice. */
export async function speakWord(plain: string, language: SpeechLanguage): Promise<void> {
  stopSpeaking();
  const clip = await clipFor(plain);
  if (clip) {
    try {
      await playUrl(clip.url, clip.start, clip.end);
      return;
    } catch {
      // Fall through.
    }
  }
  try {
    await speakWithServer(plain, language);
    return;
  } catch {
    // Fall through to the device voice.
  }
  await speakWithDevice(plain, language, 0.8);
}

/** A page or a sentence: its narration, else the server's voice, else the device's. */
export async function speakPage(text: string, language: SpeechLanguage, audio?: string): Promise<void> {
  stopSpeaking();
  if (audio) {
    try {
      await playUrl(audio);
      return;
    } catch {
      // Fall through.
    }
  }
  try {
    await speakWithServer(text, language);
    return;
  } catch {
    // Fall through.
  }
  await speakWithDevice(text, language, 0.85);
}

/**
 * An instruction in the learner's own language ("which picture fits?"), for a
 * learner who cannot read it: the server's voice, else the device's.
 */
export async function speakInstruction(text: string, language: SpeechLanguage): Promise<void> {
  stopSpeaking();
  try {
    await speakWithServer(text, language);
    return;
  } catch {
    // Fall through.
  }
  await speakWithDevice(text, language, 0.95);
}
