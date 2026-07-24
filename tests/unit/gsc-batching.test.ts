import { describe, expect, it } from "vitest";
import { chunk } from "@/lib/gsc/batching";

describe("chunk", () => {
  it("splits an array into equal-sized chunks", () => {
    expect(chunk([1, 2, 3, 4], 2)).toEqual([
      [1, 2],
      [3, 4],
    ]);
  });

  it("puts the remainder in a final, smaller chunk", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it("returns an empty array for an empty input", () => {
    expect(chunk([], 500)).toEqual([]);
  });

  it("returns one chunk when size exceeds the array length", () => {
    expect(chunk([1, 2], 750)).toEqual([[1, 2]]);
  });

  it("preserves item order within and across chunks", () => {
    const items = Array.from({ length: 10 }, (_, i) => i);
    const chunks = chunk(items, 3);
    expect(chunks.flat()).toEqual(items);
  });

  it("produces the expected number of chunks for a realistic batch size", () => {
    const items = Array.from({ length: 2000 }, (_, i) => i);
    const chunks = chunk(items, 750);
    expect(chunks).toHaveLength(3);
    expect(chunks[0]).toHaveLength(750);
    expect(chunks[1]).toHaveLength(750);
    expect(chunks[2]).toHaveLength(500);
  });

  it("throws for a non-positive chunk size", () => {
    expect(() => chunk([1, 2], 0)).toThrow();
    expect(() => chunk([1, 2], -1)).toThrow();
  });
});
