import { Component, OnInit, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { OrganizationsService } from '../../core/services/organizations.service';
import { DeliveryHealthService } from '../../core/services/delivery-health.service';
import { I18nService } from '../../core/i18n/i18n.service';
@Component({ selector: 'signeva-delivery-health-page', standalone: true, imports: [CommonModule, FormsModule], templateUrl: './delivery-health-page.component.html' })
export class DeliveryHealthPageComponent implements OnInit {
  orgs = inject(OrganizationsService); api = inject(DeliveryHealthService); i18n = inject(I18nService);
  data = signal<any>(null); loading = signal(false); error = signal(''); notice = signal('');
  anomalies = signal<any[]>([]);
  anomalySnoozes = signal<any[]>([]);
  settingsOpen = signal(false);
  thresholdForm: any = { blockerSpike: 3, overdueSurge: 3, ageingBlockers: 3, high: 6 };
  mitigations = signal<any[]>([]);
  escalationOpen = signal(false); dependencyOpen = signal(false); mitigationOpen = signal(false); saving = signal(false);
  escalation: any = { projectId: '', title: '', description: '', severity: 'HIGH', assignedTo: '' };
  dependency: any = { predecessorProjectId: '', successorProjectId: '', description: '' };
  mitigation: any = { projectId: '', title: '', description: '', owner: '', dueDate: '', status: 'OPEN', outcome: '' };
  private watch = effect(() => { const org = this.orgs.active(); if (org) this.load(org.id); });
  ngOnInit() { if (!this.orgs.active()) this.orgs.load(); }
  load(id: string) { this.loading.set(true); this.api.overview(id).subscribe({ next: d => { this.data.set(d); this.loading.set(false); }, error: e => { this.error.set(e.error?.message || 'Unable to load delivery health'); this.loading.set(false); } }); this.api.anomalies(id).subscribe({ next: a => { this.anomalies.set(a?.anomalies || []); this.anomalySnoozes.set(a?.snoozes || []); if (a?.thresholds) this.thresholdForm = { ...a.thresholds }; }, error: () => this.anomalies.set([]) }); this.api.mitigations(id).subscribe({ next: m => this.mitigations.set(m || []), error: () => this.mitigations.set([]) }); }
  get summary() { return this.data()?.summary || {}; }
  get projects() { return this.data()?.projects || []; }
  get blockers() { return this.data()?.blockers || []; }
  get overdue() { return this.data()?.overdueItems || []; }
  get escalations() { return this.data()?.escalations || []; }
  get dependencies() { return this.data()?.dependencies || []; }
  get anomalyList() { return this.anomalies(); }
  get dataFreshness() { return this.data()?.dataFreshness || null; }
  snooze(a: any) { const org = this.orgs.active(); if (!org) return; this.api.snoozeAnomaly(org.id, { key: a.key, projectId: a.projectId, days: 7 }).subscribe({ next: () => { this.notice.set('Anomaly snoozed for 7 days.'); this.load(org.id); }, error: e => this.error.set(e.error?.message || 'Could not snooze anomaly') }); }
  unsnooze(s: any) { const org = this.orgs.active(); if (!org) return; this.api.unsnoozeAnomaly(org.id, s.id).subscribe({ next: () => { this.notice.set('Anomaly restored.'); this.load(org.id); }, error: e => this.error.set(e.error?.message || 'Could not restore anomaly') }); }
  saveThresholds() { const org = this.orgs.active(); if (!org) return; this.api.updateAnomalySettings(org.id, this.thresholdForm).subscribe({ next: () => { this.notice.set('Anomaly thresholds saved.'); this.load(org.id); }, error: e => this.error.set(e.error?.message || 'Could not save thresholds') }); }
  get projectOptions() { return this.projects.map((p: any) => ({ id: p.id, name: p.name })); }
  projectName(id: string) { return this.projects.find((p: any) => p.id === id)?.name || 'Project'; }
  createEscalation() { const org = this.orgs.active(); if (!org) return; this.saving.set(true); this.api.createEscalation(org.id, this.escalation).subscribe({ next: () => { this.saving.set(false); this.escalationOpen.set(false); this.escalation = { projectId: '', title: '', description: '', severity: 'HIGH', assignedTo: '' }; this.notice.set('Escalation created and audit logged.'); this.load(org.id); }, error: e => { this.saving.set(false); this.error.set(e.error?.message || 'Could not create escalation'); } }); }
  updateEscalation(row: any, status: string) { const org = this.orgs.active(); if (!org) return; this.api.updateEscalation(org.id, row.id, { status }).subscribe({ next: () => { this.notice.set('Escalation updated.'); this.load(org.id); }, error: e => this.error.set(e.error?.message || 'Could not update escalation') }); }
  addDependency() { const org = this.orgs.active(); if (!org) return; this.saving.set(true); this.api.addDependency(org.id, this.dependency).subscribe({ next: () => { this.saving.set(false); this.dependencyOpen.set(false); this.dependency = { predecessorProjectId: '', successorProjectId: '', description: '' }; this.notice.set('Project dependency added.'); this.load(org.id); }, error: e => { this.saving.set(false); this.error.set(e.error?.message || 'Could not add dependency'); } }); }
  removeDependency(row: any) { const org = this.orgs.active(); if (org && confirm('Remove this project dependency?')) this.api.removeDependency(org.id, row.id).subscribe({ next: () => this.load(org.id), error: e => this.error.set(e.error?.message || 'Could not remove dependency') }); }
  createMitigation() { const org = this.orgs.active(); if (!org) return; this.saving.set(true); this.api.createMitigation(org.id, this.mitigation).subscribe({ next: () => { this.saving.set(false); this.mitigationOpen.set(false); this.mitigation = { projectId: '', title: '', description: '', owner: '', dueDate: '', status: 'OPEN', outcome: '' }; this.notice.set('Risk mitigation created.'); this.load(org.id); }, error: e => { this.saving.set(false); this.error.set(e.error?.message || 'Could not create mitigation'); } }); }
  updateMitigation(row: any, status: string) { const org = this.orgs.active(); if (!org) return; this.api.updateMitigation(org.id, row.id, { status }).subscribe({ next: () => { this.notice.set('Mitigation updated.'); this.load(org.id); }, error: e => this.error.set(e.error?.message || 'Could not update mitigation') }); }
  removeMitigation(row: any) { const org = this.orgs.active(); if (org && confirm('Remove this mitigation?')) this.api.removeMitigation(org.id, row.id).subscribe({ next: () => this.load(org.id), error: e => this.error.set(e.error?.message || 'Could not remove mitigation') }); }
  healthClass(h: string) { return h === 'ON_TRACK' ? 'bg-emerald-50 text-emerald-700' : h === 'AT_RISK' ? 'bg-amber-50 text-amber-700' : 'bg-rose-50 text-rose-700'; }
  severityClass(s: string) { return s === 'CRITICAL' || s === 'HIGH' ? 'text-rose-700 bg-rose-50' : s === 'MEDIUM' ? 'text-amber-700 bg-amber-50' : 'text-slate-600 bg-slate-100'; }
}
