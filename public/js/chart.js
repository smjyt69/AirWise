import { clear, el, svgEl } from './dom.js';
import { hourLabelFromIso } from './format.js';

/** AQI band boundaries drawn as faint grid lines. */
const THRESHOLDS = [50, 100, 150, 200, 300];
const CHART = { width: 640, height: 240, left: 44, right: 12, top: 14, bottom: 30, tickEvery: 4, roundTo: 50 };

const svgText = (attrs, text) => Object.assign(svgEl('text', { class: 'axis-text', ...attrs }), { textContent: text });

/** Scales that map an hour index and an AQI value to SVG coordinates. */
function makeScales(count, yMax) {
  const plotW = CHART.width - CHART.left - CHART.right;
  const plotH = CHART.height - CHART.top - CHART.bottom;
  return {
    x: (i) => CHART.left + (i / (count - 1)) * plotW,
    y: (v) => CHART.top + plotH - (v / yMax) * plotH,
  };
}

function gridLines(svg, yMax, y) {
  for (const level of THRESHOLDS.filter((t) => t < yMax)) {
    svg.append(
      svgEl('line', { class: 'grid-line', x1: CHART.left, x2: CHART.width - CHART.right, y1: y(level), y2: y(level) }),
      svgText({ x: CHART.left - 6, y: y(level) + 4, 'text-anchor': 'end' }, String(level)),
    );
  }
}

function seriesAndPoints(svg, points, best, { x, y }) {
  svg.append(svgEl('polyline', { class: 'series', points: points.map((p, i) => `${x(i)},${y(p.aqi)}`).join(' ') }));
  points.forEach((p, i) => {
    const isBest = p === best;
    svg.append(
      svgEl('circle', { class: isBest ? 'point-best' : 'point', cx: x(i), cy: y(p.aqi), r: isBest ? 6 : 2.5 }),
    );
    if (i % CHART.tickEvery === 0) {
      svg.append(svgText({ x: x(i), y: CHART.height - 8, 'text-anchor': 'middle' }, hourLabelFromIso(p.time)));
    }
  });
}

function buildSvg(points, min, max) {
  const yMax = Math.ceil(Math.max(max.aqi, 100) / CHART.roundTo) * CHART.roundTo;
  const scales = makeScales(points.length, yMax);
  const summary = `Line chart of forecast US AQI for the next ${points.length} hours. Lowest ${min.aqi} at ${hourLabelFromIso(min.time)}, highest ${max.aqi} at ${hourLabelFromIso(max.time)}. A data table follows.`;
  const svg = svgEl('svg', {
    viewBox: `0 0 ${CHART.width} ${CHART.height}`,
    class: 'chart',
    role: 'img',
    'aria-label': summary,
  });
  gridLines(svg, yMax, scales.y);
  seriesAndPoints(svg, points, min, scales);
  return svg;
}

const pm25Cell = (p) => (Number.isFinite(p.pm25) ? String(Math.round(p.pm25)) : 'n/a');

/** The same data as a table, for screen-reader and keyboard users. */
function buildTable(points) {
  const header = ['Hour', 'US AQI', 'PM2.5 (µg/m³)'].map((text) => el('th', { scope: 'col', text }));
  const rows = points.map((p) =>
    el(
      'tr',
      {},
      el('td', { text: hourLabelFromIso(p.time) }),
      el('td', { text: String(p.aqi) }),
      el('td', { text: pm25Cell(p) }),
    ),
  );
  return el(
    'table',
    {},
    el('caption', { class: 'sr-only', text: 'Forecast US AQI by hour' }),
    el('thead', {}, el('tr', {}, header)),
    el('tbody', {}, rows),
  );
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
  root.append(
    buildSvg(points, min, max),
    el('p', { class: 'hint', text: `Circled point: cleanest hour (AQI ${min.aqi} at ${hourLabelFromIso(min.time)}).` }),
    el('details', {}, el('summary', { text: 'View chart data as a table' }), buildTable(points)),
  );
}
