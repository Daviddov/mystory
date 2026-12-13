"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { routes } from "@/lib/routes";

/**
 * The switch between the two sections of the site: the story library and
 * learning to read (src/app/learn). Shown in the strip above the site header;
 * the section the reader is in is lit and marked aria-current.
 */
export function ProductSwitch({
  labels,
  homeHref,
  className = "",
}: {
  labels: { products: string; library: string; learning: string };
  homeHref: string;
  className?: string;
}) {
  const pathname = usePathname() ?? "/";
  const learning = pathname === routes.learn() || pathname.startsWith(`${routes.learn()}/`);
  const option =
    "inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-sm font-semibold transition-colors sm:text-base";
  const current = "bg-primary text-primary-foreground hover:bg-primary-hover";
  const other = "hover:bg-primary-soft hover:text-primary";
  return (
    <nav aria-label={labels.products} className={`inline-flex items-center gap-1 rounded-full border border-border bg-surface p-1 ${className}`}>
      <Link href={homeHref} aria-current={learning ? undefined : "page"} className={`${option} ${learning ? other : current}`}>
        <span aria-hidden="true">📚</span>
        {labels.library}
      </Link>
      <Link href={routes.learn()} aria-current={learning ? "page" : undefined} className={`${option} ${learning ? current : other}`}>
        <span aria-hidden="true">🔤</span>
        {labels.learning}
      </Link>
    </nav>
  );
}
