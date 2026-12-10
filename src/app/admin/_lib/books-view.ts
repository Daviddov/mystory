/** How the admin book list is shown. Client-safe. */
export type BooksView = "list" | "grid";

export const BOOKS_VIEW_COOKIE = "admin-books-view";

export function parseBooksView(value: string | undefined): BooksView {
  return value === "grid" ? "grid" : "list";
}
