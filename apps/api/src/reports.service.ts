import { BadRequestException, ForbiddenException, Injectable, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from './prisma.module';
import { DeliveryHealthService } from './delivery-health.service';
import { TeamCapacityService } from './team-capacity.service';
import { CreateReportScheduleDto, CreateReportViewDto, UpdateReportScheduleDto, UpdateReportViewDto } from './reports.dto';
import { EmailService } from './email.service';
import { renderReportPdf, ReportBlock } from './pdf-report';
import { WorkspaceAccessService } from './common/workspace-access.service';
import { JobLockService } from './common/job-lock.service';

@Injectable()
export class ReportsService implements OnModuleInit, OnModuleDestroy {
  private timer: any;
  constructor(
    private readonly db: PrismaService,
    private readonly health: DeliveryHealthService,
    private readonly capacity: TeamCapacityService,
    private readonly email: EmailService,
    private readonly guard: WorkspaceAccessService,
    private readonly locks: JobLockService
  ) {}

  onModuleInit() {
    if (process.env.DISABLE_SCHEDULER === 'true') return;
    this.timer = setInterval(() => { this.processDueSchedules().catch(() => {}); }, 60000);
    this.timer.unref?.();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  private async access(orgId: string, userId: string, write = false) {
    return this.guard.require(orgId, userId, write ? 'manage' : 'read', 'Only workspace owners, admins, and managers can change reports');
  }

  private audit(organizationId: string, actorId: string, action: string, resource: string, resourceId: string, metadata?: any) {
    return this.db.auditEvent.create({ data: { organizationId, actorId, action, resource, resourceId, metadata } });
  }

  private nextRun(frequency: string, from = new Date()) {
    const next = new Date(from);
    if (frequency === 'DAILY') next.setUTCDate(next.getUTCDate() + 1);
    else if (frequency === 'MONTHLY') next.setUTCMonth(next.getUTCMonth() + 1);
    else next.setUTCDate(next.getUTCDate() + 7);
    return next;
  }

  private buildRisks(health: any, capacity: any) {
    const risks: any[] = [];
    for (const project of health.projects) {
      if (project.health === 'OFF_TRACK') risks.push({ type: 'PROJECT', severity: 'HIGH', title: `${project.name} is off track`, detail: `Confidence ${project.healthScore}% · ${project.blockerCount} blockers · ${project.overdueCount} overdue`, projectId: project.id });
      else if (project.health === 'AT_RISK') risks.push({ type: 'PROJECT', severity: 'MEDIUM', title: `${project.name} is at risk`, detail: `Confidence ${project.healthScore}% · ${project.blockerCount} blockers · ${project.overdueCount} overdue`, projectId: project.id });
    }
    for (const member of capacity.members.filter((m: any) => m.isActive && m.currentWeek.overallocated)) {
      risks.push({ type: 'CAPACITY', severity: member.currentWeek.utilization >= 120 ? 'HIGH' : 'MEDIUM', title: `${member.displayName} is over capacity`, detail: `${member.currentWeek.allocatedHours}h allocated against ${member.currentWeek.capacityHours}h (${member.currentWeek.utilization}%)` });
    }
    for (const escalation of health.escalations.slice(0, 10)) {
      risks.push({ type: 'ESCALATION', severity: escalation.severity, title: escalation.title, detail: `${escalation.projectName} · ${escalation.status.replace('_', ' ')}` });
    }
    const rank: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
    return risks.sort((a, b) => (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9));
  }

  async executive(orgId: string, user: any) {
    await this.access(orgId, user.id);
    const [health, capacity] = await Promise.all([
      this.health.overview(orgId, user),
      this.capacity.overview(orgId, user, undefined, '4')
    ]);
    const projects = health.projects.map((p: any) => ({
      id: p.id, name: p.name, key: p.key, status: p.status, priority: p.priority, progress: p.progress,
      owner: p.owner?.displayName || 'Unassigned owner', startDate: p.startDate, targetDate: p.targetDate,
      health: p.health, healthScore: p.healthScore, workItemCount: p.workItemCount, openCount: p.openCount,
      blockerCount: p.blockerCount, overdueCount: p.overdueCount,
      milestoneCount: p.milestones?.length || 0,
      completedMilestones: p.milestones?.filter((m: any) => m.status === 'COMPLETED').length || 0
    }));
    const portfolio = {
      projectCount: projects.length,
      activeProjects: health.projects.filter((p: any) => ['ACTIVE', 'PLANNING'].includes(p.status)).length,
      atRiskProjects: health.projects.filter((p: any) => ['AT_RISK', 'BLOCKED'].includes(p.status)).length,
      completedProjects: health.projects.filter((p: any) => p.status === 'COMPLETED').length,
      averageProgress: projects.length ? Math.round(projects.reduce((sum: number, p: any) => sum + (p.progress || 0), 0) / projects.length) : 0,
      onTrack: health.summary.onTrack, atRisk: health.summary.atRisk, offTrack: health.summary.offTrack, noData: health.summary.projectsWithoutData
    };
    const overallocated = capacity.members
      .filter((m: any) => m.isActive && m.currentWeek.overallocated)
      .map((m: any) => ({ membershipId: m.membershipId, displayName: m.displayName, utilization: m.currentWeek.utilization, allocatedHours: m.currentWeek.allocatedHours, capacityHours: m.currentWeek.capacityHours }));
    return {
      generatedAt: new Date().toISOString(),
      portfolio,
      projects,
      delivery: health.summary,
      blockers: health.blockers.slice(0, 10),
      overdueItems: health.overdueItems.slice(0, 10),
      capacity: { summary: capacity.summary, weeks: capacity.weeks, overallocated },
      members: capacity.members.filter((m: any) => m.isActive).map((m: any) => ({
        membershipId: m.membershipId, displayName: m.displayName, email: m.email, role: m.role, title: m.title,
        skills: m.skills, weeklyCapacityHours: m.weeklyCapacityHours, profileConfigured: m.profileConfigured,
        allocatedHours: m.currentWeek.allocatedHours, utilization: m.currentWeek.utilization, overallocated: m.currentWeek.overallocated
      })),
      escalations: health.escalations.slice(0, 10),
      connections: health.connections,
      dataFreshness: health.dataFreshness,
      risks: this.buildRisks(health, capacity).slice(0, 15)
    };
  }

  private csvCell(value: any) {
    if (value === null || value === undefined) return '';
    const text = value instanceof Date ? value.toISOString() : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  private csv(rows: any[][]) {
    return rows.map(row => row.map(cell => this.csvCell(cell)).join(',')).join('\r\n');
  }

  async export(orgId: string, user: any, typeValue?: string) {
    await this.access(orgId, user.id);
    return this.buildExport(orgId, typeValue, user.id);
  }
  private async buildExport(orgId: string, typeValue?: string, actorId = '') {
    const user = { id: actorId };
    const type = ['portfolio', 'blockers', 'overdue', 'capacity', 'risks'].includes((typeValue || '').toLowerCase()) ? (typeValue || '').toLowerCase() : 'portfolio';
    const health = await this.health.overview(orgId, user);
    let rows: any[][] = [];
    if (type === 'portfolio') {
      rows.push(['Project key', 'Project', 'Status', 'Priority', 'Owner', 'Progress %', 'Confidence', 'Health', 'Work items', 'Open', 'Blockers', 'Overdue', 'Milestones', 'Completed milestones', 'Target date']);
      for (const p of health.projects) rows.push([p.key, p.name, p.status, p.priority, p.owner?.displayName, p.progress, p.healthScore, p.health, p.workItemCount, p.openCount, p.blockerCount, p.overdueCount, p.milestones?.length || 0, p.milestones?.filter((m: any) => m.status === 'COMPLETED').length || 0, p.targetDate]);
    } else if (type === 'blockers') {
      rows.push(['Project key', 'External ID', 'Title', 'Status', 'Assignee', 'Due date', 'Age days', 'URL']);
      for (const b of health.blockers) rows.push([b.projectKey, b.externalId, b.title, b.status, b.assigneeName, b.dueDate, b.ageDays, b.externalUrl]);
    } else if (type === 'overdue') {
      rows.push(['Project key', 'External ID', 'Title', 'Status', 'Assignee', 'Due date', 'Age days', 'URL']);
      for (const b of health.overdueItems) rows.push([b.projectKey, b.externalId, b.title, b.status, b.assigneeName, b.dueDate, b.ageDays, b.externalUrl]);
    } else if (type === 'capacity') {
      const capacity = await this.capacity.overview(orgId, user, undefined, '4');
      rows.push(['Member', 'Email', 'Role', 'Title', 'Weekly capacity hours', 'Allocated hours', 'Utilisation %', 'Overallocated']);
      for (const m of capacity.members.filter((x: any) => x.isActive)) rows.push([m.displayName, m.email, m.role, m.title, m.weeklyCapacityHours, m.currentWeek.allocatedHours, m.currentWeek.utilization, m.currentWeek.overallocated ? 'Yes' : 'No']);
    } else {
      const capacity = await this.capacity.overview(orgId, user, undefined, '4');
      rows.push(['Severity', 'Type', 'Title', 'Detail']);
      for (const r of this.buildRisks(health, capacity)) rows.push([r.severity, r.type, r.title, r.detail]);
    }
    const stamp = new Date().toISOString().slice(0, 10);
    return { filename: `signeva-${type}-${stamp}.csv`, mimeType: 'text/csv; charset=utf-8', content: this.csv(rows) };
  }

  private snapshotType(value?: string) {
    const type = String(value || 'PORTFOLIO').toUpperCase();
    return ['PORTFOLIO', 'DELIVERY_HEALTH', 'TEAM_CAPACITY', 'RISKS'].includes(type) ? type : 'PORTFOLIO';
  }

  private snapshotBlocks(type: string, exec: any): ReportBlock[] {
    const table = (columns: string[], rows: any[][]) => ({ kind: 'table' as const, columns, rows });
    if (type === 'DELIVERY_HEALTH') {
      return [
        { kind: 'text', text: `${exec.delivery.openBlockers} open blockers, ${exec.delivery.ageingBlockers} ageing five days or more, ${exec.delivery.overdueItems} overdue work items and ${exec.delivery.openEscalations} open escalations.` },
        { kind: 'stats', items: [
          { label: 'Open blockers', value: String(exec.delivery.openBlockers) },
          { label: 'Ageing 5+ days', value: String(exec.delivery.ageingBlockers) },
          { label: 'Overdue work', value: String(exec.delivery.overdueItems) },
          { label: 'Open escalations', value: String(exec.delivery.openEscalations) }
        ] },
        { kind: 'heading', text: 'Top blockers' },
        ...(exec.blockers.length
          ? [table(['Project', 'Key', 'Title', 'Assignee', 'Age days'], exec.blockers.slice(0, 20).map((row: any) => [row.projectKey || 'Unmapped', row.externalId, row.title, row.assigneeName || 'Unassigned', `${row.ageDays}d`]))]
          : [{ kind: 'text' as const, text: 'No blocked work items detected.' }]),
        { kind: 'heading', text: 'Top overdue work' },
        ...(exec.overdueItems.length
          ? [table(['Project', 'Key', 'Title', 'Assignee', 'Due'], exec.overdueItems.slice(0, 20).map((row: any) => [row.projectKey || 'Unmapped', row.externalId, row.title, row.assigneeName || 'Unassigned', row.dueDate ? new Date(row.dueDate).toISOString().slice(0, 10) : '-']))]
          : [{ kind: 'text' as const, text: 'No overdue work items detected.' }])
      ];
    }
    if (type === 'TEAM_CAPACITY') {
      return [
        { kind: 'text', text: `${exec.capacity.summary.memberCount} active members. This week ${exec.capacity.summary.currentAllocatedHours}h is allocated against ${exec.capacity.summary.currentCapacityHours}h of capacity.` },
        { kind: 'stats', items: [
          { label: 'Active members', value: String(exec.capacity.summary.memberCount) },
          { label: 'Capacity this week', value: `${exec.capacity.summary.currentCapacityHours}h` },
          { label: 'Allocated this week', value: `${exec.capacity.summary.currentAllocatedHours}h` },
          { label: 'Utilisation', value: `${exec.capacity.summary.currentUtilization}%` }
        ] },
        { kind: 'heading', text: 'Weekly utilisation' },
        { kind: 'bars', items: exec.capacity.weeks.map((week: any) => ({ label: week.label, value: week.utilization, caption: `${week.allocatedHours}h / ${week.capacityHours}h` })) },
        { kind: 'heading', text: 'Team workload' },
        ...(exec.members.length
          ? [table(['Member', 'Role', 'Capacity', 'Allocated', 'Utilisation'], exec.members.map((member: any) => [member.displayName, member.role, `${member.weeklyCapacityHours}h`, `${member.allocatedHours}h`, `${member.utilization}%`]))]
          : [{ kind: 'text' as const, text: 'No active team members yet.' }])
      ];
    }
    if (type === 'RISKS') {
      return [
        { kind: 'text', text: 'Combined signals from project delivery health, team capacity and open escalations.' },
        { kind: 'heading', text: 'Signals' },
        ...(exec.risks.length
          ? [table(['Severity', 'Type', 'Signal', 'Detail'], exec.risks.map((risk: any) => [risk.severity, risk.type, risk.title, risk.detail]))]
          : [{ kind: 'text' as const, text: 'No material delivery risks detected.' }])
      ];
    }
    return [
      { kind: 'text', text: `${exec.portfolio.projectCount} projects in the portfolio. ${exec.portfolio.onTrack} on track, ${exec.portfolio.atRisk} at risk and ${exec.portfolio.offTrack} off track. Average progress is ${exec.portfolio.averageProgress}%.` },
      { kind: 'stats', items: [
        { label: 'Active projects', value: String(exec.portfolio.activeProjects) },
        { label: 'Average progress', value: `${exec.portfolio.averageProgress}%` },
        { label: 'Delivery score', value: exec.delivery.averageConfidence === null || exec.delivery.averageConfidence === undefined ? 'n/a' : `${exec.delivery.averageConfidence}%` },
        { label: 'Open blockers', value: String(exec.delivery.openBlockers) }
      ] },
      { kind: 'heading', text: 'Projects' },
      ...(exec.projects.length
        ? [table(['Project', 'Status', 'Progress', 'Score', 'Blockers', 'Target'], exec.projects.map((project: any) => [
          project.name,
          String(project.status).replace('_', ' '),
          `${project.progress}%`,
          project.healthScore === null ? '-' : `${project.healthScore}%`,
          String(project.blockerCount),
          project.targetDate ? new Date(project.targetDate).toISOString().slice(0, 10) : '-'
        ]))]
        : [{ kind: 'text' as const, text: 'No projects in this workspace yet.' }]),
      { kind: 'heading', text: 'Top risks' },
      ...(exec.risks.length
        ? [{ kind: 'bullets' as const, items: exec.risks.slice(0, 8).map((risk: any) => `${risk.severity}: ${risk.title}. ${risk.detail}`) }]
        : [{ kind: 'text' as const, text: 'No material delivery risks detected.' }])
    ];
  }

  private assertFresh(exec: any, force = false) {
    const f = exec?.dataFreshness;
    if (!force && f?.staleCount) throw new BadRequestException(`Report blocked: ${f.staleCount} data source(s) are stale (older than ${f.thresholdHours}h): ${f.staleSources.join(', ')}. Sync the sources or pass force to include stale data.`);
  }
  async createSnapshot(orgId: string, user: any, typeValue?: string, force = false) {
    await this.access(orgId, user.id);
    const type = this.snapshotType(typeValue);
    const [exec, org, creator] = await Promise.all([
      this.executive(orgId, user),
      this.db.organization.findUnique({ where: { id: orgId }, select: { name: true } }),
      this.db.user.findUnique({ where: { id: user.id }, select: { displayName: true } })
    ]);
    this.assertFresh(exec, force);
    const labels: Record<string, string> = { PORTFOLIO: 'Portfolio report', DELIVERY_HEALTH: 'Delivery health report', TEAM_CAPACITY: 'Team capacity report', RISKS: 'Risk report' };
    const generatedAt = new Date();
    const pdf = renderReportPdf({
      title: `${labels[type]} - ${org?.name || 'Workspace'}`,
      subtitle: 'Snapshot of live workspace data',
      meta: [
        `Generated ${generatedAt.toISOString().slice(0, 16).replace('T', ' ')} UTC`,
        `By ${creator?.displayName || 'Workspace member'}`,
        `${exec.portfolio.projectCount} projects tracked`,
        exec.dataFreshness?.staleCount ? `Stale sources (${exec.dataFreshness.thresholdHours}h): ${exec.dataFreshness.staleSources.join(', ')}` : `Data fresh within ${exec.dataFreshness?.thresholdHours ?? 24}h`
      ],
      blocks: this.snapshotBlocks(type, exec),
      footer: 'Signeva delivery intelligence. Every chart comes from the same live data as the app.'
    });
    const fileName = `signeva-${type.toLowerCase().replace('_', '-')}-snapshot-${generatedAt.toISOString().slice(0, 10)}.pdf`;
    const row = await this.db.reportSnapshot.create({ data: { organizationId: orgId, reportType: type, fileName, byteSize: pdf.length, content: pdf, createdById: user.id } });
    await this.audit(orgId, user.id, 'report.snapshot.created', 'report_snapshot', row.id, { reportType: type, byteSize: pdf.length });
    return { id: row.id, reportType: type, fileName, byteSize: pdf.length, createdAt: row.createdAt };
  }

  async snapshots(orgId: string, user: any) {
    await this.access(orgId, user.id);
    return this.db.reportSnapshot.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, reportType: true, fileName: true, byteSize: true, createdAt: true, createdById: true }
    });
  }

  async snapshotFile(orgId: string, user: any, id: string) {
    await this.access(orgId, user.id);
    const row = await this.db.reportSnapshot.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Report snapshot not found');
    return { filename: row.fileName, mimeType: 'application/pdf', content: Buffer.from(row.content).toString('base64') };
  }

  async views(orgId: string, user: any) {
    await this.access(orgId, user.id);
    return this.db.savedReportView.findMany({ where: { organizationId: orgId }, orderBy: { updatedAt: 'desc' } });
  }

  async createView(orgId: string, user: any, dto: CreateReportViewDto) {
    await this.access(orgId, user.id, true);
    const name = dto.name.trim().slice(0, 80);
    const existing = await this.db.savedReportView.findUnique({ where: { organizationId_name: { organizationId: orgId, name } } });
    if (existing) throw new BadRequestException('A saved view with this name already exists');
    const row = await this.db.savedReportView.create({ data: { organizationId: orgId, name, reportType: dto.reportType, filters: (dto.filters || {}) as Prisma.InputJsonValue, isShared: dto.isShared ?? true, createdById: user.id } });
    await this.audit(orgId, user.id, 'report.view.created', 'saved_report_view', row.id, { reportType: row.reportType, name });
    return row;
  }

  async updateView(orgId: string, user: any, id: string, dto: UpdateReportViewDto) {
    await this.access(orgId, user.id, true);
    const row = await this.db.savedReportView.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Saved view not found');
    const name = dto.name?.trim().slice(0, 80) ?? row.name;
    if (name !== row.name) {
      const clash = await this.db.savedReportView.findUnique({ where: { organizationId_name: { organizationId: orgId, name } } });
      if (clash) throw new BadRequestException('A saved view with this name already exists');
    }
    const updated = await this.db.savedReportView.update({ where: { id }, data: { name, reportType: dto.reportType ?? row.reportType, filters: dto.filters === undefined ? undefined : (dto.filters as Prisma.InputJsonValue), isShared: dto.isShared ?? row.isShared } });
    await this.audit(orgId, user.id, 'report.view.updated', 'saved_report_view', id, { reportType: updated.reportType, name });
    return updated;
  }

  async removeView(orgId: string, user: any, id: string) {
    await this.access(orgId, user.id, true);
    const row = await this.db.savedReportView.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Saved view not found');
    await this.db.savedReportView.delete({ where: { id } });
    await this.audit(orgId, user.id, 'report.view.deleted', 'saved_report_view', id, { name: row.name });
    return { success: true };
  }

  async schedules(orgId: string, user: any) {
    await this.access(orgId, user.id);
    return this.db.reportSchedule.findMany({ where: { organizationId: orgId }, include: { runs: { orderBy: { startedAt: 'desc' }, take: 5 } }, orderBy: { createdAt: 'desc' } });
  }

  private async actorForSchedule(schedule: any) {
    const creator = await this.db.membership.findUnique({ where: { organizationId_userId: { organizationId: schedule.organizationId, userId: schedule.createdById } } });
    if (creator) return creator.userId;
    const fallback = await this.db.membership.findFirst({ where: { organizationId: schedule.organizationId, role: { in: ['OWNER', 'ADMIN', 'MANAGER'] } }, orderBy: { joinedAt: 'asc' } });
    if (!fallback) throw new Error('No workspace member is available to run this schedule');
    return fallback.userId;
  }

  private async executeSchedule(schedule: any) {
    const run = await this.db.reportScheduleRun.create({ data: { scheduleId: schedule.id, status: 'RUNNING', recipients: schedule.recipients } });
    try {
      const actorId = await this.actorForSchedule(schedule);
      const typeMap: Record<string, string> = { PORTFOLIO: 'portfolio', DELIVERY_HEALTH: 'blockers', TEAM_CAPACITY: 'capacity', RISKS: 'risks' };
      const exportType = typeMap[schedule.reportType] || 'portfolio';
      const [file, exec] = await Promise.all([
        this.buildExport(schedule.organizationId, exportType, actorId),
        this.executive(schedule.organizationId, { id: actorId })
      ]);
      this.assertFresh(exec);
      const rowCount = Math.max(0, file.content.split('\r\n').length - 1);
      const text = [
        schedule.name,
        '',
        `Projects: ${exec.portfolio.projectCount} (${exec.portfolio.atRiskProjects} at risk)`,
        `Delivery confidence: ${exec.delivery.averageConfidence === null || exec.delivery.averageConfidence === undefined ? 'not available' : exec.delivery.averageConfidence + '%'}`,
        `Open blockers: ${exec.delivery.openBlockers}; overdue work: ${exec.delivery.overdueItems}`,
        `Team utilisation: ${exec.capacity.summary.currentUtilization}%`,
        `Open escalations: ${exec.delivery.openEscalations}`,
        '',
        `CSV report "${file.filename}" is attached.`
      ].join('\n');
      const delivery = await this.email.sendReport({ to: schedule.recipients, subject: `[Signeva] ${schedule.name}`, text, filename: file.filename, csv: file.content });
      const completed = await this.db.reportScheduleRun.update({ where: { id: run.id }, data: { status: 'SUCCEEDED', completedAt: new Date(), rowCount, fileName: file.filename, deliveryStatus: delivery.sent ? 'SENT' : 'SKIPPED', deliveryDetail: delivery.sent ? 'Email sent' : (delivery.reason || 'Email not configured') } });
      await this.audit(schedule.organizationId, actorId, 'report.schedule.run', 'report_schedule', schedule.id, { runId: run.id, deliveryStatus: completed.deliveryStatus, rows: rowCount });
      return completed;
    } catch (error: any) {
      const message = String(error?.message || 'Report run failed').slice(0, 300);
      return this.db.reportScheduleRun.update({ where: { id: run.id }, data: { status: 'FAILED', completedAt: new Date(), errorMessage: message } });
    }
  }

  async runScheduleNow(orgId: string, user: any, id: string) {
    await this.access(orgId, user.id, true);
    const schedule = await this.db.reportSchedule.findFirst({ where: { id, organizationId: orgId } });
    if (!schedule) throw new NotFoundException('Report schedule not found');
    const run = await this.executeSchedule(schedule);
    await this.db.reportSchedule.update({ where: { id }, data: { lastRunAt: new Date() } });
    if (run.status === 'FAILED') throw new BadRequestException(run.errorMessage || 'Report run failed');
    return run;
  }

  async processDueSchedules() {
    const due = await this.db.reportSchedule.findMany({ where: { enabled: true, nextRunAt: { lte: new Date() } }, take: 20, orderBy: { nextRunAt: 'asc' } });
    let processed = 0;
    for (const schedule of due) {
      try {
        await this.locks.withLock(`report-schedule:${schedule.id}`, 10 * 60 * 1000, async () => {
          const run = await this.executeSchedule(schedule);
          await this.db.reportSchedule.update({ where: { id: schedule.id }, data: { lastRunAt: run.completedAt || new Date(), nextRunAt: this.nextRun(schedule.frequency, new Date()) } });
          processed++;
        });
      } catch { /* another instance owns the lease, or this run failed and was recorded */ }
    }
    return { processed };
  }

  async createSchedule(orgId: string, user: any, dto: CreateReportScheduleDto) {
    await this.access(orgId, user.id, true);
    const recipients = [...new Set<string>(dto.recipients.map(x => x.trim().toLowerCase()))].filter(Boolean);
    const row = await this.db.reportSchedule.create({ data: { organizationId: orgId, name: dto.name.trim().slice(0, 120), reportType: dto.reportType, frequency: dto.frequency, recipients, filters: (dto.filters || {}) as Prisma.InputJsonValue, enabled: dto.enabled ?? true, nextRunAt: this.nextRun(dto.frequency), createdById: user.id } });
    await this.audit(orgId, user.id, 'report.schedule.created', 'report_schedule', row.id, { reportType: row.reportType, frequency: row.frequency });
    return row;
  }

  async updateSchedule(orgId: string, user: any, id: string, dto: UpdateReportScheduleDto) {
    await this.access(orgId, user.id, true);
    const row = await this.db.reportSchedule.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Report schedule not found');
    const frequency = dto.frequency ?? row.frequency;
    const recipients = dto.recipients === undefined ? row.recipients : [...new Set<string>(dto.recipients.map(x => x.trim().toLowerCase()))].filter(Boolean);
    const enabled = dto.enabled ?? row.enabled;
    const nextRunAt = dto.frequency && dto.frequency !== row.frequency || (!row.enabled && enabled) ? this.nextRun(frequency) : row.nextRunAt;
    const updated = await this.db.reportSchedule.update({ where: { id }, data: { name: dto.name?.trim().slice(0, 120) ?? row.name, reportType: dto.reportType ?? row.reportType, frequency, recipients, filters: dto.filters === undefined ? undefined : (dto.filters as Prisma.InputJsonValue), enabled, nextRunAt } });
    await this.audit(orgId, user.id, 'report.schedule.updated', 'report_schedule', id, { frequency, enabled });
    return updated;
  }

  async removeSchedule(orgId: string, user: any, id: string) {
    await this.access(orgId, user.id, true);
    const row = await this.db.reportSchedule.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Report schedule not found');
    await this.db.reportSchedule.delete({ where: { id } });
    await this.audit(orgId, user.id, 'report.schedule.deleted', 'report_schedule', id, { name: row.name });
    return { success: true };
  }

  private period(body: any) {
    const end = body?.periodEnd && !Number.isNaN(Date.parse(body.periodEnd)) ? new Date(body.periodEnd) : new Date();
    const start = body?.periodStart && !Number.isNaN(Date.parse(body.periodStart)) ? new Date(body.periodStart) : new Date(end.getTime() - 6 * 86400000);
    if (start > end) throw new BadRequestException('The period end must be after the period start');
    return { start, end };
  }

  async generateStatusDraft(orgId: string, user: any, body: any) {
    const member = await this.access(orgId, user.id);
    const { start, end } = this.period(body);
    const [exec, org] = await Promise.all([this.executive(orgId, user), this.db.organization.findUnique({ where: { id: orgId }, select: { name: true } })]);
    const projectId = body?.projectId || null;
    const project = projectId ? exec.projects.find((row: any) => row.id === projectId) : null;
    if (projectId && !project) throw new NotFoundException('Project not found in this workspace');
    const from = start.toISOString().slice(0, 10);
    const to = end.toISOString().slice(0, 10);
    const evidence: any[] = [];
    const lines: string[] = [];
    lines.push(project ? `Delivery status — ${project.name}` : `Portfolio delivery status — ${org?.name || 'Workspace'}`);
    lines.push(`Period: ${from} to ${to}`);
    lines.push(`Prepared: ${new Date().toISOString().slice(0, 10)}`);
    lines.push('');

    if (project) {
      lines.push('SUMMARY');
      lines.push(`${project.name} (${project.key}) is ${String(project.health).replace('_', ' ').toLowerCase()} with a delivery score of ${project.healthScore === null ? 'not available' : project.healthScore + '%'}. Progress is ${project.progress}%. Owner: ${project.owner}.`);
      lines.push('');
      lines.push('DELIVERY SIGNALS');
      lines.push(`- ${project.blockerCount} open blockers, ${project.overdueCount} overdue work items.`);
      lines.push(`- ${project.completedMilestones} of ${project.milestoneCount} milestones completed.`);
      lines.push(`- ${project.openCount} of ${project.workItemCount} linked work items are still open.`);
      evidence.push({ type: 'project', ref: project.key, label: `${project.name} health ${project.healthScore === null ? 'not available' : project.healthScore + '%'}` });
      const projectBlockers = exec.blockers.filter((row: any) => row.projectKey === project.key || (row.title && project.name && row.title.toLowerCase().includes(project.name.toLowerCase())));
      for (const blocker of projectBlockers.slice(0, 5)) evidence.push({ type: 'work_item', ref: blocker.externalId, label: blocker.title, url: blocker.externalUrl });
      lines.push('');
      lines.push('RISKS');
      const projectRisks = exec.risks.filter((risk: any) => risk.projectId === project.id);
      if (projectRisks.length) for (const risk of projectRisks) lines.push(`- ${risk.title}. ${risk.detail}`);
      else lines.push('- No project-specific risk signal this period.');
      lines.push('');
      lines.push('NEXT STEPS');
      lines.push(project.blockerCount ? '- Resolve the oldest blockers first and confirm owners.' : '- Keep the current plan and confirm the next milestone date.');
      lines.push(project.overdueCount ? '- Re-plan or close overdue work items with the delivery team.' : '- Review work in progress for early warning signs.');
    } else {
      lines.push('SUMMARY');
      lines.push(`${exec.portfolio.projectCount} projects in the portfolio. ${exec.portfolio.onTrack} on track, ${exec.portfolio.atRisk} at risk and ${exec.portfolio.offTrack} off track. Average progress is ${exec.portfolio.averageProgress}%.`);
      lines.push('');
      lines.push('DELIVERY HEALTH');
      lines.push(`- Delivery score: ${exec.delivery.averageConfidence === null ? 'not available' : exec.delivery.averageConfidence + '%'}.`);
      lines.push(`- ${exec.delivery.openBlockers} open blockers, ${exec.delivery.ageingBlockers} ageing 5 days or more.`);
      lines.push(`- ${exec.delivery.overdueItems} overdue work items and ${exec.delivery.openEscalations} open escalations.`);
      evidence.push({ type: 'report', ref: 'portfolio', label: `Portfolio delivery score ${exec.delivery.averageConfidence === null ? 'not available' : exec.delivery.averageConfidence + '%'}` });
      lines.push('');
      lines.push('TOP RISKS');
      if (exec.risks.length) for (const risk of exec.risks.slice(0, 5)) { lines.push(`- ${risk.title}. ${risk.detail}`); evidence.push({ type: 'risk', ref: risk.type, label: risk.title }); }
      else lines.push('- No material delivery risks detected this period.');
      lines.push('');
      lines.push('TEAM CAPACITY');
      lines.push(`- Utilisation this week is ${exec.capacity.summary.currentUtilization}% with ${exec.capacity.summary.currentAvailableHours}h available.`);
      lines.push(`- ${exec.capacity.summary.overallocatedMembers} members are over capacity.`);
      evidence.push({ type: 'capacity', ref: 'weekly', label: `Utilisation ${exec.capacity.summary.currentUtilization}%` });
      lines.push('');
      lines.push('NEXT STEPS');
      lines.push(exec.delivery.openBlockers ? '- Clear the oldest blockers and confirm an owner for each one.' : '- Hold the current plan and watch capacity pressure.');
      lines.push(exec.capacity.summary.overallocatedMembers ? '- Rebalance overallocated members before the next sprint.' : '- Keep allocations within current capacity.');
      lines.push(exec.delivery.overdueItems ? '- Re-plan overdue work items with project owners.' : '- Confirm upcoming milestone dates.');
    }

    lines.push('');
    lines.push('FOR REFRESHED STALE DATA');
    for (const stale of exec.connections.filter((connection: any) => connection.stale).slice(0, 3)) lines.push(`- ${stale.name} last synced ${stale.lastSyncAt ? new Date(stale.lastSyncAt).toISOString().slice(0, 10) : 'never'}.`);
    if (!exec.connections.some((connection: any) => connection.stale)) lines.push('- All connected sources are fresh within 24 hours.');
    lines.push('');
    lines.push('EVIDENCE');
    for (const item of evidence.slice(0, 12)) lines.push(`- [${item.type}] ${item.label}${item.ref ? ' (' + item.ref + ')' : ''}`);

    return {
      generatedAt: new Date().toISOString(),
      title: `${project ? project.name : org?.name || 'Portfolio'} delivery update · ${from} to ${to}`,
      periodStart: start.toISOString(), periodEnd: end.toISOString(),
      projectId, body: lines.join('\n'), evidence,
      status: 'DRAFT', createdById: user.id, createdByName: member.userId
    };
  }

  async statusDrafts(orgId: string, user: any) {
    await this.access(orgId, user.id);
    return this.db.statusDraft.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: 'desc' }, take: 50, include: { createdBy: { select: { displayName: true } }, approvedBy: { select: { displayName: true } } } });
  }

  async createStatusDraft(orgId: string, user: any, body: any) {
    await this.access(orgId, user.id, true);
    if (!body?.title?.trim() || !body?.body?.trim()) throw new BadRequestException('A draft title and body are required');
    const { start, end } = this.period(body);
    const status = ['DRAFT', 'APPROVED', 'ARCHIVED'].includes(body.status) ? body.status : 'DRAFT';
    const row = await this.db.statusDraft.create({ data: {
      organizationId: orgId, projectId: body.projectId || null, periodStart: start, periodEnd: end,
      title: body.title.trim().slice(0, 180), body: body.body.slice(0, 20000),
      evidence: (body.evidence || []) as Prisma.InputJsonValue, status,
      createdById: user.id, approvedById: status === 'APPROVED' ? user.id : null, approvedAt: status === 'APPROVED' ? new Date() : null
    } });
    await this.audit(orgId, user.id, 'report.statusDraft.created', 'status_draft', row.id, { projectId: row.projectId, status });
    return row;
  }

  async updateStatusDraft(orgId: string, user: any, id: string, body: any) {
    await this.access(orgId, user.id, true);
    const row = await this.db.statusDraft.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Status draft not found');
    const status = body?.status && ['DRAFT', 'APPROVED', 'ARCHIVED'].includes(body.status) ? body.status : row.status;
    const approved = status === 'APPROVED';
    const updated = await this.db.statusDraft.update({ where: { id }, data: {
      title: body?.title === undefined ? undefined : body.title.trim().slice(0, 180),
      body: body?.body === undefined ? undefined : body.body.slice(0, 20000),
      status,
      approvedById: approved ? (row.approvedById || user.id) : (status === 'DRAFT' ? null : row.approvedById),
      approvedAt: approved ? (row.approvedAt || new Date()) : (status === 'DRAFT' ? null : row.approvedAt)
    } });
    await this.audit(orgId, user.id, 'report.statusDraft.updated', 'status_draft', id, { status });
    return updated;
  }

  async removeStatusDraft(orgId: string, user: any, id: string) {
    await this.access(orgId, user.id, true);
    const row = await this.db.statusDraft.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Status draft not found');
    await this.db.statusDraft.delete({ where: { id } });
    await this.audit(orgId, user.id, 'report.statusDraft.deleted', 'status_draft', id);
    return { success: true };
  }

  async shares(orgId: string, user: any) {
    await this.access(orgId, user.id);
    return this.db.stakeholderShareLink.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, token: true, label: true, reportType: true, expiresAt: true, revokedAt: true, lastViewedAt: true, viewCount: true, createdAt: true } });
  }

  async createShare(orgId: string, user: any, body: any) {
    await this.access(orgId, user.id, true);
    if (!body?.label?.trim()) throw new BadRequestException('A share link label is required');
    const days = Math.min(365, Math.max(1, Number.parseInt(String(body?.expiresInDays ?? 30), 10) || 30));
    const reportType = ['PORTFOLIO', 'DELIVERY_HEALTH', 'TEAM_CAPACITY', 'RISKS'].includes(body?.reportType) ? body.reportType : 'PORTFOLIO';
    const row = await this.db.stakeholderShareLink.create({ data: {
      organizationId: orgId, token: randomBytes(24).toString('hex'), label: body.label.trim().slice(0, 120),
      reportType, expiresAt: new Date(Date.now() + days * 86400000), createdById: user.id
    } });
    await this.audit(orgId, user.id, 'report.share.created', 'share_link', row.id, { reportType, expiresInDays: days });
    return row;
  }

  async revokeShare(orgId: string, user: any, id: string) {
    await this.access(orgId, user.id, true);
    const row = await this.db.stakeholderShareLink.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Share link not found');
    const updated = await this.db.stakeholderShareLink.update({ where: { id }, data: { revokedAt: new Date() } });
    await this.audit(orgId, user.id, 'report.share.revoked', 'share_link', id);
    return updated;
  }

  async publicShare(token: string) {
    const link = await this.db.stakeholderShareLink.findUnique({ where: { token } });
    if (!link || link.revokedAt || link.expiresAt.getTime() < Date.now()) throw new NotFoundException('This share link is not available');
    const creator = await this.db.membership.findUnique({ where: { organizationId_userId: { organizationId: link.organizationId, userId: link.createdById } } });
    const fallback = creator ? null : await this.db.membership.findFirst({ where: { organizationId: link.organizationId, role: { in: ['OWNER', 'ADMIN'] } }, orderBy: { joinedAt: 'asc' } });
    const actorId = creator?.userId || fallback?.userId;
    if (!actorId) throw new NotFoundException('This share link is not available');
    const [exec, org] = await Promise.all([
      this.executive(link.organizationId, { id: actorId }),
      this.db.organization.findUnique({ where: { id: link.organizationId }, select: { name: true } })
    ]);
    await this.db.stakeholderShareLink.update({ where: { id: link.id }, data: { viewCount: { increment: 1 }, lastViewedAt: new Date() } });
    return {
      workspace: org?.name || 'Workspace',
      label: link.label,
      reportType: link.reportType,
      generatedAt: new Date().toISOString(),
      expiresAt: link.expiresAt,
      portfolio: exec.portfolio,
      delivery: exec.delivery,
      capacity: exec.capacity.summary,
      projects: exec.projects.map((project: any) => ({ name: project.name, key: project.key, status: project.status, priority: project.priority, progress: project.progress, owner: project.owner, health: project.health, healthScore: project.healthScore, blockerCount: project.blockerCount, overdueCount: project.overdueCount, targetDate: project.targetDate })),
      risks: exec.risks.map((risk: any) => ({ type: risk.type, severity: risk.severity, title: risk.title, detail: risk.detail }))
    };
  }
}
