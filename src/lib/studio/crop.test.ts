import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./service", () => ({}));

const { cropRect } = await import("./crop");

describe("cropRect", () => {
  it("turns fractions into pixels", () => {
    expect(cropRect({ x: 0.5, y: 0, width: 0.5, height: 0.5 }, 800, 600)).toEqual({ left: 400, top: 0, width: 400, height: 300 });
  });

  it("keeps the rectangle inside the picture", () => {
    expect(cropRect({ x: 0.9, y: 0.9, width: 0.5, height: 0.5 }, 100, 100)).toEqual({ left: 90, top: 90, width: 10, height: 10 });
  });
});
