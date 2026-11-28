import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { HttpError } from '../errors.js';
import { sendBody } from './respond.js';

const STATIC_MAX_AGE_SEC = 3600;

const MIME = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
});

const notFound = () => new HttpError(404, 'not_found', 'Not found.');

function decodePath(pathname) {
  try {
    return pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  } catch {
    throw new HttpError(400, 'bad_path', 'Bad request path.');
  }
}

/** Resolve a URL path to a file inside publicDir, refusing anything outside it. */
function resolveInside(publicDir, pathname) {
  const relative = decodePath(pathname);
  const file = path.resolve(publicDir, relative);
  const type = MIME[path.extname(file)];
  if (relative.includes('\0') || !file.startsWith(publicDir + path.sep) || !type) throw notFound();
  return { file, type };
}

async function statFile(file) {
  try {
    const info = await stat(file);
    if (info.isFile()) return info;
  } catch {
    // fall through to the same not-found answer
  }
  throw notFound();
}

/**
 * Serve files from publicDir with an in-memory cache keyed by modified time.
 * @param {string} publicDir
 */
export function createStaticServer(publicDir) {
  const cache = new Map();

  return async function serveStatic(req, res, pathname) {
    const { file, type } = resolveInside(publicDir, pathname);
    const info = await statFile(file);
    const hit = cache.get(file);
    const body = hit?.mtimeMs === info.mtimeMs ? hit.body : await readFile(file);
    cache.set(file, { mtimeMs: info.mtimeMs, body });
    const cacheControl = type.startsWith('text/html') ? 'no-cache' : `public, max-age=${STATIC_MAX_AGE_SEC}`;
    return sendBody(req, res, { status: 200, body, type, headers: { 'cache-control': cacheControl } });
  };
}
