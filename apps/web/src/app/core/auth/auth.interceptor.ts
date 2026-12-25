import { HttpBackend, HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';

const MUTATING = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);
const CSRF_COOKIE = 'signeva_csrf';

function readCookie(name: string): string {
  if (typeof document === 'undefined') return '';
  for (const part of document.cookie.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return '';
}

function isAuthBootstrap(url: string) {
  return url.includes('/auth/login') || url.includes('/auth/register') || url.includes('/auth/refresh') || url.includes('/auth/sso/exchange');
}

function clearLegacyTokens() {
  if (typeof sessionStorage === 'undefined') return;
  for (const key of ['signeva.accessToken', 'signeva.refreshToken', 'signeva.displayName', 'signeva.email']) sessionStorage.removeItem(key);
}

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  let prepared = request.clone({ withCredentials: true, setHeaders: { 'X-Auth-Mode': 'cookie' } });
  if (MUTATING.has(prepared.method.toUpperCase())) {
    const csrf = readCookie(CSRF_COOKIE);
    if (csrf) prepared = prepared.clone({ setHeaders: { 'X-CSRF-Token': csrf } });
  }
  return next(prepared).pipe(catchError((error: HttpErrorResponse) => {
    if (error.status !== 401 || isAuthBootstrap(request.url)) return throwError(() => error);
    const rawHttp = new HttpClient(inject(HttpBackend));
    const csrf = readCookie(CSRF_COOKIE);
    return rawHttp.post('/api/auth/refresh', {}, { withCredentials: true, headers: { 'X-Auth-Mode': 'cookie', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) } }).pipe(
      switchMap(() => next(request.clone({ withCredentials: true, setHeaders: { 'X-Auth-Mode': 'cookie' } }))),
      catchError(refreshError => {
        clearLegacyTokens();
        inject(Router).navigate(['/login']);
        return throwError(() => refreshError);
      })
    );
  }));
};
