/**
 * Shared text formatting (runs in both Node and the browser).
 */

/**
 * 13 -> "1 pm", 0 -> "12 am".
 * @param {number} hour 0-23 (wraps around)
 * @returns {string}
 */
export function formatHour(hour) {
  const h = ((hour % 24) + 24) % 24;
  const suffix = h < 12 ? 'am' : 'pm';
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return `${twelve} ${suffix}`;
}

/**
 * Hour label from a local ISO time such as "2026-11-28T09:00".
 * @param {string} isoTime
 * @returns {string}
 */
export function hourLabelFromIso(isoTime) {
  return formatHour(Number(String(isoTime).slice(11, 13)));
}
