import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { OrganizationsService } from '../../core/services/organizations.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { AuthSessionService } from '../../core/auth/auth-session.service';
@Component({
  selector: 'signeva-accept-invite', standalone: true, imports: [CommonModule, RouterLink],
  template: `<main class="grid min-h-screen place-items-center bg-slate-50 p-6"><div class="w-full max-w-md rounded-2xl border bg-white p-8 text-center">
    <div class="flex items-center justify-between"><div class="text-2xl font-bold text-indigo-600">Signeva</div><button type="button" (click)="i18n.toggle()" class="rounded-lg border px-3 py-1.5 text-xs font-semibold">{{ i18n.t('lang.switch') }}</button></div>
    <h1 class="mt-6 text-2xl font-bold">{{ i18n.t('invite.title') }}</h1>
    <p class="mt-2 text-sm text-slate-500">{{ i18n.t('invite.desc') }}</p>
    <div *ngIf="error()" class="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{{error()}}</div>
    <ng-container *ngIf="signedIn">
      <button (click)="accept()" [disabled]="loading()" class="mt-6 w-full rounded-xl bg-indigo-600 p-3 font-semibold text-white disabled:opacity-50">{{ loading() ? i18n.t('invite.accepting') : i18n.t('invite.accept') }}</button>
    </ng-container>
    <ng-container *ngIf="!signedIn">
      <p class="mt-5 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{{ i18n.t('invite.signInFirst') }}</p>
      <div class="mt-4 flex justify-center gap-3"><a [routerLink]="['/login']" [queryParams]="{next: nextUrl}" class="rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white">{{ i18n.t('auth.signInBtn') }}</a><a [routerLink]="['/register']" [queryParams]="{next: nextUrl}" class="rounded-xl border px-4 py-2.5 text-sm font-semibold">{{ i18n.t('auth.createWorkspace') }}</a></div>
    </ng-container>
  </div></main>`
})
export class AcceptInviteComponent implements OnInit {
  orgs = inject(OrganizationsService); route = inject(ActivatedRoute); router = inject(Router); i18n = inject(I18nService); session = inject(AuthSessionService);
  token = ''; nextUrl = ''; signedIn = false; loading = signal(false); error = signal('');
  ngOnInit() {
    this.token = this.route.snapshot.paramMap.get('token') || '';
    this.nextUrl = `/invite/${this.token}`;
    this.session.ensureLoaded().then(user => { this.signedIn = !!user; });
    if (!this.token) this.error.set('Invitation token is missing.');
  }
  accept() {
    this.loading.set(true); this.error.set('');
    this.orgs.acceptInvite(this.token).subscribe({
      next: r => { this.loading.set(false); this.orgs.refresh(r.organizationId); this.router.navigate(['/workspace']); },
      error: e => { this.loading.set(false); this.error.set(e.error?.message || 'Could not accept invitation'); }
    });
  }
}
