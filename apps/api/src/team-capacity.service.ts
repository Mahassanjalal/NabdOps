import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from './prisma.module';

const DAY = 86400000;
@Injectable()
export class TeamCapacityService {
  constructor(private readonly db: PrismaService) {}
  private async access(orgId: string, userId: string, write = false) {
    const member = await this.db.membership.findUnique({ where: { organizationId_userId: { organizationId: orgId, userId } } });
    if (!member) throw new NotFoundException('Workspace not found');
    if (write && !['OWNER', 'ADMIN', 'MANAGER'].includes(member.role)) throw new ForbiddenException('Only workspace owners, admins, and managers can change team capacity');
  }
  private startOfWeek(value: Date) {
    const d = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
    const day = d.getUTCDay();
    d.setUTCDate(d.getUTCDate() - ((day + 6) % 7));
    return d;
  }
  private dateOnly(value: Date) { return value.toISOString().slice(0, 10); }
  private weeks(from: Date, count: number) {
    const first = this.startOfWeek(from);
    return Array.from({ length: count }, (_, i) => {
      const start = new Date(first.getTime() + i * 7 * DAY);
      const end = new Date(start.getTime() + 6 * DAY);
      return { start, end, key: this.dateOnly(start), label: start.toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }) };
    });
  }
  async overview(orgId: string, user: any, fromValue?: string, weeksValue?: string) {
    await this.access(orgId, user.id);
    const from = fromValue && !Number.isNaN(Date.parse(fromValue)) ? new Date(fromValue) : new Date();
    const count = Math.min(12, Math.max(1, Number.parseInt(weeksValue || '6', 10) || 6));
    const weeks = this.weeks(from, count);
    const rangeStart = weeks[0].start;
    const rangeEnd = weeks[weeks.length - 1].end;
    const [members, projects, allocations, ptoEntries] = await Promise.all([
      this.db.membership.findMany({
        where: { organizationId: orgId },
        include: { user: { select: { id: true, displayName: true, email: true, isActive: true } }, capacityProfile: true },
        orderBy: { joinedAt: 'asc' }
      }),
      this.db.project.findMany({ where: { organizationId: orgId, status: { not: 'ARCHIVED' } }, select: { id: true, name: true, key: true, status: true, priority: true, targetDate: true }, orderBy: { name: 'asc' } }),
      this.db.capacityAllocation.findMany({
        where: { organizationId: orgId, startDate: { lte: rangeEnd }, endDate: { gte: rangeStart } },
        include: { project: { select: { id: true, name: true, key: true, status: true } }, membership: { select: { id: true, user: { select: { displayName: true, email: true } }, capacityProfile: true } } },
        orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }]
      }),
      this.db.ptoEntry.findMany({ where: { organizationId: orgId, startDate: { lte: rangeEnd }, endDate: { gte: rangeStart } } })
    ]);
    const memberRows = members.map(member => {
      const profile = member.capacityProfile;
      const capacityHours = profile?.weeklyCapacityHours ?? 40;
      const assigned = allocations.filter(a => a.membershipId === member.id);
      const memberPto = ptoEntries.filter(p => p.membershipId === member.id);
      const ptoDaysInWeek = (week: { start: Date; end: Date }) => {
        let days = 0;
        for (const p of memberPto) {
          const s = new Date(Math.max(new Date(p.startDate).getTime(), week.start.getTime()));
          const e = new Date(Math.min(new Date(p.endDate).getTime(), week.end.getTime()));
          if (e < s) continue;
          days += Math.round((e.getTime() - s.getTime()) / 86400000) + 1;
        }
        return days;
      };
      const forecast = weeks.map(week => {
        const active = assigned.filter(a => new Date(a.startDate) <= week.end && new Date(a.endDate) >= week.start);
        const allocatedHours = active.reduce((sum, a) => sum + a.weeklyHours, 0);
        const ptoDays = ptoDaysInWeek(week);
        const effectiveCapacity = Math.max(0, capacityHours - ptoDays * 8);
        const utilization = effectiveCapacity ? Math.round(allocatedHours / effectiveCapacity * 100) : 0;
        return { weekStart: week.key, label: week.label, capacityHours: effectiveCapacity, baseCapacityHours: capacityHours, ptoDays, allocatedHours: Math.round(allocatedHours * 10) / 10, availableHours: Math.round((effectiveCapacity - allocatedHours) * 10) / 10, utilization, overallocated: allocatedHours > effectiveCapacity };
      });
      const current = forecast[0];
      return {
        membershipId: member.id, userId: member.userId, displayName: member.user.displayName, email: member.user.email,
        isActive: member.user.isActive, role: member.role, title: profile?.title || member.title || '',
        skills: profile?.skills || [], weeklyCapacityHours: capacityHours, profileConfigured: !!profile,
        currentWeek: current, forecast,
        allocations: assigned.map(a => ({ id: a.id, projectId: a.projectId, projectName: a.project.name, projectKey: a.project.key, weeklyHours: a.weeklyHours, startDate: a.startDate, endDate: a.endDate, notes: a.notes })),
        timeOff: memberPto.map(p => ({ id: p.id, startDate: p.startDate, endDate: p.endDate, type: p.type, notes: p.notes }))
      };
    });
    const weekly = weeks.map((week, index) => {
      const rows = memberRows.filter(m => m.isActive);
      const capacityHours = rows.reduce((sum, m) => sum + m.forecast[index].capacityHours, 0);
      const allocatedHours = rows.reduce((sum, m) => sum + m.forecast[index].allocatedHours, 0);
      return { weekStart: week.key, label: week.label, capacityHours, allocatedHours: Math.round(allocatedHours * 10) / 10, utilization: capacityHours ? Math.round(allocatedHours / capacityHours * 100) : 0, overallocatedMembers: rows.filter(m => m.forecast[index].overallocated).length };
    });
    const activeMembers = memberRows.filter(m => m.isActive);
    const currentAllocated = activeMembers.reduce((sum, m) => sum + m.currentWeek.allocatedHours, 0);
    const currentCapacity = activeMembers.reduce((sum, m) => sum + m.currentWeek.capacityHours, 0);
    return {
      generatedAt: new Date().toISOString(),
      summary: {
        memberCount: activeMembers.length, configuredProfiles: activeMembers.filter(m => m.profileConfigured).length,
        currentCapacityHours: currentCapacity, currentAllocatedHours: Math.round(currentAllocated * 10) / 10,
        currentAvailableHours: Math.round((currentCapacity - currentAllocated) * 10) / 10,
        currentUtilization: currentCapacity ? Math.round(currentAllocated / currentCapacity * 100) : 0,
        overallocatedMembers: activeMembers.filter(m => m.currentWeek.overallocated).length,
        plannedAllocations: allocations.length
      },
      weeks: weekly, members: memberRows, projects
    };
  }
  async upsertProfile(orgId: string, user: any, membershipId: string, body: any) {
    await this.access(orgId, user.id, true);
    const member = await this.db.membership.findFirst({ where: { id: membershipId, organizationId: orgId } });
    if (!member) throw new NotFoundException('Team member not found');
    const weeklyCapacityHours = Number(body.weeklyCapacityHours);
    if (!Number.isFinite(weeklyCapacityHours) || weeklyCapacityHours < 1 || weeklyCapacityHours > 80) throw new BadRequestException('Weekly capacity must be between 1 and 80 hours');
    const skills = String(body.skills || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 20);
    const result = await this.db.teamCapacityProfile.upsert({
      where: { membershipId }, create: { organizationId: orgId, membershipId, weeklyCapacityHours, title: body.title?.trim() || null, skills },
      update: { weeklyCapacityHours, title: body.title?.trim() || null, skills }
    });
    await this.audit(orgId, user.id, 'capacity.profile.updated', 'team_capacity_profile', result.id, { membershipId, weeklyCapacityHours });
    return result;
  }
  private async validateAllocation(orgId: string, membershipId: string, projectId: string, startDate: Date, endDate: Date, weeklyHours: number) {
    if (!Number.isFinite(weeklyHours) || weeklyHours < 0.5 || weeklyHours > 80) throw new BadRequestException('Weekly allocation must be between 0.5 and 80 hours');
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate < startDate) throw new BadRequestException('A valid date range is required');
    const [member, project] = await Promise.all([
      this.db.membership.findFirst({ where: { id: membershipId, organizationId: orgId }, include: { user: true } }),
      this.db.project.findFirst({ where: { id: projectId, organizationId: orgId } })
    ]);
    if (!member || !member.user.isActive) throw new NotFoundException('Active team member not found in this workspace');
    if (!project || project.status === 'ARCHIVED') throw new NotFoundException('Active project not found in this workspace');
  }
  async createAllocation(orgId: string, user: any, body: any) {
    await this.access(orgId, user.id, true);
    const startDate = new Date(body.startDate), endDate = new Date(body.endDate), weeklyHours = Number(body.weeklyHours);
    await this.validateAllocation(orgId, body.membershipId, body.projectId, startDate, endDate, weeklyHours);
    const row = await this.db.capacityAllocation.create({ data: { organizationId: orgId, membershipId: body.membershipId, projectId: body.projectId, weeklyHours, startDate, endDate, notes: body.notes?.trim() || null, createdById: user.id } });
    await this.audit(orgId, user.id, 'capacity.allocation.created', 'capacity_allocation', row.id, { membershipId: row.membershipId, projectId: row.projectId, weeklyHours });
    return row;
  }
  async updateAllocation(orgId: string, user: any, id: string, body: any) {
    await this.access(orgId, user.id, true);
    const existing = await this.db.capacityAllocation.findFirst({ where: { id, organizationId: orgId } });
    if (!existing) throw new NotFoundException('Allocation not found');
    const startDate = body.startDate ? new Date(body.startDate) : existing.startDate;
    const endDate = body.endDate ? new Date(body.endDate) : existing.endDate;
    const weeklyHours = body.weeklyHours === undefined ? existing.weeklyHours : Number(body.weeklyHours);
    const projectId = body.projectId || existing.projectId;
    await this.validateAllocation(orgId, existing.membershipId, projectId, startDate, endDate, weeklyHours);
    const row = await this.db.capacityAllocation.update({ where: { id }, data: { startDate, endDate, weeklyHours, projectId, notes: body.notes === undefined ? undefined : body.notes?.trim() || null } });
    await this.audit(orgId, user.id, 'capacity.allocation.updated', 'capacity_allocation', id, { projectId, weeklyHours });
    return row;
  }
  async removeAllocation(orgId: string, user: any, id: string) {
    await this.access(orgId, user.id, true);
    const row = await this.db.capacityAllocation.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Allocation not found');
    await this.db.capacityAllocation.delete({ where: { id } });
    await this.audit(orgId, user.id, 'capacity.allocation.deleted', 'capacity_allocation', id);
    return { success: true };
  }
  async listPto(orgId: string, user: any, fromValue?: string, toValue?: string) {
    await this.access(orgId, user.id);
    const from = fromValue && !Number.isNaN(Date.parse(fromValue)) ? new Date(fromValue) : new Date(Date.now() - 30 * 86400000);
    const to = toValue && !Number.isNaN(Date.parse(toValue)) ? new Date(toValue) : new Date(Date.now() + 90 * 86400000);
    return this.db.ptoEntry.findMany({ where: { organizationId: orgId, startDate: { lte: to }, endDate: { gte: from } }, include: { membership: { include: { user: { select: { id: true, displayName: true, email: true } } } } }, orderBy: [{ startDate: 'asc' }] });
  }
  async createPto(orgId: string, user: any, body: any) {
    await this.access(orgId, user.id, true);
    const membership = await this.db.membership.findFirst({ where: { id: body.membershipId, organizationId: orgId } });
    if (!membership) throw new NotFoundException('Team member not found');
    const startDate = new Date(body.startDate), endDate = new Date(body.endDate);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate < startDate) throw new BadRequestException('A valid date range is required');
    const type = ['PTO', 'SICK', 'HOLIDAY', 'OTHER'].includes(body.type) ? body.type : 'PTO';
    const row = await this.db.ptoEntry.create({ data: { organizationId: orgId, membershipId: body.membershipId, startDate, endDate, type, notes: body.notes?.trim() || null, createdById: user.id } });
    await this.audit(orgId, user.id, 'capacity.pto.created', 'pto_entry', row.id, { membershipId: row.membershipId, type, startDate: row.startDate, endDate: row.endDate });
    return row;
  }
  async updatePto(orgId: string, user: any, id: string, body: any) {
    await this.access(orgId, user.id, true);
    const existing = await this.db.ptoEntry.findFirst({ where: { id, organizationId: orgId } });
    if (!existing) throw new NotFoundException('Time-off entry not found');
    const startDate = body.startDate ? new Date(body.startDate) : existing.startDate;
    const endDate = body.endDate ? new Date(body.endDate) : existing.endDate;
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate < startDate) throw new BadRequestException('A valid date range is required');
    const type = body.type && ['PTO', 'SICK', 'HOLIDAY', 'OTHER'].includes(body.type) ? body.type : existing.type;
    const row = await this.db.ptoEntry.update({ where: { id }, data: { startDate, endDate, type, notes: body.notes === undefined ? undefined : body.notes?.trim() || null } });
    await this.audit(orgId, user.id, 'capacity.pto.updated', 'pto_entry', id, { type });
    return row;
  }
  async removePto(orgId: string, user: any, id: string) {
    await this.access(orgId, user.id, true);
    const row = await this.db.ptoEntry.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Time-off entry not found');
    await this.db.ptoEntry.delete({ where: { id } });
    await this.audit(orgId, user.id, 'capacity.pto.deleted', 'pto_entry', id);
    return { success: true };
  }
  async whatIf(orgId: string, user: any, body: any) {
    await this.access(orgId, user.id);
    const horizon = Math.min(12, Math.max(1, Number.parseInt(String(body?.weeks ?? 6), 10) || 6));
    const data = await this.overview(orgId, user, undefined, String(horizon));
    const adjustment = Math.max(-100, Math.min(100, Number(body?.capacityAdjustmentPercent ?? 0) || 0));
    const extraPtoDays = Math.max(0, Math.min(30, Number(body?.additionalPtoDays ?? 0) || 0));
    const weekIndex = Math.max(0, Math.min(horizon - 1, Number.parseInt(String(body?.weekIndex ?? 0), 10) || 0));
    const ids: string[] = Array.isArray(body?.membershipIds) && body.membershipIds.length
      ? body.membershipIds.map((value: any) => String(value))
      : data.members.filter((member: any) => member.isActive).map((member: any) => member.membershipId);
    const selected = new Set(ids);

    const scenarioMembers = data.members.map((member: any) => {
      if (!member.isActive || !selected.has(member.membershipId)) return member;
      const forecast = member.forecast.map((week: any, index: number) => {
        const capacityHours = Math.max(0, Math.round((week.capacityHours * (1 + adjustment / 100) - (index === weekIndex ? extraPtoDays * 8 : 0)) * 10) / 10);
        const utilization = capacityHours ? Math.round(week.allocatedHours / capacityHours * 100) : (week.allocatedHours ? 100 : 0);
        return { ...week, capacityHours, utilization, availableHours: Math.round((capacityHours - week.allocatedHours) * 10) / 10, overallocated: week.allocatedHours > capacityHours };
      });
      return { ...member, forecast, currentWeek: forecast[0] };
    });

    const weekly = data.weeks.map((week: any, index: number) => {
      const active = scenarioMembers.filter((member: any) => member.isActive);
      const capacityHours = active.reduce((sum: number, member: any) => sum + member.forecast[index].capacityHours, 0);
      const allocatedHours = active.reduce((sum: number, member: any) => sum + member.forecast[index].allocatedHours, 0);
      const baseline = week;
      return {
        weekStart: week.weekStart, label: week.label,
        baselineCapacityHours: Math.round(baseline.capacityHours * 10) / 10,
        baselineUtilization: baseline.utilization,
        scenarioCapacityHours: Math.round(capacityHours * 10) / 10,
        scenarioUtilization: capacityHours ? Math.round(allocatedHours / capacityHours * 100) : (allocatedHours ? 100 : 0),
        allocatedHours: Math.round(allocatedHours * 10) / 10,
        overallocatedMembers: active.filter((member: any) => member.forecast[index].overallocated).length
      };
    });

    const week = weekly[weekIndex];
    const newlyOverloaded = scenarioMembers
      .filter((member: any) => member.isActive && selected.has(member.membershipId) && member.forecast[weekIndex].overallocated && !data.members.find((base: any) => base.membershipId === member.membershipId)?.forecast[weekIndex].overallocated)
      .map((member: any) => ({
        membershipId: member.membershipId, displayName: member.displayName,
        utilization: member.forecast[weekIndex].utilization,
        overallocatedHours: Math.round((member.forecast[weekIndex].allocatedHours - member.forecast[weekIndex].capacityHours) * 10) / 10,
        projects: member.allocations.filter((allocation: any) => new Date(allocation.startDate) <= new Date(week.weekStart) && new Date(allocation.endDate) >= new Date(week.weekStart)).map((allocation: any) => allocation.projectName)
      }));

    const impactedProjects = new Map<string, { projectId: string; projectName: string; hours: number }>();
    for (const member of scenarioMembers) {
      if (!member.isActive || !selected.has(member.membershipId)) continue;
      for (const allocation of member.allocations) {
        if (new Date(allocation.startDate) > new Date(week.weekStart) || new Date(allocation.endDate) < new Date(week.weekStart)) continue;
        const current = impactedProjects.get(allocation.projectId) || { projectId: allocation.projectId, projectName: allocation.projectName, hours: 0 };
        current.hours = Math.round((current.hours + allocation.weeklyHours) * 10) / 10;
        impactedProjects.set(allocation.projectId, current);
      }
    }

    return {
      generatedAt: new Date().toISOString(),
      scenario: {
        adjustmentPercent: adjustment,
        additionalPtoDays: extraPtoDays,
        weekIndex,
        memberCount: selected.size,
        weeks: weekly,
        deltaCapacityHours: Math.round((week.scenarioCapacityHours - week.baselineCapacityHours) * 10) / 10,
        deltaUtilization: week.scenarioUtilization - week.baselineUtilization,
        overallocatedMembers: week.overallocatedMembers,
        newlyOverloaded,
        impactedProjects: [...impactedProjects.values()].sort((a, b) => b.hours - a.hours).slice(0, 10)
      },
      assumptions: [
        'One full-time day is 8 hours of capacity.',
        'Extra time off applies to the selected week only.',
        'Allocations do not change in the scenario; only available capacity changes.',
        'The scenario does not move work between people.'
      ]
    };
  }

  async balancing(orgId: string, user: any) {
    await this.access(orgId, user.id);
    const data = await this.overview(orgId, user, undefined, '2');
    const active = data.members.filter((member: any) => member.isActive);
    const freeHours = new Map<string, number>();
    for (const member of active) freeHours.set(member.membershipId, Math.max(0, member.forecast[0].availableHours));
    const suggestions: any[] = [];
    let unresolvedHours = 0;
    for (const member of active) {
      const week = member.forecast[0];
      const excess = Math.round((week.allocatedHours - week.capacityHours) * 10) / 10;
      if (excess < 1) continue;
      let needed = excess;
      const allocations = [...member.allocations].sort((a: any, b: any) => b.weeklyHours - a.weeklyHours);
      for (const allocation of allocations) {
        if (needed < 1) break;
        const candidates = active
          .filter((candidate: any) => candidate.membershipId !== member.membershipId)
          .filter((candidate: any) => !candidate.allocations.some((existing: any) => existing.projectId === allocation.projectId))
          .filter((candidate: any) => (freeHours.get(candidate.membershipId) || 0) >= 1)
          .map((candidate: any) => ({
            candidate,
            free: freeHours.get(candidate.membershipId) || 0,
            sharedSkills: (member.skills || []).filter((skill: string) => (candidate.skills || []).includes(skill))
          }))
          .sort((a: any, b: any) => (b.sharedSkills.length - a.sharedSkills.length) || (b.free - a.free));
        const best = candidates[0];
        if (!best) continue;
        const hours = Math.round(Math.min(allocation.weeklyHours, needed, best.free) * 10) / 10;
        if (hours < 1) continue;
        freeHours.set(best.candidate.membershipId, best.free - hours);
        needed = Math.round((needed - hours) * 10) / 10;
        suggestions.push({
          projectId: allocation.projectId,
          projectName: allocation.projectName,
          fromMembershipId: member.membershipId,
          fromName: member.displayName,
          toMembershipId: best.candidate.membershipId,
          toName: best.candidate.displayName,
          hours,
          sharedSkills: best.sharedSkills,
          reason: best.sharedSkills.length
            ? `Moves ${hours}h to a member with matching ${best.sharedSkills.join(', ')} skills and free capacity.`
            : `Moves ${hours}h to a member with free capacity. Add skills to profiles for better matches.`
        });
      }
      if (needed >= 1) unresolvedHours = Math.round((unresolvedHours + needed) * 10) / 10;
    }
    return {
      generatedAt: new Date().toISOString(),
      overallocatedCount: active.filter((member: any) => member.forecast[0].overallocated).length,
      unresolvedHours,
      suggestions: suggestions.slice(0, 20)
    };
  }

  private workdays(start: Date, end: Date) {
    let days = 0;
    const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
    const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));
    while (cursor <= last) {
      const day = cursor.getUTCDay();
      if (day !== 0 && day !== 6) days++;
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return days;
  }
  private overlapWorkdays(startA: Date, endA: Date, startB: Date, endB: Date) {
    const start = new Date(Math.max(new Date(startA).getTime(), new Date(startB).getTime()));
    const end = new Date(Math.min(new Date(endA).getTime(), new Date(endB).getTime()));
    if (end < start) return 0;
    return this.workdays(start, end);
  }
  private timeOffWorkdays(entries: any[], start: Date, end: Date) {
    const days = new Set<string>();
    for (const entry of entries) {
      const from = new Date(Math.max(new Date(entry.startDate).getTime(), start.getTime()));
      const to = new Date(Math.min(new Date(entry.endDate).getTime(), end.getTime()));
      if (to < from) continue;
      const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
      const last = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()));
      while (cursor <= last) {
        const day = cursor.getUTCDay();
        if (day !== 0 && day !== 6) days.add(cursor.toISOString().slice(0, 10));
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }
    }
    return days.size;
  }
  async sprints(orgId: string, user: any, fromValue?: string, toValue?: string) {
    await this.access(orgId, user.id);
    const from = fromValue && !Number.isNaN(Date.parse(fromValue)) ? new Date(fromValue) : new Date(Date.now() - 14 * DAY);
    const to = toValue && !Number.isNaN(Date.parse(toValue)) ? new Date(toValue) : new Date(Date.now() + 60 * DAY);
    const [sprints, members, ptoEntries, allocations] = await Promise.all([
      this.db.sprint.findMany({
        where: { organizationId: orgId, startDate: { lte: to }, endDate: { gte: from } },
        include: {
          project: { select: { id: true, name: true, key: true, status: true } },
          createdBy: { select: { id: true, displayName: true } },
          commitments: { include: { membership: { include: { user: { select: { displayName: true, email: true, isActive: true } } } } } }
        },
        orderBy: [{ startDate: 'asc' }, { name: 'asc' }]
      }),
      this.db.membership.findMany({ where: { organizationId: orgId }, include: { user: { select: { displayName: true, email: true, isActive: true } }, capacityProfile: true } }),
      this.db.ptoEntry.findMany({ where: { organizationId: orgId, startDate: { lte: to }, endDate: { gte: from } } }),
      this.db.capacityAllocation.findMany({ where: { organizationId: orgId, startDate: { lte: to }, endDate: { gte: from } } })
    ]);
    const memberById = new Map(members.map(member => [member.id, member]));
    const rows = sprints.map(sprint => {
      const totalDays = this.workdays(sprint.startDate, sprint.endDate);
      const committedByMember = new Map(sprint.commitments.map(commitment => [commitment.membershipId, commitment]));
      const assignedMembers = allocations
        .filter(allocation => allocation.projectId === sprint.projectId)
        .filter(allocation => this.overlapWorkdays(allocation.startDate, allocation.endDate, sprint.startDate, sprint.endDate) > 0)
        .map(allocation => allocation.membershipId);
      const memberIds = new Set<string>([...committedByMember.keys(), ...assignedMembers]);
      const membersOfSprint = [...memberIds]
        .filter(id => memberById.has(id) && memberById.get(id)!.user.isActive)
        .map(id => {
          const member = memberById.get(id)!;
          const weeklyCapacity = member.capacityProfile?.weeklyCapacityHours ?? 40;
          const dailyHours = weeklyCapacity / 5;
          const ptoDays = this.timeOffWorkdays(ptoEntries.filter(entry => entry.membershipId === id), sprint.startDate, sprint.endDate);
          const capacityHours = Math.max(0, Math.round(dailyHours * (totalDays - ptoDays) * 10) / 10);
          const allocatedHours = Math.round(allocations
            .filter(allocation => allocation.membershipId === id && allocation.projectId === sprint.projectId)
            .reduce((sum, allocation) => sum + dailyHours * this.overlapWorkdays(allocation.startDate, allocation.endDate, sprint.startDate, sprint.endDate), 0) * 10) / 10;
          const committedHours = Math.round((committedByMember.get(id)?.committedHours || 0) * 10) / 10;
          return {
            membershipId: id, displayName: member.user.displayName, email: member.user.email, isActive: member.user.isActive,
            title: member.capacityProfile?.title || member.title || '', skills: member.capacityProfile?.skills || [],
            weeklyCapacityHours: weeklyCapacity, ptoDays, capacityHours, allocatedHours, committedHours,
            remainingHours: Math.round((capacityHours - committedHours) * 10) / 10,
            utilization: capacityHours ? Math.round(committedHours / capacityHours * 100) : (committedHours ? 100 : 0),
            overCommitted: committedHours > capacityHours,
            notes: committedByMember.get(id)?.notes || ''
          };
        })
        .sort((a, b) => b.utilization - a.utilization || a.displayName.localeCompare(b.displayName));
      const capacityHours = membersOfSprint.reduce((sum, member) => sum + member.capacityHours, 0);
      const committedHours = membersOfSprint.reduce((sum, member) => sum + member.committedHours, 0);
      return {
        id: sprint.id, name: sprint.name, goal: sprint.goal || '', status: sprint.status,
        startDate: sprint.startDate, endDate: sprint.endDate, workdays: totalDays,
        project: sprint.project, createdBy: sprint.createdBy.displayName,
        capacityHours: Math.round(capacityHours * 10) / 10,
        committedHours: Math.round(committedHours * 10) / 10,
        remainingHours: Math.round((capacityHours - committedHours) * 10) / 10,
        coverage: capacityHours ? Math.round(committedHours / capacityHours * 100) : (committedHours ? 100 : 0),
        overCommittedMembers: membersOfSprint.filter(member => member.overCommitted).length,
        members: membersOfSprint
      };
    });
    return {
      generatedAt: new Date().toISOString(),
      summary: {
        sprintCount: rows.length,
        activeSprints: rows.filter(sprint => sprint.status === 'ACTIVE').length,
        committedHours: Math.round(rows.reduce((sum, sprint) => sum + sprint.committedHours, 0) * 10) / 10
      },
      sprints: rows
    };
  }
  private async validateSprint(orgId: string, body: any, existing?: any) {
    const name = String(body.name ?? existing?.name ?? '').trim();
    if (name.length < 2 || name.length > 80) throw new BadRequestException('Sprint name must be between 2 and 80 characters');
    const projectId = body.projectId || existing?.projectId;
    const project = await this.db.project.findFirst({ where: { id: projectId, organizationId: orgId } });
    if (!project || project.status === 'ARCHIVED') throw new NotFoundException('Active project not found in this workspace');
    const startDate = body.startDate ? new Date(body.startDate) : existing?.startDate;
    const endDate = body.endDate ? new Date(body.endDate) : existing?.endDate;
    if (!startDate || !endDate || Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate < startDate) throw new BadRequestException('A valid sprint date range is required');
    if (this.workdays(startDate, endDate) === 0) throw new BadRequestException('The sprint must include at least one working day');
    const status = ['PLANNED', 'ACTIVE', 'CLOSED'].includes(body.status) ? body.status : (existing?.status || 'PLANNED');
    return { name, projectId, startDate, endDate, status, goal: body.goal === undefined ? existing?.goal ?? null : String(body.goal).trim() || null };
  }
  async createSprint(orgId: string, user: any, body: any) {
    await this.access(orgId, user.id, true);
    const data = await this.validateSprint(orgId, body);
    const duplicate = await this.db.sprint.findFirst({ where: { organizationId: orgId, projectId: data.projectId, name: data.name } });
    if (duplicate) throw new BadRequestException('A sprint with this name already exists in the project');
    const row = await this.db.sprint.create({ data: { organizationId: orgId, createdById: user.id, ...data } });
    await this.audit(orgId, user.id, 'capacity.sprint.created', 'sprint', row.id, { projectId: row.projectId, name: row.name });
    return row;
  }
  async updateSprint(orgId: string, user: any, id: string, body: any) {
    await this.access(orgId, user.id, true);
    const existing = await this.db.sprint.findFirst({ where: { id, organizationId: orgId } });
    if (!existing) throw new NotFoundException('Sprint not found');
    const data = await this.validateSprint(orgId, body, existing);
    const duplicate = await this.db.sprint.findFirst({ where: { organizationId: orgId, projectId: data.projectId, name: data.name, id: { not: id } } });
    if (duplicate) throw new BadRequestException('A sprint with this name already exists in the project');
    const row = await this.db.sprint.update({ where: { id }, data });
    await this.audit(orgId, user.id, 'capacity.sprint.updated', 'sprint', id, { name: row.name, status: row.status });
    return row;
  }
  async removeSprint(orgId: string, user: any, id: string) {
    await this.access(orgId, user.id, true);
    const row = await this.db.sprint.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Sprint not found');
    await this.db.sprint.delete({ where: { id } });
    await this.audit(orgId, user.id, 'capacity.sprint.deleted', 'sprint', id);
    return { success: true };
  }
  async setSprintCommitment(orgId: string, user: any, sprintId: string, body: any) {
    await this.access(orgId, user.id, true);
    const sprint = await this.db.sprint.findFirst({ where: { id: sprintId, organizationId: orgId } });
    if (!sprint) throw new NotFoundException('Sprint not found');
    const membership = await this.db.membership.findFirst({ where: { id: body.membershipId, organizationId: orgId } });
    if (!membership) throw new NotFoundException('Team member not found in this workspace');
    const committedHours = Number(body.committedHours);
    if (!Number.isFinite(committedHours) || committedHours < 0 || committedHours > 400) throw new BadRequestException('Committed hours must be between 0 and 400');
    const row = await this.db.sprintCommitment.upsert({
      where: { sprintId_membershipId: { sprintId, membershipId: body.membershipId } },
      create: { sprintId, membershipId: body.membershipId, committedHours, notes: body.notes?.trim() || null },
      update: { committedHours, notes: body.notes === undefined ? undefined : body.notes?.trim() || null }
    });
    await this.audit(orgId, user.id, 'capacity.sprint.commitment.updated', 'sprint_commitment', row.id, { sprintId, membershipId: body.membershipId, committedHours });
    return row;
  }
  async allocationRequests(orgId: string, user: any) {
    await this.access(orgId, user.id);
    const rows = await this.db.allocationRequest.findMany({
      where: { organizationId: orgId },
      include: {
        membership: { include: { user: { select: { id: true, displayName: true, email: true } } } },
        project: { select: { id: true, name: true, key: true } },
        requestedBy: { select: { id: true, displayName: true } },
        decidedBy: { select: { id: true, displayName: true } }
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 100
    });
    return rows.sort((a, b) => (a.status === 'PENDING' ? 0 : 1) - (b.status === 'PENDING' ? 0 : 1) || b.createdAt.getTime() - a.createdAt.getTime());
  }
  async createAllocationRequest(orgId: string, user: any, body: any) {
    const member = await this.db.membership.findUnique({ where: { organizationId_userId: { organizationId: orgId, userId: user.id } } });
    if (!member) throw new NotFoundException('Workspace not found');
    const startDate = new Date(body.startDate), endDate = new Date(body.endDate), weeklyHours = Number(body.weeklyHours);
    await this.validateAllocation(orgId, body.membershipId, body.projectId, startDate, endDate, weeklyHours);
    if (body.targetAllocationId) {
      const target = await this.db.capacityAllocation.findFirst({ where: { id: body.targetAllocationId, organizationId: orgId } });
      if (!target) throw new NotFoundException('Allocation to change was not found');
      if (target.membershipId !== body.membershipId) throw new BadRequestException('The requested member does not match the allocation');
    }
    const pending = await this.db.allocationRequest.findFirst({
      where: { organizationId: orgId, status: 'PENDING', membershipId: body.membershipId, projectId: body.projectId, targetAllocationId: body.targetAllocationId || null }
    });
    if (pending) throw new BadRequestException('This allocation change already waits for approval');
    const row = await this.db.allocationRequest.create({
      data: {
        organizationId: orgId, membershipId: body.membershipId, projectId: body.projectId, weeklyHours, startDate, endDate,
        notes: body.notes?.trim() || null, targetAllocationId: body.targetAllocationId || null, requestedById: user.id
      }
    });
    await this.audit(orgId, user.id, 'capacity.allocation.requested', 'allocation_request', row.id, { membershipId: row.membershipId, projectId: row.projectId, weeklyHours });
    return row;
  }
  async decideAllocationRequest(orgId: string, user: any, id: string, body: any) {
    await this.access(orgId, user.id, true);
    const existing = await this.db.allocationRequest.findFirst({ where: { id, organizationId: orgId } });
    if (!existing) throw new NotFoundException('Allocation request not found');
    if (existing.status !== 'PENDING') throw new BadRequestException('This request was already decided');
    const decision = String(body?.decision || '').toUpperCase();
    if (decision !== 'APPROVE' && decision !== 'REJECT') throw new BadRequestException('The decision must be APPROVE or REJECT');
    const decisionNote = body?.note?.trim() || null;
    if (decision === 'REJECT') {
      const row = await this.db.allocationRequest.update({ where: { id }, data: { status: 'REJECTED', decidedById: user.id, decidedAt: new Date(), decisionNote } });
      await this.audit(orgId, user.id, 'capacity.allocation.rejected', 'allocation_request', id, { decisionNote });
      return row;
    }
    await this.validateAllocation(orgId, existing.membershipId, existing.projectId, existing.startDate, existing.endDate, existing.weeklyHours);
    if (existing.targetAllocationId) {
      const target = await this.db.capacityAllocation.findFirst({ where: { id: existing.targetAllocationId, organizationId: orgId } });
      if (!target) throw new BadRequestException('The allocation to change no longer exists. Reject this request and ask for a new one');
    }
    const row = await this.db.$transaction(async tx => {
      const allocation = existing.targetAllocationId
        ? await tx.capacityAllocation.update({
            where: { id: existing.targetAllocationId },
            data: { projectId: existing.projectId, weeklyHours: existing.weeklyHours, startDate: existing.startDate, endDate: existing.endDate, notes: existing.notes }
          })
        : await tx.capacityAllocation.create({
            data: {
              organizationId: orgId, membershipId: existing.membershipId, projectId: existing.projectId, weeklyHours: existing.weeklyHours,
              startDate: existing.startDate, endDate: existing.endDate, notes: existing.notes, createdById: existing.requestedById
            }
          });
      await tx.auditEvent.create({ data: {
        organizationId: orgId, actorId: user.id, resource: 'capacity_allocation', resourceId: allocation.id,
        action: existing.targetAllocationId ? 'capacity.allocation.updated' : 'capacity.allocation.created',
        metadata: { requestId: id, membershipId: allocation.membershipId, projectId: allocation.projectId, weeklyHours: allocation.weeklyHours }
      } });
      return tx.allocationRequest.update({
        where: { id },
        data: { status: 'APPROVED', decidedById: user.id, decidedAt: new Date(), decisionNote, resultingAllocationId: allocation.id }
      });
    });
    await this.audit(orgId, user.id, 'capacity.allocation.approved', 'allocation_request', id, { resultingAllocationId: row.resultingAllocationId });
    return row;
  }
  async cancelAllocationRequest(orgId: string, user: any, id: string) {
    const existing = await this.db.allocationRequest.findFirst({ where: { id, organizationId: orgId } });
    if (!existing) throw new NotFoundException('Allocation request not found');
    const member = await this.db.membership.findUnique({ where: { organizationId_userId: { organizationId: orgId, userId: user.id } } });
    const canManage = member && ['OWNER', 'ADMIN', 'MANAGER'].includes(member.role);
    if (!canManage && existing.requestedById !== user.id) throw new ForbiddenException('You can only cancel your own requests');
    if (existing.status !== 'PENDING') throw new BadRequestException('This request was already decided');
    const row = await this.db.allocationRequest.update({ where: { id }, data: { status: 'CANCELLED', decidedAt: new Date(), decidedById: user.id } });
    await this.audit(orgId, user.id, 'capacity.allocation.cancelled', 'allocation_request', id);
    return row;
  }

  private audit(organizationId: string, actorId: string, action: string, resource: string, resourceId: string, metadata?: any) {
    return this.db.auditEvent.create({ data: { organizationId, actorId, action, resource, resourceId, metadata } });
  }
}
