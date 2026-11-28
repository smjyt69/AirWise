import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import { JSDOM } from 'jsdom';

/**
 * Runs axe-core (WCAG 2.1 A and AA rules) on the page markup. Colour contrast
 * needs a real rendering engine, so that rule is checked by hand against the
 * palette in public/css/styles.css instead.
 */

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8').replace(
  /<script[\s\S]*?<\/script>/g,
  '',
);

describe('axe-core on the page markup', () => {
  it('finds no WCAG 2.1 A/AA violations', async () => {
    const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true });
    dom.window.eval(axeSource);
    const results = await dom.window.axe.run(dom.window.document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      rules: { 'color-contrast': { enabled: false } },
    });
    const summary = results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    assert.equal(summary.length, 0, `axe violations: ${summary.join('; ')}`);
    assert.ok(results.passes.length > 10, 'axe should have run its rules');
    dom.window.close();
  });
});
