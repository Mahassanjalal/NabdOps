#!/usr/bin/env node
/**
 * Integration verification for critical API behaviour.
 * Run against a disposable/test backend:  node scripts/verify-api.mjs
 * Env: API_URL, E2E_OWNER_EMAIL, E2E_OWNER_PASSWORD, E2E_MEMBER_EMAIL, E2E_MEMBER_PASSWORD
 */
import assert from 'node:assert/strict';

const BASE = (process.env.API_URL || 'http://localhost:3001').replace(/\/$/, '');
const OWNER = { email: process.env.E2E_OWNER_EMAIL || 'owner@acme.demo', password: process.env.E2E_OWNER_PASSWORD || 'Password123!' };
const MEMBER = { email: process.env.E2E_MEMBER_EMAIL || 'dev@acme.demo', password: process.env.E2E_MEMBER_PASSWORD || 'Password123!' };
const results = [];

class CookieJar {
  cookies = new Map();
  absorb(res) {
    const lines = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const line of lines) {
      const parts = line.split(';');
      const [name, ...rest] = parts[0].split('=');
      if (!name) continue;
      const value = rest.join('=');
      if (/max-age=0/i.test(line) || value === '') this.cookies.delete(name.trim());
      else this.cookies.set(name.trim(), value);
    }
  }
  header() { return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; '); }
  has(name) { return this.cookies.has(name); }
  get(name) { return this.cookies.get(name) || ''; }
}

