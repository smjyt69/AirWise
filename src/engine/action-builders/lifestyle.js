import { EMISSION_FACTORS_KG_PER_KM as EF, ROUND_TRIPS_PER_DAY } from '../../config/constants.js';
import { impact, NO_NUMBER, round1 } from './shared.js';

/** Commute and cooking actions. */

const WFH_ADVICE = {
  priority: 35,
  title: 'Working from home is your lowest-exposure option today',
  detail: 'Keep windows closed in the dirty hours and run a purifier or fan filter where you work.',
  why: 'Staying in cuts both your outdoor exposure and commute emissions.',
  impact: impact(null, 0, NO_NUMBER),
};

const TRANSIT_ADVICE = {
  priority: 40,
  title: 'Bus or metro is a good low-emission choice; cover your nose on platforms',
  detail: 'Wear an N95 on crowded platforms and walk the last stretch on quieter lanes.',
  why: 'Shared transport has far lower emissions per person than cars, but platforms and roads can still be smoggy.',
  impact: impact(null, 0, NO_NUMBER),
};

/** Car and two-wheeler: the advice carries a CO2 estimate for switching to the metro. */
function motorisedAdvice({ commute, commuteKm }) {
  const dailyKm = commuteKm * ROUND_TRIPS_PER_DAY;
  const co2Saved = round1(Math.max(0, EF[commute] - EF.metro) * dailyKm);
  const note = `Assumes ${commuteKm} km each way and rounded planning factors for ${commute} versus metro; per day you switch.`;
  const swapImpact = impact(null, co2Saved, note);
  if (commute === 'car') {
    return {
      title: 'Swap two or three car days for metro, bus or a carpool',
      detail:
        'Fewer cars on the road means less traffic smoke. Share rides with neighbours when metro is not an option.',
      why: 'Vehicles are a major source of city smog, and they also produce most of your commute CO2.',
      impact: swapImpact,
    };
  }
  return {
    title: 'Ride with an N95 and visor, and take metro or bus on the worst days',
    detail: 'Riders breathe traffic fumes directly. A fitted N95 helps far more than a cloth mask.',
    why: 'On a two-wheeler you sit in the exhaust of the traffic around you.',
    impact: swapImpact,
  };
}

/** Walking and cycling: more important when the air is bad, because riders breathe hard near traffic. */
function activeAdvice(band) {
  const severe = band.level >= 3;
  return {
    priority: severe ? 75 : 45,
    title: severe
      ? 'Take quieter lanes and avoid peak traffic hours'
      : 'Walk or cycle on side streets away from main roads',
    detail: 'Stay two or three streets off busy junctions, and do hard exercise indoors when AQI is above 200.',
    why: 'Pollution is highest next to heavy traffic and drops quickly a short distance away.',
    impact: impact(null, 0, NO_NUMBER),
  };
}

function commuteAdvice(profile, band) {
  switch (profile.commute) {
    case 'car':
    case 'two-wheeler':
      return motorisedAdvice(profile);
    case 'walk':
    case 'cycle':
      return activeAdvice(band);
    case 'wfh':
      return WFH_ADVICE;
    default:
      return TRANSIT_ADVICE;
  }
}

export function commuteAction({ profile, band }) {
  const base = { id: 'commute-swap', category: 'commute', periods: ['morning', 'evening'], priority: 60 };
  return { ...base, ...commuteAdvice(profile, band) };
}

export function cookingAction({ profile, band }) {
  if (profile.cookingFuel === 'biomass') {
    return {
      id: 'clean-fuel',
      category: 'indoor-air',
      periods: ['morning', 'evening'],
      priority: 85,
      title: 'Move cooking to LPG, piped gas or induction if you can',
      detail:
        'If you must burn wood or dung cakes, cook outside or under a chimney with the kitchen door closed to the living area.',
      why: 'Burning biomass indoors fills the home with fine smoke, on top of the smog outside.',
      impact: impact(
        60,
        null,
        'Assumes about 60% less cooking-related indoor PM2.5 after switching; real results vary.',
      ),
    };
  }
  if (['lpg', 'png'].includes(profile.cookingFuel) && band.level >= 1) {
    return {
      id: 'cooking-vent',
      category: 'indoor-air',
      periods: ['morning', 'evening'],
      priority: 50,
      title: 'Run the chimney or exhaust fan while cooking and 10 minutes after',
      detail:
        'Do high-heat frying when the outdoor air is cleaner, so you can vent the kitchen without letting in smog.',
      why: 'Gas flames and frying add particles and NO2 to indoor air, and venting takes them out.',
      impact: impact(25, null, 'Assumes an extractor that vents outdoors; a recirculating hood helps less.'),
    };
  }
  return null;
}
