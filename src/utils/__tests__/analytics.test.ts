import { describe, expect, it } from "vitest";
import {
  calculatePercentageChange,
  calculateSavingsRate,
  calculateWeekendDifferencePercent,
} from "@/utils/analytics";

describe("calculateSavingsRate", () => {
  it("returns the percentage of income kept", () => {
    expect(calculateSavingsRate(1000, 250)).toBe(75);
    expect(calculateSavingsRate(1000, 1000)).toBe(0);
  });

  it("returns a negative rate when spending exceeds income", () => {
    expect(calculateSavingsRate(1000, 1250)).toBe(-25);
  });

  it("returns zero when there is no income", () => {
    expect(calculateSavingsRate(0, 100)).toBe(0);
    expect(calculateSavingsRate(-10, 100)).toBe(0);
  });
});

describe("calculatePercentageChange", () => {
  it("rounds percentage change to one decimal", () => {
    expect(calculatePercentageChange(150, 100)).toBe(50);
    expect(calculatePercentageChange(75, 100)).toBe(-25);
    expect(calculatePercentageChange(100, 3)).toBe(3233.3);
  });

  it("returns null without a usable baseline", () => {
    expect(calculatePercentageChange(100, 0)).toBeNull();
    expect(calculatePercentageChange(100, -5)).toBeNull();
    expect(calculatePercentageChange(100, Number.NaN)).toBeNull();
  });
});

describe("calculateWeekendDifferencePercent", () => {
  it("compares weekend average with weekday average", () => {
    expect(calculateWeekendDifferencePercent(120, 100)).toBe(20);
    expect(calculateWeekendDifferencePercent(80, 100)).toBe(-20);
  });

  it("returns null when there is no weekday baseline", () => {
    expect(calculateWeekendDifferencePercent(120, 0)).toBeNull();
  });
});
