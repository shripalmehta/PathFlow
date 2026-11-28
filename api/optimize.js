'use strict';

/**
 * POST /api/optimize — server-side proxy to the OpenRouteService optimisation (VROOM) endpoint.
 *
 * Why it exists: the ORS API key stays in a server-side environment variable (ORS_API_KEY) and never
 * reaches the browser; it also keeps the browser on a single origin (no CORS, no key in page source).
 *
 * Uses only plain Node (req/res) APIs, so it runs unchanged as a Vercel Function and under dev-server.js.
 */

// HeiGIT retired api.openrouteservice.org (it now answers HTTP 410 "Deprecated HeiGIT API URL").
// Optimisation (VROOM) now lives at api.heigit.org/vroom/v0. Override with ORS_UPSTREAM_URL (https only),
// e.g. for a self-hosted VROOM, without a code change.
const DEFAULT_UPSTREAM_URL = 'https://api.heigit.org/vroom/v0';
function upstreamUrl() {
  const u = (process.env.ORS_UPSTREAM_URL || '').trim();
  return /^https:\/\//.test(u) ? u : DEFAULT_UPSTREAM_URL;
}
const TIMEOUT_MS = 25000;
const MAX_BODY_BYTES = 256 * 1024;
// Sanity caps to limit abuse of the shared key. They sit well above ORS's own free-tier limits
// (3 vehicles / 50 jobs), so ORS remains the one that reports those limits to the user.
const MAX_JOBS = 200;
const MAX_VEHICLES = 20;

function send(res, status, payload, contentType) {
  res.statusCode = status;
  res.setHeader('Content-Type', contentType || 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(typeof payload === 'string' ? payload : JSON.stringify(payload));
}
const fail = (res, status, code, message) => send(res, status, { error: { code, message } });

async function readJson(req) {
  // Vercel pre-parses JSON bodies into req.body; plain Node (dev-server.js) does not.
  let raw = req.body;
  if (raw && typeof raw === 'object' && !Buffer.isBuffer(raw)) return raw;
  if (Buffer.isBuffer(raw)) raw = raw.toString('utf8');
  if (typeof raw !== 'string') {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) throw Object.assign(new Error('Request body too large'), { code: 'too_large' });
      chunks.push(chunk);
    }
    raw = Buffer.concat(chunks).toString('utf8');
  }
  return JSON.parse(raw);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return fail(res, 405, 'method_not_allowed', 'Use POST.');
  }

  const key = process.env.ORS_API_KEY;
  if (!key) {
    return fail(res, 500, 'server_not_configured',
      'The server has no ORS_API_KEY configured. Add it under Vercel → Project Settings → Environment Variables ' +
      '(or in .env.local for local development) and redeploy.');
  }

  let body;
  try {
    body = await readJson(req);
  } catch (e) {
    return e && e.code === 'too_large'
      ? fail(res, 413, 'too_large', 'Request body too large.')
      : fail(res, 400, 'bad_json', 'Request body is not valid JSON.');
  }

  if (!body || !Array.isArray(body.jobs) || !Array.isArray(body.vehicles) || !body.jobs.length || !body.vehicles.length) {
    return fail(res, 400, 'bad_request', 'Body must contain non-empty "jobs" and "vehicles" arrays.');
  }
  if (body.jobs.length > MAX_JOBS || body.vehicles.length > MAX_VEHICLES) {
    return fail(res, 400, 'too_many', `At most ${MAX_JOBS} jobs and ${MAX_VEHICLES} vehicles are accepted per request.`);
  }

  // Forward only the fields the app uses
  const payload = { jobs: body.jobs, vehicles: body.vehicles };
  if (body.options && typeof body.options === 'object') payload.options = body.options;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let upstream, text;
  try {
    upstream = await fetch(upstreamUrl(), {
      method: 'POST',
      headers: { Authorization: key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    text = await upstream.text();
  } catch (e) {
    return e && e.name === 'AbortError'
      ? fail(res, 504, 'upstream_timeout', 'OpenRouteService did not respond in time. Try again.')
      : fail(res, 502, 'upstream_unreachable', 'Could not reach OpenRouteService: ' + (e && e.message ? e.message : 'network error'));
  } finally {
    clearTimeout(timer);
  }

  // Relay ORS's status and body untouched so the app can show the real reason (never log or echo the key).
  const type = upstream.headers.get('content-type') || '';
  if (!type.includes('json')) {
    return fail(res, upstream.status >= 400 ? upstream.status : 502, 'upstream_error',
      'Unexpected response from OpenRouteService: ' + text.slice(0, 200));
  }
  if (!upstream.ok) console.error('ORS upstream returned HTTP', upstream.status);
  return send(res, upstream.status, text, type);
};
