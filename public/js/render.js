import { clear, el, svgEl } from './dom.js';
import { hourLabelFromIso } from './format.js';

/** Shape shown next to each band so meaning never depends on colour alone. */
const BAND_SYMBOL = { good: '●', moderate: '◆', usg: '▲', unhealthy: '■', 'very-unhealthy': '⬢', hazardous: '✖' };
const PERIOD_TITLE = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', night: 'Night' };
const THRESHOLDS = [50, 100, 150, 200, 300];
const CHART = { width: 640, height: 240, left: 44, right: 12, top: 14, bottom: 30, tickEvery: 4, roundTo: 50 };

const fmt = (value, unit) => (Number.isFinite(value) ? `${Math.round(value)} ${unit}` : 'not available');

/**
 * @param {HTMLElement} root
 * @param {{location:object, air:object, risk:object}} data
 */
export function renderAir(root, { location, air, risk }) {
  clear(root);
  root.dataset.band = risk.band.id;
  const multiple = Number.isFinite(air.pm25Multiple) ? ` (${air.pm25Multiple} times the WHO daily guideline)` : '';
  root.append(
    el('h3', { id: 'air-h', text: `Air now in ${location.name}` }),
    el('p', { class: 'aqi-number' },
      el('span', { 'aria-hidden': 'true', text: BAND_SYMBOL[risk.band.id] }),
      el('strong', { text: String(air.aqi) }),
      el('span', { text: 'US AQI' })),
    el('p', { class: 'band', text: risk.band.label }),
    el('p', {}, 'Household risk: ', el('strong', { text: risk.risk }), `. ${risk.explanation}`),
    el('dl', { class: 'pollutants' },
      pollutant('PM2.5 (fine dust)', `${fmt(air.pm25, 'µg/m³')}${multiple}`),
      pollutant('PM10 (coarse dust)', fmt(air.pm10, 'µg/m³')),
      pollutant('Nitrogen dioxide', fmt(air.no2, 'µg/m³')),
      pollutant('Ozone', fmt(air.o3, 'µg/m³'))),
  );
}

function pollutant(name, value) {
  return el('div', {}, el('dt', { text: name }), el('dd', { text: value }));
}

/**
 * Line chart as SVG plus a data table for screen-reader and keyboard users.
 * @param {HTMLElement} root
 * @param {Array<{time:string, aqi:number|null}>} hourly
 */
export function renderChart(root, hourly) {
  clear(root);
  const points = hourly.filter((h) => Number.isFinite(h.aqi));
  if (points.length < 2) {
    root.append(el('p', { text: 'No hourly forecast is available for this location.' }));
    return;
  }
  const min = points.reduce((a, b) => (b.aqi < a.aqi ? b : a));
  const max = points.reduce((a, b) => (b.aqi > a.aqi ? b : a));
  const yMax = Math.ceil(Math.max(max.aqi, 100) / CHART.roundTo) * CHART.roundTo;
  const plotW = CHART.width - CHART.left - CHART.right;
  const plotH = CHART.height - CHART.top - CHART.bottom;
  const x = (i) => CHART.left + (i / (points.length - 1)) * plotW;
  const y = (v) => CHART.top + plotH - (v / yMax) * plotH;

  const summary = `Line chart of forecast US AQI for the next ${points.length} hours. Lowest ${min.aqi} at ${hourLabelFromIso(min.time)}, highest ${max.aqi} at ${hourLabelFromIso(max.time)}. A data table follows.`;
  const svg = svgEl('svg', { viewBox: `0 0 ${CHART.width} ${CHART.height}`, class: 'chart', role: 'img', 'aria-label': summary });

  for (const level of THRESHOLDS.filter((t) => t < yMax)) {
    svg.append(
      svgEl('line', { class: 'grid-line', x1: CHART.left, x2: CHART.width - CHART.right, y1: y(level), y2: y(level) }),
      Object.assign(svgEl('text', { class: 'axis-text', x: CHART.left - 6, y: y(level) + 4, 'text-anchor': 'end' }), { textContent: String(level) }),
    );
  }
  svg.append(svgEl('polyline', { class: 'series', points: points.map((p, i) => `${x(i)},${y(p.aqi)}`).join(' ') }));
  points.forEach((p, i) => {
    const isBest = p === min;
    svg.append(svgEl('circle', { class: isBest ? 'point-best' : 'point', cx: x(i), cy: y(p.aqi), r: isBest ? 6 : 2.5 }));
    if (i % CHART.tickEvery === 0) {
      svg.append(Object.assign(svgEl('text', { class: 'axis-text', x: x(i), y: CHART.height - 8, 'text-anchor': 'middle' }), { textContent: hourLabelFromIso(p.time) }));
    }
  });

  const table = el('table', {},
    el('caption', { class: 'sr-only', text: 'Forecast US AQI by hour' }),
    el('thead', {}, el('tr', {}, el('th', { scope: 'col', text: 'Hour' }), el('th', { scope: 'col', text: 'US AQI' }), el('th', { scope: 'col', text: 'PM2.5 (µg/m³)' }))),
    el('tbody', {}, points.map((p) => el('tr', {}, el('td', { text: hourLabelFromIso(p.time) }), el('td', { text: String(p.aqi) }), el('td', { text: Number.isFinite(p.pm25) ? String(Math.round(p.pm25)) : 'n/a' })))),
  );
  root.append(
    svg,
    el('p', { class: 'hint', text: `Circled point: cleanest hour (AQI ${min.aqi} at ${hourLabelFromIso(min.time)}).` }),
    el('details', {}, el('summary', { text: 'View chart data as a table' }), table),
  );
}

