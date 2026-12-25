import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from './prisma.module';
import { ReportsService } from './reports.service';
import { DeliveryHealthService } from './delivery-health.service';
import { WorkspaceAccessService } from './common/workspace-access.service';
import { ExternalHttpService } from './common/external-http.service';

type Evidence = { id: string; kind: string; title: string; detail: string; projectKey?: string; projectId?: string; externalId?: string; url?: string; escalationId?: string; };

const WRITE_ROLES = ['OWNER', 'ADMIN', 'MANAGER'];
const STOP_WORDS = new Set(['the', 'and', 'for', 'are', 'who', 'what', 'which', 'with', 'from', 'this', 'that', 'have', 'has', 'our', 'you', 'your', 'about', 'show', 'list', 'please', 'give', 'tell', 'current', 'currently', 'there', 'their', 'need', 'needs']);

@Injectable()
export class AssistantService {
  constructor(
    private readonly db: PrismaService,
    private readonly reports: ReportsService,
    private readonly health: DeliveryHealthService,
    private readonly guard: WorkspaceAccessService,
    private readonly http: ExternalHttpService
  ) {}

  private async access(orgId: string, userId: string, write = false) {
    return this.guard.require(orgId, userId, write ? 'manage' : 'read', 'Only workspace owners, admins, and managers can approve assistant actions');
  }

  private audit(organizationId: string, actorId: string, action: string, resource: string, resourceId: string, metadata?: any) {
    return this.db.auditEvent.create({ data: { organizationId, actorId, action, resource, resourceId, metadata } });
  }

  async suggestions(orgId: string, user: any) {
    const member = await this.access(orgId, user.id);
    return {
      aiProviderConfigured: !!process.env.AI_API_KEY,
      role: member.role,
      canApproveActions: WRITE_ROLES.includes(member.role),
      suggestions: [
        'Which projects are off track or at risk?',
        'Show me the open blockers and how old they are.',
        'Which overdue work items need attention?',
        'Who is over capacity this week?',
        'Summarise open escalations.',
        'Create an escalation for the most at-risk project.',
        'Mark the most at-risk project as AT_RISK.'
      ]
    };
  }

