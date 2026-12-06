import { describe, expect, it } from "vitest";
import {
  enrichBudgetItems,
  getBudgetStatus,
  getDaysInMonth,
  getPeriodRange,
  getPreviousPeriod,
  roundUpToNearest,
} from "@/utils/budget";

describe("roundUpToNearest", () => {
  it("returns zero for non-positive amounts", () => {
    expect(roundUpToNearest(0, 1000)).toBe(0);
    expect(roundUpToNearest(-100, 1000)).toBe(0);
  });

  it("rounds up to the nearest step", () => {
    expect(roundUpToNearest(1001, 1000)).toBe(2000);
    expect(roundUpToNearest(2000, 1000)).toBe(2000);
    expect(roundUpToNearest(1, 1000)).toBe(1000);
  });

  it("respects the minimum step", () => {
    expect(roundUpToNearest(1, 500)).toBe(500);
  });
});

describe("getBudgetStatus", () => {
  it("reports NO_BUDGET when nothing is planned", () => {
    expect(getBudgetStatus(0, 0)).toBe("NO_BUDGET");
  });

  it("classifies spend by percentage used", () => {
    expect(getBudgetStatus(1000, 500)).toBe("UNDER_BUDGET");
    expect(getBudgetStatus(1000, 700)).toBe("ON_TRACK");
    expect(getBudgetStatus(1000, 900)).toBe("NEAR_LIMIT");
    expect(getBudgetStatus(1000, 1000)).toBe("NEAR_LIMIT");
    expect(getBudgetStatus(1000, 1001)).toBe("OVER_BUDGET");
  });
});

describe("period helpers", () => {
  it("builds an inclusive month range", () => {
    const { periodStart, periodEnd } = getPeriodRange(2026, 2);

    expect(periodStart.getFullYear()).toBe(2026);
    expect(periodStart.getMonth()).toBe(1);
    expect(periodStart.getDate()).toBe(1);

    expect(periodEnd.getFullYear()).toBe(2026);
    expect(periodEnd.getMonth()).toBe(1);
    expect(periodEnd.getDate()).toBe(28);
    expect(periodEnd.getHours()).toBe(23);
    expect(periodEnd.getMinutes()).toBe(59);
  });

  it("handles leap years", () => {
    const { periodEnd } = getPeriodRange(2024, 2);
    expect(periodEnd.getDate()).toBe(29);
  });

  it("returns the previous month, crossing the year boundary", () => {
    expect(getPreviousPeriod(2026, 1)).toEqual({ year: 2025, month: 12 });
    expect(getPreviousPeriod(2026, 3)).toEqual({ year: 2026, month: 2 });
  });

  it("counts days in a month", () => {
    expect(getDaysInMonth(2026, 2)).toBe(28);
    expect(getDaysInMonth(2024, 2)).toBe(29);
    expect(getDaysInMonth(2026, 4)).toBe(30);
    expect(getDaysInMonth(2026, 12)).toBe(31);
  });
});

describe("enrichBudgetItems", () => {
  const item = {
    _id: "item-1",
    category: { value: "food", name: "Food", id: "cat-1" },
    amount: 1000,
    type: "FIXED",
  };

  it("computes remaining, percentage and status", () => {
    const [result] = enrichBudgetItems([item], { food: 900 }, {}, {}, 30, 15);

    expect(result.remaining).toBe(100);
    expect(result.percentageUsed).toBe(90);
    expect(result.status).toBe("NEAR_LIMIT");
  });

  it("marks spending ahead of the expected pace", () => {
    const [result] = enrichBudgetItems([item], { food: 600 }, {}, {}, 30, 15);

    expect(result.expectedSpend).toBe(500);
    expect(result.pace).toBe("ahead");
  });

  it("marks spending behind the expected pace", () => {
    const [result] = enrichBudgetItems([item], { food: 200 }, {}, {}, 30, 15);

    expect(result.pace).toBe("behind");
  });

  it("carries previous period values when present", () => {
    const [result] = enrichBudgetItems(
      [item],
      {},
      { food: 300 },
      { food: 800 },
      30,
      15,
    );

    expect(result.previousSpent).toBe(300);
    expect(result.previousBudgetAmount).toBe(800);
  });
});
