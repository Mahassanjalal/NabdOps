import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
@Component({ selector: 'signeva-sso-callback', standalone: true, imports: [CommonModule, RouterLink], template: `<main class="grid min-h-screen place-items-center bg-slate-50 p-6"><div class="w-full max-w-md rounded-2xl border bg-white p-8 text-center"><div class="text-2xl font-bold text-indigo-600">Signeva</div><p *ngIf="message()" class="mt-4 text-sm text-slate-600">{{message()}}</p><p *ngIf="error()" class="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{{error()}}</p><a *ngIf="error()" routerLink="/login" class="mt-5 inline-block text-sm font-semibold text-indigo-600">Back to sign in</a></div></main>` })
export class SsoCallbackComponent implements OnInit {
  private http = inject(HttpClient); private router = inject(Router); private route = inject(ActivatedRoute);
  message = signal('Completing single sign-on…'); error = signal('');
  ngOnInit() {
    const code = this.route.snapshot.queryParamMap.get('code');
    if (!code) { this.message.set(''); this.error.set('Missing SSO login code.'); return; }
    this.http.post<any>('/api/auth/sso/exchange', { code }).subscribe({
      next: r => { sessionStorage.setItem('signeva.accessToken', r.accessToken); sessionStorage.setItem('signeva.refreshToken', r.refreshToken); sessionStorage.setItem('signeva.displayName', r.user.displayName); sessionStorage.setItem('signeva.email', r.user.email); this.router.navigate(['/workspace']); },
      error: e => { this.message.set(''); this.error.set(e.error?.message || 'SSO sign in failed'); }
    });
  }
}
