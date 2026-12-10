// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { BOOKS_VIEW_COOKIE, parseBooksView } from "@/app/admin/_lib/books-view";
import { BooksViewToggle } from "./BooksViewToggle";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

test("choosing a view stores it and refreshes the page", () => {
  render(<BooksViewToggle view="list" />);
  expect(screen.getByRole("button", { name: "רשימה" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "כרטיסים" }));
  expect(document.cookie).toContain(`${BOOKS_VIEW_COOKIE}=grid`);
  expect(refresh).toHaveBeenCalledTimes(1);
});

test("an unknown stored view falls back to the list", () => {
  expect(parseBooksView("grid")).toBe("grid");
  expect(parseBooksView("x")).toBe("list");
  expect(parseBooksView(undefined)).toBe("list");
});
