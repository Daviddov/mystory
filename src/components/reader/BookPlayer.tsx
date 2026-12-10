"use client";

import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Languages,
  Maximize,
  Mic,
  Minimize,
  Moon,
  Pause,
  Play,
  Settings,
  Sun,
  Timer,
  Type,
} from "lucide-react";
import Link from "@/components/i18n/LocaleLink";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { MockNotice } from "@/components/MockNotice";
import type { RecordingView } from "@/lib/recordings/client";
import { useTheme } from "@/components/ThemeToggle";
import { Button, ButtonLink, EmptyState, Spinner } from "@/components/ui";
import { cn } from "@/lib/cn";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { localeDir } from "@/lib/i18n/locale";
import { READER_MESSAGES } from "@/lib/i18n/reader";
import { countWords } from "@/lib/hebrew";
import { mediaUrl } from "@/lib/media/url";
import {
  FONT_SIZES_REM,
  bookHasNikud,
  clamp,
  defaultFontStep,
  formatCountdown,
  keyToAction,
  otherLanguageText,
  pageDisplayText,
  resolveStartPage,
  sharedSoundtrackFor,
  swipeToAction,
  switchableLanguages,
  usableTimings,
  type PlayerBook,
  type ReaderAction,
  type StoredProgress,
} from "@/lib/reader/logic";
import {
  loadLocalProgress,
  loadReaderPrefs,
  saveLocalProgress,
  saveReaderPrefs,
  type ReaderPrefs,
} from "@/lib/reader/storage";
import { routes } from "@/lib/routes";
import { applyTheme } from "@/lib/theme";
import type { PublicBook } from "@/lib/public-book";
import { LANGUAGES, LANGUAGE_CODES as LANGUAGE_LIST } from "@/lib/languages";
import { bookLanguage, bookVersions, pageVersion, textDirection, type BookLanguage } from "@/lib/types";
import { EndScreen } from "./EndScreen";
import { ReaderSettings } from "./ReaderSettings";
import { StartScreen } from "./StartScreen";
import { ProgressScrubber } from "./ProgressScrubber";
import { RecordingPanel } from "./RecordingPanel";
import { StoryText } from "./StoryText";
import { useDeviceVoice } from "./useDeviceVoice";
import { useEstimatedTimings } from "./useEstimatedTimings";
import { useNarration } from "./useNarration";
import { useSleepTimer } from "./useSleepTimer";
import { SOUNDTRACK_LEVEL, useSoundtrack } from "./useSoundtrack";
import { useWakeLock } from "./useWakeLock";
import { VoicePicker } from "./VoicePicker";

export interface BookPlayerProps {
  /** Any book in the shared shape. Pass it through toPlayerBook() on the server first. */
  book: PlayerBook;
  /**
   * 'page' covers the whole viewport and hides the site header and footer.
   * 'embedded' fills its parent box (give the parent a height) for previews.
   * Default 'page'.
   */
  variant?: "page" | "embedded";
  /** Zero-based page to open. When set, the saved position is ignored. */
  initialPage?: number;
  /** The signed-in reader's saved position, loaded on the server. */
  serverProgress?: StoredProgress | null;
  /** Books offered on the end screen. PublicBook: these props are serialised into the page for every reader. */
  recommendations?: PublicBook[];
  /** Where the exit button leads. Default: the book page ('page' variant) or no exit button ('embedded'). */
  exitHref?: string | null;
  /** Renders the exit control as a button that calls this instead of a link. */
  onExit?: () => void;
  /** Remember the position and settings on this device. Default: true for 'page', false for 'embedded'. */
  persist?: boolean;
  /** Also POST the position to /api/progress (signed-in readers). Failures are ignored. */
  syncProgress?: boolean;
  /**
   * Share token of an unpublished book that was opened by link: sent with the
   * progress request and added to the media URLs (pictures and audio of an
   * unpublished book are not public).
   */
  shareToken?: string;
  /** Keep ?page= in the address bar in step with the current page. */
  syncUrl?: boolean;
  /**
   * Try to start the narration as soon as the book opens (the "listen" entry
   * of the book page). Browsers may refuse playback that no tap started; the
   * reader then shows its "press play" message.
   */
  autoNarrate?: boolean;
  /** Family recordings the reader may pick as the narration: approved ones and the reader's own. */
  recordings?: RecordingView[];
  /**
   * Turns on "record in my voice". Signed-out readers get `loginHref` instead.
   * `canShare`: sending a recording for sharing is possible (published books).
   */
  recorder?: { signedIn: boolean; loginHref: string; canShare: boolean };
  /** Recording id to start with (a "listen" link from the shelf). */
  initialVoice?: string;
  /** Open in this language: one of the book's other languages (e.g. Arabic from the Arabic shelf), or its own to turn a remembered version off. */
  startLanguage?: BookLanguage;
  /** Open on a cover screen that asks how to start: read, listen or download (books opened from their card). */
  startScreen?: boolean;
  /** The download control offered on the start screen. */
  downloadControl?: ReactNode;
  /** Report one reading to POST /api/views/<bookId>, once per browser session. Published books only. */
  countView?: boolean;
  /** Shown on the end screen under its header: the publish panel for an editor reading an unpublished book. */
  endScreenStaffPanel?: ReactNode;
  /** Rating and share controls on the end screen. */
  endScreenFeedback?: ReactNode;
  /** Comments section on the end screen. */
  endScreenComments?: ReactNode;
  /** Called once when the reader reaches the end of the book (the bedtime queue then opens the next book). */
  onFinished?: () => void;
  className?: string;
}

/** Width / height up to which a picture counts as square or tall and gets the text beside it. */
const SIDE_BY_SIDE_MAX_RATIO = 2;

/** How long the text waits for the picture's shape before it is shown anyway. */
const SHAPE_WAIT_MS = 1200;

