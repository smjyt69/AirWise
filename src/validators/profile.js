import {
  BUDGETS,
  COMMUTE_MODES,
  COOKING_FUELS,
  DEFAULT_COMMUTE_KM,
  HOME_TYPES,
  LIMITS,
  MAX_COMMUTE_KM,
} from '../config/constants.js';

const HOUSEHOLD_KEYS = ['children', 'elderly', 'respiratory', 'pregnant'];
const CONTROL_AND_MARKUP = /[\p{Cc}<>]/gu; // control characters and angle brackets

/**
 * Remove control characters and angle brackets, collapse whitespace, trim, truncate.
 * @param {unknown} text
 * @param {number} maxChars
 * @returns {string}
 */
export function cleanText(text, maxChars) {
  if (typeof text !== 'string') return '';
  return text.replace(CONTROL_AND_MARKUP, ' ').replace(/\s+/g, ' ').trim().slice(0, maxChars);
}

/** @param {unknown} v @returns {v is Record<string, any>} */
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function pickEnum(value, allowed, field, errors) {
  if (!allowed.includes(value)) errors.push(`${field} must be one of: ${allowed.join(', ')}`);
  return value;
}

function pickBoolean(value, field, errors, fallback = false) {
  if (value === undefined) return fallback;
  if (typeof value !== 'boolean') errors.push(`${field} must be true or false`);
  return value === true;
}

/**
 * Validate and normalise a household profile. Unknown keys are dropped.
 * @param {unknown} input
 * @returns {import('../types.js').Validated<import('../types.js').Profile>}
 */
export function validateProfile(input) {
  if (!isPlainObject(input)) return { ok: false, errors: ['profile must be an object'] };
  const errors = [];
  const rawHousehold = isPlainObject(input.household) ? input.household : {};
  const household = /** @type {import('../types.js').Household} */ (
    Object.fromEntries(HOUSEHOLD_KEYS.map((key) => [key, pickBoolean(rawHousehold[key], `household.${key}`, errors)]))
  );

  const km = input.commuteKm === undefined ? DEFAULT_COMMUTE_KM : input.commuteKm;
  if (!Number.isFinite(km) || km < 0 || km > MAX_COMMUTE_KM) {
    errors.push(`commuteKm must be a number from 0 to ${MAX_COMMUTE_KM}`);
  }

  const value = {
    household,
    commute: pickEnum(input.commute, COMMUTE_MODES, 'commute', errors),
    commuteKm: Number.isFinite(km) ? Math.round(km * 10) / 10 : DEFAULT_COMMUTE_KM,
    homeType: pickEnum(input.homeType, HOME_TYPES, 'homeType', errors),
    hasPurifier: pickBoolean(input.hasPurifier, 'hasPurifier', errors),
    cookingFuel: pickEnum(input.cookingFuel, COOKING_FUELS, 'cookingFuel', errors),
    budget: pickEnum(input.budget, BUDGETS, 'budget', errors),
  };
  return errors.length ? { ok: false, errors } : { ok: true, value };
}

/**
 * Validate a chosen location (from geocoding or the browser).
 * @param {unknown} input
 * @returns {{ok:true, value:{name:string, lat:number, lon:number}}|{ok:false, errors:string[]}}
 */
export function validateLocation(input) {
  if (!isPlainObject(input)) return { ok: false, errors: ['location must be an object'] };
  const errors = [];
  const { lat, lon } = input;
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) errors.push('location.lat must be between -90 and 90');
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) errors.push('location.lon must be between -180 and 180');
  const name = cleanText(input.name, LIMITS.locationNameChars) || 'Your location';
  return errors.length ? { ok: false, errors } : { ok: true, value: { name, lat, lon } };
}

/**
 * Validate a free-text question for the chat endpoint.
 * @param {unknown} input
 * @returns {{ok:true, value:string}|{ok:false, errors:string[]}}
 */
export function validateQuestion(input) {
  if (typeof input !== 'string') return { ok: false, errors: ['question must be text'] };
  if (input.length > LIMITS.questionChars * 3) return { ok: false, errors: ['question is too long'] };
  const value = cleanText(input, LIMITS.questionChars);
  return value.length < 3 ? { ok: false, errors: ['question is too short'] } : { ok: true, value };
}

/**
 * Validate a city search term for geocoding.
 * @param {unknown} input
 * @returns {{ok:true, value:string}|{ok:false, errors:string[]}}
 */
export function validateCityQuery(input) {
  const value = cleanText(input, LIMITS.cityChars);
  return value.length < 2 ? { ok: false, errors: ['city must be at least 2 characters'] } : { ok: true, value };
}
