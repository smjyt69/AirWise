import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { CACHE, LIMITS, RATE_LIMITS } from './config/constants.js';
import { HttpError } from './errors.js';
import { clientKey, createRateLimiter } from './middleware/rateLimit.js';
import { SECURITY_HEADERS } from './middleware/security.js';
import { createApiHandlers } from './routes/api.js';
import { createAirService } from './services/air.js';
import { TtlCache } from './services/cache.js';
import { createGeminiService } from './services/gemini.js';

const gzipAsync = promisify(gzip);
const DEFAULT_PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const MIN_GZIP_BYTES = 1024;
const STATIC_MAX_AGE_SEC = 3600;

const MIME = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
});

/** @param {Buffer|string} body @param {string} type */
const compressible = (body, type) => body.length >= MIN_GZIP_BYTES && /^(text|application\/json|image\/svg)/.test(type);

/**
 * Create the HTTP server (not yet listening). Dependencies are injectable for tests.
 * @param {object} [options]
 * @param {{air?:object, ai?:object}} [options.services]
 * @param {{api:{windowMs:number,max:number}, ai:{windowMs:number,max:number}}} [options.rateLimits]
 * @param {string} [options.publicDir]
 * @param {boolean} [options.trustProxy]
 * @param {{error:Function}} [options.logger]
 */
export function createApp({
  services = {},
  rateLimits = RATE_LIMITS,
  publicDir = DEFAULT_PUBLIC_DIR,
  trustProxy = process.env.TRUST_PROXY === '1',
  logger = console,
} = {}) {
  const cache = new TtlCache({ maxEntries: CACHE.maxEntries });
  const air = services.air ?? createAirService({ cache });
  const ai = services.ai ?? createGeminiService();
  const handlers = createApiHandlers({ air, ai, cache, logger });
  const limiters = { api: createRateLimiter(rateLimits.api), ai: createRateLimiter(rateLimits.ai) };
  const staticCache = new Map();

  const routes = {
    'GET /healthz': { handler: handlers.health, limiter: null },
    'GET /api/geocode': { handler: handlers.geocode, limiter: 'api' },
    'POST /api/plan': { handler: handlers.plan, limiter: 'ai', body: true },
    'POST /api/chat': { handler: handlers.chat, limiter: 'ai', body: true },
  };

  async function sendBody(req, res, status, body, type, extraHeaders = {}) {
    const wantsGzip = compressible(body, type) && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));
    const headers = { ...SECURITY_HEADERS, 'content-type': type, vary: 'accept-encoding', ...extraHeaders };
    let payload = body;
    if (wantsGzip) {
      payload = await gzipAsync(body);
      headers['content-encoding'] = 'gzip';
    }
    headers['content-length'] = Buffer.byteLength(payload);
    res.writeHead(status, headers);
    res.end(req.method === 'HEAD' ? undefined : payload);
  }

  const sendJson = (req, res, status, data, extra) =>
    sendBody(req, res, status, Buffer.from(JSON.stringify(data)), MIME['.json'], { 'cache-control': 'no-store', ...extra });

  function sendError(req, res, error) {
    const known = error instanceof HttpError;
    if (!known) logger.error(`unhandled error: ${error?.message ?? 'unknown'}`);
    const status = known ? error.status : 500;
    const body = { error: { code: known ? error.code : 'internal_error', message: known ? error.message : 'Something went wrong. Please try again.' } };
    if (status === 413) res.on('finish', () => req.destroy());
    return sendJson(req, res, status, body);
  }

  async function readJson(req) {
    if (!String(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
      throw new HttpError(415, 'unsupported_media_type', 'Send the request as JSON.');
    }
    if (Number(req.headers['content-length']) > LIMITS.bodyBytes) throw new HttpError(413, 'too_large', 'Request is too large.');
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > LIMITS.bodyBytes) throw new HttpError(413, 'too_large', 'Request is too large.');
      chunks.push(chunk);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      throw new HttpError(400, 'invalid_json', 'Request body is not valid JSON.');
    }
  }

  async function serveStatic(req, res, pathname) {
    let relative;
    try {
      relative = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
    } catch {
      throw new HttpError(400, 'bad_path', 'Bad request path.');
    }
    const file = path.resolve(publicDir, relative);
    const type = MIME[path.extname(file)];
    if (relative.includes('\0') || !file.startsWith(publicDir + path.sep) || !type) {
      throw new HttpError(404, 'not_found', 'Not found.');
    }
    let info;
    try {
      info = await stat(file);
    } catch {
      throw new HttpError(404, 'not_found', 'Not found.');
    }
    if (!info.isFile()) throw new HttpError(404, 'not_found', 'Not found.');
    const cached = staticCache.get(file);
    const body = cached?.mtimeMs === info.mtimeMs ? cached.body : await readFile(file);
    staticCache.set(file, { mtimeMs: info.mtimeMs, body });
    const cacheControl = type.startsWith('text/html') ? 'no-cache' : `public, max-age=${STATIC_MAX_AGE_SEC}`;
    return sendBody(req, res, 200, body, type, { 'cache-control': cacheControl });
  }

  async function handle(req, res) {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const route = routes[`${req.method} ${url.pathname}`];

    if (route) {
      if (route.limiter) {
        const verdict = limiters[route.limiter](`${route.limiter}:${clientKey(req, trustProxy)}`);
        if (!verdict.allowed) {
          res.setHeader('retry-after', String(verdict.retryAfterSec));
          throw new HttpError(429, 'rate_limited', 'Too many requests. Please wait a moment and try again.');
        }
      }
      const body = route.body ? await readJson(req) : undefined;
      const result = await route.handler({ query: url.searchParams, body });
      return sendJson(req, res, result.status, result.body);
    }

    if (url.pathname.startsWith('/api/') || url.pathname === '/healthz') {
      const methods = Object.keys(routes).filter((k) => k.endsWith(` ${url.pathname}`)).map((k) => k.split(' ')[0]);
      if (methods.length) throw Object.assign(new HttpError(405, 'method_not_allowed', 'Method not allowed.'), { allow: methods.join(', ') });
      throw new HttpError(404, 'not_found', 'Not found.');
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'method_not_allowed', 'Method not allowed.');
    return serveStatic(req, res, url.pathname);
  }

  return createServer((req, res) => {
    handle(req, res).catch((error) => {
      if (error?.allow) res.setHeader('allow', error.allow);
      return sendError(req, res, error);
    });
  });
}
