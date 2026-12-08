import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';

import { AuthService } from '../services/auth.service';
import { getDefaultRouteForRole, roleGuard } from './role.guard';

describe('roleGuard & getDefaultRouteForRole (US-32-T2)', () => {
  let router: Router;
  let authServiceMock: { isAuthenticated: jest.Mock; getCurrentUser: jest.Mock };

  beforeEach(() => {
    authServiceMock = {
      isAuthenticated: jest.fn(),
      getCurrentUser: jest.fn()
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authServiceMock },
        {
          provide: Router,
          useValue: {
            createUrlTree: jest.fn((commands: string[]) => commands.join('/') as unknown as UrlTree)
          }
        }
      ]
    });

    router = TestBed.inject(Router);
  });

  it('maps each role to its default route', () => {
    expect(getDefaultRouteForRole('admin')).toBe('/admin/users');
    expect(getDefaultRouteForRole('medecin')).toBe('/medecin');
    expect(getDefaultRouteForRole('infirmier')).toBe('/infirmier');
    expect(getDefaultRouteForRole('pharmacien')).toBe('/pharmacien');
    expect(getDefaultRouteForRole('patient')).toBe('/patient');
    expect(getDefaultRouteForRole(null)).toBe('/login');
  });

  it('redirects to /login when not authenticated', () => {
    authServiceMock.isAuthenticated.mockReturnValue(false);
    authServiceMock.getCurrentUser.mockReturnValue(null);

    const route = { data: { roles: ['admin'] } } as unknown as ActivatedRouteSnapshot;
    const result = TestBed.runInInjectionContext(() =>
      roleGuard(route, {} as RouterStateSnapshot)
    );

    expect(router.createUrlTree).toHaveBeenCalledWith(['/login']);
    expect(result).toBe('/login');
  });

  it('allows access when user role is in allowedRoles', () => {
    authServiceMock.isAuthenticated.mockReturnValue(true);
    authServiceMock.getCurrentUser.mockReturnValue({ role: 'pharmacien' });

    const route = { data: { roles: ['pharmacien', 'admin'] } } as unknown as ActivatedRouteSnapshot;
    const result = TestBed.runInInjectionContext(() =>
      roleGuard(route, {} as RouterStateSnapshot)
    );

    expect(result).toBe(true);
  });

  it('redirects to /forbidden when user role is not allowed', () => {
    authServiceMock.isAuthenticated.mockReturnValue(true);
    authServiceMock.getCurrentUser.mockReturnValue({ role: 'patient' });

    const route = { data: { roles: ['admin'] } } as unknown as ActivatedRouteSnapshot;
    const result = TestBed.runInInjectionContext(() =>
      roleGuard(route, {} as RouterStateSnapshot)
    );

    expect(router.createUrlTree).toHaveBeenCalledWith(['/forbidden']);
    expect(result).toBe('/forbidden');
  });
});
