"use client";

import { LayoutGrid, List } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { BOOKS_VIEW_COOKIE, type BooksView } from "@/app/admin/_lib/books-view";
import { cn } from "@/lib/cn";

const OPTIONS = [
  { view: "list", label: "רשימה", Icon: List },
  { view: "grid", label: "כרטיסים", Icon: LayoutGrid },
] as const;

function rememberView(view: BooksView) {
  document.cookie = `${BOOKS_VIEW_COOKIE}=${view}; path=/; max-age=31536000; samesite=lax`;
}

/** Switches the admin book list between a table and a grid of cards. The choice is kept in a cookie. */
export function BooksViewToggle({ view }: { view: BooksView }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div
      role="group"
      aria-label="תצוגת הספרים"
      aria-busy={pending}
      className={cn("inline-flex rounded-full border border-border bg-surface p-1", pending && "opacity-60")}
    >
      {OPTIONS.map(({ view: option, label, Icon }) => (
        <button
          key={option}
          type="button"
          aria-pressed={view === option}
          onClick={() => {
            rememberView(option);
            startTransition(() => router.refresh());
          }}
          className={cn(
            "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-semibold",
            view === option ? "bg-primary-soft text-foreground" : "text-muted hover:text-foreground",
          )}
        >
          <Icon aria-hidden="true" className="size-4" />
          {label}
        </button>
      ))}
    </div>
  );
}
