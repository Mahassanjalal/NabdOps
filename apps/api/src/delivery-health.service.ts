import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from './prisma.module';
import { WorkspaceAccessService } from './common/workspace-access.service';
import { CacheService } from './common/cache.service';
import { Pagination, parsePagination } from './common/pagination';

const DONE = ['done', 'closed', 'resolved', 'complete', 'completed', 'cancelled', 'canceled'];
const BLOCKED = ['blocked', 'impeded', 'on hold', 'waiting', '阻塞'];
const dayMs = 86400000;
const DEFAULT_THRESHOLDS = { blockerSpike: 3, overdueSurge: 3, ageingBlockers: 3, high: 6 };

@Injectable()
export class DeliveryHealthService {
  constructor(private readonly db: PrismaService, private readonly guard: WorkspaceAccessService, private readonly cache: CacheService) {}
  private async access(orgId: string, userId: string, write = false) {
    return this.guard.require(orgId, userId, write ? 'manage' : 'read', 'Only workspace owners, admins, and managers can change delivery risks');
  }
  private daysSince(value?: Date | null) { return value ? Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / dayMs)) : 0; }
  private isDone(status?: string | null) { return DONE.some(x => (status || '').toLowerCase().includes(x)); }
  private isBlocked(status?: string | null) { return BLOCKED.some(x => (status || '').toLowerCase().includes(x)); }
  private classify(item: any) {
    const overdue = !!item.dueDate && new Date(item.dueDate).getTime() < Date.now() && !this.isDone(item.status);
    const blocked = this.isBlocked(item.status);
    return { overdue, blocked, open: !this.isDone(item.status), ageDays: this.daysSince(item.importedAt), signal: blocked ? 'BLOCKED' : overdue ? 'OVERDUE' : 'NORMAL' };
  }
  private thresholds(org: any) {
    const raw = (org?.anomalyThresholds || {}) as any;
    const pick = (key: keyof typeof DEFAULT_THRESHOLDS) => {
      const value = Number(raw[key]);
      return Number.isFinite(value) && value >= 1 && value <= 50 ? Math.round(value) : DEFAULT_THRESHOLDS[key];
    };
    return { blockerSpike: pick('blockerSpike'), overdueSurge: pick('overdueSurge'), ageingBlockers: pick('ageingBlockers'), high: pick('high') };
  }
  private staleHours(org: any) { return org?.staleDataHours && org.staleDataHours > 0 ? org.staleDataHours : 24; }

  async overview(orgId: string, user: any) {
    await this.access(orgId, user.id);
    return this.cache.getOrSet(orgId, 'delivery-health:overview', 20, () => this.buildOverview(orgId));
  }
  private async buildOverview(orgId: string) {
    const weekStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() - ((new Date().getUTCDay() + 6) % 7)));
    const weekEnd = new Date(weekStart.getTime() + 6 * dayMs);
    const todayStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()));
    const [projects, connections, items, escalations, dependencies, org, healthSnaps, activeMembers, weekAllocations] = await Promise.all([
      this.db.project.findMany({ where: { organizationId: orgId, status: { not: 'ARCHIVED' } }, include: { owner: { select: { id: true, displayName: true, email: true } }, milestones: true }, orderBy: { targetDate: 'asc' } }),
      this.db.integrationConnection.findMany({ where: { organizationId: orgId }, select: { id: true, name: true, provider: true, status: true, lastSyncAt: true } }),
      this.db.externalWorkItem.findMany({ where: { organizationId: orgId }, orderBy: { importedAt: 'asc' } }),
      this.db.portfolioEscalation.findMany({ where: { organizationId: orgId, status: { not: 'RESOLVED' } }, orderBy: { createdAt: 'desc' } }),
      this.db.projectDependency.findMany({ where: { organizationId: orgId } }),
      this.db.organization.findUnique({ where: { id: orgId }, select: { staleDataHours: true } }),
      this.db.projectHealthSnapshot.findMany({ where: { organizationId: orgId, createdAt: { gte: new Date(Date.now() - 40 * dayMs) } }, orderBy: { createdAt: 'asc' } }),
      this.db.membership.findMany({ where: { organizationId: orgId }, include: { user: { select: { isActive: true } }, capacityProfile: { select: { weeklyCapacityHours: true } } } }),
      this.db.capacityAllocation.findMany({ where: { organizationId: orgId, startDate: { lte: weekEnd }, endDate: { gte: weekStart } }, select: { projectId: true, weeklyHours: true } })
    ]);
    const now = Date.now();
    const thresholdHours = this.staleHours(org);
    const connectionsWithFreshness = connections.map(c => {
      const ageMinutes = c.lastSyncAt ? Math.max(0, Math.round((now - new Date(c.lastSyncAt).getTime()) / 60000)) : null;
      return { ...c, ageMinutes, stale: ageMinutes === null ? true : ageMinutes > thresholdHours * 60 };
    });
    const staleSources = connectionsWithFreshness.filter(c => c.stale).map(c => c.name);
    const freshSourceCount = connectionsWithFreshness.filter(c => !c.stale).length;
    const dataFreshness = { thresholdHours, newestSyncAt: connectionsWithFreshness.filter(c => c.lastSyncAt).map(c => c.lastSyncAt).sort().pop() || null, staleSources, staleCount: staleSources.length };
    const teamCapacity = activeMembers.filter(m => m.user.isActive).reduce((sum, m) => sum + (m.capacityProfile?.weeklyCapacityHours ?? 40), 0);
    const teamAllocated = weekAllocations.reduce((sum, a) => sum + a.weeklyHours, 0);
    const teamUtilization = teamCapacity ? Math.round(teamAllocated / teamCapacity * 100) : 0;
    const snapshotCreates: any[] = [];
    const rows = projects.map(project => {
      const norm = (v: string) => (v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const pKey = norm(project.key);
      const pName = norm(project.name);
      const linked = items.filter(x => {
        const ik = norm(x.projectKey);
        if (!ik) return false;
        if (ik === pKey || ik === pName) return true;
        return ik.includes(pKey) || pKey.includes(ik) || (pName.length > 3 && (ik.includes(pName) || pName.includes(ik)));
      });
      const signals = linked.map(x => ({ item: x, ...this.classify(x) }));
      const blockers = signals.filter(x => x.blocked);
      const overdue = signals.filter(x => x.overdue);
      const open = signals.filter(x => x.open);
      const aged = blockers.filter(x => x.ageDays >= 5);
      const blockedDependencies = dependencies.filter(d => d.successorProjectId === project.id && projects.some(p => p.id === d.predecessorProjectId && p.status === 'BLOCKED')).length;
      const blockedDepNames = dependencies.filter(d => d.successorProjectId === project.id && projects.some(p => p.id === d.predecessorProjectId && p.status === 'BLOCKED')).map(d => projects.find(p => p.id === d.predecessorProjectId)?.name || d.predecessorProjectId);
      const milestones = project.milestones || [];
      const overdueMilestones = milestones.filter((m: any) => m.dueDate && m.status !== 'COMPLETED' && new Date(m.dueDate).getTime() < now);
      const target = project.targetDate ? new Date(project.targetDate) : null;
      const daysToTarget = target ? Math.ceil((target.getTime() - now) / dayMs) : null;
      const activeStatus = ['ACTIVE', 'PLANNING', 'AT_RISK', 'BLOCKED'].includes(project.status);
      let schedulePenalty = 0;
      let scheduleDriver: any = null;
      if (activeStatus && target && open.length) {
        if (daysToTarget! < 0) {
          schedulePenalty = 15;
          scheduleDriver = { key: 'scheduleTrajectory', label: 'Target date passed with open work', impact: -15, evidence: [`Target ${target.toISOString().slice(0, 10)} (${Math.abs(daysToTarget!)}d ago); ${open.length} open work items`] };
        } else if (daysToTarget! <= 7) {
          schedulePenalty = 8;
          scheduleDriver = { key: 'scheduleTrajectory', label: 'Target date within 7 days', impact: -8, evidence: [`Target ${target.toISOString().slice(0, 10)}; ${open.length} open work items`] };
        }
      }
      if (overdueMilestones.length) {
        schedulePenalty += Math.min(20, overdueMilestones.length * 8);
        scheduleDriver = scheduleDriver || { key: 'scheduleTrajectory', label: 'Overdue milestones', impact: 0, evidence: [] };
        scheduleDriver.impact = -schedulePenalty;
        scheduleDriver.evidence.push(...overdueMilestones.slice(0, 5).map((m: any) => `${m.name} (due ${new Date(m.dueDate).toISOString().slice(0, 10)})`));
      }
      const projectHours = weekAllocations.filter(a => a.projectId === project.id).reduce((sum, a) => sum + a.weeklyHours, 0);
      let capacityPenalty = 0;
      let capacityDriver: any = null;
      if (projectHours > 0 && teamUtilization > 100) {
        capacityPenalty = 6;
        capacityDriver = { key: 'capacityPressure', label: 'Team capacity pressure', impact: -6, evidence: [`Team utilisation ${teamUtilization}% this week; this project holds ${projectHours}h`] };
      } else if (projectHours > 0 && teamCapacity > 0 && projectHours / teamCapacity > 0.4) {
        capacityPenalty = 5;
        capacityDriver = { key: 'capacityPressure', label: 'Project holds a large share of team capacity', impact: -5, evidence: [`${projectHours}h of ${teamCapacity}h team capacity (${Math.round(projectHours / teamCapacity * 100)}%)`] };
      }
      const penalty = blockers.length * 18 + overdue.length * 10 + aged.length * 8 + blockedDependencies * 12 + schedulePenalty + capacityPenalty;
      const score = linked.length ? Math.max(0, Math.min(100, 100 - penalty)) : null;
      const health = score === null ? 'NO_DATA' : score >= 80 ? 'ON_TRACK' : score >= 60 ? 'AT_RISK' : 'OFF_TRACK';
      const riskDrivers: any[] = [];
      if (blockers.length) riskDrivers.push({ key: 'blockers', label: 'Open blockers', impact: -blockers.length * 18, evidence: blockers.map((x: any) => `${x.item.externalKey || x.item.title} (${x.ageDays}d)`) });
      if (overdue.length) riskDrivers.push({ key: 'overdue', label: 'Overdue work items', impact: -overdue.length * 10, evidence: overdue.map((x: any) => `${x.item.externalKey || x.item.title} (due ${x.item.dueDate ? new Date(x.item.dueDate).toISOString().slice(0, 10) : 'n/a'})`) });
      if (aged.length) riskDrivers.push({ key: 'ageingBlockers', label: 'Ageing blockers (5+ days)', impact: -aged.length * 8, evidence: aged.map((x: any) => `${x.item.externalKey || x.item.title} (${x.ageDays}d)`) });
      if (blockedDependencies) riskDrivers.push({ key: 'blockedDependencies', label: 'Blocked predecessor projects', impact: -blockedDependencies * 12, evidence: blockedDepNames });
      if (scheduleDriver) riskDrivers.push(scheduleDriver);
      if (capacityDriver) riskDrivers.push(capacityDriver);
      if (linked.length && blockers.length / linked.length >= 0.3) riskDrivers.push({ key: 'blockerRatio', label: 'High blocker ratio', impact: 0, evidence: [`${blockers.length} of ${linked.length} work items blocked`] });
      if (!riskDrivers.length && linked.length) riskDrivers.push({ key: 'none', label: 'No major risk drivers detected', impact: 0, evidence: ['All tracked signals are within healthy thresholds'] });
      const confidenceReasons: string[] = [];
      let confidence = 0;
      if (linked.length) { confidence += 40; confidenceReasons.push(`${linked.length} linked work items`); } else confidenceReasons.push('No linked work items');
      if (linked.length && freshSourceCount) { confidence += 20; confidenceReasons.push('At least one source synced within the freshness window'); }
      if (milestones.length) { confidence += 15; confidenceReasons.push(`${milestones.length} milestones tracked`); }
      if (project.targetDate) { confidence += 15; confidenceReasons.push('Target date set'); }
      if (project.ownerId) { confidence += 10; confidenceReasons.push('Owner assigned'); }
      confidence = linked.length ? Math.min(100, confidence) : Math.min(30, confidence);
      const projectSnaps = healthSnaps.filter(s => s.projectId === project.id);
      const previous = [...projectSnaps].reverse().find(s => new Date(s.createdAt).getTime() < todayStart.getTime() && now - new Date(s.createdAt).getTime() <= 30 * dayMs);
      const trend = score !== null && previous ? { fromScore: previous.score, delta: score - previous.score, direction: score > previous.score ? 'UP' : score < previous.score ? 'DOWN' : 'FLAT', comparedAt: previous.createdAt } : null;
      if (score !== null && !projectSnaps.some(s => new Date(s.createdAt).getTime() >= todayStart.getTime())) {
        snapshotCreates.push({ organizationId: orgId, projectId: project.id, score, health, confidence });
      }
      return { ...project, healthScore: score, health, confidence, confidenceReasons, trend, workItemCount: linked.length, openCount: open.length, blockerCount: blockers.length, overdueCount: overdue.length, ageingBlockerCount: aged.length, blockedDependencyCount: blockedDependencies, milestoneRiskCount: overdueMilestones.length, riskDrivers, blockers: blockers.map(x => ({ ...x.item, ageDays: x.ageDays, signal: x.signal })), overdueItems: overdue.map(x => ({ ...x.item, ageDays: x.ageDays, signal: x.signal })) };
    });
    if (snapshotCreates.length) await this.db.projectHealthSnapshot.createMany({ data: snapshotCreates }).catch(() => undefined);
    const all = items.map(x => ({ ...x, ...this.classify(x) }));
    const blockers = all.filter(x => x.blocked).sort((a, b) => b.ageDays - a.ageDays);
    const overdue = all.filter(x => x.overdue).sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    const scored = rows.filter(p => p.healthScore !== null);
    const avg = scored.length ? Math.round(scored.reduce((n, p) => n + (p.healthScore || 0), 0) / scored.length) : null;
    const avgConfidence = scored.length ? Math.round(scored.reduce((n, p) => n + (p.confidence || 0), 0) / scored.length) : null;
    return {
      generatedAt: new Date().toISOString(),
      summary: { projectCount: rows.length, projectsWithoutData: rows.filter(x => x.health === 'NO_DATA').length, onTrack: rows.filter(x => x.health === 'ON_TRACK').length, atRisk: rows.filter(x => x.health === 'AT_RISK').length, offTrack: rows.filter(x => x.health === 'OFF_TRACK').length, averageScore: avg, averageHealthScore: avg, averageConfidence: avgConfidence, importedWorkItems: items.length, openBlockers: blockers.length, ageingBlockers: blockers.filter(x => x.ageDays >= 5).length, overdueItems: overdue.length, openEscalations: escalations.length, connectedSources: connections.filter(x => x.status === 'CONNECTED').length, teamUtilization },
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
    const [overview, org, snoozes] = await Promise.all([
      this.overview(orgId, user),
      this.db.organization.findUnique({ where: { id: orgId }, select: { anomalyThresholds: true } }),
      this.db.anomalySnooze.findMany({ where: { organizationId: orgId, until: { gt: new Date() } } })
    ]);
    const t = this.thresholds(org);
    const list: any[] = [];
    for (const p of overview.projects) {
      if (p.blockerCount >= t.blockerSpike) list.push({ key: `BLOCKER_SPIKE:${p.id}`, type: 'BLOCKER_SPIKE', severity: p.blockerCount >= t.high ? 'HIGH' : 'MEDIUM', title: `${p.name}: ${p.blockerCount} open blockers`, detail: 'A high number of blocked work items is slowing delivery.', projectId: p.id, evidence: (p.riskDrivers || []).flatMap((d: any) => d.evidence || []).slice(0, 5) });
      if (p.overdueCount >= t.overdueSurge) list.push({ key: `OVERDUE_SURGE:${p.id}`, type: 'OVERDUE_SURGE', severity: p.overdueCount >= t.high ? 'HIGH' : 'MEDIUM', title: `${p.name}: ${p.overdueCount} overdue work items`, detail: 'Multiple work items are past their due date.', projectId: p.id, evidence: (p.overdueItems || []).slice(0, 5).map((x: any) => x.externalId || x.title) });
      if (p.health === 'OFF_TRACK') list.push({ key: `OFF_TRACK_PROJECT:${p.id}`, type: 'OFF_TRACK_PROJECT', severity: 'HIGH', title: `${p.name} is off track`, detail: `Health score ${p.healthScore}%.`, projectId: p.id, evidence: (p.riskDrivers || []).map((d: any) => d.label) });
    }
    if (overview.dataFreshness?.staleCount) list.push({ key: 'STALE_DATA', type: 'STALE_DATA', severity: 'MEDIUM', title: `${overview.dataFreshness.staleCount} data source(s) are stale`, detail: `Delivery health is based on data older than ${overview.dataFreshness.thresholdHours}h.`, evidence: overview.dataFreshness.staleSources });
    if (overview.summary.ageingBlockers >= t.ageingBlockers) list.push({ key: 'AGEING_BLOCKERS', type: 'AGEING_BLOCKERS', severity: 'MEDIUM', title: `${overview.summary.ageingBlockers} ageing blockers`, detail: 'Blockers older than 5 days need attention.', evidence: (overview.blockers || []).filter((x: any) => (x.ageDays || 0) >= 5).slice(0, 5).map((x: any) => x.externalId || x.title) });
    const snoozedKeys = new Set(snoozes.map(s => s.anomalyKey));
    const active = list.filter(a => !snoozedKeys.has(a.key));
    return { generatedAt: new Date().toISOString(), count: active.length, snoozedCount: list.length - active.length, thresholds: t, anomalies: active, snoozes };
  }
  async anomalySettings(orgId: string, user: any) {
    await this.access(orgId, user.id);
    const org = await this.db.organization.findUnique({ where: { id: orgId }, select: { anomalyThresholds: true, staleDataHours: true } });
    return { thresholds: this.thresholds(org), staleDataHours: this.staleHours(org) };
  }
  async updateAnomalySettings(orgId: string, user: any, body: any) {
    await this.access(orgId, user.id, true);
    const current = this.thresholds(await this.db.organization.findUnique({ where: { id: orgId }, select: { anomalyThresholds: true } }));
    const next = { ...current };
    for (const key of Object.keys(DEFAULT_THRESHOLDS) as (keyof typeof DEFAULT_THRESHOLDS)[]) {
      if (body?.[key] === undefined) continue;
      const value = Number(body[key]);
      if (!Number.isFinite(value) || value < 1 || value > 50) throw new BadRequestException(`${key} must be between 1 and 50`);
      next[key] = Math.round(value);
    }
    await this.db.organization.update({ where: { id: orgId }, data: { anomalyThresholds: next } });
    await this.db.auditEvent.create({ data: { organizationId: orgId, actorId: user.id, action: 'delivery.anomaly_thresholds.updated', resource: 'organization', resourceId: orgId, metadata: next } });
    return { thresholds: next };
  }
  async snoozeAnomaly(orgId: string, user: any, body: any) {
    await this.access(orgId, user.id, true);
    const key = String(body?.key || '').trim();
    if (!key) throw new BadRequestException('Anomaly key is required');
    const days = Math.max(1, Math.min(90, Number(body?.days) || 7));
    const until = new Date(Date.now() + days * dayMs);
    await this.db.anomalySnooze.deleteMany({ where: { organizationId: orgId, anomalyKey: key } });
    const row = await this.db.anomalySnooze.create({ data: { organizationId: orgId, anomalyKey: key, projectId: body?.projectId || null, until, createdById: user.id } });
    await this.db.auditEvent.create({ data: { organizationId: orgId, actorId: user.id, action: 'delivery.anomaly.snoozed', resource: 'anomaly_snooze', resourceId: row.id, metadata: { key, days } } });
    return row;
  }
  async unsnoozeAnomaly(orgId: string, user: any, id: string) {
    await this.access(orgId, user.id, true);
    const row = await this.db.anomalySnooze.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Snooze not found');
    await this.db.anomalySnooze.delete({ where: { id } });
    await this.db.auditEvent.create({ data: { organizationId: orgId, actorId: user.id, action: 'delivery.anomaly.unsnoozed', resource: 'anomaly_snooze', resourceId: id, metadata: { key: row.anomalyKey } } });
    return { success: true };
  }
  async mitigations(orgId: string, user: any, pagination: Pagination = parsePagination({})) {
    await this.access(orgId, user.id);
    const where = { organizationId: orgId };
    const [rows, total] = await this.db.$transaction([
      this.db.riskMitigation.findMany({ where, orderBy: { createdAt: 'desc' }, skip: pagination.skip, take: pagination.limit }),
      this.db.riskMitigation.count({ where })
    ]);
    return { rows, total };
  }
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
  async escalations(orgId: string, user: any, pagination: Pagination = parsePagination({})) {
    await this.access(orgId, user.id);
    const where = { organizationId: orgId };
    const [rows, total] = await this.db.$transaction([
      this.db.portfolioEscalation.findMany({ where, orderBy: { createdAt: 'desc' }, skip: pagination.skip, take: pagination.limit }),
      this.db.portfolioEscalation.count({ where })
    ]);
    return { rows, total };
  }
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
