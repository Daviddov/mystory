/**
 * The books a learner of Arabic or English can read in that language: every
 * published book whose `translation` (or `extra_translations`) is in it, with
 * the translated title and summary.
 *
 * The Hebrew shelf ranks books by how much of their HEBREW vocabulary the
 * learner knows, which says nothing to someone learning Arabic, and it lists
 * books that have no Arabic at all. This listing is what /learn shows them
 * instead.
 *
 * Shared between learners for ten minutes, like the Hebrew shelf listing.
 */
import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import type { AgeGroup } from "@learn/lib/types";
import { LIBRARY_TAG, LIBRARY_TTL_SECONDS } from "./books";
import { toShelfBook, type ShelfBookRow } from "./map";
import { getSupabaseAdmin, selectAll } from "./supabase";

export type StudyLanguage = "ar" | "en";

export interface StudyBook {
  id: string;
  slug: string;
  /** The Hebrew title. */
  title: string;
  /** Title and summary in the language being learned. */
  targetTitle: string;
  targetSummary: string;
  ageGroup: AgeGroup;
  readingMinutes: number;
  coverImage: string;
}

interface Row extends ShelfBookRow {
  translation: unknown;
  extra_translations: unknown;
}

interface TranslatedMeta {
  title?: unknown;
  summary?: unknown;
  language?: unknown;
}

/** The book-level translation in `language`, from either column. */
function metaIn(row: Row, language: StudyLanguage): TranslatedMeta | undefined {
  const main = row.translation as TranslatedMeta | null;
  if (main && typeof main === "object" && main.language === language) return main;
  const extra = row.extra_translations;
  if (Array.isArray(extra)) {
    return (extra as TranslatedMeta[]).find((t) => t && typeof t === "object" && t.language === language);
  }
  if (extra && typeof extra === "object") {
    const keyed = (extra as Record<string, unknown>)[language];
    if (keyed && typeof keyed === "object") return keyed as TranslatedMeta;
  }
  return undefined;
}

async function readStudyBooks(language: StudyLanguage): Promise<StudyBook[]> {
  const db = getSupabaseAdmin();
  const rows = await selectAll<Row>("list books for a study shelf", async (from, to) => {
    const { data, error } = await db
      .from("books")
      .select("id,slug,title,summary,age_group,reading_minutes,cover_image,translation,extra_translations")
      .eq("status", "published")
      .order("slug", { ascending: true })
      .range(from, to);
    return { data: data as unknown as Row[] | null, error };
  });

  const books: StudyBook[] = [];
  for (const row of rows) {
    const meta = metaIn(row, language);
    if (!meta) continue;
    const card = toShelfBook(row);
    books.push({
      id: card.id,
      slug: card.slug,
      title: card.title,
      targetTitle: typeof meta.title === "string" && meta.title ? meta.title : card.title,
      targetSummary: typeof meta.summary === "string" ? meta.summary : "",
      ageGroup: card.ageGroup,
      readingMinutes: card.readingMinutes,
      coverImage: card.coverImage,
    });
  }
  // Shortest first: a beginner starts with the smallest books.
  books.sort((a, b) => a.readingMinutes - b.readingMinutes || a.slug.localeCompare(b.slug));
  return books;
}

const shared = unstable_cache(readStudyBooks, ["study-books"], {
  revalidate: LIBRARY_TTL_SECONDS,
  tags: [LIBRARY_TAG],
});

export const listStudyBooks = cache(async (language: StudyLanguage): Promise<StudyBook[]> => shared(language));
