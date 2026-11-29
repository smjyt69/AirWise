/**
 * Shared type definitions (JSDoc only, no runtime code). They are checked by
 * `npm run typecheck`, so comments that name these types cannot drift from the code.
 */

/** @typedef {{children:boolean, elderly:boolean, respiratory:boolean, pregnant:boolean}} Household */

/**
 * @typedef {object} Profile
 * @property {Household} household
 * @property {string} commute
 * @property {number} commuteKm
 * @property {string} homeType
 * @property {boolean} hasPurifier
 * @property {string} cookingFuel
 * @property {string} budget
 */

/** @typedef {{name:string, lat:number, lon:number}} Place */

/** @typedef {{time:string, aqi:number|null, pm25?:number|null}} HourPoint  time is local "YYYY-MM-DDTHH:00" */

/** @typedef {{time:string, aqi:number, pm25:number|null, pm10:number|null, no2:number|null, o3:number|null}} AirNow */

/** @typedef {{timezone:string, current:AirNow, hourly:HourPoint[]}} Air */

/** @typedef {{id:string, label:string, level:number}} Band */

/**
 * @typedef {object} Risk
 * @property {number} aqi
 * @property {Band} band
 * @property {number} effectiveLevel
 * @property {string} risk
 * @property {string[]} vulnerabilities
 * @property {string} explanation
 */

/** @typedef {{startHour:number, endHour:number, avgAqi:number, label:string}} AirWindow */

/** @typedef {{best:AirWindow|null, worst:AirWindow|null, dayAvg:number|null}} Windows */

/** @typedef {import('./engine/action-builders/shared.js').Action} Action */

/** @typedef {{period:string, tips:string[]}} ScheduleSlot */

/**
 * @typedef {object} Plan
 * @property {Risk} risk
 * @property {Windows} windows
 * @property {Action[]} actions
 * @property {ScheduleSlot[]} schedule
 * @property {number|null} pm25Multiple
 */

/** @typedef {{headline:string, schedule:ScheduleSlot[], explanations:Map<string,string>}} AiPlan */

/** @typedef {{profile:Profile, location:Place, air:Air, plan:Plan}} PlanInput */

/** @typedef {PlanInput & {question:string}} ChatInput */

/** @typedef {{getAir:(lat:number, lon:number)=>Promise<Air>, geocode:(query:string)=>Promise<object[]>}} AirService */

/**
 * @typedef {object} AiService
 * @property {boolean} enabled
 * @property {(input:PlanInput)=>Promise<AiPlan>} generatePlan
 * @property {(input:ChatInput)=>Promise<string>} answer
 */

/** @typedef {{ok:true, value:T}|{ok:false, errors:string[]}} Validated @template T */

export {};