const READER_CSS = `
@keyframes mystory-reader-page-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.mystory-reader-spread { animation: mystory-reader-page-in 0.25s ease-out; }
.mystory-reader-text { max-height: 55%; }
/* Beside the picture the text may use the full height. Plain CSS here beats the
   layered Tailwind utilities, so sm:max-h-full alone cannot lift the cap above. */
@media (min-width: 640px) { .mystory-reader-text-beside { max-height: 100%; } }
/* A tall picture on a narrow portrait screen keeps its natural height instead of being
   squeezed by the text; the page scrolls when picture and text together are taller. */
@media (max-width: 639px) and (orientation: portrait) {
  .mystory-reader-tall { overflow-y: auto; justify-content: flex-start; }
  .mystory-reader-tall .mystory-reader-frame {
    flex: none;
    height: min(62dvh, calc((100vw - 2rem) / var(--mystory-img-ratio)));
  }
  .mystory-reader-tall .mystory-reader-text { max-height: none; overflow: visible; }
}
@media (orientation: landscape) and (max-height: 560px) {
  .mystory-reader-spread { flex-direction: row; }
  /* In a row the picture's frame takes the full height, or a tall picture would spill over the bars. */
  .mystory-reader-frame { height: 100%; }
  .mystory-reader-text { max-height: 100%; width: 40%; }
}
/* A phone on its side: every pixel of height goes to the page. Slimmer bars, a smaller play
   button, the page count beside the controls instead of under them, smaller page turners. */
@media (orientation: landscape) and (max-height: 500px) {
  .mystory-reader-header { padding-top: 0; padding-bottom: 0; }
  .mystory-reader-header h1 { font-size: 1.125rem; }
  .mystory-reader-spread { gap: 0.75rem; padding-top: 0.25rem; padding-bottom: 0.25rem; }
  .mystory-reader-text { width: 38%; max-width: 26rem; padding-top: 0.25rem; padding-bottom: 0.25rem; }
  .mystory-reader-controls { flex-direction: row; justify-content: center; gap: 0.75rem; padding-top: 0; }
  .mystory-reader-pill { padding: 0.25rem; }
  .mystory-reader-play { width: 3rem; height: 3rem; }
  .mystory-reader-play svg { width: 1.5rem; height: 1.5rem; }
  .mystory-reader-turn { width: 3.25rem; height: 3.25rem; }
  .mystory-reader-turn svg { width: 2rem; height: 2rem; }
}
/* Wide enough for floating page turners: keep the page clear of them. */
@media (orientation: landscape) and (max-height: 500px) and (min-width: 640px) {
  .mystory-reader-spread { padding-inline: 4.5rem; }
  .mystory-reader-turn-prev { inset-inline-start: 0.75rem; }
  .mystory-reader-turn-next { inset-inline-end: 0.75rem; }
}
@keyframes mystory-reader-ambient-in { from { opacity: 0; } }
.mystory-reader-ambient { animation: mystory-reader-ambient-in 0.6s ease-out; }
@keyframes mystory-reader-pulse { 0% { box-shadow: 0 0 0 0 var(--secondary); } 100% { box-shadow: 0 0 0 14px transparent; } }
.mystory-reader-playing { animation: mystory-reader-pulse 1.6s ease-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .mystory-reader-spread, .mystory-reader-ambient, .mystory-reader-playing { animation: none; }
}
@keyframes mystory-kb-0 { from { transform: scale(1) translate(0, 0); } to { transform: scale(1.06) translate(-1%, -0.8%); } }
@keyframes mystory-kb-1 { from { transform: scale(1.06) translate(1%, 0.6%); } to { transform: scale(1) translate(0, 0); } }
@keyframes mystory-kb-2 { from { transform: scale(1) translate(0, 0); } to { transform: scale(1.06) translate(1%, 0.8%); } }
@keyframes mystory-kb-3 { from { transform: scale(1.06) translate(-1%, -0.6%); } to { transform: scale(1) translate(0, 0); } }
.mystory-kenburns { animation: var(--kb-name) var(--kb-duration, 16s) ease-in-out infinite alternate both; will-change: transform; }
.mystory-motion-paused .mystory-kenburns { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) { .mystory-kenburns { animation: none; } }
`;

/**
 * "Living pictures": a still illustration drifts and zooms by at most 6% inside
 * its frame (the frame clips it), never enough to lose what matters. Each page
 * gets the next of four directions so turning pages does not repeat the move.
 * A long page moves slower: about as long as reading it aloud, 12 to 20 seconds.
 */
function kenBurnsStyle(pageIndex: number, words: number): CSSProperties {
  const seconds = Math.min(20, Math.max(12, Math.round(words * 0.7)));
  return { "--kb-name": `mystory-kb-${pageIndex % 4}`, "--kb-duration": `${seconds}s` } as CSSProperties;
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function reducedMotionList(): MediaQueryList | null {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(REDUCED_MOTION_QUERY)
    : null;
}

function subscribeReducedMotion(onChange: () => void): () => void {
  const list = reducedMotionList();
  if (!list) return () => {};
  if (typeof list.addEventListener === "function") {
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }
  // Safari before 14.
  list.addListener?.(onChange);
  return () => list.removeListener?.(onChange);
}

/** True while the device asks for less motion. */
function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => reducedMotionList()?.matches ?? false,
    () => false,
  );
}

function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

/** True while the tab is in the background or the screen is off. */
function usePageHidden(): boolean {
  return useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState === "hidden",
    () => false,
  );
}

/** Short label of the language switch: the language it switches to. */
const LANGUAGE_CODES: Record<BookLanguage, string> = Object.fromEntries(
  LANGUAGE_LIST.map((code) => [code, LANGUAGES[code].switchLabel]),
) as Record<BookLanguage, string>;

const subscribeNever = () => () => {};

type FullscreenTarget = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitFullscreenEnabled?: boolean;
};

