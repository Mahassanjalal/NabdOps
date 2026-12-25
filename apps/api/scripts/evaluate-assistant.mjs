// Golden-question regression check for the permission-aware assistant.
// Usage: API_URL=http://localhost:3001 API_EMAIL=owner@acme.demo API_PASSWORD=Password123! pnpm --filter @signeva/api eval:assistant
const base = (process.env.API_URL || `http://localhost:${process.env.API_PORT || 3001}`).replace(/\/$/, '');
const email = process.env.API_EMAIL || 'owner@acme.demo';
const password = process.env.API_PASSWORD || 'Password123!';

async function request(path, options = {}) {
  const res = await fetch(base + path, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) throw new Error(`${options.method || 'GET'} ${path} failed: HTTP ${res.status} ${data.message || ''}`);
  return data;
}

const auth = await request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
if (!auth.accessToken) { console.error('No access token from login response'); process.exit(1); }
const headers = { Authorization: 'Bearer ' + auth.accessToken };
const orgs = await request('/api/organizations', { headers });
const org = (Array.isArray(orgs) ? orgs : orgs.organizations || orgs.items || [])[0];
if (!org?.id) { console.error('No workspace found for this account'); process.exit(1); }
const report = await request(`/api/organizations/${org.id}/assistant/evaluate`, { method: 'POST', headers, body: '{}' });
console.log(JSON.stringify(report, null, 2));
console.log(`\nAssistant evaluation: ${report.passed}/${report.total} passed, citation rate ${report.citationRate}%`);
process.exit(report.failed ? 1 : 0);
