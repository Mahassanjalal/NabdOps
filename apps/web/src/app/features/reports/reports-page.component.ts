import { Component, OnInit, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { OrganizationsService } from '../../core/services/organizations.service';
import { ReportsService } from '../../core/services/reports.service';
import { I18nService } from '../../core/i18n/i18n.service';
@Component({ selector: 'nabops-reports-page', standalone: true, imports: [CommonModule, FormsModule], templateUrl: './reports-page.component.html' })
export class ReportsPageComponent implements OnInit {
  orgs = inject(OrganizationsService); api = inject(ReportsService); i18n = inject(I18nService); Math = Math;
  data = signal<any>(null); loading = signal(false); error = signal(''); notice = signal('');
  views = signal<any[]>([]); schedules = signal<any[]>([]);
  section = signal('overview'); saving = signal(false); scheduleOpen = signal(false);
  search = ''; statusFilter = 'ALL'; healthFilter = 'ALL';
  viewForm: any = { name: '', reportType: 'PORTFOLIO', isShared: true };
  scheduleForm: any = { name: '', reportType: 'PORTFOLIO', frequency: 'WEEKLY', recipients: '', enabled: true };
  sections = [
    { key: 'overview', label: 'Executive overview', reportType: 'PORTFOLIO' },
    { key: 'portfolio', label: 'Portfolio', reportType: 'PORTFOLIO' },
    { key: 'health', label: 'Delivery health', reportType: 'DELIVERY_HEALTH' },
    { key: 'capacity', label: 'Team capacity', reportType: 'TEAM_CAPACITY' },
    { key: 'risks', label: 'Risks', reportType: 'RISKS' }
  ];
  exports = [
    { type: 'portfolio', label: 'Portfolio CSV' },
    { type: 'capacity', label: 'Capacity CSV' },
    { type: 'blockers', label: 'Blockers CSV' },
    { type: 'overdue', label: 'Overdue CSV' },
    { type: 'risks', label: 'Risks CSV' }
  ];
  private watch = effect(() => { const org = this.orgs.active(); if (org) this.load(org.id); });
  ngOnInit() { if (!this.orgs.active()) this.orgs.load(); }
  load(orgId: string) {
    this.loading.set(true); this.error.set('');
    this.api.executive(orgId).subscribe({ next: d => { this.data.set(d); this.loading.set(false); }, error: e => { this.error.set(e.error?.message || 'Unable to load reports'); this.loading.set(false); } });
    this.api.views(orgId).subscribe({ next: rows => this.views.set(rows), error: () => {} });
    this.api.schedules(orgId).subscribe({ next: rows => this.schedules.set(rows), error: () => {} });
  }
  get summary() { return this.data()?.portfolio || {}; }
  get delivery() { return this.data()?.delivery || {}; }
  get capacity() { return this.data()?.capacity?.summary || {}; }
  get projects() {
    const q = this.search.toLowerCase();
    return (this.data()?.projects || []).filter((p: any) =>
      (this.statusFilter === 'ALL' || p.status === this.statusFilter) &&
      (this.healthFilter === 'ALL' || p.health === this.healthFilter) &&
      (p.name + ' ' + p.key + ' ' + p.owner).toLowerCase().includes(q));
  }
  get members() { return this.data()?.members || []; }
  get risks() { return this.data()?.risks || []; }
  get blockers() { return this.data()?.blockers || []; }
  get overdue() { return this.data()?.overdueItems || []; }
  get weeks() { return this.data()?.capacity?.weeks || []; }
  setSection(key: string) { this.section.set(key); }
  healthClass(h: string) { return h === 'ON_TRACK' ? 'bg-emerald-50 text-emerald-700' : h === 'AT_RISK' ? 'bg-amber-50 text-amber-700' : h === 'OFF_TRACK' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-500'; }
  severityClass(s: string) { return s === 'CRITICAL' || s === 'HIGH' ? 'bg-rose-50 text-rose-700' : s === 'MEDIUM' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'; }
  exportReport(type: string) {
    const org = this.orgs.active(); if (!org) return;
    this.error.set('');
    this.api.exportReport(org.id, type).subscribe({
      next: file => {
        const blob = new Blob([file.content], { type: file.mimeType });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url; link.download = file.filename; link.click();
        URL.revokeObjectURL(url);
        this.notice.set(`Exported ${file.filename}`);
      },
      error: e => this.error.set(e.error?.message || 'Could not export report')
    });
  }
  saveView() {
    const org = this.orgs.active(); if (!org || !this.viewForm.name.trim()) return;
    this.saving.set(true);
    const payload = { name: this.viewForm.name.trim(), reportType: this.viewForm.reportType, isShared: this.viewForm.isShared, filters: { search: this.search, status: this.statusFilter, health: this.healthFilter, section: this.section() } };
    this.api.createView(org.id, payload).subscribe({
      next: () => { this.saving.set(false); this.viewForm.name = ''; this.notice.set('Saved view created.'); this.api.views(org.id).subscribe(rows => this.views.set(rows)); },
      error: e => { this.saving.set(false); this.error.set(e.error?.message || 'Could not save view'); }
    });
  }
  applyView(view: any) {
    const filters = view.filters || {};
    this.search = filters.search || ''; this.statusFilter = filters.status || 'ALL'; this.healthFilter = filters.health || 'ALL';
    const match = this.sections.find(s => s.reportType === view.reportType && (s.key === filters.section || s.key === (view.reportType === 'PORTFOLIO' ? 'portfolio' : '')));
    this.section.set(match?.key || this.sections.find(s => s.reportType === view.reportType)?.key || 'portfolio');
    this.notice.set(`Applied view: ${view.name}`);
  }
  removeView(view: any) {
    const org = this.orgs.active(); if (!org || !confirm(`Delete saved view "${view.name}"?`)) return;
    this.api.removeView(org.id, view.id).subscribe({ next: () => { this.notice.set('Saved view deleted.'); this.api.views(org.id).subscribe(rows => this.views.set(rows)); }, error: e => this.error.set(e.error?.message || 'Could not delete view') });
  }
  openSchedule() { this.scheduleForm = { name: '', reportType: 'PORTFOLIO', frequency: 'WEEKLY', recipients: '', enabled: true }; this.scheduleOpen.set(true); }
  saveSchedule() {
    const org = this.orgs.active(); if (!org) return;
    const recipients = String(this.scheduleForm.recipients || '').split(',').map(x => x.trim()).filter(Boolean);
    if (!this.scheduleForm.name.trim() || !recipients.length) { this.error.set('Add a report name and at least one recipient email.'); return; }
    this.saving.set(true);
    this.api.createSchedule(org.id, { ...this.scheduleForm, name: this.scheduleForm.name.trim(), recipients }).subscribe({
      next: () => { this.saving.set(false); this.scheduleOpen.set(false); this.notice.set('Report schedule created. Email delivery is a follow-on integration; the schedule stores recipients and the next run time.'); this.api.schedules(org.id).subscribe(rows => this.schedules.set(rows)); },
      error: e => { this.saving.set(false); this.error.set(e.error?.message || 'Could not create schedule'); }
    });
  }
  toggleSchedule(row: any) {
    const org = this.orgs.active(); if (!org) return;
    this.api.updateSchedule(org.id, row.id, { enabled: !row.enabled }).subscribe({ next: () => { this.notice.set(row.enabled ? 'Schedule paused.' : 'Schedule enabled.'); this.api.schedules(org.id).subscribe(rows => this.schedules.set(rows)); }, error: e => this.error.set(e.error?.message || 'Could not update schedule') });
  }
  runSchedule(row: any) {
    const org = this.orgs.active(); if (!org) return;
    this.error.set(''); this.notice.set('Running report…');
    this.api.runSchedule(org.id, row.id).subscribe({ next: run => { this.notice.set(`Report run completed. Delivery: ${run.deliveryStatus.replace('_',' ')} (${run.deliveryDetail || 'no detail'}).`); this.api.schedules(org.id).subscribe(rows => this.schedules.set(rows)); }, error: e => { this.error.set(e.error?.message || 'Could not run schedule'); this.api.schedules(org.id).subscribe(rows => this.schedules.set(rows)); } });
  }
  removeSchedule(row: any) {
    const org = this.orgs.active(); if (!org || !confirm(`Delete schedule "${row.name}"?`)) return;
    this.api.removeSchedule(org.id, row.id).subscribe({ next: () => { this.notice.set('Schedule deleted.'); this.api.schedules(org.id).subscribe(rows => this.schedules.set(rows)); }, error: e => this.error.set(e.error?.message || 'Could not delete schedule') });
  }
}
