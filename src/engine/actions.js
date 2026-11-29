import { MAX_ACTIONS } from '../config/constants.js';
import { childrenAction, elderlyAction, pregnancyAction, respiratoryAction } from './action-builders/family.js';
import { commuteAction, cookingAction } from './action-builders/lifestyle.js';
import {
  maskAction,
  plantsAction,
  purifierAction,
  shiftAction,
  sourcesAction,
  ventilationAction,
} from './action-builders/protection.js';

const BUILDERS = [
  maskAction,
  shiftAction,
  ventilationAction,
  purifierAction,
  commuteAction,
  cookingAction,
  childrenAction,
  elderlyAction,
  respiratoryAction,
  pregnancyAction,
  sourcesAction,
  plantsAction,
];

/**
 * Build the ranked action list for a household and the current air.
 * @param {{profile:import('../types.js').Profile, aqi:number, pm25:number|null, band:import('../types.js').Band, effectiveLevel:number, windows:import('../types.js').Windows}} ctx
 * @returns {import('./action-builders/shared.js').Action[]}
 */
export function buildActions(ctx) {
  return BUILDERS.map((build) => build(ctx))
    .filter(Boolean)
    .sort((a, b) => b.priority - a.priority)
    .slice(0, MAX_ACTIONS);
}