function fullscreenElement(): Element | null {
  const doc = document as FullscreenDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

function fullscreenSupported(): boolean {
  const doc = document as FullscreenDocument;
  return !!(doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled);
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function isActivatable(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && !!target.closest("button, a, summary, [role='button']");
}

/**
 * The reading player: one page at a time with a big illustration, the text
 * under it, narration with word highlighting, and child-sized controls.
 * It renders on the client only, because the start page and the settings
 * come from this device's storage.
 */
export function BookPlayer(props: BookPlayerProps) {
  const isClient = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  const page = (props.variant ?? "page") === "page";
  const t = READER_MESSAGES[useLocale()].player;
  if (!isClient) {
    return (
      <div
        data-immersive={page ? "" : undefined}
        className={cn(
          "flex items-center justify-center bg-background",
          page ? "fixed inset-0 z-40" : "h-full min-h-[30rem] w-full",
          props.className,
        )}
      >
        <Spinner size="lg" label={t.opening} />
      </div>
    );
  }
  // A different book gets a fresh player (position, audio and timers all reset).
  return <Player key={props.book.id} {...props} />;
}

function Player({
  book,
  variant = "page",
  initialPage,
  serverProgress,
  recommendations = [],
  exitHref,
  onExit,
  persist,
  syncProgress = false,
  shareToken,
  syncUrl = false,
  autoNarrate = false,
  startScreen = false,
  recordings,
  recorder,
  initialVoice,
  startLanguage,
  downloadControl,
  countView = false,
  endScreenStaffPanel,
  endScreenFeedback,
  endScreenComments,
  onFinished,
  className,
}: BookPlayerProps) {
  const isPage = variant === "page";
  const locale = useLocale();
  const t = READER_MESSAGES[locale].player;
  // Page turning follows the book, not the interface: a Hebrew or Arabic book turns right to left
  // even when the interface is English. The parts that move with the pages (progress bar, page,
  // page turners) carry this direction; the top bar and the dialogs keep the interface's.
  const readingDir = textDirection(bookLanguage(book));
  const remember = persist ?? isPage;
  const pageCount = book.pages.length;

  // ---- Position -----------------------------------------------------------
  const [start] = useState(() =>
    resolveStartPage({
      pageCount,
      requested: initialPage,
      local: remember ? loadLocalProgress(book.id) : null,
      server: serverProgress,
    }),
  );
  const [index, setIndex] = useState(start.index);
  const atEnd = pageCount > 0 && index >= pageCount;
  const current = atEnd ? undefined : book.pages[index];
  const upcoming = book.pages[index + 1];

  // ---- Narration versions: the book's own and family recordings ------------
  const hasOriginalAudio = useMemo(() => book.pages.some((entry) => !!entry.audio), [book]);
  const [versions, setVersions] = useState<RecordingView[]>(() => recordings ?? []);
  const [voiceId, setVoiceId] = useState<string | null>(() => {
    if (initialVoice && recordings?.some((version) => version.id === initialVoice)) return initialVoice;
    return hasOriginalAudio ? null : (recordings?.find((version) => version.pages.length > 0)?.id ?? null);
  });
  const voice = versions.find((version) => version.id === voiceId) ?? null;
  const [recordMode, setRecordMode] = useState(false);
  /** The own recording that new takes go into; null starts a new one with the next take. */
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const activeRecording = versions.find((version) => version.id === recordingId && version.mine) ?? null;
  const voiceAudio = (pageIndex: number): string => {
    if (!voice) {
      const page = book.pages[pageIndex];
      const audio = inSecondVoice && originalLanguage ? (page && pageVersion(book, page, originalLanguage))?.audio : page?.audio;
      return audio ? mediaUrl(audio, book.updatedAt, shareToken) : "";
    }
    const take = voice.pages.find((page) => page.index === pageIndex);
    return take ? mediaUrl(take.audio, voice.updatedAt, shareToken) : "";
  };
  const upsertVersion = (next: RecordingView) => {
    setVersions((list) =>
      list.some((version) => version.id === next.id)
        ? list.map((version) => (version.id === next.id ? next : version))
        : [next, ...list],
    );
  };

  const advanceTimer = useRef<number | undefined>(undefined);
  const clearAdvance = useCallback(() => {
    window.clearTimeout(advanceTimer.current);
    advanceTimer.current = undefined;
  }, []);
  useEffect(() => clearAdvance, [clearAdvance]);

  const turn = useCallback(
    (delta: number) => {
      clearAdvance();
      setIndex((value) => clamp(value + delta, 0, pageCount));
    },
    [clearAdvance, pageCount],
  );
  const jump = useCallback(
    (target: number) => {
      clearAdvance();
      setIndex(clamp(target, 0, pageCount));
    },
    [clearAdvance, pageCount],
  );

  // ---- Settings -----------------------------------------------------------
  const [prefs, setPrefs] = useState<ReaderPrefs>(() => ({
    ...(remember ? loadReaderPrefs() : {}),
    // Opened from a language shelf: read and narrate in that language (its own language turns the version off).
    ...(startLanguage ? (startLanguage === bookLanguage(book) ? { original: false } : { original: true, secondLanguage: startLanguage }) : {}),
  }));
  const updatePrefs = (patch: ReaderPrefs) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    if (remember) saveReaderPrefs(next);
  };
  const fontStep = clamp(prefs.fontStep ?? defaultFontStep(book.ageGroup), 0, FONT_SIZES_REM.length - 1);
  const rate = prefs.rate ?? 1;
  const autoAdvance = prefs.autoAdvance ?? true;
  const textLayout = prefs.textLayout ?? "side";
  // Living pictures are on by default; the device's reduced-motion setting always wins.
  const liveImages = true;
  const reducedMotion = useReducedMotion();
  const animatePictures = liveImages && !reducedMotion;
  const nikudAvailable = useMemo(() => bookHasNikud(book), [book]);
  // Vocalized text is the default wherever a book has it.
  const nikudOn = nikudAvailable && (prefs.nikud ?? true);
  // A book with versions in other languages, or a translated book that kept its source text,
  // can be read in any of them; `originalLanguage` is the other language currently chosen.
  const otherLanguages = useMemo(() => switchableLanguages(book), [book]);
  const originalLanguage: BookLanguage | null =
    prefs.secondLanguage && otherLanguages.includes(prefs.secondLanguage) ? prefs.secondLanguage : (otherLanguages[0] ?? null);
  const showOriginal = originalLanguage !== null && (prefs.original ?? false);
  // A page without source text (added after the translation) stays in the book's language.
  const originalText = showOriginal && current && originalLanguage ? otherLanguageText(book, current, originalLanguage, nikudOn) : "";
  const inOriginal = originalText !== "";
  // A second-language version reads in its own voice (or not at all, never in the other language).
  const shownVersion = showOriginal && current && originalLanguage ? pageVersion(book, current, originalLanguage) : undefined;
  const inSecondVoice =
    showOriginal && !!originalLanguage && bookVersions(book).some((version) => version.language === originalLanguage) && voiceId === null;

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notice, setNotice] = useState<ReactNode>(() =>
    start.resumed ? t.resumed(start.index + 1) : null,
  );
  const [noticeAction, setNoticeAction] = useState<"restart" | null>(() => (start.resumed ? "restart" : null));
  useEffect(() => {
    if (notice === null) return;
    const id = window.setTimeout(() => {
      setNotice(null);
      setNoticeAction(null);
    }, 7000);
    return () => window.clearTimeout(id);
  }, [notice]);
  const showNotice = (message: ReactNode) => {
    setNoticeAction(null);
    setNotice(message);
  };

  // ---- Narration ----------------------------------------------------------
  const hasAnyAudio = hasOriginalAudio || versions.some((version) => version.pages.length > 0);
  // `shareToken` is set only for an unpublished book opened through its share link;
  // its media is not public, so every media URL carries the token.
  const audioSrc = atEnd ? "" : voiceAudio(index);
  const upcomingAudio = index + 1 < pageCount ? voiceAudio(index + 1) : "";
  // The narration is of the translation: its word timings do not fit the original text.
  // A second-language version has its own narration and timings.
  // A family recording has word timings once speech recognition has run on it.
  const storedTimings = useMemo(() => {
    if (!current) return null;
    if (inSecondVoice) {
      const second = shownVersion;
      return second?.audio ? usableTimings({ text: second.text, audio: second.audio, wordTimings: second.wordTimings }) : null;
    }
    if (inOriginal) return null;
    if (voiceId === null) return usableTimings(current);
    const take = voice?.pages.find((page) => page.index === index);
    return take ? usableTimings({ ...current, audio: take.audio, wordTimings: take.wordTimings }) : null;
  }, [current, shownVersion, inOriginal, inSecondVoice, voiceId, voice, index]);
  // A recording without timings (a family recording, an uploaded narration) gets an estimate
  // from its pauses. Not for the silent demo audio, which the device voice reads instead.
  const estimatedTimings = useEstimatedTimings({
    src: audioSrc,
    text: current ? (inSecondVoice ? originalText : pageDisplayText(current, nikudOn)) : "",
    enabled:
      !!current &&
      (!inOriginal || inSecondVoice) &&
      !storedTimings &&
      !(voiceId === null && (inSecondVoice ? shownVersion?.audioSource : current.audioSource) === "mock"),
  });
  const timings = storedTimings ?? estimatedTimings;
  const isLastPage = index === pageCount - 1;

  const finishingRef = useRef(false);
  const handlePageEnded = useCallback(() => {
    // A finishing sleep timer turns the pages by itself, to reach the end of the story.
    if (!autoAdvance && !finishingRef.current) return;
    clearAdvance();
    // A short breath between pages, so the turn does not feel abrupt.
    advanceTimer.current = window.setTimeout(() => turn(1), 700);
  }, [autoAdvance, clearAdvance, turn]);

  // The demo recording is silent. When the device has a Hebrew voice, it reads the page instead.
  const isDemoAudio = voiceId === null && !inSecondVoice && !!current?.audio && current.audioSource === "mock";
  const deviceVoice = useDeviceVoice(hasAnyAudio);
  const speech = useMemo(
    () => (isDemoAudio && deviceVoice && current ? { text: current.text, voice: deviceVoice } : null),
    [isDemoAudio, deviceVoice, current],
  );

  const narration = useNarration({
    src: audioSrc,
    timings,
    rate,
    pageKey: index,
    continuous: autoAdvance && !isLastPage,
    onPageEnded: handlePageEnded,
    speech,
  });
  const { narrating, stop: stopNarration, audioRef } = narration;

  // Background music under the narration; the sleep timer fades it out with the voice.
  // Every narrated book can have music: its own, or a shared mood track. A book's own music is on until the
  // listener switches it off; the shared one is an option the listener switches on.
  const hasSoundtrack = hasAnyAudio;
  const soundtrackOn = hasSoundtrack && (prefs.soundtrack ?? !!book.soundtrack);
  // Nothing is loaded while the music is off.
  const soundtrackSrc = !soundtrackOn
    ? ""
    : book.soundtrack
      ? mediaUrl(book.soundtrack, book.updatedAt, shareToken)
      : sharedSoundtrackFor(book);
  const sleepFade = 1;
  const { audioRef: soundtrackRef, unlock: unlockSoundtrack } = useSoundtrack(
    soundtrackSrc,
    narrating && !atEnd && !recordMode,
    soundtrackOn ? SOUNDTRACK_LEVEL * sleepFade : 0,
  );
  const { toggle: toggleVoice } = narration;
  const toggleNarration = useCallback(() => {
    if (!narrating) unlockSoundtrack();
    toggleVoice();
  }, [narrating, unlockSoundtrack, toggleVoice]);

  // Recording mode continues the own recording that is playing, or the latest own one.
  const enterRecordMode = () => {
    stopNarration();
    clearAdvance();
    const own = voice?.mine ? voice : (versions.find((version) => version.mine) ?? null);
    setRecordingId(own?.id ?? null);
    if (own) setVoiceId(own.id);
    setRecordMode(true);
  };

  // Opened through a "listen" link: start reading aloud once, if this page has audio.
  const autoNarrateDone = useRef(false);
  useEffect(() => {
    if (!autoNarrate || autoNarrateDone.current || !audioSrc) return;
    autoNarrateDone.current = true;
    toggleNarration();
  }, [autoNarrate, audioSrc, toggleNarration]);

  // One anonymous "view" per book and browser session, for the popularity shelf.
  useEffect(() => {
    if (!countView || pageCount === 0) return;
    const key = `mystory:viewed:${book.id}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      // Storage unavailable (private mode): count anyway.
    }
    fetch(`/api/views/${encodeURIComponent(book.id)}`, { method: "POST", keepalive: true }).catch(() => {
      // Popularity is a nicety; reading goes on.
    });
  }, [countView, pageCount, book.id]);

  // A page without narration inside a narrated book: wait about as long as
  // reading it aloud would take, then keep going.
  const currentWordCount = current ? countWords(current.text) : 0;
  useEffect(() => {
    if (!narrating || !autoAdvance || atEnd || audioSrc) return;
    const id = window.setTimeout(() => turn(1), Math.max(4000, currentWordCount * 700));
    return () => window.clearTimeout(id);
  }, [narrating, autoAdvance, atEnd, audioSrc, currentWordCount, turn]);

  // ---- Sleep timer --------------------------------------------------------
  // While the story is read aloud the top bar and the controls step aside so the picture and the
  // words get the whole screen; a tap on the page brings them back for a few seconds.
  const [peekBars, setPeekBars] = useState(false);
  useEffect(() => {
    if (!peekBars) return;
    const timer = window.setTimeout(() => setPeekBars(false), 4000);
    return () => window.clearTimeout(timer);
  }, [peekBars]);
  useEffect(() => {
    if (!narrating) setPeekBars(false);
  }, [narrating]);
  const barsHidden = isPage && narrating && !peekBars && !atEnd;
  const [asleep, setAsleep] = useState(false);
  const [choosing, setChoosing] = useState(startScreen);
  // When the timer runs out, a story being narrated is finished first: the screen goes dark
  // only after the last page, never in the middle of the story.
  const [finishing, setFinishing] = useState(false);
  useEffect(() => {
    finishingRef.current = finishing;
  }, [finishing]);
  const fallAsleep = useCallback(() => {
    clearAdvance();
    stopNarration();
    setSettingsOpen(false);
    setFinishing(false);
    setAsleep(true);
  }, [clearAdvance, stopNarration]);
  const handleSleepFire = useCallback(() => {
    if (narrating && !atEnd) {
      setSettingsOpen(false);
      setFinishing(true);
    } else {
      fallAsleep();
    }
  }, [narrating, atEnd, fallAsleep]);
  useEffect(() => {
    if (finishing && atEnd) fallAsleep();
  }, [finishing, atEnd, fallAsleep]);
  const sleep = useSleepTimer(handleSleepFire);

  // ---- Bedtime theme and fullscreen ---------------------------------------
  const bedtime = useTheme() === "bedtime";
  const containerRef = useRef<HTMLDivElement>(null);
  const [canFullscreen] = useState(fullscreenSupported);
  const [isFullscreen, setIsFullscreen] = useState(false);
  useEffect(() => {
    const onChange = () => setIsFullscreen(fullscreenElement() !== null);
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
    };
  }, []);
  const toggleFullscreen = useCallback(() => {
    const doc = document as FullscreenDocument;
    const target = containerRef.current as FullscreenTarget | null;
    try {
      if (fullscreenElement()) {
        void (doc.exitFullscreen ?? doc.webkitExitFullscreen)?.call(doc);
      } else if (target) {
        const request = target.requestFullscreen ?? target.webkitRequestFullscreen;
        const result = request?.call(target);
        if (result instanceof Promise) result.catch(() => {});
      }
    } catch {
      // Fullscreen is a nicety; the reader works the same without it.
    }
  }, []);

  // Narration counts as activity: keep the screen on as a video would.
  useWakeLock(narrating && !asleep && !atEnd);

  const onFinishedRef = useRef(onFinished);
  useEffect(() => {
    onFinishedRef.current = onFinished;
  });
  useEffect(() => {
    if (atEnd) onFinishedRef.current?.();
  }, [atEnd]);

  // ---- Lock screen: the same controls as the bedtime listening page ---------
  const mediaActionsRef = useRef({ toggle: toggleNarration, turn });
  useEffect(() => {
    mediaActionsRef.current = { toggle: toggleNarration, turn };
  });
  const hasMediaSession = isPage && hasAnyAudio && typeof navigator !== "undefined" && "mediaSession" in navigator;
  useEffect(() => {
    if (!hasMediaSession) return;
    const session = navigator.mediaSession;
    if (typeof MediaMetadata !== "undefined") {
      session.metadata = new MediaMetadata({
        title: book.title,
        artist: book.author || t.siteName,
        album: t.bedtimeAlbum,
        artwork: book.coverImage
          ? [{ src: mediaUrl(book.coverImage, book.updatedAt, shareToken), sizes: "600x800" }]
          : [],
      });
    }
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => mediaActionsRef.current.toggle()],
      ["pause", () => mediaActionsRef.current.toggle()],
      ["nexttrack", () => mediaActionsRef.current.turn(1)],
      ["previoustrack", () => mediaActionsRef.current.turn(-1)],
    ];
    for (const [action, handler] of handlers) {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // The browser does not support this action.
      }
    }
    return () => {
      for (const [action] of handlers) {
        try {
          session.setActionHandler(action, null);
        } catch {
          // Nothing to undo.
        }
      }
      session.metadata = null;
    };
  }, [hasMediaSession, book.title, book.author, book.coverImage, book.updatedAt, shareToken, t]);

  // ---- Saving the position ------------------------------------------------
  const savedIndex = useRef(start.index);
  useEffect(() => {
    if (pageCount === 0 || savedIndex.current === index) return;
    savedIndex.current = index;
    const completed = index >= pageCount;
    const pageIndex = Math.min(index, pageCount - 1);
    if (remember) saveLocalProgress(book.id, pageIndex, completed);
    if (!syncProgress) return;
    const id = window.setTimeout(
      () => {
        fetch("/api/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bookId: book.id, pageIndex, completed, token: shareToken }),
          keepalive: true,
        }).catch(() => {
          // The position is still saved on this device.
        });
      },
      completed ? 0 : 600,
    );
    return () => window.clearTimeout(id);
  }, [index, pageCount, remember, syncProgress, shareToken, book.id]);

  useEffect(() => {
    if (!syncUrl) return;
    const url = new URL(window.location.href);
    if (index > 0 && index < pageCount) url.searchParams.set("page", String(index + 1));
    else url.searchParams.delete("page");
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
  }, [index, pageCount, syncUrl]);

  // ---- Input: keyboard and swipe ------------------------------------------
  const handleAction = (action: ReaderAction) => {
    switch (action) {
      case "next":
        turn(1);
        break;
      case "prev":
        turn(-1);
        break;
      case "first":
        jump(0);
        break;
      case "last":
        jump(pageCount - 1);
        break;
      case "toggle-audio":
        if (audioSrc) toggleNarration();
        else turn(1);
        break;
      case "fullscreen":
        if (canFullscreen) toggleFullscreen();
        break;
    }
  };
  const handleKey = (event: KeyboardEvent | ReactKeyboardEvent) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (settingsOpen || asleep || choosing || pageCount === 0 || isTypingTarget(event.target)) return;
    const action = keyToAction(event.key, readingDir);
    if (!action) return;
    // Enter and Space on a focused button or link must press it, not turn the page.
    if ((event.key === "Enter" || event.key === " " || event.key === "Spacebar") && isActivatable(event.target)) {
      return;
    }
    event.preventDefault();
    handleAction(action);
  };
  const handleKeyRef = useRef(handleKey);
  useEffect(() => {
    handleKeyRef.current = handleKey;
  });
  useEffect(() => {
    if (!isPage) return;
    const listener = (event: KeyboardEvent) => handleKeyRef.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [isPage]);

  const swipeStart = useRef<{ id: number; x: number; y: number } | null>(null);
  const lastSwipeAt = useRef(0);
  const onPointerDown = (event: ReactPointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    swipeStart.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };
  const onPointerUp = (event: ReactPointerEvent) => {
    const begin = swipeStart.current;
    swipeStart.current = null;
    if (!begin || begin.id !== event.pointerId) return;
    const dx = event.clientX - begin.x;
    const dy = event.clientY - begin.y;
    const action = swipeToAction(dx, dy, readingDir);
    if (!action) {
      // A plain tap on the page turns it, unless it landed on a control or on a word that plays.
      if (atEnd || Math.abs(dx) > 10 || Math.abs(dy) > 10) return;
      const target = event.target as Element;
      if (target.closest("button, a, input, select, textarea, [role='status']")) return;
      if (timings && target.closest("[data-word]")) return;
      if (isPage && narrating) {
        setPeekBars((shown) => !shown);
        return;
      }
      turn(1);
      return;
    }
    lastSwipeAt.current = event.timeStamp;
    handleAction(action);
  };
  const onWordTap = (wordIndex: number) => {
    // The tap that ends a swipe must not also play a word.
    if (performance.now() - lastSwipeAt.current < 400) return;
    narration.playWord(wordIndex);
  };

  // ---- Derived view data --------------------------------------------------
  const [brokenImage, setBrokenImage] = useState<string | null>(null);
  const imageSrc = current?.image ? mediaUrl(current.image, book.updatedAt, shareToken) : "";
  const imageReady = imageSrc !== "" && brokenImage !== imageSrc;
  // An animated page plays its clip (the illustration is its poster). A clip that
  // fails, reduced motion and "living pictures" off all fall back to the still picture.
  const [brokenVideo, setBrokenVideo] = useState<string | null>(null);
  const videoSrc = animatePictures && current?.video ? mediaUrl(current.video, book.updatedAt, shareToken) : "";
  const showVideo = videoSrc !== "" && brokenVideo !== videoSrc;
  const showImage = showVideo || imageReady;
  const pictureAlt = current?.imageAlt?.trim() || t.pictureAlt(index + 1);
  // The clip is decorative: it rests while the tab is hidden, the sleep screen is up or the start screen covers it.
  const pageHidden = usePageHidden();
  const motionActive = !pageHidden && !asleep && !(choosing && !atEnd);
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    // React sets `muted` as a property only; browsers allow autoplay only for muted media.
    video.muted = true;
    try {
      if (motionActive) {
        const started = video.play() as Promise<void> | undefined;
        started?.catch(() => {
          // Autoplay refused (low-power mode): the poster stays, which is fine.
        });
      } else {
        video.pause();
      }
    } catch {
      // No media playback here (tests, very old browsers): the poster stays.
    }
  }, [motionActive, videoSrc]);
  // "Pictures only" still shows the words of a page that has no picture.
  const showText = !showImage || textLayout !== "hidden";
  // "Beside" puts the text next to a square or tall picture; a wide picture keeps it underneath.
  const [imageShape, setImageShape] = useState<{
    src: string;
    ratio: number;
  } | null>(null);
  // The clip is the picture letterboxed into 16:9 (or 9:16), so the layout and the crop
  // below follow the still picture's shape, read from the poster.
  const imageRatio = imageShape?.src === imageSrc ? imageShape.ratio : null;
  useEffect(() => {
    if (!showVideo || !imageReady) return;
    let live = true;
    const probe = new Image();
    probe.onload = () => {
      if (live && probe.naturalWidth > 0 && probe.naturalHeight > 0) {
        setImageShape({ src: imageSrc, ratio: probe.naturalWidth / probe.naturalHeight });
      }
    };
    probe.onerror = () => {
      // Unknown shape: settle on a wide picture so the text is not held back.
      if (live) setImageShape({ src: imageSrc, ratio: 1.5 });
    };
    probe.src = imageSrc;
    return () => {
      live = false;
    };
  }, [showVideo, imageReady, imageSrc]);
  // The text never waits on the shape for long: a clip without a still picture has nothing to
  // measure, and a slow picture lets the text in under it after a moment.
  const shapeKey = imageSrc || videoSrc;
  const [shapeGaveUp, setShapeGaveUp] = useState<string | null>(null);
  useEffect(() => {
    if (!showImage || imageRatio !== null) return;
    const id = window.setTimeout(() => setShapeGaveUp(shapeKey), SHAPE_WAIT_MS);
    return () => window.clearTimeout(id);
  }, [showImage, imageRatio, shapeKey]);
  const shapeSettled = imageRatio !== null || !imageReady || shapeGaveUp === shapeKey;
  const sideBySide = showImage && textLayout !== "hidden" && imageRatio !== null && imageRatio <= SIDE_BY_SIDE_MAX_RATIO;
  const tallPicture = showImage && showText && imageRatio !== null && imageRatio < 0.95;
  // The language button steps through the book's own language and every other one, in order.
  const languageCycle = [bookLanguage(book), ...otherLanguages];
  const shownLanguage = showOriginal && originalLanguage ? originalLanguage : bookLanguage(book);
  // The text can be shown in another language than the one narrated (to learn a language by
  // listening to it while reading in one's own). Missing or unavailable = follow the narration.
  const chosenTextLanguage =
    prefs.textLanguage && languageCycle.includes(prefs.textLanguage) ? prefs.textLanguage : shownLanguage;
  const separateText = chosenTextLanguage !== shownLanguage;
  const separateTextValue = current && separateText
    ? chosenTextLanguage === bookLanguage(book)
      ? pageDisplayText(current, nikudOn)
      : otherLanguageText(book, current, chosenTextLanguage, nikudOn)
    : "";
  const separateTextShown = separateTextValue !== "";
  const text = current
    ? separateTextShown
      ? separateTextValue
      : inOriginal
        ? originalText
        : pageDisplayText(current, nikudOn)
    : "";
  const textLanguage: BookLanguage = separateTextShown
    ? chosenTextLanguage
    : inOriginal && originalLanguage
      ? originalLanguage
      : bookLanguage(book);
  const titleLanguage = separateTextShown ? chosenTextLanguage : shownLanguage;
  const titleVersion = bookVersions(book).find((version) => version.language === titleLanguage)?.title;
  const title =
    (titleLanguage !== bookLanguage(book) && (titleVersion || (titleLanguage === book.originalLanguage ? book.credits?.originalTitle : undefined))) ||
    book.title;
  const otherLanguage = otherLanguages.length > 0 ? languageCycle[(languageCycle.indexOf(shownLanguage) + 1) % languageCycle.length] : null;

  // The play button and the voice picker; recording mode has its own panel instead.
  const audioControls = hasAnyAudio && !recordMode;
  const pageCounter = (
    <p
      dir={localeDir(locale)}
      className="min-w-0 truncate rounded-full bg-surface/70 px-3 py-0.5 text-center text-sm font-medium text-muted backdrop-blur"
      aria-hidden="true"
    >
      <span dir="ltr">
        {index + 1} / {pageCount}
      </span>
      {hasAnyAudio ? (audioSrc ? null : ` · ${t.noPageAudio}`) : ` · ${t.noBookAudio}`}
    </p>
  );

  const readAgain = () => {
    stopNarration();
    jump(0);
  };

  const resolvedExitHref = exitHref === undefined ? (isPage ? routes.book(book.slug) : null) : exitHref;
  // Leaving returns to the page the reader came from (shelf, search, book page); the link is the fallback.
  const goBackIfPossible = (event: ReactMouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    let cameFromSite = false;
    try {
      cameFromSite = document.referrer === "" || new URL(document.referrer).origin === window.location.origin;
    } catch {
      // Unparseable referrer: use the link.
    }
    if (cameFromSite && window.history.length > 1) {
      event.preventDefault();
      window.history.back();
    }
  };
  const exitControl = (size: "icon" | "md" | "lg"): ReactNode => {
    const content =
      size === "icon" ? (
        <ArrowRight aria-hidden="true" className="ltr:-scale-x-100" />
      ) : (
        <>
          <ArrowRight aria-hidden="true" className="ltr:-scale-x-100" />
          {t.exit}
        </>
      );
    const label = size === "icon" ? t.exit : undefined;
    if (onExit) {
      return (
        <Button variant={size === "icon" ? "ghost" : "outline"} size={size} aria-label={label} title={label} onClick={onExit}>
          {content}
        </Button>
      );
    }
    if (resolvedExitHref) {
      return (
        <ButtonLink
          href={resolvedExitHref}
          variant={size === "icon" ? "ghost" : "outline"}
          size={size}
          aria-label={label}
          title={label}
          onClick={isPage ? goBackIfPossible : undefined}
        >
          {content}
        </ButtonLink>
      );
    }
    return null;
  };

  const containerClass = cn(
    "isolate flex flex-col overflow-hidden bg-background text-foreground",
    isPage ? "fixed inset-0 z-40" : "relative h-full min-h-[30rem] w-full rounded-lg border border-border",
    className,
  );
  const containerStyle = { "--story-font-size": `${FONT_SIZES_REM[fontStep]}rem` } as CSSProperties;

  if (pageCount === 0) {
    return (
      <div data-immersive={isPage ? "" : undefined} className={cn(containerClass, "items-center justify-center p-6")}>
        <EmptyState
          icon="📖"
          title={t.emptyTitle}
          description={t.emptyDescription}
          action={exitControl("lg")}
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-immersive={isPage ? "" : undefined}
      className={containerClass}
      style={containerStyle}
      tabIndex={isPage ? undefined : 0}
      onKeyDown={isPage ? undefined : handleKey}
      role="region"
      aria-label={t.region(book.title)}
    >
      <style>{READER_CSS}</style>

      {/* Ambient backdrop: the page's picture, blurred, tints the whole reader. */}
      {showImage && !atEnd && imageReady ? (
        <img
          key={imageSrc}
          src={imageSrc}
          alt=""
          aria-hidden="true"
          className="mystory-reader-ambient pointer-events-none absolute inset-0 -z-10 size-full scale-125 object-cover opacity-30 blur-3xl saturate-150 bedtime:opacity-20"
        />
      ) : null}

      {/* Top bar */}
      <header className={cn("mystory-reader-header flex shrink-0 items-center gap-0.5 px-1 py-1.5 sm:gap-2 sm:px-4", barsHidden && "hidden")}>
        {exitControl("icon")}
        {/* The full-page reader hides the site header, so its logo leads home from here. */}
        {isPage ? (
          <Link
            href={routes.home()}
            aria-label={t.home}
            title={t.homeTitle}
            className="group inline-flex size-touch shrink-0 items-center justify-center rounded-full"
          >
            <span
              aria-hidden="true"
              className="flex size-9 items-center justify-center rounded-2xl bg-primary-soft text-xl shadow-card transition-transform duration-300 group-hover:-rotate-6 sm:size-10 sm:text-2xl"
            >
              📖
            </span>
          </Link>
        ) : null}
        <h1 dir="auto" className="min-w-0 flex-1 truncate px-1 text-start font-display text-base font-semibold sm:text-2xl">
          {title}
        </h1>

        {otherLanguage ? (
          <button
            type="button"
            aria-label={t.showIn(otherLanguage)}
            title={t.showIn(otherLanguage)}
            onClick={() =>
              updatePrefs(otherLanguage === bookLanguage(book) ? { original: false } : { original: true, secondLanguage: otherLanguage })
            }
            className="inline-flex min-h-touch shrink-0 items-center gap-1 rounded-full border-2 border-border-strong bg-surface px-2.5 text-base font-bold text-foreground transition-colors hover:bg-surface-2 sm:px-3"
          >
            <Languages aria-hidden="true" className="size-5" />
            <span aria-hidden="true" className="max-sm:hidden">
              {LANGUAGE_CODES[otherLanguage]}
            </span>
          </button>
        ) : null}

        <button
          type="button"
          aria-pressed={textLayout !== "hidden"}
          aria-label={t.textToggle}
          title={textLayout === "hidden" ? t.showText : t.hideText}
          onClick={() => updatePrefs({ textLayout: textLayout === "hidden" ? "side" : "hidden" })}
          className={cn(
            "inline-flex min-h-touch shrink-0 items-center gap-1 rounded-full border-2 px-2.5 text-base font-bold transition-colors sm:px-3",
            textLayout !== "hidden"
              ? "border-secondary bg-secondary text-secondary-foreground"
              : "border-border-strong bg-surface text-foreground hover:bg-surface-2",
          )}
        >
          <Type aria-hidden="true" className="size-5" />
          <span aria-hidden="true" className="max-sm:hidden">
            {textLayout === "hidden" ? t.withoutText : t.withText}
          </span>
        </button>

        {sleep.remaining !== null ? (
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex min-h-touch shrink-0 items-center gap-1 rounded-full bg-primary-soft px-3 text-sm font-semibold"
            aria-label={t.sleepLeft(formatCountdown(sleep.remaining))}
          >
            <Timer aria-hidden="true" className="size-4" />
            <span dir="ltr">{formatCountdown(sleep.remaining)}</span>
          </button>
        ) : null}

        <Button
          variant="ghost"
          size="icon"
          aria-pressed={bedtime}
          aria-label={t.bedtimeMode}
          title={bedtime ? t.dayMode : t.bedtimeMode}
          onClick={() => applyTheme(bedtime ? "day" : "bedtime")}
        >
          {bedtime ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
        </Button>
        {canFullscreen ? (
          <Button
            variant="ghost"
            size="icon"
            className="max-sm:hidden"
            aria-pressed={isFullscreen}
            aria-label={t.fullscreen}
            title={isFullscreen ? t.exitFullscreen : t.fullscreen}
            onClick={toggleFullscreen}
          >
            {isFullscreen ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
          </Button>
        ) : null}
        {recorder && !atEnd ? (
          recorder.signedIn ? (
            <Button
              variant={recordMode ? "danger" : "ghost"}
              size="icon"
              aria-pressed={recordMode}
              aria-label={t.record}
              title={recordMode ? t.stopRecording : t.startRecording}
              onClick={() => (recordMode ? setRecordMode(false) : enterRecordMode())}
            >
              <Mic aria-hidden="true" />
            </Button>
          ) : (
            <ButtonLink
              href={recorder.loginHref}
              variant="ghost"
              size="icon"
              aria-label={t.recordSignIn}
              title={t.recordSignInTitle}
            >
              <Mic aria-hidden="true" />
            </ButtonLink>
          )
        ) : null}
        <Button
          variant="ghost"
          size="icon"
          aria-label={t.settings}
          title={t.settings}
          onClick={() => setSettingsOpen(true)}
        >
          <Settings aria-hidden="true" />
        </Button>
      </header>

      <ProgressScrubber index={index} pageCount={pageCount} onJump={jump} dir={readingDir} />
      <p className="sr-only" aria-live="polite">
        {atEnd ? t.theEnd : t.pageOf(index + 1, pageCount)}
      </p>

      {/* Stage */}
      <main
        className={cn("relative min-h-0 flex-1 touch-pan-y", atEnd && "overflow-y-auto")}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          swipeStart.current = null;
        }}
      >
        {atEnd ? (
          <EndScreen
            title={book.title}
            discussionQuestions={book.discussionQuestions}
            recommendations={recommendations}
            onReadAgain={readAgain}
            exit={exitControl("md")}
            creditsBook={book}
            mediaToken={shareToken}
            staffPanel={endScreenStaffPanel}
            feedback={endScreenFeedback}
            comments={endScreenComments}
          />
        ) : (
          <div
            key={index}
            dir={readingDir}
            className={cn(
              // Nothing floats over the page: the controls have their own row under it, and on wider
              // screens the side padding keeps the page clear of the page turners.
              "mystory-reader-spread flex h-full min-h-0 flex-col items-center gap-2 px-2 py-1 sm:px-28",
              sideBySide && "sm:flex-row sm:gap-6",
              tallPicture && "mystory-reader-tall",
            )}
            style={tallPicture ? ({ "--mystory-img-ratio": imageRatio } as CSSProperties) : undefined}
          >
            {showImage ? (
              <div
                className={cn(
                  // The frame clips the slow zoom of a living picture.
                  "mystory-reader-frame flex min-h-0 w-full min-w-0 flex-1 items-center justify-center overflow-hidden",
                  // Beside the text, the picture hugs it instead of floating in the middle of its frame.
                  sideBySide && "sm:h-full sm:justify-end",
                  !motionActive && "mystory-motion-paused",
                )}
                style={showVideo ? { containerType: "size" } : undefined}
              >
                {showVideo ? (
                  <video
                    key={videoSrc}
                    ref={videoRef}
                    src={videoSrc}
                    poster={imageReady ? imageSrc : undefined}
                    role="img"
                    aria-label={pictureAlt}
                    muted
                    loop
                    playsInline
                    autoPlay={motionActive}
                    preload="auto"
                    disablePictureInPicture
                    onError={() => setBrokenVideo(videoSrc)}
                    // Sized to the picture's shape inside the frame; object-cover then cuts away
                    // exactly the bars the vendor added around it.
                    style={
                      imageRatio !== null
                        ? {
                            width: `min(100cqw, ${imageRatio * 100}cqh)`,
                            height: `min(100cqh, ${100 / imageRatio}cqw)`,
                          }
                        : undefined
                    }
                    className={cn(
                      "pointer-events-none select-none bedtime:opacity-90",
                      imageRatio !== null ? "object-cover" : "size-full object-contain",
                    )}
                  />
                ) : (
                  <img
                    src={imageSrc}
                    alt={pictureAlt}
                    draggable={false}
                    decoding="async"
                    onError={() => setBrokenImage(imageSrc)}
                    onLoad={(event) => {
                      const { naturalWidth, naturalHeight } = event.currentTarget;
                      setImageShape({
                        src: imageSrc,
                        ratio: naturalWidth > 0 && naturalHeight > 0 ? naturalWidth / naturalHeight : 1.5,
                      });
                    }}
                    className={cn(
                      "size-full select-none object-contain bedtime:opacity-90",
                      sideBySide && (readingDir === "rtl" ? "sm:object-left" : "sm:object-right"),
                      animatePictures && "mystory-kenburns",
                    )}
                    style={animatePictures ? kenBurnsStyle(index, currentWordCount) : undefined}
                  />
                )}
              </div>
            ) : null}
            {/* The text waits for the picture's shape: it decides beside or under, so showing it earlier would make it jump. */}
            {showText && text.trim() !== "" && (!showImage || shapeSettled) ? (
              <div
                className={cn(
                  "w-full max-w-4xl overflow-y-auto px-2",
                  showImage
                    ? "mystory-reader-text shrink-0 rounded-[1.5rem] bg-surface/80 px-4 py-2 shadow-card ring-1 ring-border/60 backdrop-blur-md sm:px-6"
                    : "flex min-h-0 flex-1 flex-col justify-center",
                  sideBySide && "mystory-reader-text-beside sm:w-2/5 sm:max-w-2xl sm:shrink-0",
                )}
              >
                <StoryText
                  text={text}
                  lang={textLanguage}
                  activeWord={separateTextShown ? -1 : narration.activeWord}
                  onWordTap={timings && !separateTextShown ? onWordTap : undefined}
                />
              </div>
            ) : null}
            {!showImage && text.trim() === "" ? (
              <p className="m-auto text-7xl" aria-label={t.emptyPage}>
                📖
              </p>
            ) : null}
          </div>
        )}

        {notice !== null ? (
          <div
            role="status"
            className="absolute inset-x-3 top-3 z-10 mx-auto flex w-fit max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-3 rounded-lg bg-surface px-4 py-3 text-base shadow-pop"
          >
            <span>{notice}</span>
            {noticeAction === "restart" ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  jump(0);
                  setNotice(null);
                  setNoticeAction(null);
                }}
              >
                {t.startOver}
              </Button>
            ) : null}
          </div>
        ) : null}
      </main>

      {/* A demo clip says so, like demo narration. */}
      {!atEnd && showVideo && current?.videoSource === "mock" ? (
        <MockNotice kind="video" locale={locale} className="mx-3 mb-1 shrink-0 px-3 py-1.5 text-sm" />
      ) : null}

      {/* Narration messages */}
      {!atEnd && isDemoAudio ? (
        <MockNotice kind={speech ? "tts-device" : "tts"} locale={locale} className="mx-3 mb-1 shrink-0 px-3 py-1.5 text-sm" />
      ) : null}
      {!atEnd && (narration.failed || narration.blocked) ? (
        <p role="alert" className="mx-3 mb-1 shrink-0 rounded-md bg-danger-soft px-3 py-1.5 text-sm">
          {narration.failed
            ? t.audioFailed
            : t.audioBlocked}
        </p>
      ) : null}

      {/* Bottom controls, in their own row so they never cover the words. They follow the book's
          direction: in a right-to-left book previous is right and next is left. */}
      {!atEnd ? (
        <footer
          dir={readingDir}
          className={cn(
            "mystory-reader-controls z-10 flex shrink-0 flex-col items-center gap-1 px-2 pt-1 sm:px-6",
            barsHidden && "hidden",
            !recordMode && "pb-[max(0.375rem,env(safe-area-inset-bottom))]",
          )}
        >
          {/* On a phone the page turners share this row; from sm up they float at the sides of the page. */}
          <div className="flex w-full min-w-0 items-center justify-between gap-2 sm:w-auto sm:justify-center">
            <Button
              variant="outline"
              size="icon-lg"
              className="mystory-reader-turn mystory-reader-turn-prev size-14 shrink-0 border-transparent bg-surface/80 p-0 shadow-card ring-1 ring-border/60 backdrop-blur-md transition-transform hover:scale-105 active:scale-95 sm:absolute sm:start-5 sm:top-1/2 sm:size-20 sm:-translate-y-1/2"
              aria-label={t.previousPage}
              disabled={index === 0}
              // A disabled button is pointer-events-none, so a click on it fell through to the page
              // underneath and turned to the next page. Keep it hit-testable so the click is swallowed.
              style={index === 0 ? { pointerEvents: "auto", cursor: "default" } : undefined}
              onClick={() => turn(-1)}
            >
              {/* Chosen in code: ltr:/rtl: variants also match an outer page of the other direction. */}
              {readingDir === "rtl" ? (
                <ChevronRight aria-hidden="true" className="size-8 sm:size-11" />
              ) : (
                <ChevronLeft aria-hidden="true" className="size-8 sm:size-11" />
              )}
            </Button>
            {audioControls ? (
              <div className="mystory-reader-pill flex min-w-0 items-center gap-2 rounded-full bg-surface/85 p-1.5 pe-3 shadow-pop ring-1 ring-border/60 backdrop-blur-md">
                <Button
                  variant="secondary"
                  size="icon-lg"
                  aria-label={narrating ? t.pause : t.play}
                  title={audioSrc ? undefined : t.noPageAudio}
                  disabled={!audioSrc}
                  onClick={toggleNarration}
                  className={cn("mystory-reader-play size-16 shrink-0 rounded-full", narrating && "mystory-reader-playing")}
                >
                  {narrating ? <Pause aria-hidden="true" className="size-8" /> : <Play aria-hidden="true" className="size-8" />}
                </Button>
                <VoicePicker
                  dir={localeDir(locale)}
                  hasOriginal={hasOriginalAudio}
                  versions={versions}
                  value={voiceId}
                  onChange={(id) => {
                    stopNarration();
                    setVoiceId(id);
                  }}
                />
              </div>
            ) : (
              pageCounter
            )}
            <Button
              variant="primary"
              size="icon-lg"
              className="mystory-reader-turn mystory-reader-turn-next size-14 shrink-0 p-0 shadow-lift transition-transform hover:scale-105 active:scale-95 sm:absolute sm:end-5 sm:top-1/2 sm:size-20 sm:-translate-y-1/2"
              aria-label={isLastPage ? t.toTheEnd : t.nextPage}
              onClick={() => turn(1)}
            >
              {readingDir === "rtl" ? (
                <ChevronLeft aria-hidden="true" className="size-8 sm:size-11" />
              ) : (
                <ChevronRight aria-hidden="true" className="size-8 sm:size-11" />
              )}
            </Button>
          </div>
          {audioControls ? pageCounter : null}
        </footer>
      ) : null}
      {!atEnd && recordMode && recorder ? (
        <RecordingPanel
          bookId={book.id}
          shareToken={shareToken}
          canShare={recorder.canShare}
          pageIndex={index}
          pageCount={pageCount}
          recording={activeRecording}
          onChange={(next) => {
            upsertVersion(next);
            setRecordingId(next.id);
            setVoiceId(next.id);
          }}
          onStartNew={() => {
            stopNarration();
            setRecordingId(null);
          }}
          onSaved={() => turn(1)}
          onClose={() => setRecordMode(false)}
        />
      ) : null}

      {/* One audio element for the whole book; see useNarration. */}
      <audio ref={audioRef} src={audioSrc || undefined} preload="auto" {...narration.audioEvents} />
      {hasSoundtrack ? (
        <audio ref={soundtrackRef} src={soundtrackSrc || undefined} loop preload="none" />
      ) : null}

      {/* Warm the cache for the next page. */}
      {upcoming?.image ? (
        <img src={mediaUrl(upcoming.image, book.updatedAt, shareToken)} alt="" aria-hidden="true" hidden decoding="async" />
      ) : null}
      {animatePictures && upcoming?.video ? (
        // Only the first bytes (size and first frame), so a page turn starts the clip quickly without fetching it all.
        <video
          key={upcoming.video}
          src={mediaUrl(upcoming.video, book.updatedAt, shareToken)}
          preload="metadata"
          muted
          playsInline
          aria-hidden="true"
          hidden
        />
      ) : null}
      {upcomingAudio ? <audio key={upcomingAudio} src={upcomingAudio} preload="auto" muted hidden /> : null}

      {asleep ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.goodNight}
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-6 bg-black/90 p-6 text-center text-white"
        >
          <p className="text-7xl" aria-hidden="true">
            🌙
          </p>
          <p className="text-4xl font-bold">{t.goodNight}</p>
          <p className="text-xl opacity-80">{t.timerDone}</p>
          <Button variant="outline" size="lg" autoFocus onClick={() => setAsleep(false)}>
            {t.keepReading}
          </Button>
        </div>
      ) : null}

      {choosing && !atEnd ? (
        <StartScreen
          title={title}
          author={book.author}
          dedication={book.dedication}
          cover={mediaUrl(book.coverImage, book.updatedAt, shareToken)}
          resumePage={index}
          onRead={() => setChoosing(false)}
          onListen={
            hasAnyAudio
              ? () => {
                  setChoosing(false);
                  // A tap starts it, so the browser allows the sound.
                  if (audioSrc && !narrating) toggleNarration();
                }
              : undefined
          }
          download={downloadControl}
          detailsHref={resolvedExitHref}
        />
      ) : null}

      <ReaderSettings
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        fontStep={fontStep}
        onFontStep={(step) => updatePrefs({ fontStep: clamp(step, 0, FONT_SIZES_REM.length - 1) })}
        showText={textLayout !== "hidden"}
        onShowText={(value) => updatePrefs({ textLayout: value ? "side" : "hidden" })}
        nikudAvailable={nikudAvailable}
        sampleLanguage={textLanguage}
        textLanguages={languageCycle}
        textLanguage={chosenTextLanguage}
        narratedLanguage={shownLanguage}
        onTextLanguage={(value) => updatePrefs({ textLanguage: value === shownLanguage ? undefined : value })}
        nikud={nikudOn}
        onNikud={(value) => updatePrefs({ nikud: value })}
        hasAudio={hasAnyAudio}
        hasSoundtrack={hasSoundtrack}
        soundtrack={soundtrackOn}
        onSoundtrack={(value) => updatePrefs({ soundtrack: value })}
        onBedtimeListen={() => {
          // The listening-before-sleep mode: dim theme, narration on, pages turning by themselves, a timer.
          applyTheme("bedtime");
          updatePrefs({ autoAdvance: true });
          sleep.start(30);
          setSettingsOpen(false);
          showNotice(t.bedtimeNotice);
          if (audioSrc && !narrating) toggleNarration();
        }}
        rate={rate}
        onRate={(value) => updatePrefs({ rate: value })}
        autoAdvance={autoAdvance}
        onAutoAdvance={(value) => updatePrefs({ autoAdvance: value })}
        sleepRemaining={sleep.remaining}
        onSleepStart={(minutes) => {
          sleep.start(minutes);
          showNotice(t.sleepNotice(minutes));
          setSettingsOpen(false);
        }}
        onSleepCancel={sleep.cancel}
      />
    </div>
  );
}
