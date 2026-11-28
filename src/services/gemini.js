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

/**
 * Google Gemini via the REST API (structured JSON output). The key is read from
 * the environment on the server only and is never sent to the browser.
 * @param {{apiKey?:string, model?:string, fetchImpl?:typeof fetch}} [options]
 */
export function createGeminiService({
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
  fetchImpl = fetch,
} = {}) {
  const enabled = Boolean(apiKey);

  /**
   * @param {string} systemPrompt
   * @param {string} userPrompt
   * @param {object} schema
   * @returns {Promise<object>} parsed JSON from the model
   */
  async function generateJson(systemPrompt, userPrompt, schema) {
    const response = await fetchImpl(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS.gemini),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: TEMPERATURE, responseMimeType: 'application/json', responseSchema: schema },
      }),
    });
    if (!response.ok) throw new Error(`Gemini returned HTTP ${response.status}`);
    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof text !== 'string') throw new Error('Gemini returned no text');
    return JSON.parse(text);
  }

  return {
    enabled,
    model,

    /**
     * Personalised schedule and explanations for the engine's actions.
     * @param {{profile:object, location:object, air:object, plan:object}} input
     */
    async generatePlan(input) {
      const facts = summariseFacts(input);
      const raw = await generateJson(PLAN_SYSTEM_PROMPT, buildPlanPrompt(facts), PLAN_RESPONSE_SCHEMA);
      return validateAiPlan(raw, new Set(input.plan.actions.map((a) => a.id)));
    },

    /**
     * Grounded answer to a follow-up question.
     * @param {{question:string, profile:object, location:object, air:object, plan:object}} input
     * @returns {Promise<string>}
     */
    async answer(input) {
      const facts = summariseFacts(input);
      const raw = await generateJson(CHAT_SYSTEM_PROMPT, buildChatPrompt(input.question, facts), CHAT_RESPONSE_SCHEMA);
      return validateAiAnswer(raw);
    },
  };
}
