/**
 * Every screen inside one lesson. It adds nothing to the page; it only names
 * the browser tab after the lesson ("שיעור 1 · אני ואתה"), where before every
 * lesson screen was titled "השיעורים" and a learner with several tabs open
 * could not tell them apart.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { labelsFor } from "@learn/components/lesson/labels";
import { uiLanguage } from "@learn/lib/ui-language";
import { lessonTitle } from "../load";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const lesson = await lessonTitle(slug);
  if (!lesson) return {};
  const labels = labelsFor(await uiLanguage());
  return { title: `${labels.lesson(lesson.number)} · ${lesson.title}` };
}

export default function LessonSlugLayout({ children }: { children: ReactNode }) {
  return children;
}
