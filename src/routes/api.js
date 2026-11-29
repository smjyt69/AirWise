import { createHash } from 'node:crypto';
import { CACHE } from '../config/constants.js';
import { buildPlan } from '../engine/plan.js';
import { classifySafety } from '../engine/safety.js';
import { HttpError } from '../errors.js';
import { validateCityQuery, validateLocation, validateProfile, validateQuestion } from '../validators/profile.js';

const DISCLAIMER =
  'AirWise gives general guidance, not medical advice. Impact figures are estimates based on stated assumptions.';
const AQI_CACHE_BUCKET = 10; // plan text is reused while AQI stays within the same 10-point bucket

/** @param {{ok:boolean, value?:*, errors?:string[]}} result */
function must(result) {
  if (!result.ok) throw new HttpError(400, 'invalid_input', result.errors.join('; '));
  return result.value;
}

/** Fetch live air data and run the deterministic engine. Never trusts client-sent AQI. */
async function analyse(air, body) {
  const profile = must(validateProfile(body?.profile));
  const location = must(validateLocation(body?.location));
  const airData = await air.getAir(location.lat, location.lon);
  const plan = buildPlan({ profile, air: airData });
  return { profile, location, air: airData, plan };
}

/** Cache key for AI text: same household, place and AQI bucket reuse one answer. */
function aiCacheKey({ profile, location, air: airData, plan }) {
  const fingerprint = [
    profile,
    location.name,
    Math.round(airData.current.aqi / AQI_CACHE_BUCKET),
    plan.actions.map((a) => a.id),
    plan.windows.best?.label,
    plan.windows.worst?.label,
  ];
  return `ai:${createHash('sha256').update(JSON.stringify(fingerprint)).digest('hex').slice(0, 32)}`;
}

/** Ask Gemini for the personalised plan; on any failure fall back to the rule-based plan with a notice. */
async function tryAiPlan({ ai, cache, logger }, input) {
  if (!ai.enabled) return { aiPlan: null, notice: 'AI explanations are switched off, so this is the rule-based plan.' };
  try {
    const aiPlan = await cache.remember(aiCacheKey(input), CACHE.aiTtlMs, () => ai.generatePlan(input));
    return { aiPlan, notice: null };
  } catch (error) {
    logger.error(`gemini plan failed: ${error.message}`);
    return { aiPlan: null, notice: 'The AI service is unavailable right now, so this is the rule-based plan.' };
  }
}

/** Merge the engine's facts with Gemini's wording (when present) into the API response. */
function toPlanResponse({ location, air: airData, plan }, { aiPlan, notice }) {
  return {
    location,
    air: { ...airData.current, pm25Multiple: plan.pm25Multiple, timezone: airData.timezone },
    hourly: airData.hourly,
    risk: plan.risk,
    windows: plan.windows,
    actions: plan.actions.map((a) => ({ ...a, why: aiPlan?.explanations.get(a.id) ?? a.why })),
    plan: {
      source: aiPlan ? 'gemini' : 'rules',
      headline: aiPlan?.headline ?? plan.risk.explanation,
      schedule: aiPlan?.schedule ?? plan.schedule,
    },
    notices: notice ? [notice] : [],
    disclaimer: DISCLAIMER,
  };
}

/** Answer a follow-up question; safety wording is handled before any model call. */
async function answerQuestion({ air, ai, logger }, body) {
  const question = must(validateQuestion(body?.question));
  const safety = classifySafety(question);
  if (safety) return { answer: safety.message, source: 'safety' };
  if (!ai.enabled) {
    throw new HttpError(
      503,
      'ai_unavailable',
      'The AI assistant is switched off. Your rule-based plan is still available.',
    );
  }
  const input = { ...(await analyse(air, body)), question };
  try {
    return { answer: await ai.answer(input), source: 'gemini', disclaimer: DISCLAIMER };
  } catch (error) {
    logger.error(`gemini chat failed: ${error.message}`);
    throw new HttpError(
      502,
      'ai_failed',
      'The AI assistant could not answer right now. Your plan above is still valid.',
    );
  }
}

/**
 * @param {{air:import('../types.js').AirService, ai:import('../types.js').AiService, cache:import('../services/cache.js').TtlCache, logger:{error:Function}}} deps
 */
export function createApiHandlers(deps) {
  const { air, ai } = deps;
  return {
    health: () => ({ status: 200, body: { status: 'ok', ai: ai.enabled } }),

    async geocode({ query }) {
      const q = must(validateCityQuery(query.get('q')));
      return { status: 200, body: { results: await air.geocode(q) } };
    },

    async plan({ body }) {
      const input = await analyse(air, body);
      return { status: 200, body: toPlanResponse(input, await tryAiPlan(deps, input)) };
    },

    async chat({ body }) {
      return { status: 200, body: await answerQuestion(deps, body) };
    },
  };
}
