/** Thin wrappers around fetch for the AirWise API. */

const CLIENT_TIMEOUT_MS = 30_000;

/**
 * @param {string} path
 * @param {RequestInit} [options]
 * @returns {Promise<any>}
 */
async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(path, { ...options, signal: AbortSignal.timeout(CLIENT_TIMEOUT_MS) });
  } catch {
    throw new Error('Could not reach AirWise. Check your connection and try again.');
  }
  let data = null;
  try {
    data = await response.json();
  } catch {
    // fall through to the generic message below
  }
  if (!response.ok) {
    throw new Error(data?.error?.message ?? 'Something went wrong. Please try again.');
  }
  return data;
}

/** @param {string} query */
export const searchCities = (query) => request(`/api/geocode?q=${encodeURIComponent(query)}`);

/**
 * @param {string} path
 * @param {Record<string, unknown>} body
 */
export const postJson = (path, body) =>
  request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
