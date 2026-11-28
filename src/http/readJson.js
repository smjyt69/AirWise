import { LIMITS } from '../config/constants.js';
import { HttpError } from '../errors.js';

const tooLarge = () => new HttpError(413, 'too_large', 'Request is too large.');

function assertJsonRequest(req) {
  const type = String(req.headers['content-type'] ?? '').toLowerCase();
  if (!type.startsWith('application/json')) {
    throw new HttpError(415, 'unsupported_media_type', 'Send the request as JSON.');
  }
  if (Number(req.headers['content-length']) > LIMITS.bodyBytes) throw tooLarge();
}

/**
 * Read and parse a size-capped JSON request body.
 * @param {import('node:http').IncomingMessage} req
 */
export async function readJson(req) {
  assertJsonRequest(req);
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > LIMITS.bodyBytes) throw tooLarge();
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'invalid_json', 'Request body is not valid JSON.');
  }
}
