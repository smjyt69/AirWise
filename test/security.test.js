import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { SECURITY_HEADERS } from '../src/middleware/security.js';
import { baseProfile } from './fixtures.js';
import { jsonPost, startApp } from './helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const planBody = { profile: baseProfile, location: { name: 'Delhi', lat: 28.6, lon: 77.2 } };

describe('HTTP hardening', () => {
  let app;
  before(async () => {
    app = await startApp();
  });
  after(() => app.close());

  it('sends security headers on API and static responses', async () => {
    for (const url of ['/healthz', '/', '/api/nothing']) {
      const res = await fetch(`${app.baseUrl}${url}`);
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
        assert.equal(res.headers.get(name), value, `${name} on ${url}`);
      }
    }
  });

  it('uses a CSP without unsafe-inline or unsafe-eval', () => {
    assert.doesNotMatch(SECURITY_HEADERS['content-security-policy'], /unsafe-/);
    assert.match(SECURITY_HEADERS['content-security-policy'], /frame-ancestors 'none'/);
  });

  it('sets no CORS headers, so only the same origin can call the API', async () => {
    const res = await fetch(`${app.baseUrl}/healthz`, { headers: { origin: 'https://evil.example' } });
    assert.equal(res.headers.get('access-control-allow-origin'), null);
  });

  it('refuses path traversal and unknown file types', async () => {
    for (const url of ['/..%2fpackage.json', '/%2e%2e/package.json', '/js/../../server.js', '/js/%00.js', '/.env']) {
      const res = await fetch(`${app.baseUrl}${url}`);
      assert.ok([400, 404].includes(res.status), `${url} -> ${res.status}`);
    }
  });

  it('requires JSON content type and valid JSON', async () => {
    const wrongType = await fetch(`${app.baseUrl}/api/plan`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: '{}',
    });
    assert.equal(wrongType.status, 415);
    const badJson = await fetch(`${app.baseUrl}/api/plan`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{nope',
    });
    assert.equal(badJson.status, 400);
  });

  it('rejects oversized bodies', async () => {
    const res = await jsonPost(`${app.baseUrl}/api/plan`, { ...planBody, padding: 'x'.repeat(20_000) });
    assert.equal(res.status, 413);
  });

  it('answers wrong methods with 405 and an Allow header', async () => {
    const res = await fetch(`${app.baseUrl}/api/plan`);
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('allow'), 'POST');
    assert.equal((await fetch(`${app.baseUrl}/`, { method: 'DELETE' })).status, 405);
  });

  it('does not leak stack traces or internals in 404s', async () => {
    const text = await (await fetch(`${app.baseUrl}/api/nothing`)).text();
    assert.deepEqual(JSON.parse(text), { error: { code: 'not_found', message: 'Not found.' } });
  });
});

describe('rate limiting', () => {
  it('returns 429 with Retry-After once the limit is exceeded', async () => {
    const app = await startApp({ rateLimits: { api: { windowMs: 60_000, max: 2 }, ai: { windowMs: 60_000, max: 2 } } });
    const statuses = [];
    let last;
    for (let i = 0; i < 4; i += 1) {
      last = await fetch(`${app.baseUrl}/api/geocode?q=Delhi`);
      statuses.push(last.status);
    }
    assert.deepEqual(statuses, [200, 200, 429, 429]);
    assert.ok(Number(last.headers.get('retry-after')) >= 1);
    await app.close();
  });

  it('limits AI endpoints separately and more strictly', async () => {
    const app = await startApp({
      rateLimits: { api: { windowMs: 60_000, max: 100 }, ai: { windowMs: 60_000, max: 1 } },
    });
    assert.equal((await jsonPost(`${app.baseUrl}/api/plan`, planBody)).status, 200);
    assert.equal((await jsonPost(`${app.baseUrl}/api/plan`, planBody)).status, 429);
    assert.equal((await fetch(`${app.baseUrl}/api/geocode?q=Delhi`)).status, 200);
    await app.close();
  });
});

describe('source hygiene', () => {
  async function sourceFiles(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    const nested = await Promise.all(
      entries.map((e) => (e.isDirectory() ? sourceFiles(path.join(dir, e.name)) : [path.join(dir, e.name)])),
    );
    return nested.flat().filter((f) => /\.(js|html|css)$/.test(f));
  }

  it('never uses dangerous DOM or eval APIs', async () => {
    const files = [...(await sourceFiles(path.join(root, 'src'))), ...(await sourceFiles(path.join(root, 'public')))];
    const banned = /\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\s*\(|new Function)\b/;
    for (const file of files) {
      assert.doesNotMatch(await readFile(file, 'utf8'), banned, path.relative(root, file));
    }
  });

  it('has no inline event handlers or inline styles in HTML (CSP-safe)', async () => {
    const html = await readFile(path.join(root, 'public', 'index.html'), 'utf8');
    assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
    assert.doesNotMatch(html, /\sstyle\s*=/i);
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);
  });

  it('contains no hard-coded API keys', async () => {
    const files = [...(await sourceFiles(path.join(root, 'src'))), ...(await sourceFiles(path.join(root, 'public')))];
    for (const file of files) {
      assert.doesNotMatch(await readFile(file, 'utf8'), /AIza[0-9A-Za-z_-]{20,}/, path.relative(root, file));
    }
  });
});
