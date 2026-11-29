import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { JSDOM } from 'jsdom';
import { createApp } from '../src/app.js';
import { makeServices, silentLogger } from './helpers.js';

/**
 * Runs the real front-end modules (public/js/main.js) in a simulated browser
 * against the real server with fake services: city search, plan, tick-off, chat.
 */

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8').replace(
  /<script[\s\S]*?<\/script>/g,
  '',
);
const realFetch = globalThis.fetch;
let server;
let dom;

async function until(check, label) {
  for (let i = 0; i < 200; i += 1) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`timed out waiting for ${label}`);
}

const submit = (form) => form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));

before(async () => {
  server = createApp({
    services: makeServices(),
    logger: silentLogger,
    rateLimits: { api: { windowMs: 60_000, max: 100 }, ai: { windowMs: 60_000, max: 100 } },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/`;
  dom = new JSDOM(html, { url: base, pretendToBeVisual: true });
  dom.window.HTMLElement.prototype.scrollIntoView = () => {};
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    localStorage: dom.window.localStorage,
  });
  globalThis.fetch = (url, options) => realFetch(new URL(url, base), options);
  await import('../public/js/main.js');
});

after(() => {
  globalThis.fetch = realFetch;
  server.close();
  dom.window.close();
});

describe('browser flow (main.js against the real server)', () => {
  const $ = (id) => dom.window.document.getElementById(id);

  it('searches for a city and offers a choice', async () => {
    $('city').value = 'Bengaluru';
    submit($('city-form'));
    await until(() => !$('city-choices').hidden, 'city choices');
    assert.match($('location-status').textContent, /Using Bengaluru/);
  });

  it('builds a plan with AI wording and ranked actions', async () => {
    $('profile-form').elements.children.checked = true;
    submit($('profile-form'));
    await until(() => !$('results').hidden, 'results');
    assert.match($('plan-box').textContent, /AI headline/);
    assert.ok($('actions-list').children.length > 3);
    assert.equal($('form-error').textContent, '');
  });

  it('records a completed action in the weekly tracker', async () => {
    const box = $('actions-list').querySelector('input[type="checkbox"]');
    box.checked = true;
    box.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
    await until(() => /1/.test($('tracker-box').textContent), 'tracker update');
    assert.match($('status').textContent, /Marked done/);
  });

  it('shows plan notices as readable text, not as object strings', async () => {
    const { renderPlan } = await import('../public/js/render.js');
    const root = dom.window.document.createElement('div');
    const plan = { source: 'rules', headline: 'Headline', schedule: [{ period: 'morning', tips: ['Wear a mask'] }] };
    renderPlan(root, { plan, notices: ['The AI service is unavailable right now.'] });
    assert.match(root.textContent, /The AI service is unavailable right now\./);
    assert.doesNotMatch(root.textContent, /\[object/);
    assert.equal(root.querySelectorAll('.notice').length, 1);
  });

  it('answers a follow-up question in the chat log', async () => {
    $('chat-q').value = 'Can my child play outside?';
    submit($('chat-form'));
    await until(() => $('chat-log').children.length >= 2, 'chat answer');
    assert.ok($('chat-log').textContent.length > 20);
  });
});
