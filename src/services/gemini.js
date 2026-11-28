import {
  DEFAULT_GEMINI_MODEL,
  UPSTREAM_TIMEOUT_MS,
} from "../config/constants.js";
import { validateAiAnswer, validateAiPlan } from "../validators/aiOutput.js";
import {
  buildChatPrompt,
  buildPlanPrompt,
  CHAT_RESPONSE_SCHEMA,
  CHAT_SYSTEM_PROMPT,
  PLAN_RESPONSE_SCHEMA,
  PLAN_SYSTEM_PROMPT,
  summariseFacts,
} from "./prompts.js";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const TEMPERATURE = 0.4;
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 700;
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Google Gemini via the REST API (structured JSON output). The key is read from
 * the environment on the server only and is never sent to the browser.
 * @param {{apiKey?:string, model?:string, fallbackModel?:string, fetchImpl?:typeof fetch, sleep?:Function}} [options]
 */
export function createGeminiService({
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
  fallbackModel = process.env.GEMINI_FALLBACK_MODEL || "",
  fetchImpl = fetch,
  sleep = defaultSleep,
} = {}) {
  const enabled = Boolean(apiKey);

  async function callModel(modelName, systemPrompt, userPrompt, schema) {
    const response = await fetchImpl(
      `${ENDPOINT}/${encodeURIComponent(modelName)}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey,
        },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS.gemini),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: TEMPERATURE,
            responseMimeType: "application/json",
            responseSchema: schema,
          },
        }),
      },
    );
    if (!response.ok) {
      let detail = "";
      try {
        detail =
          typeof response.text === "function"
            ? (await response.text()).slice(0, 300)
            : "";
      } catch {
        detail = "";
      }
      throw Object.assign(
        new Error(`Gemini returned HTTP ${response.status} ${detail}`.trim()),
        { status: response.status },
      );
    }
    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof text !== "string") throw new Error("Gemini returned no text");
    return JSON.parse(text);
  }

  /** Retries temporary failures (overload, rate limit, network), then tries the optional fallback model. */
  async function generateJson(systemPrompt, userPrompt, schema) {
    const models =
      fallbackModel && fallbackModel !== model
        ? [model, fallbackModel]
        : [model];
    let lastError;
    for (const modelName of models) {
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
        try {
          return await callModel(modelName, systemPrompt, userPrompt, schema);
        } catch (error) {
          lastError = error;
          const temporary =
            error.status === undefined
              ? error.name !== "SyntaxError"
              : RETRYABLE_STATUS.has(error.status);
          if (!temporary) throw error;
          if (attempt < MAX_ATTEMPTS) await sleep(RETRY_DELAY_MS * attempt);
        }
      }
    }
    throw lastError;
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
      const raw = await generateJson(
        PLAN_SYSTEM_PROMPT,
        buildPlanPrompt(facts),
        PLAN_RESPONSE_SCHEMA,
      );
      return validateAiPlan(raw, new Set(input.plan.actions.map((a) => a.id)));
    },

    /**
     * Grounded answer to a follow-up question.
     * @param {{question:string, profile:object, location:object, air:object, plan:object}} input
     * @returns {Promise<string>}
     */
    async answer(input) {
      const facts = summariseFacts(input);
      const raw = await generateJson(
        CHAT_SYSTEM_PROMPT,
        buildChatPrompt(input.question, facts),
        CHAT_RESPONSE_SCHEMA,
      );
      return validateAiAnswer(raw);
    },
  };
}
