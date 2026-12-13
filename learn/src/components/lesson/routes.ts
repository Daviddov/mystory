/**
 * Every URL the lesson shell builds, in one place, so a route rename is one
 * edit rather than a grep. Pure strings; no imports beyond the mode type.
 *
 * The shape is `/learn/lesson/<slug>/<mode>/<stage>` — the lesson, then which of the
 * five things the learner is doing, then which stage of it. Each level is a
 * real page the learner can land on, bookmark and go back to, which is why the
 * mode and the stage are path segments and not component state.
 */
import type { LessonModeId, ResumePoint } from "./types";

export const LESSON_ROOT = "/learn/lesson";

export function lessonHref(slug: string): string {
  return `${LESSON_ROOT}/${encodeURIComponent(slug)}`;
}

export function modeHref(slug: string, mode: LessonModeId): string {
  return `${lessonHref(slug)}/${mode}`;
}

export function stageHref(slug: string, mode: LessonModeId, stageId: string): string {
  return `${modeHref(slug, mode)}/${encodeURIComponent(stageId)}`;
}

export function resumeHref(slug: string, resume: ResumePoint): string {
  return resume.stageId
    ? stageHref(slug, resume.mode, resume.stageId)
    : modeHref(slug, resume.mode);
}
