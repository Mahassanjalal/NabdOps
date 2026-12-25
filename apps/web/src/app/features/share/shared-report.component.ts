import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ReportsService } from '../../core/services/reports.service';

@Component({
  selector: 'signeva-shared-report',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="min-h-screen bg-[color:var(--color-background)] text-[color:var(--color-foreground)]">
      <header class="border-b border-[color:var(--color-border)] bg-[color:var(--color-card)]/80 backdrop-blur-xl">
        <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div class="flex items-center gap-3">
            <div class="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[color:var(--color-primary)] to-indigo-400 text-lg font-black text-white shadow-lg">N</div>
            <div>
              <div class="text-lg font-bold tracking-tight">Signeva</div>
              <div class="text-[11px] text-[color:var(--color-muted-foreground)]">Read-only stakeholder report</div>
            </div>
          </div>
          <div *ngIf="data() as d" class="text-right text-xs text-[color:var(--color-muted-foreground)]">
            <div class="font-semibold text-[color:var(--color-foreground)]">{{d.workspace}}</div>
            <div>{{d.label}} · shared {{d.generatedAt | date:'medium'}}</div>
          </div>
        </div>
      </header>
      <main class="mx-auto max-w-6xl space-y-6 px-5 py-8">
        <div *ngIf="error()" class="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center">
          <div class="text-lg font-bold text-rose-700">This link is not available</div>
          <p class="mt-2 text-sm text-rose-700">{{error()}}</p>
          <p class="mt-1 text-xs text-rose-600">Ask the workspace owner for a new link.</p>
        </div>
        <div *ngIf="loading()" class="rounded-2xl border bg-[color:var(--color-card)] p-10 text-center text-sm text-[color:var(--color-muted-foreground)]">Loading report…</div>
        <ng-container *ngIf="data() as d">
          <div class="rounded-2xl border bg-[color:var(--color-card)] p-6">
            <div class="text-xs font-semibold uppercase tracking-widest text-[color:var(--color-primary)]">Portfolio snapshot</div>
            <h1 class="mt-1 text-3xl font-bold">{{d.workspace}} delivery report</h1>
            <p class="mt-2 text-sm text-[color:var(--color-muted-foreground)]">Live read-only view. Data generated {{d.generatedAt | date:'medium'}}. Link expires {{d.expiresAt | date:'mediumDate'}}.</p>
          </div>
          <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <article class="rounded-2xl border bg-[color:var(--color-card)] p-5"><div class="text-sm text-[color:var(--color-muted-foreground)]">Projects</div><div class="mt-2 text-3xl font-bold">{{d.portfolio.projectCount}}</div><div class="mt-1 text-xs text-[color:var(--color-muted-foreground)]">{{d.portfolio.atRisk}} at risk · {{d.portfolio.offTrack}} off track</div></article>
            <article class="rounded-2xl border bg-[color:var(--color-card)] p-5"><div class="text-sm text-[color:var(--color-muted-foreground)]">Delivery score</div><div class="mt-2 text-3xl font-bold">{{d.delivery.averageConfidence === null || d.delivery.averageConfidence === undefined ? '—' : d.delivery.averageConfidence + '%'}}</div><div class="mt-1 text-xs text-[color:var(--color-muted-foreground)]">{{d.portfolio.onTrack}} projects on track</div></article>
            <article class="rounded-2xl border bg-[color:var(--color-card)] p-5"><div class="text-sm text-[color:var(--color-muted-foreground)]">Open blockers</div><div class="mt-2 text-3xl font-bold">{{d.delivery.openBlockers}}</div><div class="mt-1 text-xs text-rose-600">{{d.delivery.ageingBlockers}} ageing 5+ days</div></article>
            <article class="rounded-2xl border bg-[color:var(--color-card)] p-5"><div class="text-sm text-[color:var(--color-muted-foreground)]">Team utilisation</div><div class="mt-2 text-3xl font-bold">{{d.capacity.currentUtilization}}%</div><div class="mt-1 text-xs text-[color:var(--color-muted-foreground)]">{{d.capacity.memberCount}} active members</div></article>
          </div>
          <section class="overflow-hidden rounded-2xl border bg-[color:var(--color-card)]">
            <div class="border-b p-5"><h2 class="font-semibold">Projects</h2><p class="mt-1 text-xs text-[color:var(--color-muted-foreground)]">Progress, delivery health and ownership.</p></div>
            <div class="overflow-x-auto"><table class="w-full min-w-[760px] text-left text-sm">
              <thead class="bg-[color:var(--color-muted)] text-xs uppercase text-[color:var(--color-muted-foreground)]"><tr><th class="px-5 py-3">Project</th><th class="px-4 py-3">Status</th><th class="px-4 py-3">Owner</th><th class="px-4 py-3">Progress</th><th class="px-4 py-3">Health</th><th class="px-4 py-3">Blockers</th><th class="px-4 py-3">Target</th></tr></thead>
              <tbody class="divide-y">
                <tr *ngFor="let p of d.projects"><td class="px-5 py-4"><div class="font-semibold">{{p.name}}</div><div class="text-xs text-[color:var(--color-muted-foreground)]">{{p.key}}</div></td><td class="px-4 py-4">{{p.status}}</td><td class="px-4 py-4 text-[color:var(--color-muted-foreground)]">{{p.owner}}</td><td class="px-4 py-4">{{p.progress}}%</td><td class="px-4 py-4"><span class="rounded-full px-2 py-1 text-xs font-semibold" [ngClass]="healthClass(p.health)">{{p.health.replace('_',' ')}}</span></td><td class="px-4 py-4">{{p.blockerCount}}</td><td class="px-4 py-4 text-[color:var(--color-muted-foreground)]">{{p.targetDate ? (p.targetDate | date:'mediumDate') : '—'}}</td></tr>
                <tr *ngIf="!d.projects.length"><td colspan="7" class="p-8 text-center text-sm text-[color:var(--color-muted-foreground)]">No projects in this workspace.</td></tr>
              </tbody>
            </table></div>
          </section>
          <section class="rounded-2xl border bg-[color:var(--color-card)]"><div class="border-b p-5"><h2 class="font-semibold">Risks and attention items</h2><p class="mt-1 text-xs text-[color:var(--color-muted-foreground)]">Signals that need a decision.</p></div>
            <div class="divide-y"><article *ngFor="let r of d.risks" class="flex items-start justify-between gap-3 p-4"><div><div class="text-sm font-semibold">{{r.title}}</div><p class="mt-1 text-xs text-[color:var(--color-muted-foreground)]">{{r.detail}}</p></div><span class="shrink-0 rounded-full px-2 py-1 text-xs font-semibold" [ngClass]="severityClass(r.severity)">{{r.severity}}</span></article><div *ngIf="!d.risks.length" class="p-8 text-center text-sm text-[color:var(--color-muted-foreground)]">No risks detected.</div></div>
          </section>
          <p class="pb-6 text-center text-xs text-[color:var(--color-muted-foreground)]">Shared from Signeva. Data is read-only and may change when connected sources sync.</p>
        </ng-container>
      </main>
    </div>
  `
})
export class SharedReportComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private api = inject(ReportsService);
  data = signal<any>(null);
  loading = signal(true);
  error = signal('');
  ngOnInit() {
    const token = this.route.snapshot.paramMap.get('token') || '';
    if (!token) { this.loading.set(false); this.error.set('The link is missing its token.'); return; }
    this.api.publicShare(token).subscribe({
      next: value => { this.data.set(value); this.loading.set(false); },
      error: e => { this.error.set(e.error?.message || 'This link is expired, revoked or unknown.'); this.loading.set(false); }
    });
  }
  healthClass(health: string) { return health === 'ON_TRACK' ? 'bg-emerald-50 text-emerald-700' : health === 'AT_RISK' ? 'bg-amber-50 text-amber-700' : health === 'OFF_TRACK' ? 'bg-rose-50 text-rose-700' : 'bg-[color:var(--color-muted)] text-[color:var(--color-muted-foreground)]'; }
  severityClass(severity: string) { return severity === 'CRITICAL' || severity === 'HIGH' ? 'bg-rose-50 text-rose-700' : severity === 'MEDIUM' ? 'bg-amber-50 text-amber-700' : 'bg-[color:var(--color-muted)] text-[color:var(--color-muted-foreground)]'; }
}
