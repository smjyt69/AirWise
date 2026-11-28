import {
  AIRING_MAX_AQI,
  EMISSION_FACTORS_KG_PER_KM as EF,
  MAX_ACTIONS,
  MIN_SHIFT_BENEFIT_PCT,
  ROUND_TRIPS_PER_DAY,
} from '../config/constants.js';
import { periodOfHour } from './windows.js';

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

const impact = (pm25ReductionPct, co2SavedKgPerDay, assumption) => ({ pm25ReductionPct, co2SavedKgPerDay, assumption });
const round1 = (n) => Math.round(n * 10) / 10;
const NO_NUMBER = 'No numeric estimate: the benefit depends too much on the household.';

function maskAction({ profile, aqi, band, effectiveLevel }) {
  if (effectiveLevel < 2) return null;
  const strict = effectiveLevel >= 3;
  const exposedCommute = ['walk', 'cycle', 'two-wheeler'].includes(profile.commute);
  const kids = profile.household.children ? ' Use a child-size N95 or KN95 for children; fit matters more than brand.' : '';
  return {
    id: 'mask',
    category: 'protection',
    title: strict ? 'Wear a well-fitted N95 mask outdoors' : 'Carry an N95 mask for busy roads',
    detail: `Cloth masks and dupattas barely stop fine dust. Check there are no gaps at the nose or chin.${kids}`,
    why: `AQI is ${aqi} (${band.label}). Fine PM2.5 particles reach deep into the lungs, and a fitted N95 blocks most of them.`,
    priority: (strict ? 90 : 55) + (exposedCommute ? 5 : 0),
    periods: ['morning', 'evening'],
    impact: impact(80, null, 'Assumes a properly fitted N95 worn the whole time outdoors; leakage around the edges is allowed for.'),
  };
}

function shiftAction({ aqi, band, effectiveLevel, windows }) {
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
    impact: impact(benefit, null, 'Compares the best two-hour daytime window with the average daytime forecast; assumes the forecast holds.'),
  };
}

function ventilationAction({ profile, band, windows }) {
  if (band.level < 2) return null;
  const canAir = windows.best && windows.best.avgAqi <= AIRING_MAX_AQI;
  const airing = canAir
    ? `Open windows for about 15 minutes around ${windows.best.label}, when the forecast is cleanest.`
    : 'The forecast has no clean window today, so keep windows closed.';
  const sealing = profile.homeType === 'independent' ? ' Independent houses leak more air, so seal gaps under doors.' : '';
  return {
    id: 'ventilation',
    category: 'indoor-air',
    title: 'Keep windows shut in polluted hours; air rooms only when it is cleaner',
    detail: `${airing}${sealing}`,
    why: 'Outdoor smog leaks indoors through open windows and gaps. Closing up in the dirty hours keeps more of it out.',
    priority: 72,
    periods: ['morning', 'night'],
    impact: impact(30, null, 'Assumes typical home leakage; closed windows cut indoor PM2.5 by roughly 30% compared with open ones.'),
  };
}

function purifierAction({ profile, band, effectiveLevel }) {
  if (effectiveLevel < 2) return null;
  const vulnerable = effectiveLevel > band.level;
  const base = vulnerable ? 78 : 70;
  if (profile.hasPurifier) {
    return {
      id: 'use-purifier',
      category: 'indoor-air',
      title: 'Run your purifier in the room where the family sleeps',
      detail: 'Keep the door closed, use auto or high mode, and check that the filter is not overdue for replacement.',
      why: 'A HEPA purifier removes fine particles from a closed room, and bedrooms are where you spend the most continuous hours.',
      priority: base + 5,
      periods: ['evening', 'night'],
      impact: impact(50, null, 'Assumes a HEPA purifier sized for the room, a closed door and a clean filter.'),
    };
  }
  const byBudget = {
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
      detail: 'Tape four MERV-13 furnace filters into a cube on a 20-inch box fan, filters facing outward. Place it in the main room.',
      pct: 45,
      note: 'Assumes four fresh MERV-13 filters on a box fan in a closed room; real results vary with fan speed and room size.',
    },
    low: {
      id: 'low-cost-seal',
      title: 'Seal gaps and keep one closed "clean room"',
      detail: 'Use draft strips on doors and windows, damp-mop daily, and have the family spend evenings in one closed room.',
      pct: 20,
      note: 'A rough low-cost estimate; sealing and damp-mopping help, but not as much as filtration.',
    },
  }[profile.budget];
  return {
    id: byBudget.id,
    category: 'indoor-air',
    title: byBudget.title,
    detail: byBudget.detail,
    why: 'Filtering or sealing the air in one room gives your family a clean place to rest while the smog is bad.',
    priority: base,
    periods: ['evening', 'night'],
    impact: impact(byBudget.pct, null, byBudget.note),
  };
}

