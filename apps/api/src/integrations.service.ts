import { BadRequestException, ForbiddenException, Injectable, InternalServerErrorException, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { IntegrationProvider, Prisma } from '@prisma/client';
import { PrismaService } from './prisma.module';
import { CreateIntegrationDto, UpdateIntegrationDto } from './integrations.dto';
import { WorkspaceAccessService } from './common/workspace-access.service';
import { Pagination, parsePagination } from './common/pagination';
import { ExternalHttpService } from './common/external-http.service';
import { JobLockService } from './common/job-lock.service';

type Actor = { id: string };
type WorkItem = { externalId: string; projectKey?: string; title: string; description?: string; workItemType?: string; status?: string; priority?: string; assigneeName?: string; assigneeEmail?: string; externalUrl: string; dueDate?: Date; sourceUpdatedAt?: Date };
type Credentials = { accessToken: string; refreshToken?: string; expiresAt?: number };

const MAPPING_KEYS = ['statusField', 'priorityField', 'assigneeField', 'dueDateField'];
const OAUTH_PROVIDERS = ['JIRA_CLOUD', 'AZURE_DEVOPS'];

@Injectable()
export class IntegrationsService implements OnModuleInit, OnModuleDestroy {
  private timer: any;
  constructor(private db: PrismaService, private guard: WorkspaceAccessService, private http: ExternalHttpService, private locks: JobLockService) {}
  onModuleInit() {
    if (process.env.DISABLE_SCHEDULER === 'true') return;
    this.timer = setInterval(() => { this.processScheduledSyncs().catch(() => undefined); }, 300000);
    this.timer.unref?.();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async processScheduledSyncs() {
    const connections = await this.db.integrationConnection.findMany({ where: { status: 'CONNECTED' }, select: { id: true, organizationId: true, syncIntervalMinutes: true, lastSyncAt: true } });
    const due = connections.filter(c => {
      const intervalMs = Math.max(5, c.syncIntervalMinutes || 60) * 60000;
      const last = c.lastSyncAt ? new Date(c.lastSyncAt).getTime() : 0;
      return !last || Date.now() - last >= intervalMs;
    });
    if (!due.length) return { processed: 0 };
    const orgIds = [...new Set(due.map(c => c.organizationId))];
    const members = await this.db.membership.findMany({
      where: { organizationId: { in: orgIds }, role: { in: ['OWNER', 'ADMIN', 'MANAGER'] } },
      orderBy: { joinedAt: 'asc' },
      select: { organizationId: true, userId: true }
    });
    const actorByOrg = new Map<string, string>();
    for (const member of members) if (!actorByOrg.has(member.organizationId)) actorByOrg.set(member.organizationId, member.userId);
    let processed = 0;
    for (const c of due) {
      const actorId = actorByOrg.get(c.organizationId);
      if (!actorId) continue;
      try { await this.sync(c.organizationId, c.id, { id: actorId }); processed++; } catch { /* recorded on the connection or skipped because another instance holds the lock */ }
    }
    return { processed };
  }

  private async access(orgId: string, userId: string, write = false) {
    await this.guard.require(orgId, userId, write ? 'manage' : 'read', 'Only workspace owners, admins, and managers can manage integrations');
  }
  private key() {
    const v = process.env.INTEGRATION_ENCRYPTION_KEY || '';
    if (!/^[a-fA-F0-9]{64}$/.test(v)) throw new InternalServerErrorException('Set INTEGRATION_ENCRYPTION_KEY to 32 random bytes encoded as 64 hexadecimal characters');
    return Buffer.from(v, 'hex');
  }
  private encrypt(v: string) {
    const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', this.key(), iv), data = Buffer.concat([c.update(v, 'utf8'), c.final()]);
    return [iv.toString('hex'), c.getAuthTag().toString('hex'), data.toString('hex')].join('.');
  }
  private decrypt(v: string) {
    const [iv, tag, data] = v.split('.'), d = createDecipheriv('aes-256-gcm', this.key(), Buffer.from(iv, 'hex'));
    d.setAuthTag(Buffer.from(tag, 'hex'));
    return Buffer.concat([d.update(Buffer.from(data, 'hex')), d.final()]).toString('utf8');
  }
  private base(provider: IntegrationProvider, value: string) {
    if (provider === 'GITHUB_ISSUES') return 'https://api.github.com';
    if (provider === 'LINEAR') return 'https://api.linear.app';
    let u: URL;
    try { u = new URL(value); } catch { throw new BadRequestException('Enter a valid provider URL'); }
    const h = u.hostname.toLowerCase();
    const ok = provider === 'JIRA_CLOUD' ? h.endsWith('.atlassian.net') : h === 'dev.azure.com' || h.endsWith('.visualstudio.com');
    if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || !ok) throw new BadRequestException('Use HTTPS with a valid Jira Cloud (*.atlassian.net) or Azure DevOps (dev.azure.com / *.visualstudio.com) host');
    return u.toString().replace(/\/$/, '');
  }
  private async get(orgId: string, id: string) {
    const c = await this.db.integrationConnection.findFirst({ where: { id, organizationId: orgId } });
    if (!c) throw new NotFoundException('Integration not found');
    return c;
  }
  private safe(c: any) { const { encryptedCredential, ...v } = c; return v; }
  private parseCred(c: any): Credentials {
    const raw = this.decrypt(c.encryptedCredential);
    if (raw.startsWith('{')) { try { const j = JSON.parse(raw); return { accessToken: j.accessToken || j.token || '', refreshToken: j.refreshToken, expiresAt: j.expiresAt }; } catch { /* fall through to PAT */ } }
    return { accessToken: raw };
  }
  private async credential(c: any): Promise<Credentials> {
    const cred = this.parseCred(c);
    if (cred.refreshToken && cred.expiresAt && cred.expiresAt < Date.now() + 60000) {
      const refreshed = await this.refreshOAuth(c, cred);
      await this.db.integrationConnection.update({ where: { id: c.id }, data: { encryptedCredential: this.encrypt(JSON.stringify(refreshed)) } });
      return refreshed;
    }
    return cred;
  }
  private parseTokenBody(raw: string, fallbackRefresh?: string): Credentials {
    let data: any = {};
    try { data = JSON.parse(raw); } catch { for (const [k, v] of new URLSearchParams(raw)) data[k] = v; }
    if (!data.access_token) throw new Error('Provider did not return an access token');
    return { accessToken: data.access_token, refreshToken: data.refresh_token || fallbackRefresh, expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000 };
  }
  private async refreshOAuth(c: any, cred: Credentials): Promise<Credentials> {
    if (c.provider === 'JIRA_CLOUD') {
      const clientId = process.env.JIRA_OAUTH_CLIENT_ID, clientSecret = process.env.JIRA_OAUTH_CLIENT_SECRET;
      if (!clientId || !clientSecret) throw new Error('Jira OAuth is not configured');
      const res = await this.http.fetch('jira-oauth', 'https://auth.atlassian.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ grant_type: 'refresh_token', client_id: clientId, client_secret: clientSecret, refresh_token: cred.refreshToken }) }, 20000);
      const raw = await res.text();
      if (!res.ok) throw new Error('Jira OAuth refresh failed: HTTP ' + res.status);
      return this.parseTokenBody(raw, cred.refreshToken);
    }
    if (c.provider === 'AZURE_DEVOPS') {
      const clientSecret = process.env.AZURE_DEVOPS_CLIENT_SECRET;
      if (!clientSecret) throw new Error('Azure DevOps OAuth is not configured');
      const body = new URLSearchParams({ client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer', client_assertion: clientSecret, grant_type: 'refresh_token', refresh_token: cred.refreshToken || '', redirect_uri: this.oauthRedirect() });
      const res = await this.http.fetch('azure-oauth', 'https://app.vssps.visualstudio.com/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: body.toString() }, 20000);
      const raw = await res.text();
      if (!res.ok) throw new Error('Azure DevOps OAuth refresh failed: HTTP ' + res.status);
      return this.parseTokenBody(raw, cred.refreshToken);
    }
    return cred;
  }
  async list(orgId: string, user: Actor) {
    await this.access(orgId, user.id);
    return (await this.db.integrationConnection.findMany({ where: { organizationId: orgId }, include: { _count: { select: { workItems: true } }, syncRuns: { take: 5, orderBy: { startedAt: 'desc' } } }, orderBy: { createdAt: 'desc' } })).map(x => this.safe(x));
  }
  async create(orgId: string, user: Actor, d: CreateIntegrationDto) {
    await this.access(orgId, user.id, true);
    if (d.provider === 'JIRA_CLOUD' && !d.accountEmail) throw new BadRequestException('Jira Cloud requires the Atlassian account email');
    if (d.provider !== 'JIRA_CLOUD' && d.provider !== 'GITHUB_ISSUES' && d.provider !== 'LINEAR' && d.accountEmail) throw new BadRequestException('This provider does not use an account email');
    const c = await this.db.integrationConnection.create({ data: { organizationId: orgId, createdById: user.id, provider: d.provider, name: d.name.trim(), baseUrl: this.base(d.provider, d.baseUrl), accountEmail: d.provider === 'JIRA_CLOUD' ? d.accountEmail?.trim().toLowerCase() : null, encryptedCredential: this.encrypt(d.apiToken), credentialHint: '••••' + d.apiToken.slice(-4), status: 'PENDING', syncIntervalMinutes: d.syncIntervalMinutes ?? 60 } });
    await this.db.auditEvent.create({ data: { organizationId: orgId, actorId: user.id, action: 'integration.created', resource: 'integration', resourceId: c.id, metadata: { provider: c.provider, name: c.name } } });
    return this.safe(c);
  }
  async update(orgId: string, id: string, user: Actor, d: UpdateIntegrationDto) {
    await this.access(orgId, user.id, true);
    const c = await this.get(orgId, id);
    const data: any = {};
    if (d.syncIntervalMinutes !== undefined) {
      const minutes = Number(d.syncIntervalMinutes);
      if (!Number.isInteger(minutes) || minutes < 15 || minutes > 1440) throw new BadRequestException('Sync interval must be between 15 and 1440 minutes');
      data.syncIntervalMinutes = minutes;
    }
    if (d.fieldMapping !== undefined) {
      const mapping: Record<string, string> = {};
      for (const key of MAPPING_KEYS) {
        const value = d.fieldMapping?.[key];
        if (value === undefined || value === null || value === '') continue;
        if (typeof value !== 'string' || value.length > 120) throw new BadRequestException(`Field mapping "${key}" must be a string up to 120 characters`);
        mapping[key] = value.trim();
      }
      data.fieldMapping = Object.keys(mapping).length ? mapping : Prisma.JsonNull;
    }
    const row = await this.db.integrationConnection.update({ where: { id }, data });
    await this.db.auditEvent.create({ data: { organizationId: orgId, actorId: user.id, action: 'integration.updated', resource: 'integration', resourceId: id, metadata: { provider: c.provider, syncIntervalMinutes: data.syncIntervalMinutes ?? c.syncIntervalMinutes, mappingKeys: Object.keys(data.fieldMapping || {}) } } });
    return this.safe(row);
  }
  private async call(c: any, path: string, init: RequestInit = {}) {
    const cred = await this.credential(c);
    const headers: any = { Accept: 'application/json', 'Content-Type': 'application/json', ...(init.headers || {}) };
    if (c.provider === 'JIRA_CLOUD') headers.Authorization = c.accountEmail ? 'Basic ' + Buffer.from(c.accountEmail + ':' + cred.accessToken).toString('base64') : 'Bearer ' + cred.accessToken;
    else if (c.provider === 'AZURE_DEVOPS') headers.Authorization = 'Basic ' + Buffer.from(':' + cred.accessToken).toString('base64');
    else if (c.provider === 'GITHUB_ISSUES') headers.Authorization = 'Bearer ' + cred.accessToken;
    else headers.Authorization = cred.accessToken;
    const breaker = c.provider === 'JIRA_CLOUD' ? 'jira-api' : c.provider === 'AZURE_DEVOPS' ? 'azure-devops-api' : c.provider === 'GITHUB_ISSUES' ? 'github-api' : 'linear-api';
    const r = await this.http.fetch(breaker, c.baseUrl + path, { ...init, headers }, 20000);
    const raw = await r.text();
    let data: any = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch { /* non-JSON response */ }
    if (!r.ok) throw new Error(c.provider + ' returned HTTP ' + r.status + ': ' + String(data.message || data.errorMessage || data.error || 'Provider rejected the request').slice(0, 220));
    return data;
  }
  async test(orgId: string, id: string, user: Actor) {
    await this.access(orgId, user.id, true);
    const c = await this.get(orgId, id);
    try {
      if (c.provider === 'JIRA_CLOUD') await this.call(c, '/rest/api/3/myself');
      else if (c.provider === 'AZURE_DEVOPS') await this.call(c, '/_apis/connectionData?connectOptions=1&lastChangeId=-1&lastChangeId64=-1&api-version=7.1-preview.1');
      else if (c.provider === 'GITHUB_ISSUES') await this.call(c, '/user');
      else await this.call(c, '/graphql', { method: 'POST', body: JSON.stringify({ query: '{ viewer { id name } }' }) });
      const row = await this.db.integrationConnection.update({ where: { id }, data: { status: 'CONNECTED', lastError: null } });
      return { connection: this.safe(row), message: 'Provider credentials verified' };
    } catch (e: any) {
      const msg = String(e.message || 'Connection failed').slice(0, 300);
      await this.db.integrationConnection.update({ where: { id }, data: { status: 'ERROR', lastError: msg } });
      throw new BadRequestException(msg);
    }
  }
  private text(v: any): string {
    if (!v) return '';
    if (typeof v === 'string') return v;
    if (Array.isArray(v)) return v.map(x => this.text(x)).filter(Boolean).join(' ');
    if (typeof v === 'object') return v.type === 'text' ? (v.text || '') : this.text(v.content || []);
    return '';
  }
  private nameOf(v: any): string | undefined {
    if (!v) return undefined;
    if (typeof v === 'string') return v;
    if (typeof v === 'object') return v.name || v.value || v.displayName || v.uniqueName || v.login || undefined;
    return undefined;
  }
  private mapping(c: any) { return (c.fieldMapping || {}) as Record<string, string>; }
  private async jira(c: any, since?: Date): Promise<WorkItem[]> {
    const out: WorkItem[] = [];
    const m = this.mapping(c);
    let start = 0;
    const sinceClause = since ? `updated >= "${new Date(since.getTime() - 600000).toISOString().slice(0, 16).replace('T', ' ').replace(/-/g, '/')}" ` : '';
    for (let page = 0; page < 5; page++) {
      const fields = [...new Set(['summary', 'description', 'issuetype', 'status', 'priority', 'assignee', 'duedate', 'updated', 'project', m.statusField, m.priorityField, m.assigneeField, m.dueDateField].filter(Boolean))].join(',');
      const p = new URLSearchParams({ jql: sinceClause + 'ORDER BY updated DESC', startAt: String(start), maxResults: '100', fields });
      const d = await this.call(c, '/rest/api/3/search?' + p.toString());
      const issues = d.issues || [];
      for (const x of issues) {
        const f = x.fields || {};
        const due = m.dueDateField ? f[m.dueDateField] : f.duedate;
        out.push({ externalId: String(x.id), projectKey: f.project?.key, title: f.summary || x.key, description: this.text(f.description).slice(0, 5000) || undefined, workItemType: f.issuetype?.name, status: this.nameOf(m.statusField ? f[m.statusField] : f.status), priority: this.nameOf(m.priorityField ? f[m.priorityField] : f.priority), assigneeName: m.assigneeField ? this.nameOf(f[m.assigneeField]) : f.assignee?.displayName, assigneeEmail: m.assigneeField ? undefined : f.assignee?.emailAddress, externalUrl: c.baseUrl + '/browse/' + x.key, dueDate: due ? new Date(due) : undefined, sourceUpdatedAt: f.updated ? new Date(f.updated) : undefined });
      }
      if (!issues.length || issues.length < 100 || start + issues.length >= (d.total || 0)) break;
      start += issues.length;
    }
    return out;
  }
  private async azure(c: any, since?: Date): Promise<WorkItem[]> {
    const m = this.mapping(c);
    const statusField = m.statusField || 'System.State', priorityField = m.priorityField || 'Microsoft.VSTS.Common.Priority', assigneeField = m.assigneeField || 'System.AssignedTo', dueField = m.dueDateField || 'Microsoft.VSTS.Scheduling.FinishDate';
    const where = since ? `WHERE [System.ChangedDate] > '${since.toISOString().slice(0, 19)}' ` : '';
    const q = { query: `SELECT [System.Id] FROM WorkItems ${where}ORDER BY [System.ChangedDate] DESC` };
    const d = await this.call(c, '/_apis/wit/wiql?api-version=7.1', { method: 'POST', body: JSON.stringify(q) });
    const refs = (d.workItems || []).slice(0, 200), out: WorkItem[] = [];
    for (let i = 0; i < refs.length; i += 200) {
      const ids = refs.slice(i, i + 200).map((x: any) => x.id).join(',');
      if (!ids) continue;
      const batch = await this.call(c, '/_apis/wit/workitems?ids=' + ids + '&$expand=fields&api-version=7.1');
      for (const x of batch.value || []) {
        const f = x.fields || {}, a = f[assigneeField];
        out.push({ externalId: String(x.id), projectKey: f['System.TeamProject'], title: f['System.Title'] || 'Untitled work item', description: typeof f['System.Description'] === 'string' ? f['System.Description'].replace(/<[^>]*>/g, ' ').slice(0, 5000) : undefined, workItemType: f['System.WorkItemType'], status: this.nameOf(f[statusField]), priority: f[priorityField] !== undefined ? String(this.nameOf(f[priorityField]) ?? f[priorityField]) : undefined, assigneeName: a?.displayName || a, assigneeEmail: a?.uniqueName, externalUrl: c.baseUrl + '/_workitems/edit/' + x.id, dueDate: f[dueField] ? new Date(f[dueField]) : undefined, sourceUpdatedAt: f['System.ChangedDate'] ? new Date(f['System.ChangedDate']) : undefined });
      }
    }
    return out;
  }
  private async github(c: any, since?: Date): Promise<WorkItem[]> {
    const out: WorkItem[] = [];
    let page = 1;
    for (; page <= 5; page++) {
      const params = new URLSearchParams({ filter: 'assigned', state: 'all', per_page: '100', page: String(page) });
      if (since) params.set('since', since.toISOString());
      const rows = await this.call(c, '/issues?' + params.toString());
      if (!Array.isArray(rows)) break;
      for (const x of rows) {
        if (x.pull_request) continue;
        const repo = String(x.repository_url || x.html_url || '').split('/').slice(-3)[0] || 'github';
        const labels: string[] = (x.labels || []).map((l: any) => typeof l === 'string' ? l : l.name).filter(Boolean);
        const priority = labels.find((l: string) => /priority|high|critical|urgent/i.test(l));
        out.push({ externalId: String(x.id), projectKey: repo, title: x.title || 'Untitled issue', description: String(x.body || '').slice(0, 5000) || undefined, workItemType: 'Issue', status: x.state, priority, assigneeName: x.assignee?.name || x.assignee?.login, assigneeEmail: x.assignee?.email, externalUrl: x.html_url, dueDate: x.milestone?.due_on ? new Date(x.milestone.due_on) : undefined, sourceUpdatedAt: x.updated_at ? new Date(x.updated_at) : undefined });
      }
      if (rows.length < 100) break;
    }
    return out;
  }
  private async linear(c: any, since?: Date): Promise<WorkItem[]> {
    const query = 'query Issues($since: DateTimeOrDuration) { issues(first: 100, filter: { updatedAt: { gte: $since } }, orderBy: updatedAt) { nodes { id identifier title description state { name } priorityLabel assignee { name email } url dueDate updatedAt team { key name } } } }';
    const d = await this.call(c, '/graphql', { method: 'POST', body: JSON.stringify(since ? { query, variables: { since: since.toISOString() } } : { query: query.replace('query Issues($since: DateTimeOrDuration)', 'query Issues').replace('filter: { updatedAt: { gte: $since } }, ', '') }) });
    if (d.errors?.length) throw new Error('Linear returned an error: ' + String(d.errors[0]?.message || '').slice(0, 200));
    const nodes = d.data?.issues?.nodes || [];
    return nodes.map((x: any) => ({ externalId: String(x.id), projectKey: x.team?.key || x.team?.name, title: x.title || x.identifier || 'Untitled issue', description: String(x.description || '').slice(0, 5000) || undefined, workItemType: 'Issue', status: x.state?.name, priority: x.priorityLabel || undefined, assigneeName: x.assignee?.name, assigneeEmail: x.assignee?.email, externalUrl: x.url, dueDate: x.dueDate ? new Date(x.dueDate) : undefined, sourceUpdatedAt: x.updatedAt ? new Date(x.updatedAt) : undefined }));
  }
  private async fetchItems(c: any, since?: Date) {
    if (c.provider === 'JIRA_CLOUD') return this.jira(c, since);
    if (c.provider === 'AZURE_DEVOPS') return this.azure(c, since);
    if (c.provider === 'GITHUB_ISSUES') return this.github(c, since);
    return this.linear(c, since);
  }
  async sync(orgId: string, id: string, user: Actor) {
    await this.access(orgId, user.id, true);
    const c = await this.get(orgId, id);
    return this.locks.withLock(`integration-sync:${id}`, 15 * 60 * 1000, async () => {
      const since = c.lastSyncAt ? new Date(c.lastSyncAt) : undefined;
      const mode = since ? 'INCREMENTAL' : 'FULL';
      const run = await this.db.integrationSyncRun.create({ data: { connectionId: id, mode } });
      try {
        const fetched = await this.fetchItems(c, since);
        const unique = new Map<string, WorkItem>();
        for (const item of fetched) unique.set(item.externalId, item);
        const rows = [...unique.values()];
        const existing = rows.length ? await this.db.externalWorkItem.findMany({ where: { connectionId: id, externalId: { in: rows.map(x => x.externalId) } }, select: { externalId: true } }) : [];
        const existingIds = new Set(existing.map(x => x.externalId));
        const created = rows.filter(x => !existingIds.has(x.externalId)).length;
        const updated = rows.length - created;
        for (let i = 0; i < rows.length; i += 50) {
          const chunk = rows.slice(i, i + 50);
          await this.db.$transaction(chunk.map(item => this.db.externalWorkItem.upsert({
            where: { connectionId_externalId: { connectionId: id, externalId: item.externalId } },
            create: { organizationId: orgId, connectionId: id, ...item },
            update: item
          })));
        }
        const at = new Date();
        await this.db.integrationSyncRun.update({ where: { id: run.id }, data: { status: 'SUCCEEDED', completedAt: at, fetchedCount: fetched.length, createdCount: created, updatedCount: updated } });
        await this.db.integrationConnection.update({ where: { id }, data: { status: 'CONNECTED', lastSyncAt: at, lastError: null } });
        await this.db.auditEvent.create({ data: { organizationId: orgId, actorId: user.id, action: 'integration.synced', resource: 'integration', resourceId: id, metadata: { provider: c.provider, mode, fetched: fetched.length, created, updated } } });
        return { runId: run.id, mode, status: 'SUCCEEDED', fetchedCount: fetched.length, createdCount: created, updatedCount: updated, completedAt: at };
      } catch (e: any) {
        const msg = String(e.message || 'Sync failed').slice(0, 300);
        await this.db.integrationSyncRun.update({ where: { id: run.id }, data: { status: 'FAILED', completedAt: new Date(), errorMessage: msg } });
        await this.db.integrationConnection.update({ where: { id }, data: { status: 'ERROR', lastError: msg } });
        throw new BadRequestException(msg);
      }
    });
  }
  async workItems(orgId: string, id: string, user: Actor, search?: string, status?: string, pagination: Pagination = parsePagination({}, 50, 200)) {
    await this.access(orgId, user.id);
    await this.get(orgId, id);
    const where: any = { organizationId: orgId, connectionId: id, ...(status ? { status: { equals: status, mode: 'insensitive' } } : {}), ...(search ? { OR: [{ title: { contains: search, mode: 'insensitive' } }, { externalId: { contains: search, mode: 'insensitive' } }, { projectKey: { contains: search, mode: 'insensitive' } }, { assigneeName: { contains: search, mode: 'insensitive' } }] } : {}) };
    const [rows, total] = await this.db.$transaction([
      this.db.externalWorkItem.findMany({ where, orderBy: { sourceUpdatedAt: 'desc' }, skip: pagination.skip, take: pagination.limit }),
      this.db.externalWorkItem.count({ where })
    ]);
    return { rows, total };
  }
  async runs(orgId: string, id: string, user: Actor) {
    await this.access(orgId, user.id);
    await this.get(orgId, id);
    return this.db.integrationSyncRun.findMany({ where: { connectionId: id }, orderBy: { startedAt: 'desc' }, take: 20 });
  }
  async remove(orgId: string, id: string, user: Actor) {
    await this.access(orgId, user.id, true);
    const c = await this.get(orgId, id);
    await this.db.integrationConnection.delete({ where: { id } });
    await this.db.auditEvent.create({ data: { organizationId: orgId, actorId: user.id, action: 'integration.disconnected', resource: 'integration', resourceId: id, metadata: { provider: c.provider, name: c.name } } });
    return { success: true };
  }
  private oauthRedirect() { return (process.env.API_PUBLIC_URL || `http://localhost:${process.env.API_PORT ?? 3000}`).replace(/\/$/, '') + '/api/integrations/oauth/callback'; }
  private appBase() { return (process.env.APP_PUBLIC_URL || 'http://localhost:4200').replace(/\/$/, ''); }
  private oauthClient(provider: string) {
    const clientId = provider === 'JIRA_CLOUD' ? process.env.JIRA_OAUTH_CLIENT_ID : process.env.AZURE_DEVOPS_CLIENT_ID;
    const clientSecret = provider === 'JIRA_CLOUD' ? process.env.JIRA_OAUTH_CLIENT_SECRET : process.env.AZURE_DEVOPS_CLIENT_SECRET;
    if (!clientId || !clientSecret) throw new BadRequestException(provider === 'JIRA_CLOUD' ? 'Jira OAuth is not configured. Set JIRA_OAUTH_CLIENT_ID and JIRA_OAUTH_CLIENT_SECRET.' : 'Azure DevOps OAuth is not configured. Set AZURE_DEVOPS_CLIENT_ID and AZURE_DEVOPS_CLIENT_SECRET.');
    return { clientId, clientSecret };
  }
  private stateSecret() {
    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret) throw new InternalServerErrorException('JWT_ACCESS_SECRET is required for OAuth state signing');
    return secret;
  }
  private signState(payload: any) {
    const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 600000 })).toString('base64url');
    const sig = createHmac('sha256', this.stateSecret()).update(body).digest('base64url');
    return body + '.' + sig;
  }
  private verifyState(state?: string) {
    const [body, sig] = String(state || '').split('.');
    if (!body || !sig) throw new BadRequestException('OAuth state is invalid');
    const expected = createHmac('sha256', this.stateSecret()).update(body).digest('base64url');
    const a = Buffer.from(sig), b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new BadRequestException('OAuth state is invalid');
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!data.exp || data.exp < Date.now()) throw new BadRequestException('OAuth state expired');
    if (data.typ !== 'integration_oauth') throw new BadRequestException('OAuth state is invalid');
    return data;
  }
  async oauthStart(orgId: string, user: Actor, providerValue: string, baseUrl?: string) {
    await this.access(orgId, user.id, true);
    if (!OAUTH_PROVIDERS.includes(providerValue)) throw new BadRequestException('OAuth is available for Jira Cloud and Azure DevOps');
    const provider = providerValue as 'JIRA_CLOUD' | 'AZURE_DEVOPS';
    const { clientId } = this.oauthClient(provider);
    const baseUrlValue = provider === 'AZURE_DEVOPS' ? this.base(provider, baseUrl || '') : undefined;
    const state = this.signState({ typ: 'integration_oauth', orgId, userId: user.id, provider, baseUrl: baseUrlValue });
    const redirect = this.oauthRedirect();
    if (provider === 'JIRA_CLOUD') {
      const url = 'https://auth.atlassian.com/authorize?' + new URLSearchParams({ audience: 'api.atlassian.com', client_id: clientId, scope: 'read:jira-work offline_access', redirect_uri: redirect, state, response_type: 'code', prompt: 'consent' }).toString();
      return { url };
    }
    const url = 'https://app.vssps.visualstudio.com/oauth2/authorize?' + new URLSearchParams({ client_id: clientId, response_type: 'assertion', state, scope: 'vso.work', redirect_uri: redirect }).toString();
    return { url };
  }
  async oauthCallback(code?: string, state?: string, error?: string, errorDescription?: string) {
    if (error) throw new BadRequestException('OAuth provider returned an error: ' + String(errorDescription || error).slice(0, 160));
    if (!code || !state) throw new BadRequestException('OAuth callback is missing code or state');
    const payload = this.verifyState(state);
    if (!payload.orgId || !payload.userId) throw new BadRequestException('OAuth state is invalid');
    const org = await this.db.organization.findUnique({ where: { id: payload.orgId }, select: { id: true } });
    if (!org) throw new NotFoundException('Workspace not found');
    const membership = await this.db.membership.findUnique({ where: { organizationId_userId: { organizationId: payload.orgId, userId: payload.userId } } });
    if (!membership || !['OWNER', 'ADMIN', 'MANAGER'].includes(membership.role)) throw new ForbiddenException('You no longer have permission to manage integrations in this workspace');
    const provider = payload.provider === 'AZURE_DEVOPS' ? 'AZURE_DEVOPS' : 'JIRA_CLOUD';
    const { clientId, clientSecret } = this.oauthClient(provider);
    let cred: Credentials, baseUrl: string, name: string, accountEmail: string | null = null;
    if (provider === 'JIRA_CLOUD') {
      const res = await this.http.fetch('jira-oauth', 'https://auth.atlassian.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ grant_type: 'authorization_code', client_id: clientId, client_secret: clientSecret, code, redirect_uri: this.oauthRedirect() }) }, 20000);
      const raw = await res.text();
      if (!res.ok) throw new BadRequestException('Jira OAuth token exchange failed: HTTP ' + res.status);
      cred = this.parseTokenBody(raw);
      const sitesRes = await this.http.fetch('jira-api', 'https://api.atlassian.com/oauth/token/accessible-resources', { headers: { Authorization: 'Bearer ' + cred.accessToken, Accept: 'application/json' } }, 20000);
      const sites: any[] = await sitesRes.json().catch(() => []);
      const site = Array.isArray(sites) ? sites.find((s: any) => s.url && s.scopes?.includes('read:jira-work')) || sites[0] : null;
      if (!site?.url) throw new BadRequestException('No Jira Cloud site is available for this Atlassian account');
      baseUrl = String(site.url).replace(/\/$/, '');
      name = `${site.name || 'Jira Cloud'} (OAuth)`.slice(0, 80);
    } else {
      baseUrl = this.base('AZURE_DEVOPS', payload.baseUrl || '');
      const body = new URLSearchParams({ client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer', client_assertion: clientSecret, grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: code, redirect_uri: this.oauthRedirect() });
      const res = await this.http.fetch('azure-oauth', 'https://app.vssps.visualstudio.com/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: body.toString() }, 20000);
      const raw = await res.text();
      if (!res.ok) throw new BadRequestException('Azure DevOps OAuth token exchange failed: HTTP ' + res.status);
      cred = this.parseTokenBody(raw);
      name = 'Azure DevOps (OAuth)';
    }
    const c = await this.db.integrationConnection.create({ data: { organizationId: org.id, createdById: payload.userId, provider, name, baseUrl, accountEmail, encryptedCredential: this.encrypt(JSON.stringify(cred)), credentialHint: 'OAuth', status: 'CONNECTED' } });
    await this.db.auditEvent.create({ data: { organizationId: org.id, actorId: payload.userId, action: 'integration.created', resource: 'integration', resourceId: c.id, metadata: { provider, name, oauth: true } } });
    return { connectionId: c.id, orgId: org.id };
  }
  private norm(v?: string | null) { return (v || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  async autoCreateProjects(orgId: string, user: Actor) {
    await this.access(orgId, user.id, true);
    const [projects, items] = await Promise.all([
      this.db.project.findMany({ where: { organizationId: orgId }, select: { id: true, key: true, name: true } }),
      this.db.externalWorkItem.findMany({ where: { organizationId: orgId, projectKey: { not: null } }, select: { projectKey: true }, distinct: ['projectKey'] })
    ]);
    const keys = items.map(x => String(x.projectKey || '').trim()).filter(Boolean);
    const matched = (ik: string) => projects.some(p => { const pk = this.norm(p.key), pn = this.norm(p.name); return !!pk && (ik === pk || ik === pn || ik.includes(pk) || pk.includes(ik) || (pn.length > 3 && (ik.includes(pn) || pn.includes(ik)))); });
    const unmatched = keys.filter(k => !matched(this.norm(k)));
    const existingKeys = new Set(projects.map(p => p.key.toUpperCase()));
    const created: any[] = [];
    for (const key of unmatched.slice(0, 25)) {
      const base = key.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10) || 'PRJ';
      let projectKey = base, n = 1;
      while (existingKeys.has(projectKey)) projectKey = (base.slice(0, 8) + (++n)).toUpperCase();
      existingKeys.add(projectKey);
      const row = await this.db.project.create({ data: { organizationId: orgId, ownerId: user.id, name: key.slice(0, 80), key: projectKey, status: 'PLANNING', priority: 'MEDIUM', description: `Created from unmatched work items with project key "${key}".` } });
      created.push({ id: row.id, name: row.name, key: row.key, sourceKey: key });
      await this.db.auditEvent.create({ data: { organizationId: orgId, actorId: user.id, action: 'project.auto_created', resource: 'project', resourceId: row.id, metadata: { sourceKey: key } } });
    }
    return { created, matchedCount: keys.length - unmatched.length, unmatchedCount: unmatched.length, remaining: Math.max(0, unmatched.length - created.length) };
  }
}
