import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dateKey, doneOn, loadState, saveState, setDone, summarise } from '../public/js/tracker.js';
import { formatHour, hourLabelFromIso } from '../public/js/format.js';
import { startApp } from './helpers.js';

const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const memoryStorage = (initial = null) => {
  let value = initial;
  return {
    getItem: () => value,
    setItem: (_k, v) => {
      value = v;
    },
    peek: () => value,
  };
};

describe('tracker', () => {
  const pm = { pm25ReductionPct: 50, co2SavedKgPerDay: null };
  const co2 = { pm25ReductionPct: null, co2SavedKgPerDay: 2.8 };
  const today = new Date(2026, 10, 28, 12);

  it('formats local dates', () => assert.equal(dateKey(today), '2026-11-28'));

  it('records and removes completed actions immutably', () => {
    const empty = { days: {} };
    const one = setDone(empty, '2026-11-28', { id: 'mask', impact: pm }, true);
    assert.deepEqual([...doneOn(one, '2026-11-28')], ['mask']);
    assert.deepEqual(empty, { days: {} });
    const none = setDone(one, '2026-11-28', { id: 'mask', impact: pm }, false);
    assert.equal(doneOn(none, '2026-11-28').size, 0);
  });

  it('summarises the last 7 days only', () => {
    let state = { days: {} };
    state = setDone(state, '2026-11-28', { id: 'mask', impact: pm }, true);
    state = setDone(
      state,
      '2026-11-28',
      { id: 'ventilation', impact: { pm25ReductionPct: 50, co2SavedKgPerDay: null } },
      true,
    );
    state = setDone(state, '2026-11-27', { id: 'commute-swap', impact: co2 }, true);
    state = { days: { ...state.days, '2026-11-10': { mask: { pm: 80, co2: 9 } } } };
    const s = summarise(state, today);
    assert.equal(s.actionsDone, 3);
    assert.equal(s.activeDays, 2);
    assert.equal(s.co2Kg, 2.8);
    assert.equal(s.avgExposureReductionPct, 38); // day1: 75%, day2: 0% -> average 37.5
  });

  it('round-trips through storage and survives corrupt data', () => {
    const storage = memoryStorage();
    const state = setDone({ days: {} }, '2026-11-28', { id: 'mask', impact: pm }, true);
    assert.equal(saveState(storage, state), true);
    assert.deepEqual(loadState(storage), state);
    assert.deepEqual(loadState(memoryStorage('{not json')), { days: {} });
    assert.deepEqual(loadState(memoryStorage(null)), { days: {} });
  });

  it('drops malformed or hostile stored entries', () => {
    const hostile = JSON.stringify({
      days: {
        '2026-11-28': { 'ok-id': { pm: 10, co2: 'x' }, '<script>': { pm: 1 } },
        __proto__: { x: 1 },
        nope: { a: 1 },
      },
    });
    const state = loadState(memoryStorage(hostile));
    assert.deepEqual(Object.keys(state.days), ['2026-11-28']);
    assert.deepEqual(state.days['2026-11-28'], { 'ok-id': { pm: 10, co2: null } });
  });

  it('reports failure when storage throws', () => {
    const broken = {
      setItem() {
        throw new Error('quota');
      },
      getItem() {
        throw new Error('denied');
      },
    };
    assert.equal(saveState(broken, { days: {} }), false);
    assert.deepEqual(loadState(broken), { days: {} });
  });
});

describe('format helpers', () => {
  it('formats hours', () => {
    assert.equal(formatHour(15), '3 pm');
    assert.equal(hourLabelFromIso('2026-11-28T09:00'), '9 am');
    assert.equal(hourLabelFromIso('2026-11-28T00:00'), '12 am');
  });
});

describe('static accessibility checks on index.html', () => {
  let html;
  const load = async () => {
    html ??= await readFile(path.join(publicDir, 'index.html'), 'utf8');
    return html;
  };

  it('declares language, viewport, title and a main landmark', async () => {
    const h = await load();
    assert.match(h, /<html lang="en">/);
    assert.match(h, /name="viewport" content="width=device-width, initial-scale=1"/);
    assert.match(h, /<title>[^<]+<\/title>/);
    assert.match(h, /<main id="main"/);
    assert.doesNotMatch(h, /user-scalable\s*=\s*no|maximum-scale/i);
  });
  it('has a skip link that targets the main landmark', async () => {
    const h = await load();
    assert.match(h, /<a class="skip-link" href="#main">/);
  });
  it('labels every form control', async () => {
    const h = await load();
    const controls = [...h.matchAll(/<(input|select)\b[^>]*>/g)]
      .map((m) => m[0])
      .filter((t) => !/type="(checkbox|radio|hidden)"/.test(t));
    assert.ok(controls.length >= 7);
    for (const tag of controls) {
      const id = tag.match(/\bid="([^"]+)"/)?.[1];
      assert.ok(id, `control without id: ${tag}`);
      assert.match(h, new RegExp(`<label[^>]*for="${id}"`), `no label for #${id}`);
    }
    const checkboxes = [...h.matchAll(/<label class="check"\s*>\s*<input type="checkbox"[^>]*>[^<]+<\/label\s*>/g)];
    assert.equal(checkboxes.length, [...h.matchAll(/type="checkbox"/g)].length);
  });
  it('announces status and errors to assistive technology', async () => {
    const h = await load();
    assert.match(h, /id="status"[^>]*role="status"[^>]*aria-live="polite"/);
    assert.match(h, /id="form-error"[^>]*role="alert"/);
    assert.match(h, /id="chat-log"[^>]*role="log"/);
  });
  it('uses a single h1 and named sections', async () => {
    const h = await load();
    assert.equal([...h.matchAll(/<h1[ >]/g)].length, 1);
    for (const section of h.matchAll(/<section\b[^>]*>/g)) assert.match(section[0], /aria-labelledby=/);
  });
});

describe('stylesheet accessibility checks', () => {
  it('has visible focus, reduced-motion and dark-mode support', async () => {
    const css = await readFile(path.join(publicDir, 'css', 'styles.css'), 'utf8');
    assert.match(css, /:focus-visible/);
    assert.match(css, /prefers-reduced-motion/);
    assert.match(css, /prefers-color-scheme: dark/);
    assert.doesNotMatch(css, /\*\s*\{[^}]*outline:\s*none/);
  });
});

describe('static serving', () => {
  it('serves the app shell, scripts and styles with compression and the right types', async () => {
    const app = await startApp();
    const page = await fetch(`${app.baseUrl}/`, { headers: { 'accept-encoding': 'gzip' } });
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /text\/html/);
    assert.equal(page.headers.get('content-encoding'), 'gzip');
    assert.match(await page.text(), /<title>AirWise/);
    for (const [url, type] of [
      ['/js/main.js', /javascript/],
      ['/css/styles.css', /text\/css/],
      ['/favicon.svg', /svg/],
      ['/js/impact.js', /javascript/],
    ]) {
      const res = await fetch(`${app.baseUrl}${url}`);
      assert.equal(res.status, 200, url);
      assert.match(res.headers.get('content-type'), type, url);
    }
    await app.close();
  });
  it('supports HEAD and returns 404 for unknown files', async () => {
    const app = await startApp();
    assert.equal((await fetch(`${app.baseUrl}/`, { method: 'HEAD' })).status, 200);
    assert.equal((await fetch(`${app.baseUrl}/missing.js`)).status, 404);
    await app.close();
  });
});
