import { AQI_BANDS, MAX_LEVEL, RISK_LABELS, WHO_PM25_24H_GUIDELINE } from '../config/constants.js';

/**
 * @typedef {{children:boolean, elderly:boolean, respiratory:boolean, pregnant:boolean}} Household
 */

/**
 * Find the AQI band for a US AQI value.
 * @param {number} aqi
 * @returns {{id:string, label:string, level:number}}
 */
export function getBand(aqi) {
  if (!Number.isFinite(aqi) || aqi < 0) {
    throw new RangeError('AQI must be a non-negative number');
  }
  const { id, label, level } = AQI_BANDS.find((band) => aqi <= band.max);
  return { id, label, level };
}

/**
 * @param {Household} household
 * @returns {string[]} names of the sensitive groups present
 */
export function getVulnerabilities(household) {
  return ['children', 'elderly', 'respiratory', 'pregnant'].filter((key) => household[key]);
}

/**
 * Raise the effective level for sensitive households: one step for any
 * sensitive member, and one more for respiratory conditions once air is already
 * unhealthy for sensitive groups.
 * @param {number} bandLevel
 * @param {Household} household
 * @returns {number}
 */
function sensitivityBump(bandLevel, household) {
  const sensitive = getVulnerabilities(household).length > 0 ? 1 : 0;
  const respiratoryExtra = household.respiratory && bandLevel >= 2 ? 1 : 0;
  return sensitive + respiratoryExtra;
}

/**
 * @param {number} aqi
 * @param {{household: Household}} profile
 * @returns {{aqi:number, band:object, effectiveLevel:number, risk:string, vulnerabilities:string[], explanation:string}}
 */
export function assessRisk(aqi, profile) {
  const band = getBand(aqi);
  const vulnerabilities = getVulnerabilities(profile.household);
  const effectiveLevel = Math.min(MAX_LEVEL, band.level + sensitivityBump(band.level, profile.household));
  const risk = RISK_LABELS[effectiveLevel];
  const who = vulnerabilities.length
    ? ` Your household includes ${vulnerabilities.join(', ')}, so we plan for a higher risk.`
    : '';
  return {
    aqi,
    band,
    effectiveLevel,
    risk,
    vulnerabilities,
    explanation: `AQI ${aqi} is ${band.label.toLowerCase()}; your household risk is ${risk}.${who}`,
  };
}

/**
 * How many times the WHO 24-hour PM2.5 guideline the current reading is.
 * @param {number|null} pm25 ug/m3
 * @returns {number|null}
 */
export function pm25Multiple(pm25) {
  if (!Number.isFinite(pm25)) return null;
  return Math.round((pm25 / WHO_PM25_24H_GUIDELINE) * 10) / 10;
}
