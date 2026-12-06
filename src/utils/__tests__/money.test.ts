import { describe, expect, it } from "vitest";
import {
  MINOR_UNITS_PER_MAJOR,
  toMajorUnits,
  toMinorUnits,
} from "@/utils/money";

describe("money", () => {
  it("converts major units to integer minor units", () => {
    expect(toMinorUnits(12.34)).toBe(1234);
    expect(toMinorUnits(0.1)).toBe(10);
    expect(toMinorUnits(1000)).toBe(100000);
  });

  it("rounds half values to the nearest minor unit", () => {
    expect(toMinorUnits(1.005)).toBe(101);
    expect(toMinorUnits(1.004)).toBe(100);
  });

  it("converts minor units back to major units", () => {
    expect(toMajorUnits(1234)).toBe(12.34);
    expect(toMajorUnits(100)).toBe(1);
    expect(toMajorUnits(0)).toBe(0);
  });

  it("never returns floating point noise", () => {
    const minor = toMinorUnits(0.29);
    expect(Number.isInteger(minor)).toBe(true);
    expect(minor).toBe(29);
    expect(toMajorUnits(minor)).toBe(0.29);
  });

  it("treats missing and invalid values as zero on the way out", () => {
    expect(toMajorUnits(null)).toBe(0);
    expect(toMajorUnits(undefined)).toBe(0);
    expect(toMajorUnits(Number.NaN)).toBe(0);
  });

  it("uses 100 minor units per major unit", () => {
    expect(MINOR_UNITS_PER_MAJOR).toBe(100);
  });
});
