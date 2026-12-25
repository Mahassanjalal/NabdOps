import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, Observable, tap } from 'rxjs';

export type AuthUser = { id: string; email: string; displayName: string; role: string };

/** Cookie-based session. Tokens stay in HttpOnly cookies and are never stored in browser storage. */
@Injectable({ providedIn: 'root' })
export class AuthSessionService {
  private readonly http = inject(HttpClient);
  readonly user = signal<AuthUser | null>(null);
  private loadPromise: Promise<AuthUser | null> | null = null;

  private authOptions() {
    return { withCredentials: true, headers: { 'X-Auth-Mode': 'cookie' } };
  }

  login(payload: { email: string; password: string }): Observable<{ user: AuthUser }> {
    return this.http.post<{ user: AuthUser }>('/api/auth/login', payload, this.authOptions()).pipe(tap(r => this.setUser(r.user)));
  }

  register(payload: { displayName: string; email: string; password: string }): Observable<{ user: AuthUser }> {
    return this.http.post<{ user: AuthUser }>('/api/auth/register', payload, this.authOptions()).pipe(tap(r => this.setUser(r.user)));
  }

  exchangeSso(code: string): Observable<{ user: AuthUser }> {
    return this.http.post<{ user: AuthUser }>('/api/auth/sso/exchange', { code }, this.authOptions()).pipe(tap(r => this.setUser(r.user)));
  }

  ssoStart(slug: string): Observable<{ url: string }> {
    return this.http.get<{ url: string }>(`/api/auth/sso/${encodeURIComponent(slug)}/start`);
  }

  me(): Observable<AuthUser> {
    return this.http.get<AuthUser>('/api/auth/me').pipe(tap(user => this.setUser(user)));
  }

  async ensureLoaded(): Promise<AuthUser | null> {
    if (this.user()) return this.user();
    if (!this.loadPromise) {
      this.loadPromise = firstValueFrom(this.me())
        .then(user => user)
        .catch(() => null)
        .finally(() => { this.loadPromise = null; });
    }
    return this.loadPromise;
  }

  logout(): Observable<any> {
    return this.http.post('/api/auth/logout', {}, this.authOptions()).pipe(tap(() => this.clear()));
  }

  setUser(user: AuthUser) {
    this.user.set(user);
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('signeva.displayName', user.displayName);
      sessionStorage.setItem('signeva.email', user.email);
    }
  }

  clear() {
    this.user.set(null);
    this.loadPromise = null;
    if (typeof sessionStorage !== 'undefined') {
      for (const key of ['signeva.accessToken', 'signeva.refreshToken', 'signeva.displayName', 'signeva.email']) sessionStorage.removeItem(key);
    }
  }
}
