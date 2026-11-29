import { clear, el } from './dom.js';

/** Shape shown next to each band so meaning never depends on colour alone. */
const BAND_SYMBOL = { good: '●', moderate: '◆', usg: '▲', unhealthy: '■', 'very-unhealthy': '⬢', hazardous: '✖' };
const PERIOD_TITLE = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', night: 'Night' };

const fmt = (value, unit) => (Number.isFinite(value) ? `${Math.round(value)} ${unit}` : 'not available');

/**
 * @param {HTMLElement} root
 * @param {{location:import('./types.js').Place, air:import('./types.js').AirSummary, risk:import('./types.js').Risk}} data
 */
export function renderAir(root, { location, air, risk }) {
  clear(root);
  root.dataset.band = risk.band.id;
  const multiple = Number.isFinite(air.pm25Multiple) ? ` (${air.pm25Multiple} times the WHO daily guideline)` : '';
  root.append(
    el('h3', { id: 'air-h', text: `Air now in ${location.name}` }),
    el(
      'p',
      { class: 'aqi-number' },
      el('span', { 'aria-hidden': 'true', text: BAND_SYMBOL[risk.band.id] }),
      el('strong', { text: String(air.aqi) }),
      el('span', { text: 'US AQI' }),
    ),
    el('p', { class: 'band', text: risk.band.label }),
    el('p', {}, 'Household risk: ', el('strong', { text: risk.risk }), `. ${risk.explanation}`),
    el(
      'dl',
      { class: 'pollutants' },
      pollutant('PM2.5 (fine dust)', `${fmt(air.pm25, 'µg/m³')}${multiple}`),
      pollutant('PM10 (coarse dust)', fmt(air.pm10, 'µg/m³')),
      pollutant('Nitrogen dioxide', fmt(air.no2, 'µg/m³')),
      pollutant('Ozone', fmt(air.o3, 'µg/m³')),
    ),
  );
}

function pollutant(name, value) {
  return el('div', {}, el('dt', { text: name }), el('dd', { text: value }));
}

/**
 * @param {HTMLElement} root
 * @param {{plan:import('./types.js').PlanSummary, notices:string[]}} data
 */
export function renderPlan(root, { plan, notices }) {
  clear(root);
  root.append(
    el('p', { class: 'badge', text: plan.source === 'gemini' ? 'Personalised with Google Gemini' : 'Rule-based plan' }),
    el('p', { text: plan.headline }),
    ...notices.map((n) => el('p', { class: 'notice', text: n })),
    el(
      'div',
      { class: 'schedule' },
      plan.schedule.map((slot) =>
        el(
          'div',
          {},
          el('h4', { text: PERIOD_TITLE[slot.period] ?? slot.period }),
          el(
            'ul',
            {},
            slot.tips.map((t) => el('li', { text: t })),
          ),
        ),
      ),
    ),
  );
}

/** @param {import('./types.js').Impact} impact */
function impactSummary(impact) {
  const parts = [];
  if (Number.isFinite(impact.pm25ReductionPct)) parts.push(`Estimated ${impact.pm25ReductionPct}% less PM2.5 exposure`);
  if (Number.isFinite(impact.co2SavedKgPerDay) && impact.co2SavedKgPerDay > 0)
    parts.push(`about ${impact.co2SavedKgPerDay} kg CO2 saved on each day you switch`);
  return parts.join(' and ');
}

/**
 * @param {HTMLElement} root ordered list
 * @param {import('./types.js').Action[]} actions
 * @param {Set<string>} doneToday
 * @param {(action:import('./types.js').Action, done:boolean) => void} onToggle
 */
export function renderActions(root, actions, doneToday, onToggle) {
  clear(root);
  for (const action of actions) {
    const summary = impactSummary(action.impact);
    const inputId = `done-${action.id}`;
    root.append(
      el(
        'li',
        {},
        el(
          'article',
          { class: 'action', 'aria-labelledby': `title-${action.id}` },
          el('h4', { id: `title-${action.id}`, text: action.title }),
          el('p', { text: action.detail }),
          el('p', {}, el('strong', { text: 'Why: ' }), action.why),
          summary ? el('p', { class: 'impact', text: `${summary}.` }) : null,
          el('p', {
            class: 'assumption',
            text: summary ? `Assumption: ${action.impact.assumption}` : action.impact.assumption,
          }),
          el(
            'label',
            { class: 'check', for: inputId },
            el('input', {
              type: 'checkbox',
              id: inputId,
              checked: doneToday.has(action.id),
              onChange: (e) => onToggle(action, e.target.checked),
            }),
            'Done today',
            el('span', { class: 'sr-only', text: `: ${action.title}` }),
          ),
        ),
      ),
    );
  }
}

/**
 * @param {HTMLElement} root
 * @param {{activeDays:number, actionsDone:number, co2Kg:number, avgExposureReductionPct:number}} summary
 */
export function renderTracker(root, summary) {
  clear(root);
  const stat = (label, value) => el('div', {}, el('dt', { text: label }), el('dd', { text: value }));
  root.append(
    el(
      'dl',
      { class: 'stats' },
      stat('Actions done (7 days)', String(summary.actionsDone)),
      stat('Estimated CO2 saved', `${summary.co2Kg} kg`),
      stat('Avg. exposure cut on active days', `${summary.avgExposureReductionPct}%`),
    ),
    el('p', { class: 'hint', text: 'Rough estimates built from the assumptions above. Saved only on this device.' }),
  );
}

/**
 * @param {HTMLElement} log
 * @param {'user'|'ai'|'error'} kind
 * @param {string} text
 */
export function appendMessage(log, kind, text) {
  const who = kind === 'user' ? 'You' : kind === 'ai' ? 'AirWise' : 'Problem';
  log.append(
    el(
      'p',
      { class: `msg ${kind}`, role: kind === 'error' ? 'alert' : null },
      el('strong', { text: `${who}: ` }),
      text,
    ),
  );
}
