/**
 * Central configuration. Every threshold, limit and planning factor lives here
 * so the rest of the code has no magic numbers.
 */

/** US AQI bands (EPA scale, as returned by Open-Meteo `us_aqi`). */
export const AQI_BANDS = Object.freeze([
  { id: "good", label: "Good", max: 50, level: 0 },
  { id: "moderate", label: "Moderate", max: 100, level: 1 },
  { id: "usg", label: "Unhealthy for sensitive groups", max: 150, level: 2 },
  { id: "unhealthy", label: "Unhealthy", max: 200, level: 3 },
  { id: "very-unhealthy", label: "Very unhealthy", max: 300, level: 4 },
  { id: "hazardous", label: "Hazardous", max: Infinity, level: 5 },
]);

/** Risk label by effective level (band level plus household sensitivity bump). */
export const RISK_LABELS = Object.freeze([
  "low",
  "low",
  "moderate",
  "high",
  "very-high",
  "severe",
]);
export const MAX_LEVEL = RISK_LABELS.length - 1;

export const COMMUTE_MODES = Object.freeze([
  "walk",
  "cycle",
  "two-wheeler",
  "car",
  "bus",
  "metro",
  "wfh",
]);
export const HOME_TYPES = Object.freeze(["apartment", "independent"]);
export const COOKING_FUELS = Object.freeze([
  "lpg",
  "png",
  "induction",
  "biomass",
]);
export const BUDGETS = Object.freeze(["low", "medium", "high"]);
export const PERIODS = Object.freeze([
  "morning",
  "afternoon",
  "evening",
  "night",
]);

/**
 * Rounded planning values (kg CO2 per passenger-km). Estimates for comparison
 * only, not measurements.
 */
export const EMISSION_FACTORS_KG_PER_KM = Object.freeze({
  car: 0.17,
  "two-wheeler": 0.07,
  bus: 0.05,
  metro: 0.03,
  walk: 0,
  cycle: 0,
  wfh: 0,
});

export const WHO_PM25_24H_GUIDELINE = 15; // ug/m3, WHO 2021 24-hour guideline
export const ROUND_TRIPS_PER_DAY = 2;
export const DEFAULT_COMMUTE_KM = 10;
export const MAX_COMMUTE_KM = 100;

export const DAYTIME = Object.freeze({
  startHour: 6,
  endHour: 21,
  windowHours: 2,
});
export const MAX_ACTIONS = 9;
export const MIN_SHIFT_BENEFIT_PCT = 5;
export const AIRING_MAX_AQI = 100;

export const LIMITS = Object.freeze({
  bodyBytes: 10_000,
  questionChars: 300,
  cityChars: 60,
  locationNameChars: 80,
  aiTextChars: 240,
  aiHeadlineChars: 160,
  aiAnswerChars: 900,
  aiTipsPerPeriod: 4,
});

export const CACHE = Object.freeze({
  maxEntries: 500,
  geocodeTtlMs: 24 * 60 * 60 * 1000,
  airTtlMs: 15 * 60 * 1000,
  aiTtlMs: 30 * 60 * 1000,
});

export const RATE_LIMITS = Object.freeze({
  api: { windowMs: 60_000, max: 60 },
  ai: { windowMs: 60_000, max: 10 },
});

export const UPSTREAM_TIMEOUT_MS = Object.freeze({ air: 8000, gemini: 15000 });
export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash-lite";