  private tokenize(text: string) {
    return text.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOP_WORDS.has(w));
  }

  private buildEvidence(exec: any): Evidence[] {
    let n = 0;
    const make = (kind: string, title: string, detail: string, extra: Partial<Evidence> = {}): Evidence => ({ id: `E${++n}`, kind, title, detail, ...extra });
    const ev: Evidence[] = [];
    const sum = exec.delivery || {};
    const cap = exec.capacity?.summary || {};
    ev.push(make('DELIVERY_SUMMARY', 'Portfolio delivery summary', `${exec.portfolio.projectCount} projects (${exec.portfolio.activeProjects} active, ${exec.portfolio.atRiskProjects} at risk, ${exec.portfolio.completedProjects} completed); average confidence ${sum.averageConfidence === null || sum.averageConfidence === undefined ? 'not available' : sum.averageConfidence + '%'}; ${sum.onTrack || 0} on track, ${sum.atRisk || 0} at risk, ${sum.offTrack || 0} off track, ${exec.portfolio.noData} without delivery data; ${sum.openBlockers || 0} open blockers; ${sum.overdueItems || 0} overdue work items; ${sum.openEscalations || 0} open escalations.`));
    ev.push(make('CAPACITY_SUMMARY', 'Team capacity summary', `${cap.memberCount ?? 0} active members; ${cap.currentAllocatedHours ?? 0}h allocated of ${cap.currentCapacityHours ?? 0}h capacity (${cap.currentUtilization ?? 0}% utilisation); ${cap.overallocatedMembers ?? 0} members over capacity; ${cap.currentAvailableHours ?? 0}h available this week.`));
    for (const p of exec.projects || []) {
      ev.push(make('PROJECT', `Project ${p.key}: ${p.name}`, `Status ${p.status}; progress ${p.progress}%; confidence ${p.healthScore === null || p.healthScore === undefined ? 'not scored' : p.healthScore + '%'} (${String(p.health || 'NO_DATA').replace('_', ' ')}); owner ${p.owner}; priority ${p.priority}; ${p.blockerCount} blockers; ${p.overdueCount} overdue; ${p.completedMilestones}/${p.milestoneCount} milestones completed; target ${p.targetDate ? new Date(p.targetDate).toISOString().slice(0, 10) : 'not set'}.`, { projectKey: p.key, projectId: p.id }));
    }
    for (const b of exec.blockers || []) {
      ev.push(make('BLOCKER', `Blocker ${b.projectKey || 'Unmapped'} · ${b.externalId}: ${b.title}`, `Status ${b.status || 'unknown'}; assignee ${b.assigneeName || 'unassigned'}; age ${b.ageDays} days since first observed; due ${b.dueDate ? new Date(b.dueDate).toISOString().slice(0, 10) : 'not set'}.`, { projectKey: b.projectKey || undefined, externalId: b.externalId, url: b.externalUrl }));
    }
    for (const b of exec.overdueItems || []) {
      ev.push(make('OVERDUE', `Overdue ${b.projectKey || 'Unmapped'} · ${b.externalId}: ${b.title}`, `Status ${b.status || 'unknown'}; assignee ${b.assigneeName || 'unassigned'}; due ${b.dueDate ? new Date(b.dueDate).toISOString().slice(0, 10) : 'not set'}; observed ${b.ageDays} days ago.`, { projectKey: b.projectKey || undefined, externalId: b.externalId, url: b.externalUrl }));
    }
    for (const m of exec.members || []) {
      ev.push(make('MEMBER', `Member ${m.displayName}`, `Role ${m.role}${m.title ? ', ' + m.title : ''}; ${m.allocatedHours}h allocated of ${m.weeklyCapacityHours}h capacity (${m.utilization}%); ${m.overallocated ? 'over capacity' : 'within capacity'}; skills: ${(m.skills || []).join(', ') || 'none listed'}.`));
    }
    for (const e of exec.escalations || []) {
      ev.push(make('ESCALATION', `Escalation: ${e.title}`, `Project ${e.projectName}; severity ${e.severity}; status ${String(e.status || '').replace('_', ' ')}; assigned to ${e.assignedTo || 'unassigned'}; created ${e.createdAt ? new Date(e.createdAt).toISOString().slice(0, 10) : 'unknown'}.`, { escalationId: e.id, projectId: e.projectId }));
    }
    for (const r of exec.risks || []) {
      ev.push(make('RISK', `${r.severity} ${r.type} risk: ${r.title}`, r.detail, { projectId: r.projectId }));
    }
    return ev;
  }

  private selectEvidence(evidence: Evidence[], question: string) {
    const tokens = this.tokenize(question);
    const kindHints: [RegExp, string[]][] = [
      [/block/i, ['BLOCKER', 'RISK', 'DELIVERY_SUMMARY']],
      [/overdue|late|past due/i, ['OVERDUE', 'RISK', 'DELIVERY_SUMMARY']],
      [/capacit|workload|utiliz|utilis|overalloc|allocat|team|free|available/i, ['MEMBER', 'CAPACITY_SUMMARY']],
      [/escalat/i, ['ESCALATION', 'PROJECT']],
      [/risk|confidence|health|off track|at risk/i, ['RISK', 'PROJECT', 'DELIVERY_SUMMARY']],
      [/project|portfolio|progress|milestone|status/i, ['PROJECT', 'DELIVERY_SUMMARY']]
    ];
    const boosted = new Set<string>();
    for (const [pattern, kinds] of kindHints) if (pattern.test(question)) kinds.forEach(k => boosted.add(k));
    const scored = evidence.map(e => {
      const text = (e.title + ' ' + e.detail + ' ' + (e.projectKey || '') + ' ' + e.kind).toLowerCase();
      let score = tokens.reduce((n, t) => n + (text.includes(t) ? 2 : 0), 0);
      if (boosted.has(e.kind)) score += 3;
      if (e.kind === 'DELIVERY_SUMMARY' || e.kind === 'CAPACITY_SUMMARY') score += 1;
      return { e, score };
    }).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
    return scored.slice(0, 8).map(x => x.e);
  }

  private intent(question: string) {
    if (/block/i.test(question)) return 'blockers';
    if (/overdue|late|past due/i.test(question)) return 'overdue';
    if (/capacit|workload|utiliz|utilis|overalloc|allocat|team|free|available/i.test(question)) return 'capacity';
    if (/escalat/i.test(question)) return 'escalations';
    if (/risk|confidence|health|off track|at risk/i.test(question)) return 'risks';
    return 'portfolio';
  }

  private groundedAnswer(question: string, evidence: Evidence[]) {
    const intent = this.intent(question);
    const byKind = (kind: string) => evidence.filter(e => e.kind === kind);
    const cited: Evidence[] = [];
    const cite = (e: Evidence) => { if (!cited.some(x => x.id === e.id)) cited.push(e); return `[${e.id}]`; };
    const lines: string[] = [];
    if (intent === 'blockers') {
      const items = byKind('BLOCKER');
      if (!items.length) { const s = byKind('DELIVERY_SUMMARY')[0]; lines.push(`No blocked work items are detected in this workspace${s ? ' ' + cite(s) : ''}.`); }
      else {
        const s = byKind('DELIVERY_SUMMARY')[0];
        lines.push(`There are ${items.length} blocked work items in this workspace${s ? ' ' + cite(s) : ''}. The oldest blockers are:`);
        for (const b of items.slice(0, 5)) lines.push(`- ${b.title} — ${b.detail} ${cite(b)}`);
      }
    } else if (intent === 'overdue') {
      const items = byKind('OVERDUE');
      if (!items.length) { const s = byKind('DELIVERY_SUMMARY')[0]; lines.push(`No overdue work items are detected in this workspace${s ? ' ' + cite(s) : ''}.`); }
      else {
        lines.push(`There are ${items.length} overdue work items. The most urgent are:`);
        for (const o of items.slice(0, 5)) lines.push(`- ${o.title} — ${o.detail} ${cite(o)}`);
      }
    } else if (intent === 'capacity') {
      const s = byKind('CAPACITY_SUMMARY')[0];
      const over = byKind('MEMBER').filter(m => /over capacity/.test(m.detail));
      lines.push(`${s ? s.detail + ' ' + cite(s) : 'No capacity data is available.'}`);
      if (over.length) { lines.push('Members over capacity:'); for (const m of over.slice(0, 6)) lines.push(`- ${m.title} — ${m.detail} ${cite(m)}`); }
      else lines.push('No active member is over capacity this week.');
    } else if (intent === 'escalations') {
      const items = byKind('ESCALATION');
      if (!items.length) { const s = byKind('DELIVERY_SUMMARY')[0]; lines.push(`No open escalations are tracked in this workspace${s ? ' ' + cite(s) : ''}.`); }
      else { lines.push(`There are ${items.length} open escalations:`); for (const e of items.slice(0, 6)) lines.push(`- ${e.title} — ${e.detail} ${cite(e)}`); }
    } else if (intent === 'risks') {
      const items = byKind('RISK');
      if (!items.length) { const s = byKind('DELIVERY_SUMMARY')[0]; lines.push(`No delivery risks are detected from current evidence${s ? ' ' + cite(s) : ''}.`); }
      else { lines.push(`There are ${items.length} current risk signals:`); for (const r of items.slice(0, 6)) lines.push(`- ${r.title} — ${r.detail} ${cite(r)}`); }
    } else {
      const s = byKind('DELIVERY_SUMMARY')[0];
      lines.push(`${s ? s.detail + ' ' + cite(s) : 'No portfolio data is available yet.'}`);
      const projects = byKind('PROJECT');
      if (projects.length) {
        const order: Record<string, number> = { OFF_TRACK: 0, AT_RISK: 1, NO_DATA: 2, ON_TRACK: 3 };
        const sorted = [...projects].sort((a, b) => (order[this.healthOf(b)] ?? 9) - (order[this.healthOf(a)] ?? 9));
        lines.push('Key projects:');
        for (const p of sorted.slice(0, 5)) lines.push(`- ${p.title} — ${p.detail} ${cite(p)}`);
      }
    }
    const selected = this.selectEvidence(evidence, question);
    for (const e of selected.slice(0, 3)) cite(e);
    return { answer: lines.join('\n'), citations: cited.slice(0, 8), intent };
  }

  private healthOf(e: Evidence) {
    const match = e.detail.match(/\((ON_TRACK|AT_RISK|OFF_TRACK|NO_DATA)\)/);
    return match ? match[1] : 'NO_DATA';
  }

  private async llmAnswer(question: string, evidence: Evidence[]) {
    const key = process.env.AI_API_KEY;
    if (!key) return null;
    const base = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
    const model = process.env.AI_MODEL || 'gpt-4o-mini';
    const context = evidence.slice(0, 90).map(e => `[${e.id}] ${e.kind}: ${e.title} — ${e.detail}`).join('\n').slice(0, 26000);
    try {
      const res = await this.http.fetch('assistant-llm', `${base}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model, temperature: 0.2, response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: 'You are the Signeva delivery assistant. Answer ONLY from the supplied workspace evidence. Do not invent facts. Cite evidence ids in square brackets like [E3]. If the evidence does not answer the question, say so clearly. Return JSON: {"answer":"string","cited":["E1"]}.' },
            { role: 'user', content: `Question: ${question}\n\nWorkspace evidence:\n${context}` }
          ]
        })
      }, 25000);
      if (!res.ok) return null;
      const data: any = await res.json();
      const raw = data?.choices?.[0]?.message?.content;
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.answer !== 'string') return null;
      const ids: string[] = Array.isArray(parsed.cited) ? parsed.cited : [];
      const citations = ids.map(id => evidence.find(e => e.id === id)).filter(Boolean) as Evidence[];
      return { answer: parsed.answer.slice(0, 5000), citations };
    } catch {
      return null;
    }
  }

  private deriveActionTitle(question: string, project: any) {
    const cleaned = question.replace(/^(please\s+)?(can you\s+)?(create|raise|open|add|log|new)\s+(an?\s+)?escalation\s*(for|on|about|regarding)?\s*/i, '').trim();
    return (cleaned || `Delivery risk on ${project.name}`).slice(0, 180);
  }

  private async proposeAction(orgId: string, user: any, role: string, question: string, evidence: Evidence[], exec: any, citations: Evidence[]) {
    if (!WRITE_ROLES.includes(role)) return { proposedAction: null, note: 'Your role can read insights but cannot propose actions. Ask an owner, admin or manager to act.' };
    const q = question.toLowerCase();
    let action: { actionType: string; summary: string; payload: any; evidenceIds: string[] } | null = null;
    if (/escalat/.test(q) && /\b(resolve|close|complete|finish)\b/.test(q)) {
      const target = (exec.escalations || []).find((e: any) => q.includes(String(e.title || '').toLowerCase().slice(0, 14))) || (exec.escalations || [])[0];
      if (target) action = { actionType: 'UPDATE_ESCALATION', summary: `Resolve escalation "${target.title}" for ${target.projectName}`, payload: { escalationId: target.id, status: 'RESOLVED' }, evidenceIds: citations.map(e => e.id) };
    } else if (/escalat/.test(q) && /\b(create|raise|open|add|new|log|start)\b/.test(q)) {
      const projects = exec.projects || [];
      const named = projects.find((p: any) => q.includes(String(p.name).toLowerCase()) || q.includes(String(p.key).toLowerCase()));
      const project = named || [...projects].sort((a: any, b: any) => (a.healthScore ?? 101) - (b.healthScore ?? 101))[0];
      if (project) {
        const severity = project.health === 'OFF_TRACK' ? 'HIGH' : project.health === 'AT_RISK' ? 'MEDIUM' : 'LOW';
        action = {
          actionType: 'CREATE_ESCALATION',
          summary: `Create ${severity} escalation for ${project.name}`,
          payload: { projectId: project.id, title: this.deriveActionTitle(question, project), description: `Proposed by the Signeva assistant. Original question: ${question}`, severity },
          evidenceIds: evidence.filter(e => e.kind === 'PROJECT' && e.projectId === project.id).map(e => e.id)
        };
      }
    } else if (/\b(mark|set|update|change)\b/.test(q) && /status|at risk|blocked|on track|delayed/.test(q)) {
      const projects = exec.projects || [];
      const named = projects.find((p: any) => q.includes(String(p.name).toLowerCase()) || q.includes(String(p.key).toLowerCase()));
      const project = named || [...projects].sort((a: any, b: any) => (a.healthScore ?? 101) - (b.healthScore ?? 101))[0];
      const status = /blocked/.test(q) ? 'BLOCKED' : /at.?risk|delayed/.test(q) ? 'AT_RISK' : /complete|done/.test(q) ? 'COMPLETED' : /active|on track/.test(q) ? 'ACTIVE' : /plan/.test(q) ? 'PLANNING' : null;
      if (project && status && project.status !== status) action = { actionType: 'UPDATE_PROJECT_STATUS', summary: `Set ${project.name} status from ${project.status} to ${status}`, payload: { projectId: project.id, status }, evidenceIds: citations.map(e => e.id) };
    }
    if (!action) return { proposedAction: null, note: 'No action was proposed for this question.' };
    const row = await this.db.assistantAction.create({
      data: { organizationId: orgId, requestedById: user.id, actionType: action.actionType, summary: action.summary, payload: action.payload as Prisma.InputJsonValue, evidenceIds: action.evidenceIds as Prisma.InputJsonValue, status: 'PENDING' }
    });
    await this.audit(orgId, user.id, 'assistant.action.proposed', 'assistant_action', row.id, { actionType: row.actionType, summary: row.summary });
    return { proposedAction: { id: row.id, actionType: row.actionType, summary: row.summary, payload: row.payload, status: row.status, createdAt: row.createdAt }, note: 'This action needs approval before it runs.' };
  }

  async conversations(orgId: string, user: any) {
    await this.access(orgId, user.id);
    return this.db.assistantConversation.findMany({ where: { organizationId: orgId, userId: user.id }, orderBy: { updatedAt: 'desc' }, take: 50, include: { messages: { orderBy: { createdAt: 'asc' }, take: 1 } } });
  }
  async createConversation(orgId: string, user: any, body: any = {}) {
    await this.access(orgId, user.id);
    const title = String(body?.title || '').trim().slice(0, 180) || null;
    return this.db.assistantConversation.create({ data: { organizationId: orgId, userId: user.id, title } });
  }
  async conversation(orgId: string, user: any, id: string) {
    await this.access(orgId, user.id);
    const c = await this.db.assistantConversation.findFirst({ where: { id, organizationId: orgId, userId: user.id }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
    if (!c) throw new NotFoundException('Conversation not found');
    return c;
  }
  async deleteConversation(orgId: string, user: any, id: string) {
    await this.access(orgId, user.id);
    const c = await this.db.assistantConversation.findFirst({ where: { id, organizationId: orgId, userId: user.id } });
    if (!c) throw new NotFoundException('Conversation not found');
    await this.db.assistantConversation.delete({ where: { id } });
    return { success: true };
  }
  async ask(orgId: string, user: any, question: string, conversationId?: string) {
    const member = await this.access(orgId, user.id);
    const clean = question.trim().slice(0, 1000);
    let convId = conversationId;
    if (convId) {
      const c = await this.db.assistantConversation.findFirst({ where: { id: convId, organizationId: orgId, userId: user.id } });
      if (!c) convId = undefined;
    }
    if (!convId) {
      const c = await this.db.assistantConversation.create({ data: { organizationId: orgId, userId: user.id, title: clean.slice(0, 80) } });
      convId = c.id;
    }
    const exec = await this.reports.executive(orgId, user);
    const evidence = this.buildEvidence(exec);
    let answer: string;
    let citations: Evidence[];
    let generatedBy = 'grounded';
    const llm = await this.llmAnswer(clean, evidence);
    if (llm) {
      answer = llm.answer;
      citations = llm.citations;
      generatedBy = 'llm';
      if (!citations.length) citations = this.selectEvidence(evidence, clean).slice(0, 3);
    } else {
      const grounded = this.groundedAnswer(clean, evidence);
      answer = grounded.answer;
      citations = grounded.citations;
    }
    if (!citations.length) citations = evidence.slice(0, 1);
    const proposed = await this.proposeAction(orgId, user, member.role, clean, evidence, exec, citations);
    const citationPayload = citations.map(({ id, kind, title, detail, projectKey, url, externalId }) => ({ id, kind, title, detail, projectKey, url, externalId }));
    await this.db.assistantMessage.create({ data: { conversationId: convId!, role: 'user', content: clean } });
    await this.db.assistantMessage.create({ data: { conversationId: convId!, role: 'assistant', content: answer, evidence: citationPayload as any } });
    await this.db.assistantConversation.update({ where: { id: convId! }, data: { updatedAt: new Date() } });
    return {
      question: clean,
      answer,
      citations: citationPayload,
      evidenceCount: evidence.length,
      generatedBy,
      generatedAt: new Date().toISOString(),
      conversationId: convId,
      permission: { role: member.role, canApproveActions: WRITE_ROLES.includes(member.role) },
      proposedAction: proposed.proposedAction,
      note: proposed.note
    };
  }

  async actions(orgId: string, user: any) {
    await this.access(orgId, user.id);
    return this.db.assistantAction.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: 'desc' }, take: 50 });
  }

  async approve(orgId: string, user: any, id: string) {
    await this.access(orgId, user.id, true);
    const row = await this.db.assistantAction.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Assistant action not found');
    const claimed = await this.db.assistantAction.updateMany({ where: { id, organizationId: orgId, status: 'PENDING' }, data: { status: 'EXECUTING', decidedById: user.id, decidedAt: new Date() } });
    if (claimed.count === 0) throw new BadRequestException('Only pending actions can be approved');
    const payload: any = row.payload || {};
    try {
      let result: any;
      let before: any = null;
      if (row.actionType === 'CREATE_ESCALATION') {
        result = await this.health.createEscalation(orgId, user, payload);
      } else if (row.actionType === 'UPDATE_ESCALATION') {
        if (!payload.escalationId) throw new BadRequestException('Escalation reference is missing');
        const current = await this.db.portfolioEscalation.findFirst({ where: { id: payload.escalationId, organizationId: orgId } });
        if (!current) throw new NotFoundException('Escalation not found');
        before = { status: current.status, assignedTo: current.assignedTo };
        result = await this.health.updateEscalation(orgId, user, payload.escalationId, { status: payload.status || 'RESOLVED', assignedTo: payload.assignedTo });
      } else if (row.actionType === 'UPDATE_PROJECT_STATUS') {
        if (!payload.projectId || !['PLANNING', 'ACTIVE', 'AT_RISK', 'BLOCKED', 'COMPLETED', 'ARCHIVED'].includes(payload.status)) throw new BadRequestException('Project or status is missing');
        const project = await this.db.project.findFirst({ where: { id: payload.projectId, organizationId: orgId } });
        if (!project) throw new NotFoundException('Project not found');
        before = { status: project.status };
        result = await this.db.project.update({ where: { id: project.id }, data: { status: payload.status } });
      } else {
        throw new BadRequestException('Unsupported assistant action');
      }
      const at = new Date();
      const updated = await this.db.assistantAction.update({ where: { id }, data: { status: 'EXECUTED', result: { before, output: result } as Prisma.InputJsonValue, decidedById: user.id, decidedAt: at, executedAt: at } });
      await this.audit(orgId, user.id, 'assistant.action.approved', 'assistant_action', id, { actionType: row.actionType });
      return updated;
    } catch (error: any) {
      const message = String(error?.message || 'Action failed').slice(0, 300);
      await this.db.assistantAction.update({ where: { id }, data: { status: 'FAILED', result: { error: message } as Prisma.InputJsonValue, decidedById: user.id, decidedAt: new Date() } });
      await this.audit(orgId, user.id, 'assistant.action.failed', 'assistant_action', id, { actionType: row.actionType, error: message });
      throw new BadRequestException(message);
    }
  }

  async reject(orgId: string, user: any, id: string) {
    await this.access(orgId, user.id, true);
    const row = await this.db.assistantAction.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Assistant action not found');
    const claimed = await this.db.assistantAction.updateMany({ where: { id, organizationId: orgId, status: 'PENDING' }, data: { status: 'REJECTED', decidedById: user.id, decidedAt: new Date() } });
    if (claimed.count === 0) throw new BadRequestException('Only pending actions can be rejected');
    const updated = await this.db.assistantAction.findUnique({ where: { id } });
    await this.audit(orgId, user.id, 'assistant.action.rejected', 'assistant_action', id, { actionType: row.actionType });
    return updated;
  }

  async undo(orgId: string, user: any, id: string) {
    await this.access(orgId, user.id, true);
    const row = await this.db.assistantAction.findFirst({ where: { id, organizationId: orgId } });
    if (!row) throw new NotFoundException('Assistant action not found');
    const claimed = await this.db.assistantAction.updateMany({ where: { id, organizationId: orgId, status: 'EXECUTED' }, data: { status: 'UNDOING' } });
    if (claimed.count === 0) throw new BadRequestException('Only executed actions can be undone');
    const payload: any = row.payload || {};
    const result: any = row.result || {};
    const before: any = result.before || {};
    try {
      if (row.actionType === 'CREATE_ESCALATION') {
        const escalationId = result.output?.id || result.data?.id;
        if (escalationId) await this.db.portfolioEscalation.updateMany({ where: { id: escalationId, organizationId: orgId, status: { not: 'RESOLVED' } }, data: { status: 'RESOLVED', resolvedAt: new Date() } });
      } else if (row.actionType === 'UPDATE_ESCALATION') {
        if (!payload.escalationId || !before.status) throw new BadRequestException('This action has no saved previous state');
        await this.health.updateEscalation(orgId, user, payload.escalationId, { status: before.status, assignedTo: before.assignedTo ?? undefined });
      } else if (row.actionType === 'UPDATE_PROJECT_STATUS') {
        if (!payload.projectId || !before.status) throw new BadRequestException('This action has no saved previous state');
        await this.db.project.update({ where: { id: payload.projectId }, data: { status: before.status } });
      } else {
        throw new BadRequestException('This action cannot be undone');
      }
      const updated = await this.db.assistantAction.update({ where: { id }, data: { status: 'UNDONE', result: { ...result, undoneAt: new Date().toISOString() } as Prisma.InputJsonValue } });
      await this.audit(orgId, user.id, 'assistant.action.undone', 'assistant_action', id, { actionType: row.actionType });
      return updated;
    } catch (error) {
      await this.db.assistantAction.updateMany({ where: { id, status: 'UNDOING' }, data: { status: 'EXECUTED' } }).catch(() => undefined);
      throw error;
    }
  }

  async evaluate(orgId: string, user: any) {
    await this.access(orgId, user.id);
    const exec = await this.reports.executive(orgId, { id: user.id });
    const evidence = this.buildEvidence(exec);
    const golden: { question: string; intent: string; kinds: string[] }[] = [
      { question: 'Which projects are off track or at risk?', intent: 'risks', kinds: ['PROJECT', 'RISK'] },
      { question: 'Show me the open blockers and how old they are.', intent: 'blockers', kinds: ['BLOCKER'] },
      { question: 'Which overdue work items need attention?', intent: 'overdue', kinds: ['OVERDUE'] },
      { question: 'Who is over capacity this week?', intent: 'capacity', kinds: ['MEMBER', 'CAPACITY_SUMMARY'] },
      { question: 'Summarise open escalations.', intent: 'escalations', kinds: ['ESCALATION'] },
      { question: 'What is the progress of the projects?', intent: 'portfolio', kinds: ['PROJECT', 'DELIVERY_SUMMARY'] },
      { question: 'What is our team utilisation and who is available?', intent: 'capacity', kinds: ['MEMBER', 'CAPACITY_SUMMARY'] },
      { question: 'Are there any delivery risks or health concerns?', intent: 'risks', kinds: ['RISK', 'PROJECT', 'DELIVERY_SUMMARY'] }
    ];
    const cases = golden.map(c => {
      const grounded = this.groundedAnswer(c.question, evidence);
      const known = new Set(evidence.map(e => e.id));
      const cited = grounded.citations.map(e => e.id);
      const unknown = cited.filter(id => !known.has(id));
      const hasCitation = /\[E\d+\]/.test(grounded.answer) && grounded.citations.length > 0;
      const intentOk = this.intent(c.question) === c.intent;
      const expectedAvailable = evidence.some(e => c.kinds.includes(e.kind));
      const kindOk = !expectedAvailable || grounded.citations.some(e => c.kinds.includes(e.kind));
      const issues: string[] = [];
      if (!hasCitation) issues.push('Answer has no citation');
      if (unknown.length) issues.push('Unknown citation ids: ' + unknown.join(', '));
      if (!intentOk) issues.push(`Intent ${this.intent(c.question)} differs from expected ${c.intent}`);
      if (!kindOk) issues.push('Expected evidence kind was not cited');
      return { question: c.question, expectedIntent: c.intent, intent: this.intent(c.question), citationCount: grounded.citations.length, pass: issues.length === 0, issues };
    });
    const passed = cases.filter(c => c.pass).length;
    return { generatedAt: new Date().toISOString(), total: cases.length, passed, failed: cases.length - passed, citationRate: cases.length ? Math.round(cases.filter(c => c.citationCount > 0).length / cases.length * 100) : 100, cases };
  }
}
