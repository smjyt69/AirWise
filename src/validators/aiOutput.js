import { LIMITS, PERIODS } from '../config/constants.js';
import { cleanText } from './profile.js';

/**
 * Model output is untrusted. These functions check shape, strip markup,
 * limit length and drop anything that does not match the engine's own facts.
 */

/**
 * @param {unknown} raw parsed JSON from the model
 * @param {Set<string>} knownActionIds ids the engine actually produced
 * @returns {{headline:string, schedule:Array<{period:string, tips:string[]}>, explanations:Map<string,string>}}
 */
export function validateAiPlan(raw, knownActionIds) {
  if (raw === null || typeof raw !== 'object') throw new Error('plan is not an object');
  const headline = cleanText(raw.headline, LIMITS.aiHeadlineChars);
  if (!headline) throw new Error('plan has no headline');

  const schedule = [];
  const seen = new Set();
  for (const slot of Array.isArray(raw.schedule) ? raw.schedule : []) {
    if (!PERIODS.includes(slot?.period) || seen.has(slot.period) || !Array.isArray(slot.tips)) continue;
    const tips = slot.tips
      .map((tip) => cleanText(tip, LIMITS.aiTextChars))
      .filter(Boolean)
      .slice(0, LIMITS.aiTipsPerPeriod);
    if (tips.length) {
      seen.add(slot.period);
      schedule.push({ period: slot.period, tips });
    }
  }
  if (!schedule.length) throw new Error('plan has no schedule');

  const explanations = new Map();
  for (const item of Array.isArray(raw.explanations) ? raw.explanations : []) {
    const why = cleanText(item?.why, LIMITS.aiTextChars);
    if (knownActionIds.has(item?.actionId) && why) explanations.set(item.actionId, why);
  }
  return { headline, schedule, explanations };
}

/**
 * @param {unknown} raw parsed JSON from the model
 * @returns {string}
 */
export function validateAiAnswer(raw) {
  const answer = cleanText(raw?.answer, LIMITS.aiAnswerChars);
  if (!answer) throw new Error('answer is empty');
  return answer;
}