function commuteAction({ profile, band }) {
  const { commute, commuteKm } = profile;
  const dailyKm = commuteKm * ROUND_TRIPS_PER_DAY;
  const co2To = (alt) => round1(Math.max(0, EF[commute] - EF[alt]) * dailyKm);
  const co2Note = (alt) => `Assumes ${commuteKm} km each way and rounded planning factors for ${commute} versus ${alt}; per day you switch.`;
  const base = { id: 'commute-swap', category: 'commute', periods: ['morning', 'evening'], priority: 60 };
  switch (commute) {
    case 'car':
      return { ...base, title: 'Swap two or three car days for metro, bus or a carpool',
        detail: 'Fewer cars on the road means less traffic smoke. Share rides with neighbours when metro is not an option.',
        why: 'Vehicles are a major source of city smog, and they also produce most of your commute CO2.',
        impact: impact(null, co2To('metro'), co2Note('metro')) };
    case 'two-wheeler':
      return { ...base, title: 'Ride with an N95 and visor, and take metro or bus on the worst days',
        detail: 'Riders breathe traffic fumes directly. A fitted N95 helps far more than a cloth mask.',
        why: 'On a two-wheeler you sit in the exhaust of the traffic around you.',
        impact: impact(null, co2To('metro'), co2Note('metro')) };
    case 'walk':
    case 'cycle':
      return { ...base, priority: band.level >= 3 ? 75 : 45,
        title: band.level >= 3 ? 'Take quieter lanes and avoid peak traffic hours' : 'Walk or cycle on side streets away from main roads',
        detail: 'Stay two or three streets off busy junctions, and do hard exercise indoors when AQI is above 200.',
        why: 'Pollution is highest next to heavy traffic and drops quickly a short distance away.',
        impact: impact(null, 0, NO_NUMBER) };
    case 'wfh':
      return { ...base, priority: 35, title: 'Working from home is your lowest-exposure option today',
        detail: 'Keep windows closed in the dirty hours and run a purifier or fan filter where you work.',
        why: 'Staying in cuts both your outdoor exposure and commute emissions.',
        impact: impact(null, 0, NO_NUMBER) };
    default:
      return { ...base, priority: 40, title: 'Bus or metro is a good low-emission choice; cover your nose on platforms',
        detail: 'Wear an N95 on crowded platforms and walk the last stretch on quieter lanes.',
        why: 'Shared transport has far lower emissions per person than cars, but platforms and roads can still be smoggy.',
        impact: impact(null, 0, NO_NUMBER) };
  }
}

function cookingAction({ profile, band }) {
  if (profile.cookingFuel === 'biomass') {
    return {
      id: 'clean-fuel', category: 'indoor-air', periods: ['morning', 'evening'], priority: 85,
      title: 'Move cooking to LPG, piped gas or induction if you can',
      detail: 'If you must burn wood or dung cakes, cook outside or under a chimney with the kitchen door closed to the living area.',
      why: 'Burning biomass indoors fills the home with fine smoke, on top of the smog outside.',
      impact: impact(60, null, 'Assumes about 60% less cooking-related indoor PM2.5 after switching; real results vary.'),
    };
  }
  if (['lpg', 'png'].includes(profile.cookingFuel) && band.level >= 1) {
    return {
      id: 'cooking-vent', category: 'indoor-air', periods: ['morning', 'evening'], priority: 50,
      title: 'Run the chimney or exhaust fan while cooking and 10 minutes after',
      detail: 'Do high-heat frying when the outdoor air is cleaner, so you can vent the kitchen without letting in smog.',
      why: 'Gas flames and frying add particles and NO2 to indoor air, and venting takes them out.',
      impact: impact(25, null, 'Assumes an extractor that vents outdoors; a recirculating hood helps less.'),
    };
  }
  return null;
}

