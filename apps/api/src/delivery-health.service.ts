import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from './prisma.module';

const DONE = ['done', 'closed', 'resolved', 'complete', 'completed', 'cancelled', 'canceled'];
const BLOCKED = ['blocked', 'impeded', 'on hold', 'waiting', '阻塞'];
const dayMs = 86400000;

@Injectable()
export class DeliveryHealthService {
  constructor(private readonly db: PrismaService) {}
  private async access(orgId: string, userId: string, write = false) {
    const member = await this.db.membership.findUnique({ where: { organizationId_userId: { organizationId: orgId, userId } } });
    if (!member) throw new NotFoundException('Workspace not found');
    if (write && !['OWNER', 'ADMIN', 'MANAGER'].includes(member.role)) throw new ForbiddenException('Only workspace owners, admins, and managers can change delivery risks');
  }
  private daysSince(value?: Date | null) { return value ? Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / dayMs)) : 0; }
  private isDone(status?: string | null) { return DONE.some(x => (status || '').toLowerCase().includes(x)); }
  private isBlocked(status?: string | null) { return BLOCKED.some(x => (status || '').toLowerCase().includes(x)); }
  private classify(item: any) {
    const overdue = !!item.dueDate && new Date(item.dueDate).getTime() < Date.now() && !this.isDone(item.status);
    const blocked = this.isBlocked(item.status);
    return { overdue, blocked, open: !this.isDone(item.status), ageDays: this.daysSince(item.importedAt), signal: blocked ? 'BLOCKED' : overdue ? 'OVERDUE' : 'NORMAL' };
  }
  async overview(orgId: string, user: any) {
    await this.access(orgId, user.id);
    const [projects, connections, items, escalations, dependencies] = await Promise.all([
      this.db.project.findMany({ where: { organizationId: orgId, status: { not: 'ARCHIVED' } }, include: { owner: { select: { id: true, displayName: true, email: true } }, milestones: true }, orderBy: { targetDate: 'asc' } }),
      this.db.integrationConnection.findMany({ where: { organizationId: orgId }, select: { id: true, name: true, provider: true, status: true, lastSyncAt: true } }),
      this.db.externalWorkItem.findMany({ where: { organizationId: orgId }, orderBy: { importedAt: 'asc' } }),
      this.db.portfolioEscalation.findMany({ where: { organizationId: orgId, status: { not: 'RESOLVED' } }, orderBy: { createdAt: 'desc' } }),
      this.db.projectDependency.findMany({ where: { organizationId: orgId } })
    ]);
    const rows = projects.map(project => {
      const norm = (v: string) => (v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const pKey = norm(project.key);
      const pName = norm(project.name);
      const linked = items.filter(x => {
        const ik = norm(x.projectKey);
        if (!ik) return false;
        if (ik === pKey || ik === pName) return true;
        // fuzzy: provider key contains project key/name or vice versa
        return ik.includes(pKey) || pKey.includes(ik) || (pName.length > 3 && (ik.includes(pName) || pName.includes(ik)));
      });
      const signals = linked.map(x => ({ item: x, ...this.classify(x) }));
      const blockers = signals.filter(x => x.blocked);
      const overdue = signals.filter(x => x.overdue);
      const open = signals.filter(x => x.open);
      const aged = blockers.filter(x => x.ageDays >= 5);
      const blockedDependencies = dependencies.filter(d => d.successorProjectId === project.id && projects.some(p => p.id === d.predecessorProjectId && p.status === 'BLOCKED')).length;
      const blockedDepNames = dependencies.filter(d => d.successorProjectId === project.id && projects.some(p => p.id === d.predecessorProjectId && p.status === 'BLOCKED')).map(d => projects.find(p => p.id === d.predecessorProjectId)?.name || d.predecessorProjectId);
      const score = linked.length ? Math.max(0, Math.min(100, 100 - blockers.length * 18 - overdue.length * 10 - aged.length * 8 - blockedDependencies * 12)) : null;
      const health = score === null ? 'NO_DATA' : score >= 80 ? 'ON_TRACK' : score >= 60 ? 'AT_RISK' : 'OFF_TRACK';
      const riskDrivers: any[] = [];
      if (blockers.length) riskDrivers.push({ key: 'blockers', label: 'Open blockers', impact: -blockers.length * 18, evidence: blockers.map((x: any) => `${x.item.externalKey || x.item.title} (${x.ageDays}d)`) });
      if (overdue.length) riskDrivers.push({ key: 'overdue', label: 'Overdue work items', impact: -overdue.length * 10, evidence: overdue.map((x: any) => `${x.item.externalKey || x.item.title} (due ${x.item.dueDate ? new Date(x.item.dueDate).toISOString().slice(0, 10) : 'n/a'})`) });
      if (aged.length) riskDrivers.push({ key: 'ageingBlockers', label: 'Ageing blockers (5+ days)', impact: -aged.length * 8, evidence: aged.map((x: any) => `${x.item.externalKey || x.item.title} (${x.ageDays}d)`) });
      if (blockedDependencies) riskDrivers.push({ key: 'blockedDependencies', label: 'Blocked predecessor projects', impact: -blockedDependencies * 12, evidence: blockedDepNames });
      if (linked.length && blockers.length / linked.length >= 0.3) riskDrivers.push({ key: 'blockerRatio', label: 'High blocker ratio', impact: 0, evidence: [`${blockers.length} of ${linked.length} work items blocked`] });
      if (!riskDrivers.length && linked.length) riskDrivers.push({ key: 'none', label: 'No major risk drivers detected', impact: 0, evidence: ['All tracked signals are within healthy thresholds'] });
      return { ...project, healthScore: score, health, workItemCount: linked.length, openCount: open.length, blockerCount: blockers.length, overdueCount: overdue.length, ageingBlockerCount: aged.length, blockedDependencyCount: blockedDependencies, riskDrivers, blockers: blockers.map(x => ({ ...x.item, ageDays: x.ageDays, signal: x.signal })), overdueItems: overdue.map(x => ({ ...x.item, ageDays: x.ageDays, signal: x.signal })) };
    });
    const all = items.map(x => ({ ...x, ...this.classify(x) }));
    const blockers = all.filter(x => x.blocked).sort((a, b) => b.ageDays - a.ageDays);
    const overdue = all.filter(x => x.overdue).sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    const scored = rows.filter(p => p.healthScore !== null);
    const avg = scored.length ? Math.round(scored.reduce((n, p) => n + p.healthScore, 0) / scored.length) : null;
    const now = Date.now();
    const connectionsWithFreshness = connections.map(c => ({ ...c, ageMinutes: c.lastSyncAt ? Math.max(0, Math.round((now - new Date(c.lastSyncAt).getTime()) / 60000)) : null, stale: c.lastSyncAt ? (now - new Date(c.lastSyncAt).getTime()) > 86400000 : true }));
    const staleSources = connectionsWithFreshness.filter(c => c.stale).map(c => c.name);
    const dataFreshness = { newestSyncAt: connectionsWithFreshness.filter(c => c.lastSyncAt).map(c => c.lastSyncAt).sort().pop() || null, staleSources, staleCount: staleSources.length };
    return {
      generatedAt: new Date().toISOString(),
      summary: { projectCount: rows.length, projectsWithoutData: rows.filter(x => x.health === 'NO_DATA').length, onTrack: rows.filter(x => x.health === 'ON_TRACK').length, atRisk: rows.filter(x => x.health === 'AT_RISK').length, offTrack: rows.filter(x => x.health === 'OFF_TRACK').length, averageConfidence: avg, importedWorkItems: items.length, openBlockers: blockers.length, ageingBlockers: blockers.filter(x => x.ageDays >= 5).length, overdueItems: overdue.length, openEscalations: escalations.length, connectedSources: connections.filter(x => x.status === 'CONNECTED').length },
      projects: rows,
      blockers: blockers.slice(0, 100),
      overdueItems: overdue.slice(0, 100),
      connections: connectionsWithFreshness,
      escalations,
      dependencies,
      dataFreshness
    };
  }
  async anomalies(orgId: string, user: any) {
    await this.access(orgId, user.id);
    const overview = await this.overview(orgId, user);
    const list: any[] = [];
    for (const p of overview.projects) {
      if (p.blockerCount >= 3) list.push({ type: 'BLOCKER_SPIKE', severity: p.blockerCount >= 6 ? 'HIGH' : 'MEDIUM', title: `${p.name}: ${p.blockerCount} open blockers`, detail: `A high number of blocked work items is slowing delivery.`, projectId: p.id, evidence: (p.riskDrivers || []).flatMap((d: any) => d.evidence || []).slice(0, 5) });
      if (p.overdueCount >= 3) list.push({ type: 'OVERDUE_SURGE', severity: p.overdueCount >= 6 ? 'HIGH' : 'MEDIUM', title: `${p.name}: ${p.overdueCount} overdue work items`, detail: 'Multiple work items are past their due date.', projectId: p.id, evidence: (p.overdueItems || []).slice(0, 5).map((x: any) => x.externalKey || x.title) });
      if (p.health === 'OFF_TRACK') list.push({ type: 'OFF_TRACK_PROJECT', severity: 'HIGH', title: `${p.name} is off track`, detail: `Health score ${p.healthScore}%.`, projectId: p.id, evidence: (p.riskDrivers || []).map((d: any) => d.label) });
    }
    if (overview.dataFreshness?.staleCount) list.push({ type: 'STALE_DATA', severity: 'MEDIUM', title: `${overview.dataFreshness.staleCount} data source(s) are stale`, detail: 'Delivery health may be based on outdated data.', evidence: overview.dataFreshness.staleSources });
    if (overview.summary.ageingBlockers >= 3) list.push({ type: 'AGEING_BLOCKERS', severity: 'MEDIUM', title: `${overview.summary.ageingBlockers} ageing blockers`, detail: 'Blockers older than 5 days need attention.', evidence: (overview.blockers || []).filter((x: any) => (x.ageDays || 0) >= 5).slice(0, 5).map((x: any) => x.externalKey || x.title) });
    return { generatedAt: new Date().toISOString(), count: list.length, anomalies: list };
  }
  async mitigations(orgId: string, user: any) { await this.access(orgId, user.id); return this.db.riskMitigation.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: 'desc' }, take: 100 }); }
  async createMitigation(orgId: string, user: any, body: any) {
    await this.access(orgId, user.id, true);
    if (!body.title?.trim()) throw new BadRequestException('Title is required');
    const row = await this.db.riskMitigation.create({ data: { organizationId: orgId, projectId: body.projectId || null, title: body.title.trim().slice(0, 180), description: body.description?.trim()?.slice(0, 2000) || null, owner: body.owner?.trim()?.slice(0, 120) || null, dueDate: body.dueDate ? new Date(body.dueDate) : null, status: ['OPEN', 'IN_PROGRESS', 'DONE', 'CANCELLED'].includes(body.status) ? body.status : 'OPEN', outcome: body.outcome?.trim()?.slice(0, 2000) || null, createdById: user.id } });
    await this.db.auditEvent.create({ data: { organizationId: orgId, actorId: user.id, action: 'risk.mitigation.created', resource: 'risk_mitigation', resourceId: row.id, metadata: { projectId: row.projectId, status: row.status } } });
    return row;
  }
  async updateMitigation(orgId: string, user: any, id: string, body: any) {
    await this.access(orgId, user.id, true);
    const row = await this.db.riskMitigation.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Mitigation not found');
    const status = body.status && ['OPEN', 'IN_PROGRESS', 'DONE', 'CANCELLED'].includes(body.status) ? body.status : row.status;
    const updated = await this.db.riskMitigation.update({ where: { id }, data: { title: body.title?.trim()?.slice(0, 180) ?? undefined, description: body.description === undefined ? undefined : body.description?.trim()?.slice(0, 2000) || null, owner: body.owner === undefined ? undefined : body.owner?.trim()?.slice(0, 120) || null, dueDate: body.dueDate === undefined ? undefined : (body.dueDate ? new Date(body.dueDate) : null), status, outcome: body.outcome === undefined ? undefined : body.outcome?.trim()?.slice(0, 2000) || null } });
    await this.db.auditEvent.create({ data: { organizationId: orgId, actorId: user.id, action: 'risk.mitigation.updated', resource: 'risk_mitigation', resourceId: id, metadata: { status } } });
    return updated;
  }
  async removeMitigation(orgId: string, user: any, id: string) {
    await this.access(orgId, user.id, true);
    const row = await this.db.riskMitigation.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Mitigation not found');
    await this.db.riskMitigation.delete({ where: { id } });
    await this.db.auditEvent.create({ data: { organizationId: orgId, actorId: user.id, action: 'risk.mitigation.deleted', resource: 'risk_mitigation', resourceId: id } });
    return { success: true };
  }
  async escalations(orgId: string, user: any) { await this.access(orgId, user.id); return this.db.portfolioEscalation.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: 'desc' }, take: 100 }); }
  async createEscalation(orgId: string, user: any, body: any) {
    await this.access(orgId, user.id, true);
    if (!body.projectId || !body.title?.trim()) throw new BadRequestException('Project and escalation title are required');
    const project = await this.db.project.findFirst({ where: { id: body.projectId, organizationId: orgId } });
    if (!project) throw new NotFoundException('Project not found');
    const severity = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(body.severity) ? body.severity : 'MEDIUM';
    const row = await this.db.portfolioEscalation.create({ data: { organizationId: orgId, projectId: project.id, projectName: project.name, title: body.title.trim().slice(0, 180), description: String(body.description || '').slice(0, 3000) || null, severity, status: 'OPEN', createdById: user.id, assignedTo: body.assignedTo || null } });
    await this.db.auditEvent.create({ data: { organizationId: orgId, actorId: user.id, action: 'delivery.escalation.created', resource: 'delivery_escalation', resourceId: row.id, metadata: { projectId: project.id, severity } } });
    return row;
  }
  async updateEscalation(orgId: string, user: any, id: string, body: any) {
    await this.access(orgId, user.id, true);
    const row = await this.db.portfolioEscalation.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Escalation not found');
    const status = ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS', 'RESOLVED'].includes(body.status) ? body.status : row.status;
    const updated = await this.db.portfolioEscalation.update({ where: { id }, data: { status, assignedTo: body.assignedTo === undefined ? undefined : body.assignedTo, resolvedAt: status === 'RESOLVED' ? new Date() : null } });
    await this.db.auditEvent.create({ data: { organizationId: orgId, actorId: user.id, action: 'delivery.escalation.updated', resource: 'delivery_escalation', resourceId: id, metadata: { status } } });
    return updated;
  }
  async addDependency(orgId: string, user: any, body: any) {
    await this.access(orgId, user.id, true);
    if (!body.predecessorProjectId || !body.successorProjectId || body.predecessorProjectId === body.successorProjectId) throw new BadRequestException('Choose two different projects');
    const ids = [body.predecessorProjectId, body.successorProjectId];
    const [projects, existing] = await Promise.all([
      this.db.project.findMany({ where: { organizationId: orgId, id: { in: ids } }, select: { id: true } }),
      this.db.projectDependency.findMany({ where: { organizationId: orgId }, select: { predecessorProjectId: true, successorProjectId: true } })
    ]);
    if (projects.length !== 2) throw new NotFoundException('One or more projects were not found in this workspace');
    if (existing.some(d => d.predecessorProjectId === ids[0] && d.successorProjectId === ids[1])) throw new BadRequestException('This dependency already exists');
    const adjacency = new Map<string, string[]>();
    for (const d of existing) adjacency.set(d.predecessorProjectId, [...(adjacency.get(d.predecessorProjectId) || []), d.successorProjectId]);
    const stack = [ids[1]]; const seen = new Set<string>();
    while (stack.length) {
      const current = stack.pop()!;
      if (current === ids[0]) throw new BadRequestException('This dependency would create a cycle between projects');
      if (seen.has(current)) continue;
      seen.add(current);
      for (const next of adjacency.get(current) || []) stack.push(next);
    }
    return this.db.projectDependency.create({ data: { organizationId: orgId, predecessorProjectId: ids[0], successorProjectId: ids[1], description: String(body.description || '').slice(0, 500) || null } });
  }
  async removeDependency(orgId: string, user: any, id: string) {
    await this.access(orgId, user.id, true);
    const row = await this.db.projectDependency.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Dependency not found');
    await this.db.projectDependency.delete({ where: { id } });
    return { success: true };
  }
}
