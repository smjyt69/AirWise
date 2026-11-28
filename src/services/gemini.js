import { DEFAULT_GEMINI_MODEL, UPSTREAM_TIMEOUT_MS } from '../config/constants.js';
import { validateAiAnswer, validateAiPlan } from '../validators/aiOutput.js';
import {
  buildChatPrompt,
  buildPlanPrompt,
  CHAT_RESPONSE_SCHEMA,
  CHAT_SYSTEM_PROMPT,
  PLAN_RESPONSE_SCHEMA,
  PLAN_SYSTEM_PROMPT,
  summariseFacts,
} from './prompts.js';

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const TEMPERATURE = 0.4;
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 700;
const ERROR_DETAIL_CHARS = 300;
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Read a short piece of Google's error message for the server log (never sent to the browser). */
async function errorDetail(response) {
  try {
    return typeof response.text === 'function' ? (await response.text()).slice(0, ERROR_DETAIL_CHARS) : '';
  } catch {
    return '';
  }
}

/** One request to one model. Throws an error carrying `status` when Gemini answers with a failure. */
async function callModel({ apiKey, fetchImpl }, modelName, { systemPrompt, userPrompt, schema }) {
  const response = await fetchImpl(`${ENDPOINT}/${encodeURIComponent(modelName)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS.gemini),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: { temperature: TEMPERATURE, responseMimeType: 'application/json', responseSchema: schema },
    }),
  });
  if (!response.ok) {
    const message = `Gemini returned HTTP ${response.status} ${await errorDetail(response)}`.trim();
    throw Object.assign(new Error(message), { status: response.status });
  }
  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof text !== 'string') throw new Error('Gemini returned no text');
  return JSON.parse(text);
}

/** Overload, rate limits, server errors and network failures are worth retrying; bad keys and models are not. */
function isTemporary(error) {
  if (error.status === undefined) return error.name !== 'SyntaxError';
  return RETRYABLE_STATUS.has(error.status);
}

/** Try one model up to MAX_ATTEMPTS times, waiting a little longer after each temporary failure. */
async function tryModel(config, modelName, request) {
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      return await callModel(config, modelName, request);
    } catch (error) {
      if (!isTemporary(error)) throw error;
      lastError = error;
      if (attempt < MAX_ATTEMPTS) await config.sleep(RETRY_DELAY_MS * attempt);
    }
  }
  throw lastError;
}

/** Main model first, then the optional fallback model if the main one keeps failing temporarily. */
async function generateJson(config, request) {
  const { model, fallbackModel } = config;
  if (!fallbackModel || fallbackModel === model) return tryModel(config, model, request);
  try {
    return await tryModel(config, model, request);
  } catch (error) {
    if (!isTemporary(error)) throw error;
    return tryModel(config, fallbackModel, request);
  }
}

/**
 * Google Gemini via the REST API (structured JSON output). The key is read from
 * the environment on the server only and is never sent to the browser.
 * @param {{apiKey?:string, model?:string, fallbackModel?:string, fetchImpl?:typeof fetch, sleep?:Function}} [options]
 */
export function createGeminiService({
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
  fallbackModel = process.env.GEMINI_FALLBACK_MODEL || '',
  fetchImpl = fetch,
  sleep = defaultSleep,
} = {}) {
  const config = { apiKey, model, fallbackModel, fetchImpl, sleep };

  return {
    enabled: Boolean(apiKey),
    model,

    /**
     * Personalised schedule and explanations for the engine's actions.
     * @param {{profile:object, location:object, air:object, plan:object}} input
     */
    async generatePlan(input) {
      const request = {
        systemPrompt: PLAN_SYSTEM_PROMPT,
        userPrompt: buildPlanPrompt(summariseFacts(input)),
        schema: PLAN_RESPONSE_SCHEMA,
      };
      const raw = await generateJson(config, request);
      return validateAiPlan(raw, new Set(input.plan.actions.map((a) => a.id)));
    },

    /**
     * Grounded answer to a follow-up question.
     * @param {{question:string, profile:object, location:object, air:object, plan:object}} input
     * @returns {Promise<string>}
     */
    async answer(input) {
      const request = {
        systemPrompt: CHAT_SYSTEM_PROMPT,
        userPrompt: buildChatPrompt(input.question, summariseFacts(input)),
        schema: CHAT_RESPONSE_SCHEMA,
      };
      return validateAiAnswer(await generateJson(config, request));
    },
  };
}