function childrenAction({ profile, band }) {
  if (!profile.household.children || band.level < 2) return null;
  return {
    id: 'kids-play', category: 'family', periods: ['afternoon', 'evening'], priority: 88,
    title: band.level >= 3 ? 'Keep children indoors for sports and hard play' : 'Limit strenuous outdoor play and ask about school sports',
    detail: 'Short outdoor breaks in the cleanest window are fine. Try indoor games, skipping, or stretching at home instead.',
    why: 'Children breathe faster and take in more polluted air for their body size, and their lungs are still growing.',
    impact: impact(null, null, NO_NUMBER),
  };
}

function elderlyAction({ profile, band, windows }) {
  if (!profile.household.elderly || band.level < 1) return null;
  const avoid = windows.worst ? ` Avoid being outside around ${windows.worst.label}.` : '';
  return {
    id: 'elderly-care', category: 'family', periods: ['morning', 'evening'], priority: 85,
    title: 'Swap long outdoor walks for gentle indoor exercise',
    detail: `Do light stretching, yoga or a corridor walk indoors.${avoid} Keep regular medicines within reach.`,
    why: 'Older lungs and hearts are more sensitive to fine particles, and smog often peaks early and late in winter.',
    impact: impact(null, null, NO_NUMBER),
  };
}

function respiratoryAction({ profile, band }) {
  if (!profile.household.respiratory || band.level < 1) return null;
  return {
    id: 'respiratory-plan', category: 'family', periods: ['morning', 'night'], priority: 92,
    title: 'Keep reliever medicine within reach and follow your doctor\'s plan',
    detail: 'Carry your inhaler when you go out. If breathing worsens, contact your doctor or a clinic rather than waiting. AirWise cannot diagnose.',
    why: 'Smog can trigger asthma and other lung symptoms, so being prepared matters more on bad days.',
    impact: impact(null, null, NO_NUMBER),
  };
}

function pregnancyAction({ profile, band }) {
  if (!profile.household.pregnant || band.level < 2) return null;
  return {
    id: 'pregnancy-care', category: 'family', periods: ['morning', 'evening'], priority: 84,
    title: 'Limit time outside and wear an N95 when you go out',
    detail: 'Plan errands for the cleanest window, and mention any new breathlessness or dizziness to your doctor.',
    why: 'Fine particles can affect both the mother and the baby, so cutting exposure on bad days is worth the effort.',
    impact: impact(null, null, NO_NUMBER),
  };
}

function sourcesAction({ band }) {
  if (band.level < 1) return null;
  return {
    id: 'no-indoor-sources', category: 'indoor-air', periods: ['evening'], priority: 40,
    title: 'Skip incense, mosquito coils and dry sweeping; damp-mop instead',
    detail: 'Never burn leaves or rubbish, and avoid crackers. Damp-mop or wipe surfaces so dust is not lifted again.',
    why: 'Smoke and stirred-up dust add particles to indoor air that the home then has to clear.',
    impact: impact(null, null, NO_NUMBER),
  };
}

function plantsAction({ band }) {
  if (band.level < 2) return null;
  return {
    id: 'plants-myth', category: 'myth-check', periods: ['afternoon'], priority: 20,
    title: 'Myth check: houseplants will not clear smog',
    detail: 'You would need a very large number of plants to match a purifier. Spend on sealing gaps or a filter instead.',
    why: 'Studies of indoor plants find their effect on air cleaning is tiny compared with ventilation control or filtration.',
    impact: impact(null, null, NO_NUMBER),
  };
}

const BUILDERS = [
  maskAction, shiftAction, ventilationAction, purifierAction, commuteAction, cookingAction,
  childrenAction, elderlyAction, respiratoryAction, pregnancyAction, sourcesAction, plantsAction,
];

/**
 * Build the ranked action list for a household and the current air.
 * @param {{profile:object, aqi:number, pm25:number|null, band:object, effectiveLevel:number, windows:object}} ctx
 * @returns {Action[]}
 */
export function buildActions(ctx) {
  return BUILDERS.map((build) => build(ctx))
    .filter(Boolean)
    .sort((a, b) => b.priority - a.priority)
    .slice(0, MAX_ACTIONS);
}
