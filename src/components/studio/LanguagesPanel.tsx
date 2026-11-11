"use client";

import { Check, Copy, Mic, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { Button, Card, Field, Input, Textarea } from "@/components/ui";
import { translateServerMessage } from "@/lib/i18n/server-errors";
import { LANGUAGES_PANEL_MESSAGES } from "@/lib/i18n/studio-languages";
import { LANGUAGE_CODES, LANGUAGES, type LanguageCode } from "@/lib/languages";
import { mediaUrl } from "@/lib/media/url";
import { fetchBook, removeLanguageVersion, saveLanguageVersion, StudioApiError, uploadMedia } from "@/lib/studio/client";
import { AUDIO_ACCEPT } from "@/lib/studio/shared";
import { bookLanguage, pageVersion, textDirection, type BookWithPages } from "@/lib/types";

interface Row {
  text: string;
  audio?: string;
  uploading?: boolean;
  error?: string;
}

interface Draft {
  title: string;
  summary: string;
  rows: Row[];
}

export interface LanguagesPanelProps {
  bookId: string;
  /** Saves pending editor changes first, so the version is stored on top of the newest book. Resolves false when that failed. */
  beforeSave: () => Promise<boolean>;
  /** The book as the server stores it after a version was saved or removed. */
  onServerBook: (book: BookWithPages) => void;
  onNotice: (notice: { tone: "success" | "error"; text: string }) => void;
}

function versionHeads(book: BookWithPages) {
  return [book.translation, ...(book.extraTranslations ?? [])].flatMap((v) => (v ? [v] : []));
}

function draftOf(book: BookWithPages, language: LanguageCode): Draft {
  const head = versionHeads(book).find((v) => v.language === language);
  return {
    title: head?.title ?? "",
    summary: head?.summary ?? "",
    rows: book.pages.map((page) => {
      const version = pageVersion(book, page, language);
      return { text: version?.text ?? "", ...(version?.audio ? { audio: version.audio } : {}) };
    }),
  };
}

/**
 * The Languages tab: add, edit or remove the book's versions in other languages (text and narration per page).
 * Which languages exist comes from src/lib/languages.ts, so a new language needs no change here.
 */
export function LanguagesPanel({ bookId, beforeSave, onServerBook, onNotice }: LanguagesPanelProps) {
  const locale = useLocale();
  const t = LANGUAGES_PANEL_MESSAGES[locale];
  const [book, setBook] = useState<BookWithPages | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [language, setLanguage] = useState<LanguageCode | "">("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const fileInputs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetchBook(bookId).then(
      (fresh) => {
        if (!cancelled) setBook(fresh);
      },
      () => {
        if (!cancelled) setLoadFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [bookId]);

  const own = book ? bookLanguage(book) : undefined;
  const choices = useMemo(() => LANGUAGE_CODES.filter((code) => code !== own), [own]);
  const existing = useMemo(() => new Set<string>(book ? versionHeads(book).map((v) => v.language) : []), [book]);

  const choose = (code: LanguageCode | "") => {
    setLanguage(code);
    setCopied(false);
    setDraft(book && code ? draftOf(book, code) : null);
  };

  const setRow = useCallback((index: number, patch: Partial<Row>) => {
    setDraft((current) =>
      current ? { ...current, rows: current.rows.map((row, i) => (i === index ? { ...row, ...patch } : row)) } : current,
    );
  }, []);

  const messageOf = (err: unknown, fallback: string) =>
    err instanceof StudioApiError ? translateServerMessage(locale, err.message) : fallback;

  const uploadAudio = async (index: number, file: File) => {
    setRow(index, { uploading: true, error: undefined });
    try {
      const stored = await uploadMedia(bookId, "audio", file, file.name);
      setRow(index, { audio: stored.path, uploading: false });
    } catch (err) {
      setRow(index, { uploading: false, error: messageOf(err, t.uploadFailed) });
    }
  };

  const save = async () => {
    if (!book || !draft || !language) return;
    if (!draft.title.trim() || draft.rows.every((row) => !row.text.trim())) {
      onNotice({ tone: "error", text: t.needsText });
      return;
    }
    setBusy(true);
    try {
      if (!(await beforeSave())) return;
      const fresh = await saveLanguageVersion(bookId, {
        language,
        title: draft.title,
        ...(draft.summary.trim() ? { summary: draft.summary } : {}),
        pages: draft.rows.map((row) => ({ text: row.text, ...(row.audio ? { audio: row.audio } : {}) })),
      });
      setBook(fresh);
      setDraft(draftOf(fresh, language));
      onServerBook(fresh);
      onNotice({ tone: "success", text: t.saved });
    } catch (err) {
      onNotice({ tone: "error", text: messageOf(err, t.saveFailed) });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!language || !window.confirm(t.removeConfirm)) return;
    setBusy(true);
    try {
      if (!(await beforeSave())) return;
      const fresh = await removeLanguageVersion(bookId, language);
      setBook(fresh);
      setDraft(draftOf(fresh, language));
      onServerBook(fresh);
      onNotice({ tone: "success", text: t.removed });
    } catch (err) {
      onNotice({ tone: "error", text: messageOf(err, t.saveFailed) });
    } finally {
      setBusy(false);
    }
  };

  const copyText = async () => {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(
        draft.rows
          .map((row) => row.text.trim())
          .filter(Boolean)
          .join("\n\n"),
      );
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  if (loadFailed) return <p role="alert">{t.loadFailed}</p>;
  if (!book) return <p aria-live="polite">{t.loading}</p>;

  const info = language ? LANGUAGES[language] : undefined;
  const dir = language ? textDirection(language) : undefined;
  const uploading = draft?.rows.some((row) => row.uploading) ?? false;

  return (
    <div className="flex flex-col gap-5">
      <Card className="flex flex-col gap-4">
        <h2 className="text-2xl font-bold">{t.heading}</h2>
        <p className="max-w-3xl text-muted">{t.lead}</p>
        <Field label={t.language} htmlFor="version-language" className="max-w-xs">
          <select
            id="version-language"
            className="min-h-11 rounded-md border border-border bg-surface px-3"
            value={language}
            onChange={(event) => choose(event.target.value as LanguageCode | "")}
          >
            <option value="">{t.pickLanguage}</option>
            {choices.map((code) => (
              <option key={code} value={code}>
                {locale === "he" ? LANGUAGES[code].nameHe : LANGUAGES[code].nameEn} ({LANGUAGES[code].native})
                {existing.has(code) ? ` · ${t.has}` : ""}
              </option>
            ))}
          </select>
        </Field>
      </Card>

      {draft && language && info ? (
        <Card className="flex flex-col gap-4">
          <Field label={t.title} htmlFor="version-title">
            <Input
              id="version-title"
              lang={language}
              dir={dir}
              value={draft.title}
              maxLength={200}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            />
          </Field>
          <Field label={t.summary} htmlFor="version-summary">
            <Textarea
              id="version-summary"
              lang={language}
              dir={dir}
              rows={3}
              maxLength={2000}
              value={draft.summary}
              onChange={(event) => setDraft({ ...draft, summary: event.target.value })}
            />
          </Field>

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" onClick={() => void copyText()}>
              <Copy aria-hidden="true" className="size-5" />
              {t.copyForNarration}
            </Button>
            <span className="text-muted" aria-live="polite">
              {copied ? t.copied : t.pagesWithText(draft.rows.filter((row) => row.text.trim()).length, draft.rows.length)}
            </span>
          </div>
          <p className="text-sm text-muted">
            {t.styleHint} <bdi dir="ltr">{info.narrationStyle}</bdi>
          </p>
          <p className="text-sm text-muted">{t.narrationHelp}</p>

          <ol className="flex flex-col gap-4">
            {book.pages.map((page, i) => {
              const row = draft.rows[i];
              return (
                <li key={page.index} className="grid gap-3 rounded-lg border border-border p-3 md:grid-cols-2">
                  <div>
                    <p className="mb-1 font-semibold">
                      {t.page(i + 1)} · <span className="font-normal text-muted">{t.original}</span>
                    </p>
                    <p className="whitespace-pre-wrap text-muted" lang={own} dir={own ? textDirection(own) : undefined}>
                      {page.text}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <Textarea
                      aria-label={`${t.text} (${t.page(i + 1)})`}
                      lang={language}
                      dir={dir}
                      rows={5}
                      maxLength={4000}
                      value={row.text}
                      onChange={(event) => setRow(i, { text: event.target.value })}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      {row.audio ? <audio controls preload="none" src={mediaUrl(row.audio)} className="max-w-full" /> : null}
                      <input
                        ref={(el) => {
                          fileInputs.current[i] = el;
                        }}
                        type="file"
                        accept={AUDIO_ACCEPT}
                        hidden
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (file) void uploadAudio(i, file);
                        }}
                      />
                      <Button variant="outline" disabled={row.uploading} onClick={() => fileInputs.current[i]?.click()}>
                        <Mic aria-hidden="true" className="size-5" />
                        {row.uploading ? t.uploading : t.uploadAudio}
                      </Button>
                      {row.audio ? (
                        <Button variant="outline" onClick={() => setRow(i, { audio: undefined })}>
                          <X aria-hidden="true" className="size-5" />
                          {t.removeAudio}
                        </Button>
                      ) : null}
                    </div>
                    {row.error ? (
                      <p role="alert" className="text-sm text-danger">
                        {row.error}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => void save()} disabled={busy || uploading}>
              <Check aria-hidden="true" className="size-5" />
              {busy ? t.saving : t.save}
            </Button>
            {existing.has(language) ? (
              <Button variant="outline" onClick={() => void remove()} disabled={busy}>
                <Trash2 aria-hidden="true" className="size-5" />
                {t.remove}
              </Button>
            ) : null}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
