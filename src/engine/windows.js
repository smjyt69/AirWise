import { DAYTIME } from '../config/constants.js';

/**
 * @typedef {{time:string, aqi:number|null}} HourPoint  time is local "YYYY-MM-DDTHH:00"
 */

/**
 * "13" -> "1 pm".
 * @param {number} hour 0-23
 * @returns {string}
 */
export function formatHour(hour) {
  const h = ((hour % 24) + 24) % 24;
  const suffix = h < 12 ? 'am' : 'pm';
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return `${twelve} ${suffix}`;
}

/**
 * @param {number} startHour
 * @param {boolean} tomorrow
 * @returns {string}
 */
function labelWindow(startHour, tomorrow) {
  const text = `${formatHour(startHour)} to ${formatHour(startHour + DAYTIME.windowHours)}`;
  return tomorrow ? `tomorrow ${text}` : text;
}

/**
 * Slide a two-hour window over consecutive hours.
 * @param {Array<{hour:number, aqi:number, date:string}>} points
 * @param {string} firstDate
 */
function buildPairs(points, firstDate) {
  const pairs = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if ((a.hour + 1) % 24 !== b.hour) continue;
    pairs.push({
      startHour: a.hour,
      endHour: (a.hour + DAYTIME.windowHours) % 24,
      avgAqi: Math.round((a.aqi + b.aqi) / 2),
      label: labelWindow(a.hour, a.date !== firstDate),
    });
  }
  return pairs;
}

const isDaytimePair = (p) => p.startHour >= DAYTIME.startHour && p.startHour + DAYTIME.windowHours <= DAYTIME.endHour;

/**
 * Pick the cleanest daytime window (for outdoor time and airing rooms) and the
 * dirtiest window (to avoid) from the next 24 hourly values.
 * @param {HourPoint[]} hourly
 * @returns {{best:object|null, worst:object|null, dayAvg:number|null}}
 */
export function findWindows(hourly) {
  const points = hourly
    .filter((h) => Number.isFinite(h.aqi) && typeof h.time === 'string')
    .map((h) => ({ hour: Number(h.time.slice(11, 13)), aqi: h.aqi, date: h.time.slice(0, 10) }));
  if (points.length < 2) return { best: null, worst: null, dayAvg: null };

  const firstDate = points[0].date;
  const pairs = buildPairs(points, firstDate);
  const todayDaytime = pairs.filter((p) => isDaytimePair(p) && p.label.startsWith('tomorrow') === false);
  const daytime = todayDaytime.length ? todayDaytime : pairs.filter(isDaytimePair);

  const best = daytime.reduce((min, p) => (min === null || p.avgAqi < min.avgAqi ? p : min), null);
  const worst = pairs.reduce((max, p) => (max === null || p.avgAqi > max.avgAqi ? p : max), null);
  const dayAvg = daytime.length ? Math.round(daytime.reduce((sum, p) => sum + p.avgAqi, 0) / daytime.length) : null;
  return { best, worst, dayAvg };
}

/**
 * Which part of the day a start hour falls in.
 * @param {number} hour
 * @returns {'morning'|'afternoon'|'evening'|'night'}
 */
export function periodOfHour(hour) {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}
