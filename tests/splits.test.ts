import { describe, expect, it } from "vitest";
import { splitByWeights, splitEqually } from "@/lib/finance/splits";

const cents = (values: number[]) => values.reduce((s, v) => s + Math.round(v * 100), 0);

describe("splitEqually", () => {
  it("gives the leftover cents to the first people", () => {
    expect(splitEqually(100, 3)).toEqual([33.34, 33.33, 33.33]);
    expect(splitEqually(0.05, 2)).toEqual([0.03, 0.02]);
  });

  it("always adds up to the total", () => {
    for (const total of [0.01, 19.99, 236, 1234.56]) {
      for (let people = 1; people <= 12; people++) expect(cents(splitEqually(total, people))).toBe(Math.round(total * 100));
    }
  });

  it("returns nothing when there is nobody to split with", () => {
    expect(splitEqually(100, 0)).toEqual([]);
  });
});

describe("splitByWeights", () => {
  it("follows the weights and adds up to the total", () => {
    expect(splitByWeights(200, [50, 30, 20])).toEqual([100, 60, 40]);
    expect(cents(splitByWeights(100, [1, 1, 1]))).toBe(10000);
  });

  it("returns zeros when every weight is zero", () => {
    expect(splitByWeights(100, [0, 0])).toEqual([0, 0]);
  });
});
