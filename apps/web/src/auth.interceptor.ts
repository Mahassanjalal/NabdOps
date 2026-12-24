import { HttpBackend, HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const accessToken = sessionStorage.getItem('nabops.accessToken');
  const authorized = accessToken ? request.clone({ setHeaders: { Authorization: `Bearer ${accessToken}` } }) : request;
  return next(authorized).pipe(catchError((error: HttpErrorResponse) => {
    if (error.status !== 401 || request.url.includes('/auth/refresh') || request.url.includes('/auth/login') || request.url.includes('/auth/register')) return throwError(() => error);
    const refreshToken = sessionStorage.getItem('nabops.refreshToken');
    if (!refreshToken) { sessionStorage.clear(); inject(Router).navigate(['/login']); return throwError(() => error); }
    const rawHttp = new HttpClient(inject(HttpBackend));
    return rawHttp.post<any>('/api/auth/refresh', { refreshToken }).pipe(
      switchMap(tokens => { sessionStorage.setItem('nabops.accessToken', tokens.accessToken); sessionStorage.setItem('nabops.refreshToken', tokens.refreshToken); return next(request.clone({ setHeaders: { Authorization: `Bearer ${tokens.accessToken}` } })); }),
      catchError(refreshError => { sessionStorage.clear(); inject(Router).navigate(['/login']); return throwError(() => refreshError); })
    );
  }));
};
