/**
 * Shapes of the data the browser receives from the API and keeps locally
 * (JSDoc only, no runtime code). Checked by `npm run typecheck`.
 */

/** @typedef {{name:string, lat:number, lon:number}} Place */

/** @typedef {{pm25ReductionPct:number|null, co2SavedKgPerDay:number|null, assumption:string}} Impact */

/**
 * @typedef {object} Action
 * @property {string} id
 * @property {string} category
 * @property {string} title
 * @property {string} detail
 * @property {string} why
 * @property {number} priority
 * @property {string[]} periods
 * @property {Impact} impact
 */

/** @typedef {{time:string, aqi:number|null, pm25?:number|null}} HourPoint */

/** @typedef {{id:string, label:string, level:number}} Band */

/** @typedef {{aqi:number, band:Band, effectiveLevel:number, risk:string, vulnerabilities:string[], explanation:string}} Risk */

/** @typedef {{time:string, aqi:number, pm25:number|null, pm10:number|null, no2:number|null, o3:number|null, pm25Multiple:number|null, timezone:string}} AirSummary */

/** @typedef {{source:string, headline:string, schedule:Array<{period:string, tips:string[]}>}} PlanSummary */

/**
 * @typedef {object} PlanResponse
 * @property {Place} location
 * @property {AirSummary} air
 * @property {HourPoint[]} hourly
 * @property {Risk} risk
 * @property {Action[]} actions
 * @property {PlanSummary} plan
 * @property {string[]} notices
 * @property {string} disclaimer
 */

/** @typedef {{pm:number|null, co2:number|null}} DoneEntry  what one completed action was worth */

/** @typedef {{days: Record<string, Record<string, DoneEntry>>}} TrackerState */

/** Named controls of a form, such as `elements.commute`. */
/** @typedef {HTMLFormControlsCollection & Record<string, any>} FormFields */

export {};
