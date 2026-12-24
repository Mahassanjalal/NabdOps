import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
export const authGuard:CanActivateFn=()=>sessionStorage.getItem('nabops.accessToken')?true:inject(Router).createUrlTree(['/login']);