import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService } from '../services/auth.service';
import { getDefaultRouteForRole } from './role.guard';

export const guestGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const user = authService.getCurrentUser();
  if (authService.isAuthenticated() && user) {
    return router.createUrlTree([getDefaultRouteForRole(user.role)]);
  }

  return true;
};
