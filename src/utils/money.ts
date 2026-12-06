/**
 * Money is stored in integer minor units (kobo for NGN, cents for USD, ...).
 * API payloads stay in major units so clients keep sending `12.34` and
 * receiving `12.34`; only the database representation is scaled.
 */
export const MINOR_UNITS_PER_MAJOR = 100;

export const toMinorUnits = (amount: number): number => {
  if (typeof amount !== "number" || !Number.isFinite(amount)) return amount;
  // Scaling a float can land a hair below .5 (1.005 * 100 === 100.49999...).
  // Round the scaled value at 6 decimal places first so half values round up.
  return Math.round(Number((amount * MINOR_UNITS_PER_MAJOR).toFixed(6)));
};

export const toMajorUnits = (amount: number | null | undefined): number => {
  if (typeof amount !== "number" || !Number.isFinite(amount)) return 0;
  return Number((amount / MINOR_UNITS_PER_MAJOR).toFixed(2));
};

/** Mongoose path options that store major-unit input as integer minor units. */
export const moneyField = (options: Record<string, unknown> = {}) => ({
  type: Number,
  set: toMinorUnits,
  get: toMajorUnits,
  ...options,
});
