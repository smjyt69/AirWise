/**
 * Pure impact maths shared by the server engine and the browser tracker.
 * No DOM and no Node APIs, so it runs in both places.
 */

const MAX_COMBINED_REDUCTION_PCT = 90;

/**
 * Combine independent percentage reductions multiplicatively and cap the result.
 * Overlapping measures never add up to 100%, so a cap keeps the estimate honest.
 * @param {Array<number|null|undefined>} percents values between 0 and 100
 * @returns {number} combined reduction, whole percent
 */
export function combineReductions(percents) {
  const remaining = percents
    .filter((p) => Number.isFinite(p) && p > 0)
    .reduce((acc, p) => acc * (1 - Math.min(p, 100) / 100), 1);
  return Math.min(MAX_COMBINED_REDUCTION_PCT, Math.round((1 - remaining) * 100));
}

/**
 * Sum CO2 savings, ignoring missing values.
 * @param {Array<number|null|undefined>} values kg CO2
 * @returns {number} kg rounded to one decimal
 */
export function sumCo2(values) {
  const total = values.filter(Number.isFinite).reduce((a, b) => a + b, 0);
  return Math.round(total * 10) / 10;
}
