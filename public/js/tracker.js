import { combineReductions, sumCo2 } from './impact.js';

/**
 * Weekly impact tracker. Pure functions over a plain state object; the storage
 * object is passed in so tests (and private-mode browsers) cannot break it.
 */

const STORAGE_KEY = 'airwise.tracker.v1';
const WINDOW_DAYS = 7;
const KEEP_DAYS = 30;
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
const ACTION_ID = /^[a-z0-9-]{1,40}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

const emptyState = () => ({ days: {} });
const finiteOrNull = (v) => (Number.isFinite(v) ? v : null);

/**
 * Local calendar date as YYYY-MM-DD.
 * @param {Date} [date]
 */
export function dateKey(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Keep only well-formed entries of one day, or null if the day is not an object. */
function cleanDay(actions) {
  if (typeof actions !== 'object' || actions === null) return null;
  const day = {};
  for (const [id, value] of Object.entries(actions)) {
    if (ACTION_ID.test(id)) day[id] = { pm: finiteOrNull(value?.pm), co2: finiteOrNull(value?.co2) };
  }
  return day;
}

/**
 * Rebuild state from stored JSON, keeping only well-formed entries.
 * @param {Storage|{getItem:Function}} storage
 */
export function loadState(storage) {
  try {
    const parsed = JSON.parse(storage.getItem(STORAGE_KEY));
    const state = emptyState();
    for (const [day, actions] of Object.entries(parsed?.days ?? {})) {
      const clean = DAY_KEY.test(day) ? cleanDay(actions) : null;
      if (clean) state.days[day] = clean;
    }
    return state;
  } catch {
    return emptyState();
  }
}

/**
 * @param {Storage|{setItem:Function}} storage
 * @param {import('./types.js').TrackerState} state
 * @returns {boolean} whether it was saved
 */
export function saveState(storage, state) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/**
 * Mark an action done (or not) for a day. Returns a new state.
 * @param {import('./types.js').TrackerState} state
 * @param {string} day YYYY-MM-DD
 * @param {import('./types.js').Action} action
 * @param {boolean} done
 */
export function setDone(state, day, action, done) {
  const days = { ...state.days };
  const today = { ...(days[day] ?? {}) };
  if (done) {
    today[action.id] = {
      pm: finiteOrNull(action.impact.pm25ReductionPct),
      co2: finiteOrNull(action.impact.co2SavedKgPerDay),
    };
  } else {
    delete today[action.id];
  }
  if (Object.keys(today).length) days[day] = today;
  else delete days[day];

  const cutoff = dateKey(new Date(Date.now() - KEEP_DAYS * DAY_MS));
  for (const key of Object.keys(days)) if (key < cutoff) delete days[key];
  return { days };
}

/**
 * @param {import('./types.js').TrackerState} state
 * @param {string} day
 * @returns {Set<string>} ids done on that day
 */
export function doneOn(state, day) {
  return new Set(Object.keys(state.days[day] ?? {}));
}

/**
 * Totals over the last 7 days (including `today`).
 * Exposure reduction is the average, over days with at least one action, of the
 * combined estimate for that day; it is a rough guide, not a measurement.
 * @param {import('./types.js').TrackerState} state
 * @param {Date} [today]
 */
export function summarise(state, today = new Date()) {
  const keys = Array.from({ length: WINDOW_DAYS }, (_, i) => dateKey(new Date(today.getTime() - i * DAY_MS)));
  const active = keys.filter((k) => Object.keys(state.days[k] ?? {}).length > 0);
  const entries = active.flatMap((k) => Object.values(state.days[k]));
  const perDay = active.map((k) => combineReductions(Object.values(state.days[k]).map((v) => v.pm)));
  return {
    activeDays: active.length,
    actionsDone: entries.length,
    co2Kg: sumCo2(entries.map((v) => v.co2)),
    avgExposureReductionPct: perDay.length ? Math.round(perDay.reduce((a, b) => a + b, 0) / perDay.length) : 0,
  };
}
