import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * Architecture rules from docs/ARCHITECTURE.md, enforced by reading the
 * import lines of every source file.
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The one module shared by server and browser: pure text formatting. */
const SHARED_MODULE = 'public/js/format.js';

/** Always compare paths with forward slashes, so the rules behave the same on Windows and Linux. */
const toPosix = (value) => value.split(path.sep).join('/');

const relativeToRoot = (file) => toPosix(path.relative(root, file));

function sourceFiles(folder) {
  const dir = path.join(root, folder);
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(`${folder}/${name}`);
    return full.endsWith('.js') ? [full] : [];
  });
}

/** Every import of a file: relative imports become repo-relative paths, others stay as written (such as node:fs). */
function importsOf(file) {
  const text = readFileSync(file, 'utf8');
  return [...text.matchAll(/^import[\s\S]*?from\s+'([^']+)'/gm)].map(([, spec]) =>
    spec.startsWith('.') ? relativeToRoot(path.resolve(path.dirname(file), spec)) : spec,
  );
}

const inside = (target, folder) => target.startsWith(`${folder}/`);

/** Fail if any file in `folder` imports something outside the allowed folders or files. */
function assertImportsStayWithin(folder, allowedFolders, allowedFiles = []) {
  for (const file of sourceFiles(folder)) {
    for (const target of importsOf(file)) {
      const allowed = allowedFolders.some((dir) => inside(target, dir)) || allowedFiles.includes(target);
      assert.ok(allowed, `${relativeToRoot(file)} must not import ${target}`);
    }
  }
}

describe('layering', () => {
  it('keeps the rule engine pure: it imports only config and other engine files', () => {
    assertImportsStayWithin('src/engine', ['src/engine', 'src/config'], [SHARED_MODULE]);
  });

  it('keeps the shared module pure: no imports, DOM or Node APIs', () => {
    const file = path.join(root, SHARED_MODULE);
    assert.equal(importsOf(file).length, 0);
    assert.doesNotMatch(readFileSync(file, 'utf8'), /\b(document|window|process|require)\b/);
  });

  it('keeps validators free of services, routes and the HTTP layer', () => {
    assertImportsStayWithin('src/validators', ['src/validators', 'src/config']);
  });

  it('keeps browser code away from server code and Node built-ins', () => {
    assertImportsStayWithin('public/js', ['public/js']);
  });

  it('reads configuration only through src/config (no process.env in the engine or validators)', () => {
    for (const folder of ['src/engine', 'src/validators']) {
      for (const file of sourceFiles(folder)) {
        assert.doesNotMatch(readFileSync(file, 'utf8'), /process\.env/, relativeToRoot(file));
      }
    }
  });
});
