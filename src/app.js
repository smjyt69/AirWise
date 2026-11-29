import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CACHE, RATE_LIMITS } from './config/constants.js';
import { HttpError } from './errors.js';
import { createErrorSender, sendJson } from './http/respond.js';
import { readJson } from './http/readJson.js';
import { createStaticServer } from './http/static.js';
import { clientKey, createRateLimiter } from './middleware/rateLimit.js';
import { createApiHandlers } from './routes/api.js';
import { createAirService } from './services/air.js';
import { TtlCache } from './services/cache.js';
import { createGeminiService } from './services/gemini.js';

const DEFAULT_PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

const methodNotAllowed = () => new HttpError(405, 'method_not_allowed', 'Method not allowed.');

/** Build the route table. `limiter` names which rate limiter guards the route. */
function buildRoutes(handlers) {
  return {
    'GET /healthz': { handler: handlers.health, limiter: null },
    'GET /api/geocode': { handler: handlers.geocode, limiter: 'api' },
    'POST /api/plan': { handler: handlers.plan, limiter: 'ai', body: true },
    'POST /api/chat': { handler: handlers.chat, limiter: 'ai', body: true },
  };
}

/** Throw a 405 (with an Allow header) or a 404 for an unknown API path. */
function rejectUnknownApi(routes, pathname) {
  const methods = Object.keys(routes)
    .filter((key) => key.endsWith(` ${pathname}`))
    .map((key) => key.split(' ')[0]);
  if (methods.length) throw Object.assign(methodNotAllowed(), { allow: methods.join(', ') });
  throw new HttpError(404, 'not_found', 'Not found.');
}

/**
 * Create the HTTP server (not yet listening). Dependencies are injectable for tests.
 * @param {object} [options]
 * @param {{air?:import('./types.js').AirService, ai?:import('./types.js').AiService}} [options.services]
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
  const routes = buildRoutes(createApiHandlers({ air, ai, cache, logger }));
  const limiters = { api: createRateLimiter(rateLimits.api), ai: createRateLimiter(rateLimits.ai) };
  const serveStatic = createStaticServer(publicDir);
  const sendError = createErrorSender(logger);

  function enforceLimit(route, req, res) {
    if (!route.limiter) return;
    const verdict = limiters[route.limiter](`${route.limiter}:${clientKey(req, trustProxy)}`);
    if (verdict.allowed) return;
    res.setHeader('retry-after', String(verdict.retryAfterSec));
    throw new HttpError(429, 'rate_limited', 'Too many requests. Please wait a moment and try again.');
  }

  async function runRoute(route, { req, res, url }) {
    enforceLimit(route, req, res);
    const body = route.body ? await readJson(req) : undefined;
    const result = await route.handler({ query: url.searchParams, body });
    return sendJson(req, res, { status: result.status, data: result.body });
  }

  async function handle(req, res) {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const route = routes[`${req.method} ${url.pathname}`];
    if (route) return runRoute(route, { req, res, url });
    if (url.pathname.startsWith('/api/') || url.pathname === '/healthz') rejectUnknownApi(routes, url.pathname);
    if (req.method !== 'GET' && req.method !== 'HEAD') throw methodNotAllowed();
    return serveStatic(req, res, url.pathname);
  }

  return createServer((req, res) => {
    handle(req, res).catch((error) => {
      if (error?.allow) res.setHeader('allow', error.allow);
      return sendError(req, res, error);
    });
  });
}
