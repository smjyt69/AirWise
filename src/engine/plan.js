import { PERIODS } from '../config/constants.js';
import { buildActions } from './actions.js';
import { assessRisk, pm25Multiple } from './risk.js';
import { findWindows } from './windows.js';

/**
 * Group action titles by part of the day for the rule-based fallback schedule.
 * @param {Array<{id:string, title:string, periods:string[]}>} actions
 * @returns {Array<{period:string, tips:string[]}>}
 */
export function buildSchedule(actions) {
  return PERIODS.map((period) => ({
    period,
    tips: actions.filter((a) => a.periods.includes(period)).map((a) => a.title),
  })).filter((slot) => slot.tips.length > 0);
}

/**
 * Deterministic plan: no LLM involved. Gemini only rewrites and explains this.
 * @param {{profile:object, air:{current:object, hourly:Array}}} input
 * @returns {{risk:object, windows:object, actions:Array, schedule:Array, pm25Multiple:number|null}}
 */
export function buildPlan({ profile, air }) {
  const { aqi, pm25 } = air.current;
  const risk = assessRisk(aqi, profile);
  const windows = findWindows(air.hourly);
  const actions = buildActions({
    profile,
    aqi,
    pm25,
    band: risk.band,
    effectiveLevel: risk.effectiveLevel,
    windows,
  });
  return { risk, windows, actions, schedule: buildSchedule(actions), pm25Multiple: pm25Multiple(pm25) };
}
