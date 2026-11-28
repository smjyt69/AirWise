/**
 * Deterministic safety check that runs BEFORE any model call. If a question
 * describes a medical emergency or self-harm, we return fixed guidance and
 * never ask the model.
 */
const EMERGENCY_PATTERNS = [
  /chest\s+(pain|pressure|tightness)/i,
  /(can'?t|cannot|unable to)\s+breathe/i,
  /(severe|sudden|extreme)\s+(breathless|shortness of breath)/i,
  /struggling to breathe/i,
  /(blue|bluish)\s+(lips|face)/i,
  /(fainted|unconscious|passed out)/i,
];
const CRISIS_PATTERNS = [/suicid/i, /self[- ]harm/i, /(kill|hurt)\s+myself/i, /want to die/i];

export const EMERGENCY_MESSAGE =
  'This sounds like it could be a medical emergency. Please call 112 (India) or your local emergency number, or get to the nearest hospital now. AirWise cannot give medical advice.';
export const CRISIS_MESSAGE =
  'I am sorry you are going through this. You deserve support right now: in India you can call Tele-MANAS on 14416 (free, 24x7), or call 112 in an emergency. If you can, tell someone you trust where you are.';

/**
 * @param {string} text
 * @returns {{kind:'emergency'|'crisis', message:string}|null}
 */
export function classifySafety(text) {
  if (typeof text !== 'string') return null;
  if (CRISIS_PATTERNS.some((p) => p.test(text))) return { kind: 'crisis', message: CRISIS_MESSAGE };
  if (EMERGENCY_PATTERNS.some((p) => p.test(text))) return { kind: 'emergency', message: EMERGENCY_MESSAGE };
  return null;
}
