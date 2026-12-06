/** Analytics maths lives here so it can be unit tested without a database. */

export const calculateSavingsRate = (
  income: number,
  expense: number,
): number => {
  if (!Number.isFinite(income) || income <= 0) return 0;
  return ((income - expense) / income) * 100;
};

/**
 * Percentage change from `previous` to `current`, rounded to one decimal.
 * Returns null when there is no meaningful baseline.
 */
export const calculatePercentageChange = (
  current: number,
  previous: number,
): number | null => {
  if (!Number.isFinite(previous) || previous <= 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
};

export const calculateWeekendDifferencePercent = (
  weekendAverage: number,
  weekdayAverage: number,
): number | null => calculatePercentageChange(weekendAverage, weekdayAverage);
