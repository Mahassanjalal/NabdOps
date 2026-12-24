import { Component, OnInit, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { OrganizationsService } from '../../core/services/organizations.service';
import { AssistantService } from '../../core/services/assistant.service';
import { I18nService } from '../../core/i18n/i18n.service';
@Component({ selector: 'nabops-assistant-page', standalone: true, imports: [CommonModule, FormsModule], templateUrl: './assistant-page.component.html' })
export class AssistantPageComponent implements OnInit {
  orgs = inject(OrganizationsService); api = inject(AssistantService); i18n = inject(I18nService);
  meta = signal<any>(null); messages = signal<any[]>([]); actions = signal<any[]>([]);
  question = ''; asking = signal(false); error = signal(''); notice = signal('');
  private watch = effect(() => { const org = this.orgs.active(); if (org) this.load(org.id); });
  ngOnInit() { if (!this.orgs.active()) this.orgs.load(); }
  load(orgId: string) {
    this.error.set('');
    this.api.suggestions(orgId).subscribe({ next: m => this.meta.set(m), error: e => this.error.set(e.error?.message || 'Unable to load assistant') });
    this.api.actions(orgId).subscribe({ next: rows => this.actions.set(rows), error: () => {} });
  }
  ask(text?: string) {
    const org = this.orgs.active(); const q = (text ?? this.question).trim();
    if (!org || q.length < 2) return;
    this.asking.set(true); this.error.set('');
    this.api.ask(org.id, q).subscribe({
      next: r => {
        this.messages.update(rows => [...rows, r]);
        this.question = ''; this.asking.set(false);
        if (r.proposedAction) this.api.actions(org.id).subscribe(rows => this.actions.set(rows));
      },
      error: e => { this.asking.set(false); this.error.set(e.error?.message || 'Assistant request failed'); }
    });
  }
  approve(action: any) {
    const org = this.orgs.active(); if (!org) return;
    this.api.approve(org.id, action.id).subscribe({
      next: () => { this.notice.set('Action approved and executed.'); this.refreshActions(org.id); },
      error: e => { this.error.set(e.error?.message || 'Could not approve action'); this.refreshActions(org.id); }
    });
  }
  reject(action: any) {
    const org = this.orgs.active(); if (!org) return;
    this.api.reject(org.id, action.id).subscribe({
      next: () => { this.notice.set('Action rejected.'); this.refreshActions(org.id); },
      error: e => this.error.set(e.error?.message || 'Could not reject action')
    });
  }
  refreshActions(orgId: string) {
    this.api.actions(orgId).subscribe(rows => {
      this.actions.set(rows);
      this.messages.update(msgs => msgs.map(m => m.proposedAction ? { ...m, proposedAction: rows.find((r: any) => r.id === m.proposedAction.id) || m.proposedAction } : m));
    });
  }
  statusClass(status: string) { return status === 'EXECUTED' ? 'bg-emerald-50 text-emerald-700' : status === 'REJECTED' || status === 'FAILED' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'; }
}
