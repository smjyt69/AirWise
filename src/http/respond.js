import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { HttpError } from '../errors.js';
import { SECURITY_HEADERS } from '../middleware/security.js';

const gzipAsync = promisify(gzip);
const MIN_GZIP_BYTES = 1024;
const JSON_TYPE = 'application/json; charset=utf-8';

/** @param {Buffer|string} body @param {string} type */
const compressible = (body, type) => body.length >= MIN_GZIP_BYTES && /^(text|application\/json|image\/svg)/.test(type);

const acceptsGzip = (req) => /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));

/**
 * Send a body with the security headers, gzipping text when the client accepts it.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {{status:number, body:Buffer|string, type:string, headers?:object}} reply
 */
export async function sendBody(req, res, { status, body, type, headers = {} }) {
  const all = { ...SECURITY_HEADERS, 'content-type': type, vary: 'accept-encoding', ...headers };
  let payload = body;
  if (compressible(body, type) && acceptsGzip(req)) {
    payload = await gzipAsync(body);
    all['content-encoding'] = 'gzip';
  }
  all['content-length'] = Buffer.byteLength(payload);
  res.writeHead(status, all);
  res.end(req.method === 'HEAD' ? undefined : payload);
}

/**
 * Send a JSON document that must never be cached.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {{status:number, data:unknown, headers?:Record<string, string>}} reply
 */
export function sendJson(req, res, { status, data, headers }) {
  const body = Buffer.from(JSON.stringify(data));
  return sendBody(req, res, { status, body, type: JSON_TYPE, headers: { 'cache-control': 'no-store', ...headers } });
}

/**
 * Turn any error into a safe JSON reply. Unknown errors are logged, never shown.
 * @param {{error:Function}} logger
 */
export function createErrorSender(logger) {
  return function sendError(req, res, error) {
    const known = error instanceof HttpError;
    if (!known) logger.error(`unhandled error: ${error?.message ?? 'unknown'}`);
    const data = {
      error: {
        code: known ? error.code : 'internal_error',
        message: known ? error.message : 'Something went wrong. Please try again.',
      },
    };
    const status = known ? error.status : 500;
    if (status === 413) res.on('finish', () => req.destroy());
    return sendJson(req, res, { status, data });
  };
}
