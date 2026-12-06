import { afterEach, describe, expect, it, vi } from "vitest";
import { getDateRange } from "@/utils/getDateRange";

describe("getDateRange", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const freeze = (year: number, monthIndex: number, day: number) => {
    vi.useFakeTimers();
    // 2026-03-15 is a Sunday.
    vi.setSystemTime(new Date(year, monthIndex, day, 12, 0, 0, 0));
  };

  it("starts the day at local midnight and compares with yesterday", () => {
    freeze(2026, 2, 15);
    const { currentStartDate, previousStartDate, now } = getDateRange("day");

    expect(currentStartDate).toEqual(new Date(2026, 2, 15, 0, 0, 0, 0));
    expect(previousStartDate).toEqual(new Date(2026, 2, 14, 0, 0, 0, 0));
    expect(now.getDate()).toBe(15);
  });

  it("starts the week on Monday", () => {
    freeze(2026, 2, 15); // Sunday
    const { currentStartDate, previousStartDate } = getDateRange("week");

    expect(currentStartDate).toEqual(new Date(2026, 2, 9, 0, 0, 0, 0));
    expect(previousStartDate).toEqual(new Date(2026, 2, 2, 0, 0, 0, 0));
  });

  it("starts the month on the first and compares with the previous month", () => {
    freeze(2026, 0, 20);
    const { currentStartDate, previousStartDate } = getDateRange("month");

    expect(currentStartDate).toEqual(new Date(2026, 0, 1, 0, 0, 0, 0));
    expect(previousStartDate).toEqual(new Date(2025, 11, 1, 0, 0, 0, 0));
  });
});