/**
 * @param {HTMLElement} root
 * @param {{plan:object, notices:string[]}} data
 */
export function renderPlan(root, { plan, notices }) {
  clear(root);
  root.append(
    el('p', { class: 'badge', text: plan.source === 'gemini' ? 'Personalised with Google Gemini' : 'Rule-based plan' }),
    el('p', { text: plan.headline }),
    notices.map((n) => el('p', { class: 'notice', text: n })),
    el('div', { class: 'schedule' }, plan.schedule.map((slot) =>
      el('div', {}, el('h4', { text: PERIOD_TITLE[slot.period] ?? slot.period }), el('ul', {}, slot.tips.map((t) => el('li', { text: t })))))),
  );
}

/** @param {{pm25ReductionPct:number|null, co2SavedKgPerDay:number|null}} impact */
function impactSummary(impact) {
  const parts = [];
  if (Number.isFinite(impact.pm25ReductionPct)) parts.push(`Estimated ${impact.pm25ReductionPct}% less PM2.5 exposure`);
  if (Number.isFinite(impact.co2SavedKgPerDay) && impact.co2SavedKgPerDay > 0) parts.push(`about ${impact.co2SavedKgPerDay} kg CO2 saved on each day you switch`);
  return parts.join(' and ');
}

/**
 * @param {HTMLElement} root ordered list
 * @param {Array<object>} actions
 * @param {Set<string>} doneToday
 * @param {(action:object, done:boolean) => void} onToggle
 */
export function renderActions(root, actions, doneToday, onToggle) {
  clear(root);
  for (const action of actions) {
    const summary = impactSummary(action.impact);
    const inputId = `done-${action.id}`;
    root.append(el('li', {}, el('article', { class: 'action', 'aria-labelledby': `title-${action.id}` },
      el('h4', { id: `title-${action.id}`, text: action.title }),
      el('p', { text: action.detail }),
      el('p', {}, el('strong', { text: 'Why: ' }), action.why),
      summary ? el('p', { class: 'impact', text: `${summary}.` }) : null,
      el('p', { class: 'assumption', text: summary ? `Assumption: ${action.impact.assumption}` : action.impact.assumption }),
      el('label', { class: 'check', for: inputId },
        el('input', { type: 'checkbox', id: inputId, checked: doneToday.has(action.id), onChange: (e) => onToggle(action, e.target.checked) }),
        'Done today', el('span', { class: 'sr-only', text: `: ${action.title}` })),
    )));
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
    el('dl', { class: 'stats' },
      stat('Actions done (7 days)', String(summary.actionsDone)),
      stat('Estimated CO2 saved', `${summary.co2Kg} kg`),
      stat('Avg. exposure cut on active days', `${summary.avgExposureReductionPct}%`)),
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
  log.append(el('p', { class: `msg ${kind}`, role: kind === 'error' ? 'alert' : null }, el('strong', { text: `${who}: ` }), text));
}
