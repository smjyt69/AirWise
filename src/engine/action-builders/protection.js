import { AIRING_MAX_AQI, MIN_SHIFT_BENEFIT_PCT } from '../../config/constants.js';
import { periodOfHour } from '../windows.js';
import { impact, NO_NUMBER } from './shared.js';

/** Protection, timing and indoor-air actions. */

export function maskAction({ profile, aqi, band, effectiveLevel }) {
  if (effectiveLevel < 2) return null;
  const strict = effectiveLevel >= 3;
  const exposedCommute = ['walk', 'cycle', 'two-wheeler'].includes(profile.commute);
  const kids = profile.household.children
    ? ' Use a child-size N95 or KN95 for children; fit matters more than brand.'
    : '';
  return {
    id: 'mask',
    category: 'protection',
    title: strict ? 'Wear a well-fitted N95 mask outdoors' : 'Carry an N95 mask for busy roads',
    detail: `Cloth masks and dupattas barely stop fine dust. Check there are no gaps at the nose or chin.${kids}`,
    why: `AQI is ${aqi} (${band.label}). Fine PM2.5 particles reach deep into the lungs, and a fitted N95 blocks most of them.`,
    priority: (strict ? 90 : 55) + (exposedCommute ? 5 : 0),
    periods: ['morning', 'evening'],
    impact: impact(
      80,
      null,
      'Assumes a properly fitted N95 worn the whole time outdoors; leakage around the edges is allowed for.',
    ),
  };
}

export function shiftAction({ aqi, band, effectiveLevel, windows }) {
  if (band.level < 1 || !windows.best || !windows.dayAvg) return null;
  const benefit = Math.round(((windows.dayAvg - windows.best.avgAqi) / windows.dayAvg) * 100);
  if (benefit < MIN_SHIFT_BENEFIT_PCT) return null;
  return {
    id: 'shift-outdoor',
    category: 'timing',
    title: `Do outdoor errands and exercise around ${windows.best.label}`,
    detail: `That is the cleanest daytime window in the forecast (AQI about ${windows.best.avgAqi}). Avoid ${windows.worst ? windows.worst.label : 'the dirtiest hours'}.`,
    why: `Air changes hour by hour. Around ${windows.best.label} the AQI is about ${windows.best.avgAqi}, compared with a daytime average of ${windows.dayAvg} (now ${aqi}).`,
    priority: effectiveLevel >= 2 ? 80 : 50,
    periods: [periodOfHour(windows.best.startHour)],
    impact: impact(
      benefit,
      null,
      'Compares the best two-hour daytime window with the average daytime forecast; assumes the forecast holds.',
    ),
  };
}

export function ventilationAction({ profile, band, windows }) {
  if (band.level < 2) return null;
  const canAir = windows.best && windows.best.avgAqi <= AIRING_MAX_AQI;
  const airing = canAir
    ? `Open windows for about 15 minutes around ${windows.best.label}, when the forecast is cleanest.`
    : 'The forecast has no clean window today, so keep windows closed.';
  const sealing =
    profile.homeType === 'independent' ? ' Independent houses leak more air, so seal gaps under doors.' : '';
  return {
    id: 'ventilation',
    category: 'indoor-air',
    title: 'Keep windows shut in polluted hours; air rooms only when it is cleaner',
    detail: `${airing}${sealing}`,
    why: 'Outdoor smog leaks indoors through open windows and gaps. Closing up in the dirty hours keeps more of it out.',
    priority: 72,
    periods: ['morning', 'night'],
    impact: impact(
      30,
      null,
      'Assumes typical home leakage; closed windows cut indoor PM2.5 by roughly 30% compared with open ones.',
    ),
  };
}

const PURIFIER_BY_BUDGET = Object.freeze({
  high: {
    id: 'buy-purifier',
    title: 'Buy a HEPA purifier rated for your bedroom size',
    detail: 'Pick one whose rated room size covers your bedroom and whose filters you can keep buying.',
    pct: 50,
    note: 'Assumes a HEPA purifier sized for the room, a closed door and a clean filter.',
  },
  medium: {
    id: 'diy-purifier',
    title: 'Build a box-fan air filter (Corsi-Rosenthal box)',
    detail:
      'Tape four MERV-13 furnace filters into a cube on a 20-inch box fan, filters facing outward. Place it in the main room.',
    pct: 45,
    note: 'Assumes four fresh MERV-13 filters on a box fan in a closed room; real results vary with fan speed and room size.',
  },
  low: {
    id: 'low-cost-seal',
    title: 'Seal gaps and keep one closed "clean room"',
    detail:
      'Use draft strips on doors and windows, damp-mop daily, and have the family spend evenings in one closed room.',
    pct: 20,
    note: 'A rough low-cost estimate; sealing and damp-mopping help, but not as much as filtration.',
  },
});

function ownedPurifierAction(priority) {
  return {
    id: 'use-purifier',
    category: 'indoor-air',
    title: 'Run your purifier in the room where the family sleeps',
    detail: 'Keep the door closed, use auto or high mode, and check that the filter is not overdue for replacement.',
    why: 'A HEPA purifier removes fine particles from a closed room, and bedrooms are where you spend the most continuous hours.',
    priority,
    periods: ['evening', 'night'],
    impact: impact(50, null, 'Assumes a HEPA purifier sized for the room, a closed door and a clean filter.'),
  };
}

function budgetPurifierAction(budget, priority) {
  const option = PURIFIER_BY_BUDGET[budget];
  return {
    id: option.id,
    category: 'indoor-air',
    title: option.title,
    detail: option.detail,
    why: 'Filtering or sealing the air in one room gives your family a clean place to rest while the smog is bad.',
    priority,
    periods: ['evening', 'night'],
    impact: impact(option.pct, null, option.note),
  };
}

export function purifierAction({ profile, band, effectiveLevel }) {
  if (effectiveLevel < 2) return null;
  const priority = effectiveLevel > band.level ? 78 : 70;
  return profile.hasPurifier ? ownedPurifierAction(priority + 5) : budgetPurifierAction(profile.budget, priority);
}

export function sourcesAction({ band }) {
  if (band.level < 1) return null;
  return {
    id: 'no-indoor-sources',
    category: 'indoor-air',
    periods: ['evening'],
    priority: 40,
    title: 'Skip incense, mosquito coils and dry sweeping; damp-mop instead',
    detail: 'Never burn leaves or rubbish, and avoid crackers. Damp-mop or wipe surfaces so dust is not lifted again.',
    why: 'Smoke and stirred-up dust add particles to indoor air that the home then has to clear.',
    impact: impact(null, null, NO_NUMBER),
  };
}

export function plantsAction({ band }) {
  if (band.level < 2) return null;
  return {
    id: 'plants-myth',
    category: 'myth-check',
    periods: ['afternoon'],
    priority: 20,
    title: 'Myth check: houseplants will not clear smog',
    detail:
      'You would need a very large number of plants to match a purifier. Spend on sealing gaps or a filter instead.',
    why: 'Studies of indoor plants find their effect on air cleaning is tiny compared with ventilation control or filtration.',
    impact: impact(null, null, NO_NUMBER),
  };
}
