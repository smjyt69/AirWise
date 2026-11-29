/**
 * Reading the household form into a profile object, and filling it back in
 * from a saved one. Both take `form.elements`, so they are easy to test.
 */

const HOUSEHOLD_KEYS = ['children', 'elderly', 'respiratory', 'pregnant'];
const CHOICE_KEYS = ['commute', 'homeType', 'cookingFuel', 'budget'];
const DEFAULT_COMMUTE_KM = 10;
const MAX_SAVED_NAME_CHARS = 80;

/**
 * @param {import('./types.js').FormFields} elements
 * @returns {{household:Record<string,boolean>, commute:string, commuteKm:number, homeType:string, hasPurifier:boolean, cookingFuel:string, budget:string}}
 */
export function readProfile(elements) {
  return {
    household: Object.fromEntries(HOUSEHOLD_KEYS.map((key) => [key, elements[key].checked])),
    commute: elements.commute.value,
    commuteKm: Number(elements.commuteKm.value),
    homeType: elements.homeType.value,
    hasPurifier: elements.hasPurifier.checked,
    cookingFuel: elements.cookingFuel.value,
    budget: elements.budget.value,
  };
}

/**
 * Fill the form from a previously saved profile. Unknown or missing values are skipped.
 * @param {import('./types.js').FormFields} elements
 * @param {{household?:Record<string,boolean>, commute?:string, commuteKm?:number, homeType?:string, hasPurifier?:boolean, cookingFuel?:string, budget?:string}} profile
 */
export function applyProfile(elements, profile) {
  for (const key of HOUSEHOLD_KEYS) elements[key].checked = Boolean(profile.household?.[key]);
  for (const key of CHOICE_KEYS) if (profile[key]) elements[key].value = profile[key];
  elements.commuteKm.value = Number.isFinite(profile.commuteKm) ? profile.commuteKm : DEFAULT_COMMUTE_KM;
  elements.hasPurifier.checked = Boolean(profile.hasPurifier);
}

/**
 * Accept a saved location only if its coordinates are real numbers.
 * @param {{name?:unknown, lat?:unknown, lon?:unknown}|null|undefined} saved
 * @returns {import('./types.js').Place|null}
 */
export function validSavedLocation(saved) {
  const { name, lat, lon } = saved ?? {};
  if (typeof lat !== 'number' || !Number.isFinite(lat) || typeof lon !== 'number' || !Number.isFinite(lon)) return null;
  return { name: String(name).slice(0, MAX_SAVED_NAME_CHARS), lat, lon };
}
