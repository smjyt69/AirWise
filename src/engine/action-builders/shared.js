/** Shape of the impact estimate attached to every action. */
export const impact = (pm25ReductionPct, co2SavedKgPerDay, assumption) => ({
  pm25ReductionPct,
  co2SavedKgPerDay,
  assumption,
});
export const round1 = (n) => Math.round(n * 10) / 10;
export const NO_NUMBER = 'No numeric estimate: the benefit depends too much on the household.';

/**
 * @typedef {object} Action
 * @property {string} id
 * @property {string} category
 * @property {string} title
 * @property {string} detail
 * @property {string} why        deterministic explanation (Gemini may rewrite it)
 * @property {number} priority   higher is more important
 * @property {string[]} periods  parts of the day the action applies to
 * @property {{pm25ReductionPct:number|null, co2SavedKgPerDay:number|null, assumption:string}} impact
 */
