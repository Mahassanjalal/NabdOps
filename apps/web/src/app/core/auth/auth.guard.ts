import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { from, map } from 'rxjs';
import { AuthSessionService } from './auth-session.service';

export const authGuard: CanActivateFn = () => {
  const session = inject(AuthSessionService);
  const router = inject(Router);
  if (session.user()) return true;
  return from(session.ensureLoaded()).pipe(map(user => (user ? true : router.createUrlTree(['/login']))));
};
