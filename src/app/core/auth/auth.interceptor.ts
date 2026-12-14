import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, switchMap } from 'rxjs';
import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  // Le token n'est envoyé qu'aux API de l'application (URL relatives ou même origine).
  const ownApi = req.url.startsWith('/') || req.url.startsWith(location.origin);
  return from(ownApi ? auth.validToken() : Promise.resolve(null)).pipe(
    switchMap((token) => {
      const headers: Record<string, string> = {
        'X-Access-Channel': 'WEB'
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      return next(req.clone({ setHeaders: headers }));
    })
  );
};
