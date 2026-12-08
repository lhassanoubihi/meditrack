import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';

import { AuthService } from '../services/auth.service';
import { jwtInterceptor } from './jwt.interceptor';

describe('jwtInterceptor (US-32-T2)', () => {
  let authServiceMock: { getToken: jest.Mock; logout: jest.Mock };
  let routerMock: { navigate: jest.Mock };

  beforeEach(() => {
    authServiceMock = {
      getToken: jest.fn(),
      logout: jest.fn()
    };
    routerMock = { navigate: jest.fn() };

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authServiceMock },
        { provide: Router, useValue: routerMock }
      ]
    });
  });

  it('attaches Authorization Bearer header when token exists', (done) => {
    authServiceMock.getToken.mockReturnValue('fake-jwt-token');
    const req = new HttpRequest('GET', '/api/patients');

    TestBed.runInInjectionContext(() =>
      jwtInterceptor(req, (forwardedReq) => {
        expect(forwardedReq.headers.get('Authorization')).toBe('Bearer fake-jwt-token');
        return of(new HttpResponse({ status: 200 }));
      })
    ).subscribe(() => done());
  });

  it('logs out and redirects to /login on 401 for protected endpoints', (done) => {
    authServiceMock.getToken.mockReturnValue('expired-token');
    const req = new HttpRequest('GET', '/api/ordonnances');

    TestBed.runInInjectionContext(() =>
      jwtInterceptor(req, () =>
        throwError(() => new HttpErrorResponse({ status: 401, statusText: 'Unauthorized' }))
      )
    ).subscribe({
      error: () => {
        expect(authServiceMock.logout).toHaveBeenCalled();
        expect(routerMock.navigate).toHaveBeenCalledWith(['/login']);
        done();
      }
    });
  });
});
