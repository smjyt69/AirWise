import { CACHE, UPSTREAM_TIMEOUT_MS } from '../config/constants.js';
import { HttpError } from '../errors.js';

const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const AIR_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const FORECAST_HOURS = 24;
const COORD_DECIMALS = 2; // about 1 km: good enough for air quality, and caches well

const num = (v) => (Number.isFinite(v) ? v : null);
const roundCoord = (n) => Number(n.toFixed(COORD_DECIMALS));

/**
 * @param {typeof fetch} fetchImpl
 * @param {string|URL} url
 * @param {number} timeoutMs
 */
async function getJson(fetchImpl, url, timeoutMs) {
  let response;
  try {
    response = await fetchImpl(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { accept: 'application/json' },
    });
  } catch {
    throw new HttpError(502, 'air_unavailable', 'The air quality service is not reachable right now.');
  }
  if (!response.ok) throw new HttpError(502, 'air_unavailable', 'The air quality service returned an error.');
  try {
    return await response.json();
  } catch {
    throw new HttpError(502, 'air_unavailable', 'The air quality service sent an unreadable reply.');
  }
}

/** Slice the hourly series so it starts at the current hour and covers the forecast window. */
function forecastFrom(hourly, currentTime) {
  const times = hourly?.time ?? [];
  const aqis = hourly?.us_aqi ?? [];
  const pm25s = hourly?.pm2_5 ?? [];
  const nowHour = `${String(currentTime).slice(0, 13)}:00`;
  const start = Math.max(
    0,
    times.findIndex((t) => t >= nowHour),
  );
  return times
    .slice(start, start + FORECAST_HOURS)
    .map((time, i) => ({ time, aqi: num(aqis[start + i]), pm25: num(pm25s[start + i]) }));
}

/**
 * Turn the raw Open-Meteo reply into the small shape the engine uses.
 * Exported for testing.
 * @param {any} raw Open-Meteo's air-quality reply
 * @returns {import('../types.js').Air}
 */
export function normaliseAir(raw) {
  const current = raw?.current;
  if (!current || !Number.isFinite(current.us_aqi)) {
    throw new HttpError(502, 'air_no_data', 'No air quality data is available for this location yet.');
  }
  const hourly = forecastFrom(raw.hourly, current.time);
  return {
    timezone: raw.timezone ?? 'auto',
    current: {
      time: current.time,
      aqi: Math.round(current.us_aqi),
      pm25: num(current.pm2_5),
      pm10: num(current.pm10),
      no2: num(current.nitrogen_dioxide),
      o3: num(current.ozone),
    },
    hourly,
  };
}

/**
 * Air quality and geocoding via Open-Meteo (no API key needed).
 * @param {{fetchImpl?:typeof fetch, cache:import('./cache.js').TtlCache}} deps
 */
export function createAirService({ fetchImpl = fetch, cache }) {
  return {
    /**
     * @param {string} query
     * @returns {Promise<Array<{name:string, region:string, country:string, lat:number, lon:number}>>}
     */
    geocode(query) {
      const key = `geo:${query.toLowerCase()}`;
      return cache.remember(key, CACHE.geocodeTtlMs, async () => {
        const url = new URL(GEOCODE_URL);
        url.search = new URLSearchParams({ name: query, count: '5', language: 'en', format: 'json' }).toString();
        const raw = await getJson(fetchImpl, url, UPSTREAM_TIMEOUT_MS.air);
        return (raw.results ?? []).map((r) => ({
          name: String(r.name),
          region: String(r.admin1 ?? ''),
          country: String(r.country ?? ''),
          lat: r.latitude,
          lon: r.longitude,
        }));
      });
    },

    /**
     * @param {number} lat
     * @param {number} lon
     */
    getAir(lat, lon) {
      const la = roundCoord(lat);
      const lo = roundCoord(lon);
      return cache.remember(`air:${la},${lo}`, CACHE.airTtlMs, async () => {
        const url = new URL(AIR_URL);
        url.search = new URLSearchParams({
          latitude: String(la),
          longitude: String(lo),
          current: 'us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone',
          hourly: 'us_aqi,pm2_5',
          forecast_days: '2',
          timezone: 'auto',
        }).toString();
        return normaliseAir(await getJson(fetchImpl, url, UPSTREAM_TIMEOUT_MS.air));
      });
    },
  };
}
