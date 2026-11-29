import { LIMITS, PERIODS } from '../config/constants.js';
import { cleanText } from './profile.js';

/**
 * Model output is untrusted. These functions check shape, strip markup,
 * limit length and drop anything that does not match the engine's own facts.
 */

const asArray = (value) => (Array.isArray(value) ? value : []);

/** Keep only a valid, not-yet-seen period with at least one usable tip. */
function cleanSlot(slot, seen) {
  if (!PERIODS.includes(slot?.period) || seen.has(slot.period) || !Array.isArray(slot.tips)) return null;
  const tips = slot.tips
    .map((tip) => cleanText(tip, LIMITS.aiTextChars))
    .filter(Boolean)
    .slice(0, LIMITS.aiTipsPerPeriod);
  return tips.length ? { period: slot.period, tips } : null;
}

function cleanSchedule(rawSchedule) {
  const seen = new Set();
  const schedule = [];
  for (const slot of asArray(rawSchedule)) {
    const clean = cleanSlot(slot, seen);
    if (!clean) continue;
    seen.add(clean.period);
    schedule.push(clean);
  }
  return schedule;
}

/** Keep explanations only for action ids the engine actually produced. */
function cleanExplanations(rawExplanations, knownActionIds) {
  const explanations = new Map();
  for (const item of asArray(rawExplanations)) {
    const why = cleanText(item?.why, LIMITS.aiTextChars);
    if (knownActionIds.has(item?.actionId) && why) explanations.set(item.actionId, why);
  }
  return explanations;
}

/**
 * @param {{headline?:unknown, schedule?:unknown, explanations?:unknown}|null|undefined} raw parsed JSON from the model
 * @param {Set<string>} knownActionIds ids the engine actually produced
 * @returns {import('../types.js').AiPlan}
 */
export function validateAiPlan(raw, knownActionIds) {
  if (raw === null || typeof raw !== 'object') throw new Error('plan is not an object');
  const headline = cleanText(raw.headline, LIMITS.aiHeadlineChars);
  if (!headline) throw new Error('plan has no headline');
  const schedule = cleanSchedule(raw.schedule);
  if (!schedule.length) throw new Error('plan has no schedule');
  return { headline, schedule, explanations: cleanExplanations(raw.explanations, knownActionIds) };
}

/**
 * @param {{answer?:unknown}|null|undefined} raw parsed JSON from the model
 * @returns {string}
 */
export function validateAiAnswer(raw) {
  const answer = cleanText(raw?.answer, LIMITS.aiAnswerChars);
  if (!answer) throw new Error('answer is empty');
  return answer;
}
