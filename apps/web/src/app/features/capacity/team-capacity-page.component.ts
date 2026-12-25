import { Component, OnInit, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { OrganizationsService } from '../../core/services/organizations.service';
import { TeamCapacityService } from '../../core/services/team-capacity.service';
import { I18nService } from '../../core/i18n/i18n.service';
@Component({ selector: 'signeva-team-capacity-page', standalone: true, imports: [CommonModule, FormsModule], templateUrl: './team-capacity-page.component.html' })
export class TeamCapacityPageComponent implements OnInit {
  orgs = inject(OrganizationsService); api = inject(TeamCapacityService); i18n = inject(I18nService); Math = Math;
  data = signal<any>(null); loading = signal(false); saving = signal(false); error = signal(''); notice = signal('');
  allocationOpen = signal(false); profileOpen = signal(false); selectedMember = signal<any>(null); editingAllocation = signal<string | null>(null);
  ptoOpen = signal(false); ptoEntries = signal<any[]>([]); editingPto = signal<string | null>(null);
  pto: any = { membershipId: '', startDate: '', endDate: '', type: 'PTO', notes: '' };
  whatIfOpen = signal(false); whatIfLoading = signal(false); whatIfResult = signal<any>(null);
  balancing = signal<any>(null);
  holidays = signal<any[]>([]);
  holidayForm: any = { name: '', date: '', region: '' };
  holidayImport: any = { region: 'SA', year: new Date().getUTCFullYear() };
  whatIfQuestion = '';
  whatIfAnswer = signal('');
  whatIfAskLoading = signal(false);
  sprintData = signal<any>(null); sprintOpen = signal(false); editingSprint = signal<string | null>(null);
  sprint: any = { name: '', projectId: '', startDate: '', endDate: '', status: 'PLANNED', goal: '' };
  commitmentDraft: Record<string, number> = {};
  requests = signal<any[]>([]); decisionRequest = signal<any>(null); decision = { type: 'APPROVE', note: '' };
  approvalRouting = false;
  whatIf: any = { membershipId: '', adjustment: -20, ptoDays: 0, weekIndex: 0 };
  search = ''; filter = 'ALL'; weeks = 6;
  allocation: any = { membershipId: '', projectId: '', weeklyHours: 8, startDate: '', endDate: '', notes: '' };
  profile: any = { weeklyCapacityHours: 40, title: '', skills: '' };
  private sync = effect(() => { const org = this.orgs.active(); if (org) this.load(org.id); });
  ngOnInit() { if (!this.orgs.active()) this.orgs.load(); }
  load(orgId: string) { this.loading.set(true); this.error.set(''); this.api.overview(orgId, '', this.weeks).subscribe({ next: value => { this.data.set(value); this.loading.set(false); }, error: e => { this.error.set(e.error?.message || 'Unable to load team capacity'); this.loading.set(false); } }); this.api.listPto(orgId).subscribe({ next: v => this.ptoEntries.set(v || []), error: () => {} }); this.api.holidays(orgId).subscribe({ next: v => this.holidays.set(v || []), error: () => {} }); this.api.balancing(orgId).subscribe({ next: v => this.balancing.set(v), error: () => this.balancing.set(null) }); this.loadSprints(orgId); this.loadRequests(orgId); }
  loadSprints(orgId: string) { this.api.sprints(orgId).subscribe({ next: v => this.sprintData.set(v), error: () => this.sprintData.set(null) }); }
  loadRequests(orgId: string) { this.api.allocationRequests(orgId).subscribe({ next: v => this.requests.set(v || []), error: () => this.requests.set([]) }); }
  get canManage() { return ['OWNER', 'ADMIN', 'MANAGER'].includes(this.orgs.active()?.role || ''); }
  get pendingRequests() { return this.requests().filter(r => r.status === 'PENDING'); }
  openSprint() { this.editingSprint.set(null); this.sprint = { name: '', projectId: this.projects[0]?.id || '', startDate: this.today(), endDate: this.plusDays(13), status: 'PLANNED', goal: '' }; this.sprintOpen.set(true); }
  editSprint(row: any) { this.editingSprint.set(row.id); this.sprint = { name: row.name, projectId: row.project.id, startDate: new Date(row.startDate).toISOString().slice(0, 10), endDate: new Date(row.endDate).toISOString().slice(0, 10), status: row.status, goal: row.goal || '' }; this.sprintOpen.set(true); }
  saveSprint() { const org = this.orgs.active(); if (!org) return; this.saving.set(true); const id = this.editingSprint(); const req = id ? this.api.updateSprint(org.id, id, this.sprint) : this.api.createSprint(org.id, this.sprint); req.subscribe({ next: () => { this.saving.set(false); this.sprintOpen.set(false); this.notice.set(id ? 'Sprint updated.' : 'Sprint created.'); this.loadSprints(org.id); }, error: e => { this.saving.set(false); this.error.set(e.error?.message || 'Could not save sprint'); } }); }
  removeSprint(row: any) { const org = this.orgs.active(); if (org && confirm('Remove this sprint and its commitments?')) this.api.removeSprint(org.id, row.id).subscribe({ next: () => { this.notice.set('Sprint removed.'); this.loadSprints(org.id); }, error: e => this.error.set(e.error?.message || 'Could not remove sprint') }); }
  private draftKey(sprintId: string, membershipId: string) { return `${sprintId}:${membershipId}`; }
  commitmentValue(sprint: any, member: any) { return this.commitmentDraft[this.draftKey(sprint.id, member.membershipId)] ?? member.committedHours; }
  setCommitmentValue(sprint: any, member: any, value: number) { this.commitmentDraft[this.draftKey(sprint.id, member.membershipId)] = Number(value) || 0; }
  saveCommitment(sprint: any, member: any) { const org = this.orgs.active(); if (!org) return; this.saving.set(true); const committedHours = Number(this.commitmentValue(sprint, member)) || 0; this.api.setSprintCommitment(org.id, sprint.id, { membershipId: member.membershipId, committedHours }).subscribe({ next: () => { this.saving.set(false); delete this.commitmentDraft[this.draftKey(sprint.id, member.membershipId)]; this.notice.set(`Committed hours saved for ${member.displayName}.`); this.loadSprints(org.id); }, error: e => { this.saving.set(false); this.error.set(e.error?.message || 'Could not save the sprint commitment'); } }); }
  requestDecision(row: any, type: string) { this.decisionRequest.set(row); this.decision = { type, note: '' }; }
  submitDecision() { const org = this.orgs.active(); const row = this.decisionRequest(); if (!org || !row) return; this.saving.set(true); this.api.decideAllocationRequest(org.id, row.id, { decision: this.decision.type, note: this.decision.note }).subscribe({ next: () => { this.saving.set(false); this.decisionRequest.set(null); this.notice.set(this.decision.type === 'APPROVE' ? 'Allocation approved and applied.' : 'Allocation request rejected.'); this.load(org.id); }, error: e => { this.saving.set(false); this.error.set(e.error?.message || 'Could not save the decision'); } }); }
  cancelRequest(row: any) { const org = this.orgs.active(); if (org) this.api.cancelAllocationRequest(org.id, row.id).subscribe({ next: () => { this.notice.set('Request cancelled.'); this.loadRequests(org.id); }, error: e => this.error.set(e.error?.message || 'Could not cancel the request') }); }
  runWhatIf() {
    const org = this.orgs.active(); if (!org) return;
    this.whatIfLoading.set(true); this.error.set('');
    const payload: any = {
      membershipIds: this.whatIf.membershipId ? [this.whatIf.membershipId] : [],
      capacityAdjustmentPercent: Number(this.whatIf.adjustment) || 0,
      additionalPtoDays: Number(this.whatIf.ptoDays) || 0,
      weekIndex: Number(this.whatIf.weekIndex) || 0,
      weeks: this.weeks
    };
    this.api.whatIf(org.id, payload).subscribe({ next: result => { this.whatIfResult.set(result); this.whatIfLoading.set(false); }, error: e => { this.whatIfLoading.set(false); this.error.set(e.error?.message || 'Could not run the capacity scenario'); } });
  }
  scenarioClass(value: number) { return value > 100 ? 'text-rose-600' : value >= 90 ? 'text-amber-600' : 'text-emerald-600'; }
  get summary() { return this.data()?.summary || {}; }
  get members() { return (this.data()?.members || []).filter((m: any) => (this.filter === 'ALL' || (this.filter === 'OVER' ? m.currentWeek.overallocated : m.role === this.filter)) && (m.displayName + ' ' + m.email + ' ' + m.title + ' ' + m.skills.join(' ')).toLowerCase().includes(this.search.toLowerCase())); }
  get projects() { return this.data()?.projects || []; }
  get activeMembers() { return (this.data()?.members || []).filter((member: any) => member.isActive); }
  openProfile(member: any) { this.selectedMember.set(member); this.profile = { weeklyCapacityHours: member.weeklyCapacityHours, title: member.title || '', skills: (member.skills || []).join(', ') }; this.profileOpen.set(true); }
  saveProfile() { const org = this.orgs.active(), member = this.selectedMember(); if (!org || !member) return; this.saving.set(true); this.api.saveProfile(org.id, member.membershipId, this.profile).subscribe({ next: () => { this.saving.set(false); this.profileOpen.set(false); this.notice.set('Capacity profile saved.'); this.load(org.id); }, error: e => { this.saving.set(false); this.error.set(e.error?.message || 'Could not save profile'); } }); }
  openAllocation(member?: any) { this.approvalRouting = false; this.editingAllocation.set(null); this.allocation = { membershipId: member?.membershipId || '', projectId: '', weeklyHours: 8, startDate: this.today(), endDate: this.plusDays(27), notes: '' }; this.allocationOpen.set(true); }
  editAllocation(row: any, membershipId: string) { this.editingAllocation.set(row.id); this.allocation = { membershipId, projectId: row.projectId, weeklyHours: row.weeklyHours, startDate: new Date(row.startDate).toISOString().slice(0, 10), endDate: new Date(row.endDate).toISOString().slice(0, 10), notes: row.notes || '' }; this.allocationOpen.set(true); }
  createAllocation() { const org = this.orgs.active(); if (!org) return; this.saving.set(true); const id = this.editingAllocation(); if (this.approvalRouting) { const payload = { ...this.allocation, targetAllocationId: id || undefined }; this.api.createAllocationRequest(org.id, payload).subscribe({ next: () => { this.saving.set(false); this.allocationOpen.set(false); this.editingAllocation.set(null); this.approvalRouting = false; this.notice.set('Allocation change sent for approval.'); this.load(org.id); }, error: e => { this.saving.set(false); this.error.set(e.error?.message || 'Could not send the allocation request'); } }); return; } const request = id ? this.api.updateAllocation(org.id, id, this.allocation) : this.api.createAllocation(org.id, this.allocation); request.subscribe({ next: () => { this.saving.set(false); this.allocationOpen.set(false); this.editingAllocation.set(null); this.notice.set(id ? 'Project allocation updated.' : 'Project allocation created.'); this.load(org.id); }, error: e => { this.saving.set(false); this.error.set(e.error?.message || 'Could not save allocation'); } }); }
  removeAllocation(row: any) { const org = this.orgs.active(); if (org && confirm('Remove this project allocation?')) this.api.removeAllocation(org.id, row.id).subscribe({ next: () => { this.notice.set('Allocation removed.'); this.load(org.id); }, error: e => this.error.set(e.error?.message || 'Could not remove allocation') }); }
  openPto(member?: any) { this.editingPto.set(null); this.pto = { membershipId: member?.membershipId || '', startDate: this.today(), endDate: this.today(), type: 'PTO', notes: '' }; this.ptoOpen.set(true); }
  editPto(row: any) { this.editingPto.set(row.id); this.pto = { membershipId: row.membershipId, startDate: new Date(row.startDate).toISOString().slice(0, 10), endDate: new Date(row.endDate).toISOString().slice(0, 10), type: row.type || 'PTO', notes: row.notes || '' }; this.ptoOpen.set(true); }
  savePto() { const org = this.orgs.active(); if (!org) return; this.saving.set(true); const id = this.editingPto(); const req = id ? this.api.updatePto(org.id, id, this.pto) : this.api.createPto(org.id, this.pto); req.subscribe({ next: () => { this.saving.set(false); this.ptoOpen.set(false); this.editingPto.set(null); this.notice.set(id ? 'Time off updated.' : 'Time off added.'); this.load(org.id); }, error: e => { this.saving.set(false); this.error.set(e.error?.message || 'Could not save time off'); } }); }
  removePto(row: any) { const org = this.orgs.active(); if (org && confirm('Remove this time-off entry?')) this.api.removePto(org.id, row.id).subscribe({ next: () => { this.notice.set('Time off removed.'); this.load(org.id); }, error: e => this.error.set(e.error?.message || 'Could not remove time off') }); }
  addHoliday() { const org = this.orgs.active(); if (!org) return; if (!this.holidayForm.name.trim() || !this.holidayForm.date) { this.error.set('Add a holiday name and date.'); return; } this.api.createHoliday(org.id, this.holidayForm).subscribe({ next: () => { this.notice.set('Public holiday added.'); this.holidayForm = { name: '', date: '', region: '' }; this.load(org.id); }, error: e => this.error.set(e.error?.message || 'Could not add holiday') }); }
  removeHoliday(row: any) { const org = this.orgs.active(); if (org && confirm('Remove this public holiday?')) this.api.removeHoliday(org.id, row.id).subscribe({ next: () => { this.notice.set('Public holiday removed.'); this.load(org.id); }, error: e => this.error.set(e.error?.message || 'Could not remove holiday') }); }
  importHolidays() { const org = this.orgs.active(); if (!org) return; this.api.importHolidays(org.id, this.holidayImport).subscribe({ next: r => { this.notice.set(`${r.imported} holiday(s) imported for ${r.region} ${r.year}. ${r.note || ''}`); this.load(org.id); }, error: e => this.error.set(e.error?.message || 'Could not import holidays') }); }
  askWhatIf() { const org = this.orgs.active(); if (!org) return; if (!this.whatIfQuestion.trim()) { this.error.set('Type a what-if question first.'); return; } this.whatIfAskLoading.set(true); this.error.set(''); this.api.askWhatIf(org.id, this.whatIfQuestion).subscribe({ next: r => { this.whatIfResult.set({ scenario: r.scenario, assumptions: r.assumptions }); this.whatIfAnswer.set(`${r.explanation} ${r.answer}`); this.whatIfAskLoading.set(false); }, error: e => { this.whatIfAskLoading.set(false); this.error.set(e.error?.message || 'Could not understand the what-if question'); } }); }
  today() { return new Date().toISOString().slice(0, 10); }
  plusDays(days: number) { const d = new Date(); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10); }
  sprintTone(value: number) { return value > 100 ? 'text-rose-600' : value >= 90 ? 'text-amber-600' : 'text-emerald-600'; }
  requestTone(value: string) { return value === 'PENDING' ? 'bg-amber-50 text-amber-700' : value === 'APPROVED' ? 'bg-emerald-50 text-emerald-700' : value === 'REJECTED' ? 'bg-rose-50 text-rose-700' : 'bg-[color:var(--color-muted)] text-[color:var(--color-muted-foreground)]'; }
  utilizationClass(value: number) { return value > 100 ? 'text-rose-700 bg-rose-50' : value >= 90 ? 'text-amber-700 bg-amber-50' : 'text-emerald-700 bg-emerald-50'; }
  trackWeek(_: number, week: any) { return week.weekStart; }
}
