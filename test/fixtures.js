/** Shared test data. */

export const baseProfile = Object.freeze({
  household: { children: false, elderly: false, respiratory: false, pregnant: false },
  commute: 'metro',
  commuteKm: 10,
  homeType: 'apartment',
  hasPurifier: false,
  cookingFuel: 'lpg',
  budget: 'medium',
});

/** @param {object} overrides */
export function makeProfile(overrides = {}) {
  const { household, ...rest } = overrides;
  return { ...baseProfile, ...rest, household: { ...baseProfile.household, ...household } };
}

/**
 * 24 hourly points starting 09:00 on 2026-11-28 with a winter-smog shape:
 * dirty early/late, cleanest mid-afternoon.
 * @param {number} base AQI around midday
 */
export function makeHourly(base = 150) {
  return Array.from({ length: 24 }, (_, i) => {
    const hourOfDay = (9 + i) % 24;
    const date = 9 + i >= 24 ? '2026-11-29' : '2026-11-28';
    let aqi = base;
    if (hourOfDay >= 12 && hourOfDay <= 16) aqi = base - 50;
    if (hourOfDay >= 18 || hourOfDay <= 7) aqi = base + 60;
    return { time: `${date}T${String(hourOfDay).padStart(2, '0')}:00`, aqi, pm25: Math.round(aqi * 0.6) };
  });
}

/** @param {number} aqi */
export function makeAir(aqi = 180) {
  return {
    timezone: 'Asia/Kolkata',
    current: { time: '2026-11-28T09:00', aqi, pm25: 90, pm10: 160, no2: 40, o3: 30 },
    hourly: makeHourly(aqi),
  };
}
