import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';

import { AuthService } from './auth.service';
import { environment } from '../../../environments/environment';

describe('AuthService (US-32-T2)', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule]
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('stores JWT token and updates currentUser$ on successful login', () => {
    const mockUser = {
      id: 'u1',
      firstName: 'Karim',
      lastName: 'Alami',
      email: 'dr.alami@meditrack.ma',
      role: 'medecin' as const
    };

    service.login({ email: 'dr.alami@meditrack.ma', password: 'MediTrack@2026' }).subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
    expect(req.request.method).toBe('POST');
    req.flush({
      status: 'success',
      data: { token: 'jwt-123', user: mockUser }
    });

    expect(service.getToken()).toBe('jwt-123');
    expect(service.isAuthenticated()).toBe(true);
    expect(service.getCurrentUser()?.email).toBe('dr.alami@meditrack.ma');
  });

  it('clears session on logout', () => {
    localStorage.setItem('meditrack_jwt_token', 'jwt-123');
    service.logout();
    expect(service.getToken()).toBeNull();
    expect(service.isAuthenticated()).toBe(false);
  });
});