async function request(jar, path, { method = 'GET', body, headers = {}, authMode = false, csrf = true } = {}) {
  const h = { Accept: 'application/json', ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (jar?.header()) h.Cookie = jar.header();
  if (authMode) h['X-Auth-Mode'] = 'cookie';
  if (csrf && jar && !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) {
    const csrfToken = jar.get('signeva_csrf');
    if (csrfToken) h['X-CSRF-Token'] = csrfToken;
  }
  const res = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
  jar?.absorb(res);
  const text = await res.text();
  let json;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  return { res, json, text };
}

async function test(name, fn) {
  try {
    await fn();
    results.push({ name, pass: true });
    console.log(`PASS  ${name}`);
  } catch (error) {
    results.push({ name, pass: false, error });
    console.log(`FAIL  ${name}: ${String(error?.message || error).slice(0, 400)}`);
  }
}

const ownerJar = new CookieJar();
const memberJar = new CookieJar();
let ownerOrgId = '';
let ownerCookieLines = [];

await test('health endpoint reports database up', async () => {
  const { res, json } = await request(null, '/api/health');
  assert.equal(res.status, 200);
  assert.equal(json.database, 'up');
});

await test('security headers and request id are present', async () => {
  const { res } = await request(null, '/api/health');
  assert.ok(res.headers.get('x-request-id'), 'missing X-Request-Id');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

await test('cookie login sets HttpOnly access and refresh cookies plus readable CSRF cookie', async () => {
  const { res, json } = await request(ownerJar, '/api/auth/login', { method: 'POST', body: OWNER, authMode: true, csrf: false });
  assert.ok([200, 201].includes(res.status), `login status ${res.status}`);
  assert.equal(json.user.email, OWNER.email);
  ownerCookieLines = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  const access = ownerCookieLines.find(x => x.startsWith('signeva_access='));
  const refresh = ownerCookieLines.find(x => x.startsWith('signeva_refresh='));
  const csrf = ownerCookieLines.find(x => x.startsWith('signeva_csrf='));
  assert.ok(access && /HttpOnly/i.test(access) && /SameSite=Lax/i.test(access), 'access cookie flags');
  assert.ok(refresh && /HttpOnly/i.test(refresh) && /Path=\/api\/auth/i.test(refresh), 'refresh cookie flags');
  assert.ok(csrf && !/HttpOnly/i.test(csrf), 'CSRF cookie must be readable by the web app');
  assert.ok(!json.accessToken && !json.refreshToken, 'cookie mode must not expose tokens in the response body');
});

await test('cookie session loads /auth/me without an Authorization header', async () => {
  const { res, json } = await request(ownerJar, '/api/auth/me', { authMode: true });
  assert.equal(res.status, 200);
  assert.equal(json.email, OWNER.email);
});

await test('protected endpoint rejects anonymous requests', async () => {
  const { res } = await request(null, '/api/organizations');
  assert.equal(res.status, 401);
});

await test('cookie mutations require a matching CSRF header', async () => {
  const orgs = await request(ownerJar, '/api/organizations');
  ownerOrgId = (orgs.json || []).find(o => o.slug === 'acme-delivery')?.id || (orgs.json || [])[0]?.id || '';
  assert.ok(ownerOrgId, 'no workspace found for owner');
  const missing = await request(ownerJar, `/api/organizations/${ownerOrgId}/projects`, { method: 'POST', body: { name: 'CSRF test', status: 'PLANNING', priority: 'MEDIUM' }, csrf: false });
  assert.equal(missing.res.status, 403);
});

await test('collection endpoints paginate and return metadata headers', async () => {
  const { res, json } = await request(ownerJar, `/api/organizations/${ownerOrgId}/projects?page=1&limit=1`);
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(json));
  assert.ok(json.length <= 1);
  assert.equal(res.headers.get('x-limit'), '1');
  assert.ok(Number(res.headers.get('x-total-count')) >= json.length);
});

await test('invalid DTO fields are rejected', async () => {
  const { res } = await request(ownerJar, `/api/organizations/${ownerOrgId}/projects`, { method: 'POST', body: { name: 'Validation test', unexpectedField: true } });
  assert.equal(res.status, 400);
});

await test('idempotency key replays the first mutation result', async () => {
  const name = `E2E idempotency ${Date.now()}`;
  const key = `verify-${Date.now()}`;
  const first = await request(ownerJar, `/api/organizations/${ownerOrgId}/projects`, { method: 'POST', body: { name, status: 'PLANNING', priority: 'MEDIUM' }, headers: { 'Idempotency-Key': key } });
  assert.ok([200, 201].includes(first.res.status), `first create ${first.res.status}`);
  assert.ok(first.json?.id);
  const second = await request(ownerJar, `/api/organizations/${ownerOrgId}/projects`, { method: 'POST', body: { name, status: 'PLANNING', priority: 'MEDIUM' }, headers: { 'Idempotency-Key': key } });
  assert.ok([200, 201].includes(second.res.status));
  assert.equal(second.json?.id, first.json.id);
  const list = await request(ownerJar, `/api/organizations/${ownerOrgId}/projects?limit=200`);
  assert.equal((list.json || []).filter(p => p.name === name).length, 1, 'duplicate project was created');
  await request(ownerJar, `/api/organizations/${ownerOrgId}/projects/${first.json.id}/archive`, { method: 'POST', body: {} });
});

await test('refresh rotates cookies and keeps the session valid', async () => {
  const { res } = await request(ownerJar, '/api/auth/refresh', { method: 'POST', body: {}, authMode: true });
  assert.ok([200, 201].includes(res.status), `refresh status ${res.status}`);
  const me = await request(ownerJar, '/api/auth/me', { authMode: true });
  assert.equal(me.res.status, 200);
});

await test('RBAC blocks member writes but allows reads', async () => {
  const login = await request(memberJar, '/api/auth/login', { method: 'POST', body: MEMBER, authMode: true, csrf: false });
  assert.ok([200, 201].includes(login.res.status), 'member login failed');
  const read = await request(memberJar, `/api/organizations/${ownerOrgId}/delivery-health`);
  assert.equal(read.res.status, 200);
  const write = await request(memberJar, `/api/organizations/${ownerOrgId}/projects`, { method: 'POST', body: { name: 'Member should not create', status: 'PLANNING', priority: 'MEDIUM' } });
  assert.equal(write.res.status, 403);
});

await test('login attempts are rate limited per email', async () => {
  const jar = new CookieJar();
  const email = `nobody-${Date.now()}@example.com`;
  let limited = null;
  for (let i = 0; i < 11; i++) {
    const attempt = await request(jar, '/api/auth/login', { method: 'POST', body: { email, password: 'WrongPassword123!' }, authMode: true, csrf: false });
    if (attempt.res.status === 429) { limited = attempt; break; }
  }
  assert.ok(limited, 'expected HTTP 429 after repeated login failures');
  assert.ok(Number(limited.res.headers.get('retry-after')) > 0, 'missing Retry-After');
});

await test('metrics endpoint exposes latency percentiles', async () => {
  const { res, text } = await request(null, '/api/metrics');
  if (res.status === 404) {
    const token = process.env.METRICS_TOKEN;
    assert.ok(!token, 'metrics hidden although METRICS_TOKEN is configured');
    return;
  }
  assert.equal(res.status, 200);
  assert.match(text, /signeva_http_latency_ms\{quantile="0\.95"\}/);
});

await test('logout clears cookies and invalidates the session', async () => {
  const logout = await request(ownerJar, '/api/auth/logout', { method: 'POST', body: {}, authMode: true });
  assert.ok([200, 201].includes(logout.res.status));
  const me = await request(ownerJar, '/api/auth/me', { authMode: true });
  assert.equal(me.res.status, 401);
});

const failed = results.filter(r => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
