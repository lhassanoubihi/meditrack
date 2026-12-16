import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { AuthService } from '../services/auth.service';

/**
 * Intercepteur HTTP fonctionnel : injecte le jeton JWT Bearer dans les requêtes sortantes
 * et redirige vers `/login` en cas de réponse `401 Unauthorized` hors endpoints d'authentification.
 */
export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const token = authService.getToken();

  const authReq = token
    ? req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`
        }
      })
    : req;

  return next(authReq).pipe(
    catchError((error: HttpErrorResponse) => {
      const isAuthChallengeEndpoint =
        req.url.includes('/auth/login') || req.url.includes('/auth/2fa/');

      if (error.status === 401 && !isAuthChallengeEndpoint) {
        authService.logout();
        router.navigate(['/login']);
      }
      return throwError(() => error);
    })
  );
};
