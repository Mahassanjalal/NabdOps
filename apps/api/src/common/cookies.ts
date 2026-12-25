import { randomBytes } from 'crypto';

export const ACCESS_COOKIE = 'signeva_access';
export const REFRESH_COOKIE = 'signeva_refresh';
export const CSRF_COOKIE = 'signeva_csrf';
export const CSRF_HEADER = 'x-csrf-token';

export function parseCookies(header?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const raw = part.slice(index + 1).trim();
    if (!key) continue;
    try { out[key] = decodeURIComponent(raw); } catch { out[key] = raw; }
  }
  return out;
}

function secureCookies() {
  return process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === 'true';
}

function ttlSeconds(value: string | undefined, fallback: number) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function accessCookieMaxAgeSeconds() { return ttlSeconds(process.env.JWT_ACCESS_TTL_SECONDS, 900); }
export function refreshCookieMaxAgeSeconds() { return ttlSeconds(process.env.JWT_REFRESH_TTL_SECONDS, 7 * 86400); }

export function setAuthCookies(res: any, tokens: { accessToken: string; refreshToken: string }) {
  const existing = parseCookies(res?.req?.headers?.cookie);
  const csrf = existing[CSRF_COOKIE] || randomBytes(24).toString('hex');
  const common = { secure: secureCookies(), sameSite: 'lax' as const };
  res.cookie(ACCESS_COOKIE, tokens.accessToken, { ...common, httpOnly: true, path: '/api', maxAge: accessCookieMaxAgeSeconds() * 1000 });
  res.cookie(REFRESH_COOKIE, tokens.refreshToken, { ...common, httpOnly: true, path: '/api/auth', maxAge: refreshCookieMaxAgeSeconds() * 1000 });
  // Double-submit CSRF cookie. It is intentionally readable by the web app and must match X-CSRF-Token.
  res.cookie(CSRF_COOKIE, csrf, { ...common, httpOnly: false, path: '/', maxAge: refreshCookieMaxAgeSeconds() * 1000 });
}

export function clearAuthCookies(res: any) {
  const common = { secure: secureCookies(), sameSite: 'lax' as const };
  res.clearCookie(ACCESS_COOKIE, { ...common, httpOnly: true, path: '/api' });
  res.clearCookie(REFRESH_COOKIE, { ...common, httpOnly: true, path: '/api/auth' });
  res.clearCookie(CSRF_COOKIE, { ...common, httpOnly: false, path: '/' });
}
