import { randomUUID } from 'crypto';
import { ACCESS_COOKIE, REFRESH_COOKIE, CSRF_COOKIE, CSRF_HEADER, parseCookies } from './cookies';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function requestPath(req: any) {
  return String(req.originalUrl || req.url || '').split('?')[0];
}

function isExemptFromCsrf(path: string) {
  if (path === '/api/auth/login' || path === '/api/auth/register') return true;
  if (path === '/api/auth/sso/exchange' || path === '/api/auth/sso/callback') return true;
  if (path === '/api/integrations/oauth/callback') return true;
  if (/^\/api\/auth\/saml\/[^/]+\/acs$/.test(path)) return true;
  return false;
}

/** Attach a request id and W3C trace id (from traceparent when present) to the request and response. */
export function requestContextMiddleware(req: any, res: any, next: () => void) {
  const incoming = String(req.headers['x-request-id'] || '').trim();
  const requestId = /^[A-Za-z0-9._:-]{8,100}$/.test(incoming) ? incoming : randomUUID();
  const traceparent = String(req.headers.traceparent || '').trim();
  const match = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/.exec(traceparent);
  req.requestId = requestId;
  req.traceId = match ? match[1] : requestId.replace(/-/g, '').slice(0, 32).padEnd(32, '0');
  req.traceFlags = match ? match[3] : '01';
  req.startTime = process.hrtime.bigint();
  res.setHeader('X-Request-Id', requestId);
  next();
}

/** Double-submit CSRF protection for unsafe requests authenticated with cookies. Bearer-only API clients are unaffected. */
export function csrfProtectionMiddleware(req: any, res: any, next: () => void) {
  if (SAFE_METHODS.has(req.method)) return next();
  const cookies = parseCookies(req.headers.cookie);
  const hasAuthCookie = !!(cookies[ACCESS_COOKIE] || cookies[REFRESH_COOKIE]);
  if (!hasAuthCookie || isExemptFromCsrf(requestPath(req))) return next();
  const cookieToken = cookies[CSRF_COOKIE];
  const headerToken = req.headers[CSRF_HEADER];
  if (!cookieToken || !headerToken || headerToken !== cookieToken) {
    return res.status(403).json({
      statusCode: 403,
      path: requestPath(req),
      timestamp: new Date().toISOString(),
      message: 'CSRF validation failed'
    });
  }
  next();
}
